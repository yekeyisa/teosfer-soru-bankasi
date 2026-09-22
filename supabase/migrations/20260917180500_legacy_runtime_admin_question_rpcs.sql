-- TEOSFER legacy runtime completeness: admin question RPCs.
-- Missing-only installation.

DO $install$
BEGIN
  IF to_regprocedure('public.admin_save_question(uuid,jsonb,text[])') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.admin_save_question(p_question_id uuid,p_payload jsonb,p_exam_types text[])
      RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE
        v_user_id uuid:=auth.uid(); v_mode text; v_subject_id uuid; v_subject_name text; v_subject_slug text;
        v_text text; v_topic text; v_unit_name text; v_explanation text; v_options jsonb; v_correct_answer text;
        v_difficulty text; v_is_active boolean; v_source_id integer; v_exam_types text[]; v_exam_type text;
        v_key text; v_unknown_keys text; v_constraint_name text; v_question_id uuid;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum açmanız gerekiyor.'; END IF;
        IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=v_user_id AND p.role='admin') THEN
          RAISE EXCEPTION 'Bu işlem için admin yetkisi gerekiyor.';
        END IF;
        IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' THEN RAISE EXCEPTION 'p_payload JSON object olmalıdır.'; END IF;
        SELECT string_agg(k.key,', ' ORDER BY k.key) INTO v_unknown_keys FROM jsonb_object_keys(p_payload) k(key)
        WHERE k.key NOT IN('subject_id','topic','unit_name','text','options','correct_answer','explanation','difficulty','is_active','source_id');
        IF v_unknown_keys IS NOT NULL THEN RAISE EXCEPTION 'Desteklenmeyen payload alanı/alanları: %',v_unknown_keys; END IF;
        IF NOT(p_payload?'subject_id') OR jsonb_typeof(p_payload->'subject_id')<>'string' OR NULLIF(trim(p_payload->>'subject_id'),'') IS NULL THEN
          RAISE EXCEPTION 'subject_id zorunludur.';
        END IF;
        BEGIN v_subject_id:=(p_payload->>'subject_id')::uuid; EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'Geçersiz subject_id.'; END;
        SELECT s.name,s.slug INTO v_subject_name,v_subject_slug FROM public.subjects s WHERE s.id=v_subject_id AND s.is_active=true;
        IF NOT FOUND THEN RAISE EXCEPTION 'Seçilen branş bulunamadı veya aktif değil.'; END IF;
        IF NOT(p_payload?'text') OR jsonb_typeof(p_payload->'text')<>'string' THEN RAISE EXCEPTION 'Soru metni zorunludur.'; END IF;
        v_text:=trim(p_payload->>'text'); IF v_text='' THEN RAISE EXCEPTION 'Soru metni boş olamaz.'; END IF;
        FOREACH v_key IN ARRAY ARRAY['topic','unit_name','explanation']::text[] LOOP
          IF p_payload?v_key AND p_payload->v_key<>'null'::jsonb AND jsonb_typeof(p_payload->v_key)<>'string' THEN
            RAISE EXCEPTION '% alanı text veya null olmalıdır.',v_key;
          END IF;
        END LOOP;
        v_topic:=NULLIF(trim(COALESCE(p_payload->>'topic','')),'');
        v_unit_name:=NULLIF(trim(COALESCE(p_payload->>'unit_name','')),'');
        v_explanation:=NULLIF(trim(COALESCE(p_payload->>'explanation','')),'');
        IF NOT(p_payload?'options') OR jsonb_typeof(p_payload->'options')<>'object' THEN RAISE EXCEPTION 'Options alanı JSON object olmalıdır.'; END IF;
        v_options:=p_payload->'options';
        IF (SELECT count(*) FROM jsonb_object_keys(v_options))<>5 OR NOT(v_options?&ARRAY['A','B','C','D','E']) THEN
          RAISE EXCEPTION 'Options tam olarak A, B, C, D ve E anahtarlarını içermelidir.';
        END IF;
        FOREACH v_key IN ARRAY ARRAY['A','B','C','D','E']::text[] LOOP
          IF jsonb_typeof(v_options->v_key)<>'string' OR NULLIF(trim(v_options->>v_key),'') IS NULL THEN
            RAISE EXCEPTION '% şıkkı boş olamaz ve text olmalıdır.',v_key;
          END IF;
        END LOOP;
        v_options:=jsonb_build_object('A',trim(v_options->>'A'),'B',trim(v_options->>'B'),'C',trim(v_options->>'C'),'D',trim(v_options->>'D'),'E',trim(v_options->>'E'));
        IF NOT(p_payload?'correct_answer') OR jsonb_typeof(p_payload->'correct_answer')<>'string' THEN RAISE EXCEPTION 'Doğru cevap zorunludur.'; END IF;
        v_correct_answer:=upper(trim(p_payload->>'correct_answer'));
        IF v_correct_answer NOT IN('A','B','C','D','E') THEN RAISE EXCEPTION 'Doğru cevap A-E arasında olmalıdır.'; END IF;
        IF NOT(p_payload?'difficulty') OR jsonb_typeof(p_payload->'difficulty')<>'string' THEN RAISE EXCEPTION 'difficulty zorunludur.'; END IF;
        v_difficulty:=lower(trim(p_payload->>'difficulty'));
        IF v_difficulty NOT IN('easy','medium','hard') THEN RAISE EXCEPTION 'Geçersiz zorluk seviyesi.'; END IF;
        IF NOT(p_payload?'is_active') OR jsonb_typeof(p_payload->'is_active')<>'boolean' THEN RAISE EXCEPTION 'is_active boolean olmalıdır.'; END IF;
        v_is_active:=(p_payload->>'is_active')::boolean;
        IF p_payload?'source_id' AND p_payload->'source_id'<>'null'::jsonb THEN
          IF jsonb_typeof(p_payload->'source_id')<>'number' OR (p_payload->>'source_id')!~'^-?[0-9]+$' THEN RAISE EXCEPTION 'source_id tam sayı veya null olmalıdır.'; END IF;
          BEGIN v_source_id:=(p_payload->>'source_id')::integer; EXCEPTION WHEN numeric_value_out_of_range THEN RAISE EXCEPTION 'source_id integer aralığı dışında.'; END;
        ELSE v_source_id:=NULL; END IF;
        IF p_exam_types IS NULL OR cardinality(p_exam_types)=0 THEN RAISE EXCEPTION 'En az bir sınav uygunluğu seçilmelidir.'; END IF;
        IF EXISTS(SELECT 1 FROM unnest(p_exam_types)e(exam_type) WHERE e.exam_type IS NULL OR NULLIF(trim(e.exam_type),'') IS NULL OR upper(trim(e.exam_type)) NOT IN('DKAB','DHBT','MBSTS')) THEN
          RAISE EXCEPTION 'Geçersiz sınav uygunluğu bulundu.';
        END IF;
        SELECT array_agg(DISTINCT upper(trim(e.exam_type)) ORDER BY upper(trim(e.exam_type))) INTO v_exam_types FROM unnest(p_exam_types)e(exam_type);
        IF p_question_id IS NULL THEN v_mode:='create'; ELSE
          v_mode:='edit'; PERFORM 1 FROM public.questions q WHERE q.id=p_question_id FOR UPDATE;
          IF NOT FOUND THEN RAISE EXCEPTION 'Düzenlenecek soru bulunamadı.'; END IF;
        END IF;
        BEGIN
          IF v_mode='create' THEN
            INSERT INTO public.questions(subject,subject_id,topic,unit_name,text,options,correct_answer,explanation,difficulty,is_active,category,source_id)
            VALUES(v_subject_name,v_subject_id,v_topic,v_unit_name,v_text,v_options,v_correct_answer,v_explanation,v_difficulty,v_is_active,
              COALESCE(NULLIF(trim(v_subject_slug),''),v_subject_name),v_source_id) RETURNING id INTO v_question_id;
          ELSE
            UPDATE public.questions q SET subject=v_subject_name,subject_id=v_subject_id,topic=v_topic,unit_name=v_unit_name,text=v_text,
              options=v_options,correct_answer=v_correct_answer,explanation=v_explanation,difficulty=v_difficulty,is_active=v_is_active,source_id=v_source_id
            WHERE q.id=p_question_id RETURNING q.id INTO v_question_id;
          END IF;
        EXCEPTION WHEN unique_violation THEN
          GET STACKED DIAGNOSTICS v_constraint_name=CONSTRAINT_NAME;
          IF v_constraint_name='questions_normalized_text_unique_idx' THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Bu soru metni soru havuzunda zaten bulunuyor.';
          ELSIF v_constraint_name='questions_source_id_unique' THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Bu Source ID başka bir soruda kullanılıyor.';
          ELSE RAISE; END IF;
        END;
        FOREACH v_exam_type IN ARRAY v_exam_types LOOP
          INSERT INTO public.question_exam_eligibility(question_id,exam_type) VALUES(v_question_id,v_exam_type)
          ON CONFLICT(question_id,exam_type) DO NOTHING;
        END LOOP;
        DELETE FROM public.question_exam_eligibility qee WHERE qee.question_id=v_question_id AND NOT(qee.exam_type=ANY(v_exam_types));
        IF NOT EXISTS(SELECT 1 FROM public.question_exam_eligibility qee WHERE qee.question_id=v_question_id) THEN
          RAISE EXCEPTION 'Soru için en az bir sınav uygunluğu zorunludur.';
        END IF;
        RETURN jsonb_build_object('success',true,'mode',v_mode,'question_id',v_question_id,'exam_types',v_exam_types);
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.admin_save_question(uuid,jsonb,text[]) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.admin_save_question(uuid,jsonb,text[]) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.admin_bulk_import_questions(jsonb)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.admin_bulk_import_questions(p_questions jsonb)
      RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE
        current_user_id uuid:=auth.uid(); item jsonb; v_question_id uuid; subject_id_value uuid; subject_name_value text; subject_slug_value text;
        question_text_value text; options_value jsonb; correct_answer_value text; explanation_value text; difficulty_value text;
        category_value text; topic_value text; unit_name_value text; source_id_value integer; is_active_value boolean;
        exam_item text; inserted_count integer:=0; index_number integer:=0; normalized_text_value text; exam_types_value jsonb;
      BEGIN
        IF current_user_id IS NULL THEN RAISE EXCEPTION 'Yetkisiz erişim.'; END IF;
        IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=current_user_id AND role='admin') THEN
          RAISE EXCEPTION 'Bu işlem yalnızca admin kullanıcılar tarafından yapılabilir.';
        END IF;
        IF jsonb_typeof(p_questions)<>'array' THEN RAISE EXCEPTION 'p_questions JSON array olmalıdır.'; END IF;
        IF jsonb_array_length(p_questions)=0 THEN RAISE EXCEPTION 'Aktarılacak soru bulunamadı.'; END IF;
        FOR item IN SELECT value FROM jsonb_array_elements(p_questions) LOOP
          index_number:=index_number+1;
          question_text_value:=trim(coalesce(item->>'text',item->>'question',''));
          IF question_text_value='' THEN RAISE EXCEPTION '% kaydında soru metni boş.',index_number; END IF;
          normalized_text_value:=public.normalize_question_text(question_text_value);
          IF normalized_text_value='' THEN RAISE EXCEPTION '% kaydında normalize edilmiş soru metni boş.',index_number; END IF;
          subject_id_value:=NULL; subject_name_value:=NULL; subject_slug_value:=NULL;
          IF NULLIF(trim(coalesce(item->>'subject_id','')),'') IS NOT NULL THEN
            BEGIN subject_id_value:=(item->>'subject_id')::uuid;
            EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION '% kaydında geçersiz subject_id.',index_number; END;
            SELECT s.id,s.name,s.slug INTO subject_id_value,subject_name_value,subject_slug_value FROM public.subjects s WHERE s.id=subject_id_value;
          ELSE
            subject_name_value:=NULLIF(trim(coalesce(item->>'subject','')),'');
            subject_slug_value:=NULLIF(trim(coalesce(item->>'subject_slug','')),'');
            SELECT s.id,s.name,s.slug INTO subject_id_value,subject_name_value,subject_slug_value FROM public.subjects s
            WHERE (subject_name_value IS NOT NULL AND lower(s.name)=lower(subject_name_value))
               OR (subject_slug_value IS NOT NULL AND lower(s.slug)=lower(subject_slug_value)) LIMIT 1;
          END IF;
          IF subject_id_value IS NULL THEN RAISE EXCEPTION '% kaydında geçerli branş bulunamadı.',index_number; END IF;
          options_value:=coalesce(item->'options','{}'::jsonb);
          IF jsonb_typeof(options_value)<>'object' THEN RAISE EXCEPTION '% kaydında options object olmalıdır.',index_number; END IF;
          FOREACH exam_item IN ARRAY ARRAY['A','B','C','D','E'] LOOP
            IF NULLIF(trim(coalesce(options_value->>exam_item,'')),'') IS NULL THEN RAISE EXCEPTION '% kaydında % şıkkı boş.',index_number,exam_item; END IF;
          END LOOP;
          correct_answer_value:=upper(trim(coalesce(item->>'correct_answer',item->>'correct','')));
          IF correct_answer_value NOT IN('A','B','C','D','E') THEN RAISE EXCEPTION '% kaydında doğru cevap A-E arasında olmalıdır.',index_number; END IF;
          difficulty_value:=lower(trim(coalesce(item->>'difficulty','medium')));
          IF difficulty_value NOT IN('easy','medium','hard') THEN RAISE EXCEPTION '% kaydında geçersiz difficulty: %',index_number,difficulty_value; END IF;
          topic_value:=NULLIF(trim(coalesce(item->>'topic',item->>'subCategory','')),'');
          unit_name_value:=NULLIF(trim(coalesce(item->>'unit_name','')),'');
          explanation_value:=NULLIF(trim(coalesce(item->>'explanation','')),'');
          category_value:=NULLIF(trim(coalesce(item->>'category',subject_slug_value,subject_name_value,'')),'');
          is_active_value:=coalesce((item->>'is_active')::boolean,true);
          IF NULLIF(trim(coalesce(item->>'source_id','')),'') IS NOT NULL THEN
            BEGIN source_id_value:=(item->>'source_id')::integer;
            EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION '% kaydında source_id tam sayı olmalıdır.',index_number; END;
          ELSE source_id_value:=NULL; END IF;
          exam_types_value:=coalesce(item->'exam_types',item->'examTypes','[]'::jsonb);
          IF jsonb_typeof(exam_types_value)<>'array' THEN RAISE EXCEPTION '% kaydında exam_types array olmalıdır.',index_number; END IF;
          IF jsonb_array_length(exam_types_value)=0 THEN RAISE EXCEPTION '% kaydında en az bir sınav uygunluğu gerekli.',index_number; END IF;
          PERFORM pg_advisory_xact_lock(hashtextextended(normalized_text_value,0));
          IF EXISTS(SELECT 1 FROM public.questions q WHERE q.normalized_text=normalized_text_value) THEN
            RAISE EXCEPTION '% kaydında duplicate soru bulundu.',index_number;
          END IF;
          INSERT INTO public.questions(subject,subject_id,topic,unit_name,text,options,correct_answer,explanation,difficulty,is_active,category,source_id)
          VALUES(subject_name_value,subject_id_value,topic_value,unit_name_value,question_text_value,options_value,correct_answer_value,explanation_value,difficulty_value,is_active_value,category_value,source_id_value)
          RETURNING id INTO v_question_id;
          FOR exam_item IN SELECT value FROM jsonb_array_elements_text(exam_types_value) LOOP
            exam_item:=upper(trim(exam_item));
            IF exam_item NOT IN('DHBT','MBSTS','DKAB') THEN RAISE EXCEPTION '% kaydında geçersiz sınav türü: %',index_number,exam_item; END IF;
            INSERT INTO public.question_exam_eligibility(question_id,exam_type) VALUES(v_question_id,exam_item);
          END LOOP;
          IF NOT EXISTS(SELECT 1 FROM public.question_exam_eligibility qe WHERE qe.question_id=v_question_id) THEN
            RAISE EXCEPTION '% kaydında en az bir sınav uygunluğu gerekli.',index_number;
          END IF;
          inserted_count:=inserted_count+1;
        END LOOP;
        RETURN jsonb_build_object('success',true,'inserted',inserted_count,'total',jsonb_array_length(p_questions));
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.admin_bulk_import_questions(jsonb) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.admin_bulk_import_questions(jsonb) TO authenticated, service_role';
  END IF;
END $install$;
