-- A single branch test can appear in every exam for which all 25 questions qualify.
-- Existing tests and student results are not copied or deleted.
BEGIN;
CREATE OR REPLACE FUNCTION public.shared_branch_test_ids(p_exam_type text)
RETURNS TABLE(exam_test_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp'
AS $shared_branch$
  SELECT t.id
  FROM public.exam_tests t
  JOIN public.test_categories c ON c.id=t.category_id
  WHERE lower(trim(p_exam_type)) IN ('dhbt','dkab','mbsts')
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id=auth.uid()
        AND (lower(trim(p.exam_type))=lower(trim(p_exam_type)) OR p.role='admin')
    )
    AND t.is_active=true AND t.test_type='branch'
    AND c.is_active=true AND c.scope IN ('branch_exam','branch_test')
    AND (c.exam_type IS NULL OR lower(trim(c.exam_type))=lower(trim(p_exam_type)))
    AND EXISTS (SELECT 1 FROM public.exam_test_questions link WHERE link.exam_test_id=t.id)
    AND NOT EXISTS (
      SELECT 1
      FROM public.exam_test_questions link
      LEFT JOIN public.questions q ON q.id=link.question_id
      WHERE link.exam_test_id=t.id AND (
        q.id IS NULL OR q.is_active IS NOT TRUE
        OR NOT EXISTS (
          SELECT 1 FROM public.question_exam_eligibility eligibility
          WHERE eligibility.question_id=link.question_id
            AND lower(trim(eligibility.exam_type))=lower(trim(p_exam_type))
        )
      )
    );
$shared_branch$;
REVOKE ALL ON FUNCTION public.shared_branch_test_ids(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.shared_branch_test_ids(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.generate_exam_test_session(p_user_id uuid, p_exam_test_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

declare
  v_auth_user_id uuid;

  v_test public.exam_tests%rowtype;

  v_category_scope text;
  v_session_type text;
  v_exam_type text;
  v_existing_exam_type text;

  v_session_id uuid;

  v_question_count integer;
  v_session_question_count integer;

  v_already_unlocked boolean := false;
  v_access_cycle integer :=
    public.current_catalog_access_cycle();

  v_current_credits integer;
  v_new_balance integer;

  v_credit_transaction_id uuid;

begin

  -- ==========================================================
  -- 1. GERÇEK KULLANICI
  -- ==========================================================

  v_auth_user_id := auth.uid();

  if v_auth_user_id is null then
    raise exception
      'Kullanıcı oturumu bulunamadı.';
  end if;


  -- ==========================================================
  -- 2. CALLER / TOKEN EŞLEŞMESİ
  -- ==========================================================

  if p_user_id is null
     or p_user_id <> v_auth_user_id then

    raise exception
      'Kullanıcı doğrulaması başarısız.';

  end if;


  -- ==========================================================
  -- 3. AKTİF KATALOG TESTİ
  -- ==========================================================

  select *
  into v_test
  from public.exam_tests
  where id = p_exam_test_id
    and is_active = true;

  if not found then
    raise exception
      'Aktif deneme veya test bulunamadı.';
  end if;


  -- ==========================================================
  -- 4. TEST TYPE KONTROLÜ
  -- ==========================================================

  if v_test.test_type not in (
    'blueprint',
    'branch'
  ) then

    raise exception
      'Geçersiz test tipi.';

  end if;


  -- ==========================================================
  -- 5. KATEGORİ SCOPE
  -- ==========================================================

  if v_test.category_id is not null then

    select tc.scope
    into v_category_scope
    from public.test_categories tc
    where tc.id = v_test.category_id
      and tc.is_active = true;

    if not found then
      raise exception
        'Bu testin kategorisi bulunamadı veya aktif değil.';
    end if;

  else

    -- Eski kayıtlar için geriye dönük uyumluluk.
    v_category_scope :=
      case
        when v_test.test_type = 'blueprint'
          then 'general_exam'

        when v_test.test_type = 'branch'
          then 'branch_test'

        else null
      end;

  end if;


  -- ==========================================================
  -- 6. TEST TYPE / CATEGORY UYUMLULUĞU
  -- ==========================================================

  if v_category_scope = 'general_exam'
     and v_test.test_type <> 'blueprint' then

    raise exception
      'Genel deneme kategori yapısı geçersiz.';

  end if;


  if v_category_scope in (
       'branch_exam',
       'branch_test'
     )
     and v_test.test_type <> 'branch' then

    raise exception
      'Branş kategori yapısı geçersiz.';

  end if;


  if v_category_scope not in (
    'general_exam',
    'branch_exam',
    'branch_test'
  ) then

    raise exception
      'Desteklenmeyen test kategorisi.';

  end if;


  -- ==========================================================
  -- 7. SESSION TYPE
  -- ==========================================================

  v_session_type :=
    case v_category_scope

      when 'general_exam'
        then 'exam'

      when 'branch_exam'
        then 'branch_exam'

      when 'branch_test'
        then 'branch_test'

      else null

    end;


  -- ==========================================================
  -- 8. SINAV TÜRÜ
  -- ==========================================================

  v_exam_type :=
    lower(
      trim(
        coalesce(
          v_test.exam_type,
          ''
        )
      )
    );


  -- Eski genel denemelerde exam_type boşsa blueprint'ten al.
  if v_exam_type = ''
     and v_test.blueprint_id is not null then

    select lower(trim(eb.exam_type))
    into v_exam_type
    from public.exam_blueprints eb
    where eb.id = v_test.blueprint_id;

  end if;


  if v_exam_type not in (
    'dkab',
    'dhbt',
    'mbsts'
  ) then

    raise exception
      'Test için geçerli sınav türü bulunamadı.';

  end if;


  -- Shared branch tests are identified by their question eligibility.
  -- The learner's chosen exam determines the session and error notebook scope.
  if v_test.test_type = 'branch' then
    select lower(trim(p.exam_type)) into v_exam_type
    from public.profiles p where p.id = v_auth_user_id;

    if v_exam_type not in ('dkab','dhbt','mbsts')
       or not exists (
         select 1 from public.shared_branch_test_ids(v_exam_type) audience
         where audience.exam_test_id = v_test.id
       ) then
      raise exception 'Bu branş testi seçili sınav alanı için uygun değil.';
    end if;
  end if;

  -- ==========================================================
  -- 9. SABİT SORU SETİ KONTROLÜ
  -- ==========================================================

  select count(*)::integer
  into v_question_count
  from public.exam_test_questions etq
  where etq.exam_test_id = v_test.id;


  if v_question_count <= 0 then
    raise exception
      'Bu deneme veya teste bağlı soru bulunamadı.';
  end if;


  -- ==========================================================
  -- 10. AYNI USER + TEST İÇİN TRANSACTION LOCK
  --
  -- Aynı user/test için eşzamanlı iki start request seri hale gelir.
  -- ==========================================================

  perform pg_advisory_xact_lock(
    hashtextextended(
      'catalog-test:'
      || v_auth_user_id::text
      || ':'
      || v_test.id::text,
      0
    )
  );


  -- ==========================================================
  -- 11. MEVCUT AKTİF SESSION'I YENİDEN KULLAN
  --
  -- KRİTİK:
  -- Bu kontrol credit/unlock işleminden ÖNCE yapılır.
  --
  -- Aktif session varsa:
  -- - yeni session oluşturulmaz
  -- - yeniden kredi kesilmez
  -- - question set yeniden kopyalanmaz
  -- - mevcut ilerleme korunur
  -- ==========================================================

  select ts.id, lower(trim(ts.exam_type))
  into v_session_id, v_existing_exam_type
  from public.test_sessions ts
  where ts.user_id = v_auth_user_id
    and ts.exam_test_id = v_test.id
    and ts.status = 'in_progress'
  order by
    ts.updated_at desc,
    ts.created_at desc,
    ts.id desc
  limit 1
  for update;


  if found then
    if v_existing_exam_type is distinct from v_exam_type then
      raise exception 'Bu testin başka bir sınav alanında devam eden oturumu var. Önce o oturumu bitirin.';
    end if;
    return v_session_id;
  end if;


  -- Yeni session oluşturulacağı için local değer açıkça sıfırlanır.
  v_session_id := null;
  v_credit_transaction_id := null;


  -- ==========================================================
  -- 12. ÜCRETLİ TEST UNLOCK
  -- ==========================================================

  if coalesce(
       v_test.is_free,
       false
     ) = false
     and coalesce(
       v_test.credit_cost,
       0
     ) > 0 then


    select exists (
      select 1
      from public.catalog_test_unlocks ctu
      where ctu.user_id =
              v_auth_user_id
        and ctu.exam_test_id =
              v_test.id
        and ctu.access_cycle =
              v_access_cycle
    )
    into v_already_unlocked;


    -- İlk açılış.
    if v_already_unlocked = false then


      -- Bakiye satırını kilitle.
      select p.credits
      into v_current_credits
      from public.profiles p
      where p.id =
              v_auth_user_id
      for update;


      if not found then
        raise exception
          'Kullanıcı profili bulunamadı.';
      end if;


      v_current_credits :=
        coalesce(
          v_current_credits,
          0
        );


      if v_current_credits <
         v_test.credit_cost then

        raise exception
          'Yetersiz bakiye.';

      end if;


      v_new_balance :=
        v_current_credits -
        v_test.credit_cost;


      -- Bakiye düş.
      update public.profiles
      set
        credits =
          v_new_balance,
        updated_at =
          now()
      where id =
              v_auth_user_id;


      -- Kredi transaction kaydı.
      v_credit_transaction_id :=
        gen_random_uuid();


      insert into public.credit_transactions (
        id,
        user_id,
        amount,
        balance_after,
        transaction_type,
        description
      )
      values (
        v_credit_transaction_id,
        v_auth_user_id,
        -v_test.credit_cost,
        v_new_balance,
        'exam_fee',
        'Test açma: '
        || coalesce(
             v_test.title,
             'Deneme / Test'
           )
      );


      -- Kalıcı katalog unlock.
      insert into public.catalog_test_unlocks (
        user_id,
        exam_test_id,
        credit_transaction_id,
        access_cycle
      )
      values (
        v_auth_user_id,
        v_test.id,
        v_credit_transaction_id,
        v_access_cycle
      );

    end if;

  end if;


  -- ==========================================================
  -- 13. YENİ SESSION OLUŞTUR
  --
  -- Buraya yalnız:
  -- - mevcut in_progress session yoksa
  -- - gerekli access/unlock tamamlandıysa
  --
  -- gelinir.
  --
  -- Partial unique index ayrıca DB seviyesinde ikinci aktif
  -- session oluşturulmasına izin vermez.
  -- ==========================================================

  insert into public.test_sessions (
    user_id,
    blueprint_id,
    exam_test_id,
    exam_type,
    session_type,
    status,
    subject_id,
    credit_transaction_id
  )
  values (
    v_auth_user_id,
    v_test.blueprint_id,
    v_test.id,
    upper(v_exam_type),
    v_session_type,
    'in_progress',
    v_test.subject_id,
    v_credit_transaction_id
  )
  returning id
  into v_session_id;


  -- ==========================================================
  -- 14. SABİT KATALOG SORULARINI SESSION'A KOPYALA
  -- ==========================================================

  insert into public.test_session_questions (
    session_id,
    question_id,
    order_no
  )
  select
    v_session_id,
    etq.question_id,
    etq.order_no
  from public.exam_test_questions etq
  where etq.exam_test_id =
          v_test.id
  order by
    etq.order_no;


  -- ==========================================================
  -- 15. AKTARIM KONTROLÜ
  -- ==========================================================

  select count(*)::integer
  into v_session_question_count
  from public.test_session_questions tsq
  where tsq.session_id =
          v_session_id;


  if v_session_question_count <>
     v_question_count then

    raise exception
      'Test soruları oturuma eksik aktarıldı. Beklenen: %, aktarılan: %.',
      v_question_count,
      v_session_question_count;

  end if;


  return v_session_id;

end;

$function$
;
COMMIT;
