CREATE OR REPLACE FUNCTION public.generate_exam_tests(p_blueprint_id uuid, p_test_count integer DEFAULT 1, p_is_free boolean DEFAULT false, p_credit_cost integer DEFAULT 20, p_category_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(exam_test_id uuid, test_no integer, title text, question_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

declare
  v_user_id uuid;

  v_blueprint record;
  v_category record;
  v_section record;
  v_topic record;

  v_test_id uuid;
  v_test_no integer;
  v_existing_test_count integer;

  v_requested integer;
  v_selected integer;
  v_order_no integer;

  v_section_topic_total integer;
  v_section_remaining integer;

  v_exam_type text;

begin

  -- ==========================================================
  -- 0. ADMIN KONTROLÜ
  -- ==========================================================

  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Oturum açmanız gerekiyor.';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_user_id
      and p.role = 'admin'
  ) then
    raise exception 'Bu işlem için admin yetkisi gerekiyor.';
  end if;


  -- ==========================================================
  -- 1. PARAMETRE KONTROLLERİ
  -- ==========================================================

  if p_test_count is null
     or p_test_count < 1
     or p_test_count > 100 then
    raise exception
      'Deneme sayısı 1 ile 100 arasında olmalıdır.';
  end if;

  if p_credit_cost is null
     or p_credit_cost < 0 then
    raise exception
      'Kredi maliyeti negatif olamaz.';
  end if;


  -- ==========================================================
  -- 2. BLUEPRINT

  if p_category_id is null then
    raise exception 'Genel Deneme kategorisi seçilmelidir.';
  end if;
  -- ==========================================================

  select
    eb.id,
    eb.exam_type,
    eb.year,
    eb.name,
    eb.total_questions,
    eb.is_active
  into v_blueprint
  from public.exam_blueprints eb
  where eb.id = p_blueprint_id;

  if not found then
    raise exception 'Blueprint bulunamadı.';
  end if;

  if v_blueprint.is_active is not true then
    raise exception 'Seçilen blueprint aktif değil.';
  end if;

  if v_blueprint.total_questions is null
     or v_blueprint.total_questions <= 0 then
    raise exception
      'Blueprint toplam soru sayısı geçersiz.';
  end if;

  v_exam_type := lower(trim(v_blueprint.exam_type));

  if v_exam_type not in ('dhbt', 'mbsts', 'dkab') then
    raise exception
      'Blueprint sınav türü geçersiz: %',
      v_blueprint.exam_type;
  end if;


  -- ==========================================================
  -- 3. KATEGORİ
  --
  -- p_category_id NULL ise eski davranış korunur.
  -- Yeni katalog üretiminde kategori gönderilecektir.
  -- ==========================================================

  if p_category_id is not null then

    select
      tc.id,
      tc.name,
      tc.slug,
      tc.scope,
      tc.exam_type,
      tc.is_active,
      tc.selection_mode,
      tc.difficulty,
      tc.required_tags,
      tc.easy_percentage,
      tc.medium_percentage,
      tc.hard_percentage
    into v_category
    from public.test_categories tc
    where tc.id = p_category_id;

    if not found then
      raise exception 'Seçilen kategori bulunamadı.';
    end if;

    if v_category.is_active is not true then
      raise exception 'Seçilen kategori aktif değil.';
    end if;

    if v_category.scope <> 'general_exam' then
      raise exception
        'Seçilen kategori genel deneme kategorisi değildir.';
    end if;

    if v_category.exam_type is not null
       and lower(trim(v_category.exam_type)) <> v_exam_type then
      raise exception
        'Seçilen kategori % sınavı için kullanılamaz.',
        upper(v_exam_type);
    end if;


    -- --------------------------------------------------------
    -- KATEGORİ KURAL BÜTÜNLÜĞÜ
    -- --------------------------------------------------------

    if v_category.selection_mode = 'difficulty' then

      if v_category.difficulty is null
         or lower(trim(v_category.difficulty))
            not in ('easy', 'medium', 'hard') then
        raise exception
          'Kategori zorluk kuralı geçersiz.';
      end if;


    elsif v_category.selection_mode = 'tags' then

      if v_category.required_tags is null
         or cardinality(v_category.required_tags) = 0 then
        raise exception
          'Kategori için gerekli etiket tanımlanmamış.';
      end if;


    elsif v_category.selection_mode = 'difficulty_and_tags' then

      if v_category.difficulty is null
         or lower(trim(v_category.difficulty))
            not in ('easy', 'medium', 'hard') then
        raise exception
          'Kategori zorluk kuralı geçersiz.';
      end if;

      if v_category.required_tags is null
         or cardinality(v_category.required_tags) = 0 then
        raise exception
          'Kategori için gerekli etiket tanımlanmamış.';
      end if;


    elsif v_category.selection_mode = 'mixed' then

      raise exception
        'Karma kategori genel deneme üretiminde henüz kullanılamaz.';


    else

      raise exception
        'Desteklenmeyen kategori seçim modu: %',
        v_category.selection_mode;

    end if;

  end if;


  -- ==========================================================
  -- 4. RACE CONDITION KORUMASI
  -- ==========================================================

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_blueprint_id::text
      || ':'
      || coalesce(p_category_id::text, 'no-category'),
      0
    )
  );


  -- ==========================================================
  -- 5. SECTION TOPLAMI
  -- ==========================================================

  select
    coalesce(sum(bs.question_count), 0)::integer
  into v_section_topic_total
  from public.blueprint_sections bs
  where bs.blueprint_id = p_blueprint_id;

  if v_section_topic_total <> v_blueprint.total_questions then
    raise exception
      'Blueprint section toplamı (%) ile blueprint toplam soru sayısı (%) eşleşmiyor.',
      v_section_topic_total,
      v_blueprint.total_questions;
  end if;


  -- ==========================================================
  -- 6. TEMP TABLOLAR
  -- ==========================================================

  create temporary table if not exists tmp_topic_calc (
    blueprint_topic_id uuid primary key,
    section_id uuid not null,
    topic_name text not null,
    section_question_count integer not null,
    percentage integer not null,
    raw_count numeric not null,
    base_count integer not null,
    remainder numeric not null,
    extra_rank integer not null
  ) on commit drop;

  truncate tmp_topic_calc;


  create temporary table if not exists tmp_topic_allocations (
    blueprint_topic_id uuid primary key,
    section_id uuid not null,
    topic_name text not null,
    requested_count integer not null
  ) on commit drop;

  truncate tmp_topic_allocations;


  create temporary table if not exists tmp_used_questions (
    question_id uuid primary key
  ) on commit drop;

  truncate tmp_used_questions;


  create temporary table if not exists tmp_selected_questions (
    question_id uuid primary key,
    order_no integer not null
  ) on commit drop;

  truncate tmp_selected_questions;


  -- ==========================================================
  -- 7. SECTION + TOPIC YÜZDE KONTROLÜ
  -- ==========================================================

  for v_section in

    select
      bs.id,
      bs.section_name,
      bs.question_count,
      bs.sort_order
    from public.blueprint_sections bs
    where bs.blueprint_id = p_blueprint_id
    order by
      bs.sort_order asc,
      bs.id asc

  loop

    select
      coalesce(sum(bt.percentage), 0)::integer
    into v_section_topic_total
    from public.blueprint_topics bt
    where bt.section_id = v_section.id;

    if v_section_topic_total <> 100 then
      raise exception
        'Section "%" konu yüzdeleri toplamı % değil, %.',
        v_section.section_name,
        100,
        v_section_topic_total;
    end if;


    if not exists (
      select 1
      from public.blueprint_topics bt
      where bt.section_id = v_section.id
    ) then
      raise exception
        'Section "%" için blueprint topic bulunamadı.',
        v_section.section_name;
    end if;


    if exists (
      select 1
      from public.blueprint_topics bt
      where bt.section_id = v_section.id
        and (
          bt.percentage is null
          or bt.percentage < 0
          or bt.percentage > 100
        )
    ) then
      raise exception
        'Section "%" içinde geçersiz topic yüzdesi bulundu.',
        v_section.section_name;
    end if;

  end loop;


  -- ==========================================================
  -- 8. LARGEST REMAINDER HESABI
  -- ==========================================================

  for v_section in

    select
      bs.id,
      bs.section_name,
      bs.question_count,
      bs.sort_order
    from public.blueprint_sections bs
    where bs.blueprint_id = p_blueprint_id
    order by
      bs.sort_order asc,
      bs.id asc

  loop

    insert into tmp_topic_calc (
      blueprint_topic_id,
      section_id,
      topic_name,
      section_question_count,
      percentage,
      raw_count,
      base_count,
      remainder,
      extra_rank
    )
    select
      calc.blueprint_topic_id,
      calc.section_id,
      calc.topic_name,
      calc.section_question_count,
      calc.percentage,
      calc.raw_count,
      calc.base_count,
      calc.remainder,

      row_number() over (
        partition by calc.section_id
        order by
          calc.remainder desc,
          calc.blueprint_topic_id
      )::integer

    from (

      select
        bt.id as blueprint_topic_id,
        bt.section_id,
        bt.topic_name,
        v_section.question_count
          as section_question_count,
        bt.percentage,

        (
          v_section.question_count::numeric
          * bt.percentage::numeric
          / 100.0
        ) as raw_count,

        floor(
          v_section.question_count::numeric
          * bt.percentage::numeric
          / 100.0
        )::integer as base_count,

        (
          (
            v_section.question_count::numeric
            * bt.percentage::numeric
            / 100.0
          )
          -
          floor(
            v_section.question_count::numeric
            * bt.percentage::numeric
            / 100.0
          )
        ) as remainder

      from public.blueprint_topics bt
      where bt.section_id = v_section.id

    ) calc;

  end loop;


  -- ==========================================================
  -- 9. KALAN SORULARI DAĞIT
  -- ==========================================================

  for v_section in

    select
      bs.id,
      bs.question_count
    from public.blueprint_sections bs
    where bs.blueprint_id = p_blueprint_id
    order by
      bs.sort_order asc,
      bs.id asc

  loop

    select
      v_section.question_count
      -
      coalesce(sum(ttc.base_count), 0)::integer
    into v_section_remaining
    from tmp_topic_calc ttc
    where ttc.section_id = v_section.id;


    if v_section_remaining < 0 then
      raise exception
        'Section için hesaplanan topic soru sayısı section toplamını aşıyor.';
    end if;


    insert into tmp_topic_allocations (
      blueprint_topic_id,
      section_id,
      topic_name,
      requested_count
    )
    select
      ttc.blueprint_topic_id,
      ttc.section_id,
      ttc.topic_name,

      ttc.base_count
      +
      case
        when ttc.extra_rank <= v_section_remaining
          then 1
        else 0
      end

    from tmp_topic_calc ttc
    where ttc.section_id = v_section.id;

  end loop;


  -- ==========================================================
  -- 10. MEVCUT TEST NUMARASI
  --
  -- ARTIK BLUEPRINT + KATEGORİ BAZLI
  -- ==========================================================

  select
    coalesce(max(et.test_no), 0)
  into v_existing_test_count
  from public.exam_tests et
  where et.blueprint_id = p_blueprint_id
    and et.category_id is not distinct from p_category_id;


  -- ==========================================================
  -- 11. DENEMELERİ OLUŞTUR
  -- ==========================================================

  for v_test_no in

    select generate_series(
      v_existing_test_count + 1,
      v_existing_test_count + p_test_count
    )

  loop

    truncate tmp_used_questions;
    truncate tmp_selected_questions;


    -- --------------------------------------------------------
    -- TEST KAYDI
    -- --------------------------------------------------------

    insert into public.exam_tests (
      blueprint_id,
      test_no,
      title,
      is_active,
      is_free,
      credit_cost,
      test_type,
      exam_type,
      category_id
    )
    values (
      p_blueprint_id,
      v_test_no,

      upper(v_exam_type)
      || ' Türkiye Geneli Deneme '
      || lpad(v_test_no::text, 2, '0'),

      true,

      p_is_free,

      case
        when p_is_free then 0
        else p_credit_cost
      end,

      'blueprint',
      v_exam_type,
      p_category_id
    )
    returning id into v_test_id;


    v_order_no := 1;


    -- ========================================================
    -- 12. SECTION → TOPIC → SORU
    -- ========================================================

    for v_topic in

      select
        ta.blueprint_topic_id,
        ta.section_id,
        ta.topic_name,
        ta.requested_count,
        bs.sort_order
      from tmp_topic_allocations ta
      inner join public.blueprint_sections bs
        on bs.id = ta.section_id
      where ta.requested_count > 0
      order by
        bs.sort_order asc,
        ta.blueprint_topic_id asc

    loop

      v_requested := v_topic.requested_count;


      -- ------------------------------------------------------
      -- TOPIC İÇİN SORU SEÇ
      --
      -- Mevcut blueprint filtresine kategori filtresi eklenir.
      -- ------------------------------------------------------

      insert into tmp_selected_questions (
        question_id,
        order_no
      )
      select
        picked.question_id,

        v_order_no
        +
        row_number() over (
          order by
            picked.random_key,
            picked.question_id
        )::integer
        - 1

      from (

        select
          q.id as question_id,

          min(
            -ln(
              greatest(
                random(),
                0.000000000001
              )
            )
            /
            greatest(
              coalesce(tsm.weight, 1.0),
              0.000001
            )
          ) as random_key

        from public.questions q

        inner join public.topic_subject_mappings tsm
          on tsm.subject_id = q.subject_id
         and tsm.blueprint_topic_id =
             v_topic.blueprint_topic_id

        inner join public.question_exam_eligibility qe
          on qe.question_id = q.id
         and lower(trim(qe.exam_type)) =
             v_exam_type

        where q.is_active = true
          and (
            v_topic.topic_name <> 'islam-ibadet-esaslari'
            or exists (
              select 1 from public.subjects worship_subject
              where worship_subject.id = q.subject_id
                and worship_subject.slug = 'islam-ibadet-esaslari'
            )
          )
          and not exists (
            select 1
            from public.exam_test_questions prior_link
            join public.exam_tests prior_test on prior_test.id = prior_link.exam_test_id
            where prior_link.question_id = q.id
              and prior_test.test_type = 'blueprint'
              and prior_test.blueprint_id = p_blueprint_id
          )

          and not exists (
            select 1
            from tmp_used_questions tuq
            where tuq.question_id = q.id
          )

          and (
            p_category_id is null

            or (

              v_category.selection_mode = 'difficulty'

              and lower(trim(q.difficulty))
                  = lower(trim(v_category.difficulty))

            )

            or (

              v_category.selection_mode = 'tags'

              and coalesce(
                    q.tags,
                    array[]::text[]
                  )
                  @>
                  v_category.required_tags

            )

            or (

              v_category.selection_mode =
                'difficulty_and_tags'

              and lower(trim(q.difficulty))
                  = lower(trim(v_category.difficulty))

              and coalesce(
                    q.tags,
                    array[]::text[]
                  )
                  @>
                  v_category.required_tags

            )
          )

        group by q.id

        order by
          case
            when exists (
              select 1
              from public.exam_tests old_et
              inner join public.exam_test_questions old_etq
                on old_etq.exam_test_id = old_et.id
              where old_et.id <> v_test_id
                and old_et.test_type = 'blueprint'
                and old_et.blueprint_id = p_blueprint_id
                and old_et.category_id = p_category_id
                and old_etq.question_id = q.id
            ) then 1
            else 0
          end,
          random_key,
          q.id

        limit v_requested

      ) picked;


      -- ------------------------------------------------------
      -- TOPIC SORU SAYISI KONTROLÜ
      -- ------------------------------------------------------

      select count(*)
      into v_selected
      from tmp_selected_questions;


      if v_selected <> v_requested then

        raise exception
          'Deneme % oluşturulamadı. "%" konusu için gerekli % soru yerine % uygun soru bulundu. İşlem tamamen iptal edildi.',
          v_test_no,
          v_topic.topic_name,
          v_requested,
          v_selected;

      end if;


      -- ------------------------------------------------------
      -- TEST SORULARINI KAYDET
      -- ------------------------------------------------------

      insert into public.exam_test_questions (
        exam_test_id,
        question_id,
        order_no
      )
      select
        v_test_id,
        tsq.question_id,
        tsq.order_no
      from tmp_selected_questions tsq
      order by tsq.order_no;


      -- ------------------------------------------------------
      -- KULLANILAN SORULAR
      -- ------------------------------------------------------

      insert into tmp_used_questions (
        question_id
      )
      select
        tsq.question_id
      from tmp_selected_questions tsq
      on conflict (question_id) do nothing;


      v_order_no :=
        v_order_no + v_selected;


      truncate tmp_selected_questions;

    end loop;


    -- ========================================================
    -- 13. TEST SON KONTROL
    -- ========================================================

    select count(*)
    into v_selected
    from public.exam_test_questions etq
    where etq.exam_test_id = v_test_id;


    if v_selected <> v_blueprint.total_questions then

      raise exception
        'Deneme % için soru sayısı hatalı. Beklenen: %, oluşturulan: %. İşlem tamamen iptal edildi.',
        v_test_no,
        v_blueprint.total_questions,
        v_selected;

    end if;


    -- ========================================================
    -- 14. RPC SONUCU
    -- ========================================================

    exam_test_id := v_test_id;
    test_no := v_test_no;

    title :=
      upper(v_exam_type)
      || ' Türkiye Geneli Deneme '
      || lpad(v_test_no::text, 2, '0');

    question_count := v_selected;

    return next;

  end loop;

end;

$function$;
