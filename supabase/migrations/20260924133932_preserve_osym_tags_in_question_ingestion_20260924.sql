-- Preserve question tags in admin import/save paths and reject invalid ÖSYM difficulty.
-- Existing questions and test records are not changed.
CREATE OR REPLACE FUNCTION public.admin_bulk_import_questions(p_questions jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare

  current_user_id uuid;

  item jsonb;

  v_question_id uuid;

  subject_id_value uuid;
  subject_name_value text;
  subject_slug_value text;

  question_text_value text;

  options_value jsonb;

  correct_answer_value text;
  explanation_value text;

  difficulty_value text;
  tags_value text[];
  category_value text;

  topic_value text;
  unit_name_value text;

  source_id_value integer;
  is_active_value boolean;

  exam_item text;

  inserted_count integer := 0;
  index_number integer := 0;

  normalized_text_value text;

  exam_types_value jsonb;

begin

  -- =======================================================
  -- AUTH
  -- =======================================================

  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception
      'Yetkisiz erişim.';
  end if;


  -- =======================================================
  -- ADMIN KONTROLÜ
  -- =======================================================

  if not exists (
    select 1
    from public.profiles
    where id = current_user_id
      and role = 'admin'
  ) then

    raise exception
      'Bu işlem yalnızca admin kullanıcılar tarafından yapılabilir.';

  end if;


  -- =======================================================
  -- JSON ARRAY KONTROLÜ
  -- =======================================================

  if jsonb_typeof(p_questions) <> 'array' then

    raise exception
      'p_questions JSON array olmalıdır.';

  end if;


  if jsonb_array_length(p_questions) = 0 then

    raise exception
      'Aktarılacak soru bulunamadı.';

  end if;


  -- =======================================================
  -- SORULARI İŞLE
  -- =======================================================

  for item in
    select value
    from jsonb_array_elements(
      p_questions
    )
  loop

    index_number :=
      index_number + 1;


    -- =====================================================
    -- SORU METNİ
    -- =====================================================

    question_text_value :=
      trim(
        coalesce(
          item ->> 'text',
          item ->> 'question',
          ''
        )
      );


    if question_text_value = '' then

      raise exception
        '% kaydında soru metni boş.',
        index_number;

    end if;


    normalized_text_value :=
      public.normalize_question_text(
        question_text_value
      );


    if normalized_text_value = '' then

      raise exception
        '% kaydında normalize edilmiş soru metni boş.',
        index_number;

    end if;


    -- =====================================================
    -- BRANŞ
    -- =====================================================

    subject_id_value := null;
    subject_name_value := null;
    subject_slug_value := null;


    if nullif(
      trim(
        coalesce(
          item ->> 'subject_id',
          ''
        )
      ),
      ''
    ) is not null then

      begin

        subject_id_value :=
          (
            item ->> 'subject_id'
          )::uuid;

      exception
        when invalid_text_representation then

          raise exception
            '% kaydında geçersiz subject_id.',
            index_number;

      end;


      select
        s.id,
        s.name,
        s.slug
      into
        subject_id_value,
        subject_name_value,
        subject_slug_value
      from public.subjects s
      where s.id =
        subject_id_value;

    else

      subject_name_value :=
        nullif(
          trim(
            coalesce(
              item ->> 'subject',
              ''
            )
          ),
          ''
        );


      subject_slug_value :=
        nullif(
          trim(
            coalesce(
              item ->> 'subject_slug',
              ''
            )
          ),
          ''
        );


      select
        s.id,
        s.name,
        s.slug
      into
        subject_id_value,
        subject_name_value,
        subject_slug_value
      from public.subjects s
      where (
        subject_name_value is not null
        and lower(s.name) =
            lower(subject_name_value)
      )
      or (
        subject_slug_value is not null
        and lower(s.slug) =
            lower(subject_slug_value)
      )
      limit 1;

    end if;


    if subject_id_value is null then

      raise exception
        '% kaydında geçerli branş bulunamadı.',
        index_number;

    end if;


    -- =====================================================
    -- OPTIONS
    -- =====================================================

    options_value :=
      coalesce(
        item -> 'options',
        '{}'::jsonb
      );


    if jsonb_typeof(options_value) <> 'object' then

      raise exception
        '% kaydında options object olmalıdır.',
        index_number;

    end if;


    foreach exam_item in array
      ARRAY[
        'A',
        'B',
        'C',
        'D',
        'E'
      ]
    loop

      if nullif(
        trim(
          coalesce(
            options_value ->> exam_item,
            ''
          )
        ),
        ''
      ) is null then

        raise exception
          '% kaydında % şıkkı boş.',
          index_number,
          exam_item;

      end if;

    end loop;


    -- =====================================================
    -- DOĞRU CEVAP
    -- =====================================================

    correct_answer_value :=
      upper(
        trim(
          coalesce(
            item ->> 'correct_answer',
            item ->> 'correct',
            ''
          )
        )
      );


    if correct_answer_value not in (
      'A',
      'B',
      'C',
      'D',
      'E'
    ) then

      raise exception
        '% kaydında doğru cevap A-E arasında olmalıdır.',
        index_number;

    end if;


    -- =====================================================
    -- DIFFICULTY
    -- =====================================================

    difficulty_value :=
      lower(
        trim(
          coalesce(
            item ->> 'difficulty',
            'medium'
          )
        )
      );


    if difficulty_value not in (
      'easy',
      'medium',
      'hard'
    ) then

      raise exception
        '% kaydında geçersiz difficulty: %',
        index_number,
        difficulty_value;

    end if;


    -- =====================================================
    -- OPSİYONEL ALANLAR
    -- =====================================================

    topic_value :=
      nullif(
        trim(
          coalesce(
            item ->> 'topic',
            item ->> 'subCategory',
            ''
          )
        ),
        ''
      );


    unit_name_value :=
      nullif(
        trim(
          coalesce(
            item ->> 'unit_name',
            ''
          )
        ),
        ''
      );


    explanation_value :=
      nullif(
        trim(
          coalesce(
            item ->> 'explanation',
            ''
          )
        ),
        ''
      );


    category_value :=
      nullif(
        trim(
          coalesce(
            item ->> 'category',
            subject_slug_value,
            subject_name_value,
            ''
          )
        ),
        ''
      );


    is_active_value :=
      coalesce(
        (
          item ->> 'is_active'
        )::boolean,
        true
      );


    -- =====================================================
    -- Preserve explicit style tags; without this ÖSYM questions become ordinary medium questions.
    if item ? 'tags' then
      if jsonb_typeof(item -> 'tags') <> 'array' then
        raise exception '% kaydında tags string array olmalıdır.', index_number;
      end if;
      if exists (
        select 1 from jsonb_array_elements(item -> 'tags') entry(value)
        where jsonb_typeof(entry.value) <> 'string'
           or btrim(entry.value #>> '{}') = ''
      ) then
        raise exception '% kaydında tags boş olmayan stringler içermelidir.', index_number;
      end if;
      select coalesce(array_agg(distinct lower(btrim(value)) order by lower(btrim(value))), array[]::text[])
        into tags_value
      from jsonb_array_elements_text(item -> 'tags') tag(value);
    else
      tags_value := array[]::text[];
    end if;
    if tags_value @> array['osym-tarzi']::text[] and difficulty_value <> 'medium' then
      raise exception '% kaydında ÖSYM tarzı sorunun difficulty değeri medium olmalıdır.', index_number;
    end if;

    -- SOURCE ID
    -- =====================================================

    if nullif(
      trim(
        coalesce(
          item ->> 'source_id',
          ''
        )
      ),
      ''
    ) is not null then

      begin

        source_id_value :=
          (
            item ->> 'source_id'
          )::integer;

      exception
        when invalid_text_representation then

          raise exception
            '% kaydında source_id tam sayı olmalıdır.',
            index_number;

      end;

    else

      source_id_value := null;

    end if;


    -- =====================================================
    -- EXAM TYPES
    -- =====================================================

    exam_types_value :=
      coalesce(
        item -> 'exam_types',
        item -> 'examTypes',
        '[]'::jsonb
      );


    if jsonb_typeof(
      exam_types_value
    ) <> 'array' then

      raise exception
        '% kaydında exam_types array olmalıdır.',
        index_number;

    end if;


    if jsonb_array_length(
      exam_types_value
    ) = 0 then

      raise exception
        '% kaydında en az bir sınav uygunluğu gerekli.',
        index_number;

    end if;


    -- =====================================================
    -- RACE CONDITION KORUMASI
    -- =====================================================

    perform pg_advisory_xact_lock(
      hashtextextended(
        normalized_text_value,
        0
      )
    );


    -- =====================================================
    -- DUPLICATE KONTROLÜ
    -- =====================================================

    if exists (
      select 1
      from public.questions q
      where q.normalized_text =
        normalized_text_value
    ) then

      raise exception
        '% kaydında duplicate soru bulundu.',
        index_number;

    end if;


    -- =====================================================
    -- QUESTION INSERT
    --
    -- normalized_text BURADA YOK.
    --
    -- Trigger otomatik dolduruyor.
    -- =====================================================

    insert into public.questions (
      subject,
      subject_id,
      topic,
      unit_name,
      text,
      options,
      correct_answer,
      explanation,
      difficulty,
      is_active,
      category,
      tags,
      source_id
    )
    values (
      subject_name_value,
      subject_id_value,
      topic_value,
      unit_name_value,
      question_text_value,
      options_value,
      correct_answer_value,
      explanation_value,
      difficulty_value,
      is_active_value,
      category_value,
      tags_value,
      source_id_value
    )
    returning id
    into v_question_id;


    -- =====================================================
    -- ELIGIBILITY
    -- =====================================================

    for exam_item in
      select value
      from jsonb_array_elements_text(
        exam_types_value
      )
    loop

      exam_item :=
        upper(
          trim(
            exam_item
          )
        );


      if exam_item not in (
        'DHBT',
        'MBSTS',
        'DKAB'
      ) then

        raise exception
          '% kaydında geçersiz sınav türü: %',
          index_number,
          exam_item;

      end if;


      insert into
        public.question_exam_eligibility (
          question_id,
          exam_type
        )
      values (
        v_question_id,
        exam_item
      );

    end loop;


    -- =====================================================
    -- EN AZ BİR ELIGIBILITY
    -- =====================================================

    if not exists (
      select 1
      from public.question_exam_eligibility qe
      where qe.question_id =
        v_question_id
    ) then

      raise exception
        '% kaydında en az bir sınav uygunluğu gerekli.',
        index_number;

    end if;


    inserted_count :=
      inserted_count + 1;

  end loop;


  -- =======================================================
  -- BAŞARILI SONUÇ
  -- =======================================================

  return jsonb_build_object(
    'success',
    true,
    'inserted',
    inserted_count,
    'total',
    jsonb_array_length(
      p_questions
    )
  );

end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_save_question(p_question_id uuid, p_payload jsonb, p_exam_types text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid;
  v_mode text;

  v_subject_id uuid;
  v_subject_name text;
  v_subject_slug text;

  v_text text;
  v_topic text;
  v_unit_name text;
  v_explanation text;
  v_options jsonb;
  v_correct_answer text;
  v_difficulty text;
  v_tags text[];
  v_is_active boolean;
  v_source_id integer;

  v_exam_types text[];
  v_exam_type text;
  v_key text;
  v_unknown_keys text;
  v_constraint_name text;
  v_question_id uuid;
BEGIN
  -- ============================================================
  -- 0. AUTHORIZATION
  -- ============================================================

  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum açmanız gerekiyor.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = v_user_id
      AND p.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Bu işlem için admin yetkisi gerekiyor.';
  END IF;

  -- ============================================================
  -- 1. PAYLOAD CONTRACT
  -- ============================================================

  IF p_payload IS NULL
     OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'p_payload JSON object olmalıdır.';
  END IF;

  -- Reject authority/derived fields and all other unexpected keys.
  SELECT string_agg(k.key, ', ' ORDER BY k.key)
  INTO v_unknown_keys
  FROM jsonb_object_keys(p_payload) AS k(key)
  WHERE k.key NOT IN (
    'subject_id',
    'topic',
    'unit_name',
    'text',
    'options',
    'correct_answer',
    'explanation',
    'difficulty',
    'tags',
    'is_active',
    'source_id'
  );

  IF v_unknown_keys IS NOT NULL THEN
    RAISE EXCEPTION 'Desteklenmeyen payload alanı/alanları: %', v_unknown_keys;
  END IF;

  IF NOT (p_payload ? 'subject_id')
     OR jsonb_typeof(p_payload -> 'subject_id') <> 'string'
     OR NULLIF(trim(p_payload ->> 'subject_id'), '') IS NULL THEN
    RAISE EXCEPTION 'subject_id zorunludur.';
  END IF;

  BEGIN
    v_subject_id := (p_payload ->> 'subject_id')::uuid;
  EXCEPTION
    WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'Geçersiz subject_id.';
  END;

  SELECT s.name, s.slug
  INTO v_subject_name, v_subject_slug
  FROM public.subjects s
  WHERE s.id = v_subject_id
    AND s.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Seçilen branş bulunamadı veya aktif değil.';
  END IF;

  IF NOT (p_payload ? 'text')
     OR jsonb_typeof(p_payload -> 'text') <> 'string' THEN
    RAISE EXCEPTION 'Soru metni zorunludur.';
  END IF;

  v_text := trim(p_payload ->> 'text');

  IF v_text = '' THEN
    RAISE EXCEPTION 'Soru metni boş olamaz.';
  END IF;

  -- Optional text fields accept string or JSON null only.
  FOREACH v_key IN ARRAY ARRAY['topic', 'unit_name', 'explanation']::text[]
  LOOP
    IF p_payload ? v_key
       AND p_payload -> v_key <> 'null'::jsonb
       AND jsonb_typeof(p_payload -> v_key) <> 'string' THEN
      RAISE EXCEPTION '% alanı text veya null olmalıdır.', v_key;
    END IF;
  END LOOP;

  v_topic := NULLIF(trim(COALESCE(p_payload ->> 'topic', '')), '');
  v_unit_name := NULLIF(trim(COALESCE(p_payload ->> 'unit_name', '')), '');
  v_explanation := NULLIF(trim(COALESCE(p_payload ->> 'explanation', '')), '');

  -- ============================================================
  -- 2. OPTIONS + CORRECT ANSWER
  -- ============================================================

  IF NOT (p_payload ? 'options')
     OR jsonb_typeof(p_payload -> 'options') <> 'object' THEN
    RAISE EXCEPTION 'Options alanı JSON object olmalıdır.';
  END IF;

  v_options := p_payload -> 'options';

  IF (
    SELECT count(*)
    FROM jsonb_object_keys(v_options)
  ) <> 5
  OR NOT (v_options ?& ARRAY['A', 'B', 'C', 'D', 'E']) THEN
    RAISE EXCEPTION 'Options tam olarak A, B, C, D ve E anahtarlarını içermelidir.';
  END IF;

  FOREACH v_key IN ARRAY ARRAY['A', 'B', 'C', 'D', 'E']::text[]
  LOOP
    IF jsonb_typeof(v_options -> v_key) <> 'string'
       OR NULLIF(trim(v_options ->> v_key), '') IS NULL THEN
      RAISE EXCEPTION '% şıkkı boş olamaz ve text olmalıdır.', v_key;
    END IF;
  END LOOP;

  -- Store trimmed option text in the canonical object shape.
  v_options := jsonb_build_object(
    'A', trim(v_options ->> 'A'),
    'B', trim(v_options ->> 'B'),
    'C', trim(v_options ->> 'C'),
    'D', trim(v_options ->> 'D'),
    'E', trim(v_options ->> 'E')
  );

  IF NOT (p_payload ? 'correct_answer')
     OR jsonb_typeof(p_payload -> 'correct_answer') <> 'string' THEN
    RAISE EXCEPTION 'Doğru cevap zorunludur.';
  END IF;

  v_correct_answer := upper(trim(p_payload ->> 'correct_answer'));

  IF v_correct_answer NOT IN ('A', 'B', 'C', 'D', 'E') THEN
    RAISE EXCEPTION 'Doğru cevap A-E arasında olmalıdır.';
  END IF;

  -- ============================================================
  -- 3. DIFFICULTY / ACTIVE / SOURCE
  -- ============================================================

  IF NOT (p_payload ? 'difficulty')
     OR jsonb_typeof(p_payload -> 'difficulty') <> 'string' THEN
    RAISE EXCEPTION 'difficulty zorunludur.';
  END IF;

  v_difficulty := lower(trim(p_payload ->> 'difficulty'));

  IF v_difficulty NOT IN ('easy', 'medium', 'hard') THEN
    RAISE EXCEPTION 'Geçersiz zorluk seviyesi.';
  END IF;

  IF p_payload ? 'tags' THEN
    IF jsonb_typeof(p_payload -> 'tags') <> 'array' THEN
      RAISE EXCEPTION 'tags string array olmalıdır.';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_payload -> 'tags') entry(value)
      WHERE jsonb_typeof(entry.value) <> 'string'
         OR btrim(entry.value #>> '{}') = ''
    ) THEN
      RAISE EXCEPTION 'tags boş olmayan stringler içermelidir.';
    END IF;
    SELECT coalesce(array_agg(DISTINCT lower(btrim(value)) ORDER BY lower(btrim(value))), ARRAY[]::text[])
      INTO v_tags
    FROM jsonb_array_elements_text(p_payload -> 'tags') tag(value);
  ELSIF p_question_id IS NOT NULL THEN
    SELECT q.tags INTO v_tags FROM public.questions q WHERE q.id = p_question_id;
  ELSE
    v_tags := ARRAY[]::text[];
  END IF;
  IF coalesce(v_tags, ARRAY[]::text[]) @> ARRAY['osym-tarzi']::text[]
     AND v_difficulty <> 'medium' THEN
    RAISE EXCEPTION 'ÖSYM tarzı soru için difficulty medium olmalıdır.';
  END IF;

  IF NOT (p_payload ? 'is_active')
     OR jsonb_typeof(p_payload -> 'is_active') <> 'boolean' THEN
    RAISE EXCEPTION 'is_active boolean olmalıdır.';
  END IF;

  v_is_active := (p_payload ->> 'is_active')::boolean;

  IF p_payload ? 'source_id'
     AND p_payload -> 'source_id' <> 'null'::jsonb THEN

    IF jsonb_typeof(p_payload -> 'source_id') <> 'number'
       OR (p_payload ->> 'source_id') !~ '^-?[0-9]+$' THEN
      RAISE EXCEPTION 'source_id tam sayı veya null olmalıdır.';
    END IF;

    BEGIN
      v_source_id := (p_payload ->> 'source_id')::integer;
    EXCEPTION
      WHEN numeric_value_out_of_range THEN
        RAISE EXCEPTION 'source_id integer aralığı dışında.';
    END;
  ELSE
    v_source_id := NULL;
  END IF;

  -- ============================================================
  -- 4. EXAM ELIGIBILITY
  -- ============================================================

  IF p_exam_types IS NULL
     OR cardinality(p_exam_types) = 0 THEN
    RAISE EXCEPTION 'En az bir sınav uygunluğu seçilmelidir.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(p_exam_types) AS e(exam_type)
    WHERE e.exam_type IS NULL
       OR NULLIF(trim(e.exam_type), '') IS NULL
       OR upper(trim(e.exam_type)) NOT IN ('DKAB', 'DHBT', 'MBSTS')
  ) THEN
    RAISE EXCEPTION 'Geçersiz sınav uygunluğu bulundu.';
  END IF;

  SELECT array_agg(DISTINCT upper(trim(e.exam_type)) ORDER BY upper(trim(e.exam_type)))
  INTO v_exam_types
  FROM unnest(p_exam_types) AS e(exam_type);

  -- ============================================================
  -- 5. CREATE / EDIT ROW LOCK
  -- ============================================================

  IF p_question_id IS NULL THEN
    v_mode := 'create';
  ELSE
    v_mode := 'edit';

    PERFORM 1
    FROM public.questions q
    WHERE q.id = p_question_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Düzenlenecek soru bulunamadı.';
    END IF;
  END IF;

  -- ============================================================
  -- 6. QUESTION WRITE
  --
  -- normalized_text is intentionally NOT written here.
  -- trg_questions_set_normalized_text remains the authority.
  -- ============================================================

  BEGIN
    IF v_mode = 'create' THEN
      INSERT INTO public.questions (
        subject,
        subject_id,
        topic,
        unit_name,
        text,
        options,
        correct_answer,
        explanation,
        difficulty,
        is_active,
        category,
        tags,
        source_id
      )
      VALUES (
        v_subject_name,
        v_subject_id,
        v_topic,
        v_unit_name,
        v_text,
        v_options,
        v_correct_answer,
        v_explanation,
        v_difficulty,
        v_is_active,
        COALESCE(NULLIF(trim(v_subject_slug), ''), v_subject_name),
        v_tags,
        v_source_id
      )
      RETURNING id INTO v_question_id;

    ELSE
      UPDATE public.questions q
      SET
        subject = v_subject_name,
        subject_id = v_subject_id,
        topic = v_topic,
        unit_name = v_unit_name,
        text = v_text,
        options = v_options,
        correct_answer = v_correct_answer,
        explanation = v_explanation,
        difficulty = v_difficulty,
        tags = CASE WHEN p_payload ? 'tags' THEN v_tags ELSE q.tags END,
        is_active = v_is_active,
        source_id = v_source_id
      WHERE q.id = p_question_id
      RETURNING q.id INTO v_question_id;

      -- category and created_at are preserved; tags change only when explicitly supplied.
    END IF;

  EXCEPTION
    WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS v_constraint_name = CONSTRAINT_NAME;

      IF v_constraint_name = 'questions_normalized_text_unique_idx' THEN
        RAISE EXCEPTION USING
          ERRCODE = '23505',
          MESSAGE = 'Bu soru metni soru havuzunda zaten bulunuyor.';
      ELSIF v_constraint_name = 'questions_source_id_unique' THEN
        RAISE EXCEPTION USING
          ERRCODE = '23505',
          MESSAGE = 'Bu Source ID başka bir soruda kullanılıyor.';
      ELSE
        RAISE;
      END IF;
  END;

  -- ============================================================
  -- 7. ELIGIBILITY SET SYNCHRONIZATION
  -- ============================================================

  FOREACH v_exam_type IN ARRAY v_exam_types
  LOOP
    INSERT INTO public.question_exam_eligibility (
      question_id,
      exam_type
    )
    VALUES (
      v_question_id,
      v_exam_type
    )
    ON CONFLICT (question_id, exam_type) DO NOTHING;
  END LOOP;

  DELETE FROM public.question_exam_eligibility qee
  WHERE qee.question_id = v_question_id
    AND NOT (qee.exam_type = ANY(v_exam_types));

  IF NOT EXISTS (
    SELECT 1
    FROM public.question_exam_eligibility qee
    WHERE qee.question_id = v_question_id
  ) THEN
    RAISE EXCEPTION 'Soru için en az bir sınav uygunluğu zorunludur.';
  END IF;

  -- ============================================================
  -- 8. RESPONSE
  -- ============================================================

  RETURN jsonb_build_object(
    'success', true,
    'mode', v_mode,
    'question_id', v_question_id,
    'exam_types', v_exam_types
  );
END;
$function$
;

ALTER TABLE public.questions ADD CONSTRAINT questions_osym_medium_check CHECK (NOT (coalesce(tags, ARRAY[]::text[]) @> ARRAY['osym-tarzi']::text[]) OR difficulty = 'medium');
