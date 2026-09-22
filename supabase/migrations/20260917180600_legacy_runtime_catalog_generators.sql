-- TEOSFER legacy runtime completeness: catalog generation RPCs.
-- Missing-only installation. These preserve the production-side authorization and selection rules.

DO $install$
BEGIN
  IF to_regprocedure('public.generate_branch_tests(uuid,text,integer,integer,text,boolean,integer,uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.generate_branch_tests(
        p_subject_id uuid,p_exam_type text,p_test_count integer DEFAULT 10,p_question_count integer DEFAULT 25,
        p_title text DEFAULT NULL,p_is_free boolean DEFAULT false,p_credit_cost integer DEFAULT 5,p_category_id uuid DEFAULT NULL
      ) RETURNS TABLE(exam_test_id uuid,test_no integer,title text,question_count integer)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE
        i integer; v_test_no integer; v_test_id uuid; v_title text; v_exam_type text; v_available_questions integer;
        v_inserted_count integer; v_category record; v_mix record; v_mix_available integer; v_mix_selected integer;
        v_order_no integer; v_question_count CONSTANT integer:=25;
      BEGIN
        IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum açmanız gerekiyor.'; END IF;
        IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin') THEN RAISE EXCEPTION 'Bu işlemi yalnızca admin yapabilir.'; END IF;
        v_exam_type:=lower(trim(p_exam_type));
        IF v_exam_type NOT IN('dhbt','mbsts','dkab') THEN RAISE EXCEPTION 'Geçersiz sınav türü: %',p_exam_type; END IF;
        IF p_subject_id IS NULL THEN RAISE EXCEPTION 'Branş seçilmelidir.'; END IF;
        IF p_category_id IS NULL THEN RAISE EXCEPTION 'Branş Testi veya Branş Denemesi kategorisi seçilmelidir.'; END IF;
        IF p_test_count IS NULL OR p_test_count<1 OR p_test_count>100 THEN RAISE EXCEPTION 'Test/deneme sayısı 1 ile 100 arasında olmalıdır.'; END IF;
        IF p_credit_cost IS NULL OR p_credit_cost<0 THEN RAISE EXCEPTION 'Kredi maliyeti negatif olamaz.'; END IF;
        PERFORM p_question_count;
        IF NOT EXISTS(SELECT 1 FROM public.subjects s WHERE s.id=p_subject_id AND s.is_active=true) THEN RAISE EXCEPTION 'Seçilen aktif branş bulunamadı.'; END IF;
        SELECT tc.id,tc.name,tc.slug,tc.scope,tc.exam_type,tc.is_active,tc.selection_mode,tc.difficulty,tc.required_tags,
               tc.easy_percentage,tc.medium_percentage,tc.hard_percentage
        INTO v_category FROM public.test_categories tc WHERE tc.id=p_category_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Seçilen kategori bulunamadı.'; END IF;
        IF v_category.is_active IS NOT TRUE THEN RAISE EXCEPTION 'Seçilen kategori aktif değil.'; END IF;
        IF v_category.scope NOT IN('branch_exam','branch_test') THEN RAISE EXCEPTION 'Seçilen kategori branş denemesi veya branş testi kategorisi değildir.'; END IF;
        IF v_category.exam_type IS NOT NULL AND lower(trim(v_category.exam_type))<>v_exam_type THEN RAISE EXCEPTION 'Seçilen kategori % sınavı için kullanılamaz.',upper(v_exam_type); END IF;
        IF v_category.selection_mode='difficulty' THEN
          IF v_category.difficulty IS NULL OR lower(trim(v_category.difficulty)) NOT IN('easy','medium','hard') THEN RAISE EXCEPTION 'Kategori zorluk kuralı geçersiz.'; END IF;
        ELSIF v_category.selection_mode='tags' THEN
          IF v_category.required_tags IS NULL OR cardinality(v_category.required_tags)=0 THEN RAISE EXCEPTION 'Kategori için gerekli etiket tanımlanmamış.'; END IF;
        ELSIF v_category.selection_mode='difficulty_and_tags' THEN
          IF v_category.difficulty IS NULL OR lower(trim(v_category.difficulty)) NOT IN('easy','medium','hard') THEN RAISE EXCEPTION 'Kategori zorluk kuralı geçersiz.'; END IF;
          IF v_category.required_tags IS NULL OR cardinality(v_category.required_tags)=0 THEN RAISE EXCEPTION 'Kategori için gerekli etiket tanımlanmamış.'; END IF;
        ELSIF v_category.selection_mode='mixed' THEN
          IF v_category.easy_percentage IS NULL OR v_category.medium_percentage IS NULL OR v_category.hard_percentage IS NULL THEN RAISE EXCEPTION 'Karma kategori yüzdeleri eksik.'; END IF;
          IF v_category.easy_percentage<0 OR v_category.medium_percentage<0 OR v_category.hard_percentage<0 THEN RAISE EXCEPTION 'Karma kategori yüzdeleri negatif olamaz.'; END IF;
          IF v_category.easy_percentage+v_category.medium_percentage+v_category.hard_percentage<>100 THEN RAISE EXCEPTION 'Karma kategori zorluk yüzdeleri toplamı 100 olmalıdır.'; END IF;
        ELSE RAISE EXCEPTION 'Desteklenmeyen kategori seçim modu: %',v_category.selection_mode; END IF;
        PERFORM pg_advisory_xact_lock(hashtextextended(v_exam_type||':'||p_subject_id::text||':'||p_category_id::text,0));

        IF v_category.selection_mode<>'mixed' THEN
          SELECT count(*)::integer INTO v_available_questions FROM public.questions q
          WHERE q.is_active=true AND q.subject_id=p_subject_id
            AND EXISTS(SELECT 1 FROM public.question_exam_eligibility qee WHERE qee.question_id=q.id AND lower(trim(qee.exam_type))=v_exam_type)
            AND ((v_category.selection_mode='difficulty' AND lower(trim(q.difficulty))=lower(trim(v_category.difficulty)))
              OR (v_category.selection_mode='tags' AND coalesce(q.tags,ARRAY[]::text[])@>v_category.required_tags)
              OR (v_category.selection_mode='difficulty_and_tags' AND lower(trim(q.difficulty))=lower(trim(v_category.difficulty)) AND coalesce(q.tags,ARRAY[]::text[])@>v_category.required_tags));
          IF v_available_questions<v_question_count THEN RAISE EXCEPTION '% branşı için % sınavında seçilen kategoriye uygun yalnızca % aktif soru var. Branş Testi/Branş Denemesi için gerekli sayı: %.',p_subject_id,upper(v_exam_type),v_available_questions,v_question_count; END IF;
        ELSE
          FOR v_mix IN
            WITH raw(difficulty,sort_order,percentage) AS (VALUES ('easy'::text,1,v_category.easy_percentage),('medium',2,v_category.medium_percentage),('hard',3,v_category.hard_percentage)),
            calc AS (SELECT difficulty,sort_order,floor(v_question_count::numeric*percentage/100.0)::integer base_count,(v_question_count::numeric*percentage/100.0)-floor(v_question_count::numeric*percentage/100.0) remainder FROM raw),
            ranked AS (SELECT *,row_number() OVER(ORDER BY remainder DESC,sort_order)::integer rr FROM calc),
            rem AS (SELECT v_question_count-coalesce(sum(base_count),0)::integer cnt FROM calc)
            SELECT difficulty,base_count+CASE WHEN rr<=cnt THEN 1 ELSE 0 END requested_count FROM ranked CROSS JOIN rem ORDER BY sort_order
          LOOP
            IF v_mix.requested_count<=0 THEN CONTINUE; END IF;
            SELECT count(*)::integer INTO v_mix_available FROM public.questions q
            WHERE q.is_active=true AND q.subject_id=p_subject_id AND lower(trim(q.difficulty))=v_mix.difficulty
              AND EXISTS(SELECT 1 FROM public.question_exam_eligibility qee WHERE qee.question_id=q.id AND lower(trim(qee.exam_type))=v_exam_type);
            IF v_mix_available<v_mix.requested_count THEN RAISE EXCEPTION 'Karma test/deneme oluşturulamaz. "%" seviyesinde % soru gerekli, uygun aktif soru sayısı %.',v_mix.difficulty,v_mix.requested_count,v_mix_available; END IF;
          END LOOP;
        END IF;

        SELECT coalesce(max(et.test_no),0) INTO v_test_no FROM public.exam_tests et
        WHERE et.test_type='branch' AND lower(trim(et.exam_type))=v_exam_type AND et.subject_id=p_subject_id AND et.category_id=p_category_id;
        FOR i IN 1..p_test_count LOOP
          v_test_no:=v_test_no+1;
          v_title:=coalesce(NULLIF(trim(p_title),''),(SELECT s.name FROM public.subjects s WHERE s.id=p_subject_id))
            ||CASE WHEN v_category.scope='branch_exam' THEN ' - Deneme ' ELSE ' - Test ' END||v_test_no;
          INSERT INTO public.exam_tests(blueprint_id,test_no,title,is_active,is_free,credit_cost,test_type,exam_type,subject_id,category_id)
          VALUES(NULL,v_test_no,v_title,true,p_is_free,CASE WHEN p_is_free THEN 0 ELSE p_credit_cost END,'branch',v_exam_type,p_subject_id,p_category_id)
          RETURNING id INTO v_test_id;
          IF v_category.selection_mode<>'mixed' THEN
            INSERT INTO public.exam_test_questions(exam_test_id,question_id,order_no)
            SELECT v_test_id,selected.id,row_number() OVER(ORDER BY random())::integer
            FROM (
              SELECT q.id FROM public.questions q
              WHERE q.is_active=true AND q.subject_id=p_subject_id
                AND EXISTS(SELECT 1 FROM public.question_exam_eligibility qee WHERE qee.question_id=q.id AND lower(trim(qee.exam_type))=v_exam_type)
                AND ((v_category.selection_mode='difficulty' AND lower(trim(q.difficulty))=lower(trim(v_category.difficulty)))
                  OR (v_category.selection_mode='tags' AND coalesce(q.tags,ARRAY[]::text[])@>v_category.required_tags)
                  OR (v_category.selection_mode='difficulty_and_tags' AND lower(trim(q.difficulty))=lower(trim(v_category.difficulty)) AND coalesce(q.tags,ARRAY[]::text[])@>v_category.required_tags))
              ORDER BY CASE WHEN EXISTS(
                SELECT 1 FROM public.exam_tests old_et JOIN public.exam_test_questions old_etq ON old_etq.exam_test_id=old_et.id
                WHERE old_et.id<>v_test_id AND old_et.test_type='branch' AND lower(trim(old_et.exam_type))=v_exam_type
                  AND old_et.subject_id=p_subject_id AND old_et.category_id=p_category_id AND old_etq.question_id=q.id
              ) THEN 1 ELSE 0 END,random() LIMIT v_question_count
            ) selected;
          ELSE
            v_order_no:=1;
            FOR v_mix IN
              WITH raw(difficulty,sort_order,percentage) AS (VALUES ('easy'::text,1,v_category.easy_percentage),('medium',2,v_category.medium_percentage),('hard',3,v_category.hard_percentage)),
              calc AS (SELECT difficulty,sort_order,floor(v_question_count::numeric*percentage/100.0)::integer base_count,(v_question_count::numeric*percentage/100.0)-floor(v_question_count::numeric*percentage/100.0) remainder FROM raw),
              ranked AS (SELECT *,row_number() OVER(ORDER BY remainder DESC,sort_order)::integer rr FROM calc),rem AS (SELECT v_question_count-coalesce(sum(base_count),0)::integer cnt FROM calc)
              SELECT difficulty,base_count+CASE WHEN rr<=cnt THEN 1 ELSE 0 END requested_count FROM ranked CROSS JOIN rem ORDER BY sort_order
            LOOP
              IF v_mix.requested_count<=0 THEN CONTINUE; END IF;
              INSERT INTO public.exam_test_questions(exam_test_id,question_id,order_no)
              SELECT v_test_id,selected.id,v_order_no+row_number() OVER(ORDER BY random())::integer-1
              FROM (
                SELECT q.id FROM public.questions q
                WHERE q.is_active=true AND q.subject_id=p_subject_id AND lower(trim(q.difficulty))=v_mix.difficulty
                  AND EXISTS(SELECT 1 FROM public.question_exam_eligibility qee WHERE qee.question_id=q.id AND lower(trim(qee.exam_type))=v_exam_type)
                ORDER BY CASE WHEN EXISTS(
                  SELECT 1 FROM public.exam_tests old_et JOIN public.exam_test_questions old_etq ON old_etq.exam_test_id=old_et.id
                  WHERE old_et.id<>v_test_id AND old_et.test_type='branch' AND lower(trim(old_et.exam_type))=v_exam_type
                    AND old_et.subject_id=p_subject_id AND old_et.category_id=p_category_id AND old_etq.question_id=q.id
                ) THEN 1 ELSE 0 END,random() LIMIT v_mix.requested_count
              ) selected;
              SELECT count(*)::integer INTO v_mix_selected FROM public.exam_test_questions etq
              WHERE etq.exam_test_id=v_test_id AND etq.order_no>=v_order_no AND etq.order_no<v_order_no+v_mix.requested_count;
              IF v_mix_selected<>v_mix.requested_count THEN RAISE EXCEPTION 'Karma test/deneme oluşturulamadı. "%" seviyesinde gerekli % soru yerine % soru eklendi. İşlem tamamen iptal edildi.',v_mix.difficulty,v_mix.requested_count,v_mix_selected; END IF;
              v_order_no:=v_order_no+v_mix.requested_count;
            END LOOP;
          END IF;
          SELECT count(*)::integer INTO v_inserted_count FROM public.exam_test_questions etq WHERE etq.exam_test_id=v_test_id;
          IF v_inserted_count<>v_question_count THEN RAISE EXCEPTION '% % oluşturulurken % soru yerine % soru eklendi. İşlem iptal edildi.',CASE WHEN v_category.scope='branch_exam' THEN 'Branş denemesi' ELSE 'Branş testi' END,v_test_no,v_question_count,v_inserted_count; END IF;
          exam_test_id:=v_test_id; test_no:=v_test_no; title:=v_title; question_count:=v_inserted_count; RETURN NEXT;
        END LOOP;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.generate_branch_tests(uuid,text,integer,integer,text,boolean,integer,uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.generate_branch_tests(uuid,text,integer,integer,text,boolean,integer,uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.generate_exam_tests(uuid,integer,boolean,integer,uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.generate_exam_tests(p_blueprint_id uuid,p_test_count integer DEFAULT 1,p_is_free boolean DEFAULT false,p_credit_cost integer DEFAULT 20,p_category_id uuid DEFAULT NULL)
      RETURNS TABLE(exam_test_id uuid,test_no integer,title text,question_count integer)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE
        v_user_id uuid:=auth.uid(); v_blueprint record; v_category record; v_section record; v_topic record;
        v_test_id uuid; v_test_no integer; v_existing_test_count integer; v_requested integer; v_selected integer; v_order_no integer;
        v_section_topic_total integer; v_section_remaining integer; v_exam_type text;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum açmanız gerekiyor.'; END IF;
        IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=v_user_id AND p.role='admin') THEN RAISE EXCEPTION 'Bu işlem için admin yetkisi gerekiyor.'; END IF;
        IF p_test_count IS NULL OR p_test_count<1 OR p_test_count>100 THEN RAISE EXCEPTION 'Deneme sayısı 1 ile 100 arasında olmalıdır.'; END IF;
        IF p_credit_cost IS NULL OR p_credit_cost<0 THEN RAISE EXCEPTION 'Kredi maliyeti negatif olamaz.'; END IF;
        IF p_category_id IS NULL THEN RAISE EXCEPTION 'Genel Deneme kategorisi seçilmelidir.'; END IF;
        SELECT eb.id,eb.exam_type,eb.year,eb.name,eb.total_questions,eb.is_active INTO v_blueprint FROM public.exam_blueprints eb WHERE eb.id=p_blueprint_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Blueprint bulunamadı.'; END IF;
        IF v_blueprint.is_active IS NOT TRUE THEN RAISE EXCEPTION 'Seçilen blueprint aktif değil.'; END IF;
        IF v_blueprint.total_questions IS NULL OR v_blueprint.total_questions<=0 THEN RAISE EXCEPTION 'Blueprint toplam soru sayısı geçersiz.'; END IF;
        v_exam_type:=lower(trim(v_blueprint.exam_type));
        IF v_exam_type NOT IN('dhbt','mbsts','dkab') THEN RAISE EXCEPTION 'Blueprint sınav türü geçersiz: %',v_blueprint.exam_type; END IF;
        SELECT tc.id,tc.name,tc.slug,tc.scope,tc.exam_type,tc.is_active,tc.selection_mode,tc.difficulty,tc.required_tags,
          tc.easy_percentage,tc.medium_percentage,tc.hard_percentage INTO v_category FROM public.test_categories tc WHERE tc.id=p_category_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Seçilen kategori bulunamadı.'; END IF;
        IF v_category.is_active IS NOT TRUE THEN RAISE EXCEPTION 'Seçilen kategori aktif değil.'; END IF;
        IF v_category.scope<>'general_exam' THEN RAISE EXCEPTION 'Seçilen kategori genel deneme kategorisi değildir.'; END IF;
        IF v_category.exam_type IS NOT NULL AND lower(trim(v_category.exam_type))<>v_exam_type THEN RAISE EXCEPTION 'Seçilen kategori % sınavı için kullanılamaz.',upper(v_exam_type); END IF;
        IF v_category.selection_mode='difficulty' THEN
          IF v_category.difficulty IS NULL OR lower(trim(v_category.difficulty)) NOT IN('easy','medium','hard') THEN RAISE EXCEPTION 'Kategori zorluk kuralı geçersiz.'; END IF;
        ELSIF v_category.selection_mode='tags' THEN
          IF v_category.required_tags IS NULL OR cardinality(v_category.required_tags)=0 THEN RAISE EXCEPTION 'Kategori için gerekli etiket tanımlanmamış.'; END IF;
        ELSIF v_category.selection_mode='difficulty_and_tags' THEN
          IF v_category.difficulty IS NULL OR lower(trim(v_category.difficulty)) NOT IN('easy','medium','hard') THEN RAISE EXCEPTION 'Kategori zorluk kuralı geçersiz.'; END IF;
          IF v_category.required_tags IS NULL OR cardinality(v_category.required_tags)=0 THEN RAISE EXCEPTION 'Kategori için gerekli etiket tanımlanmamış.'; END IF;
        ELSIF v_category.selection_mode='mixed' THEN RAISE EXCEPTION 'Karma kategori genel deneme üretiminde henüz kullanılamaz.';
        ELSE RAISE EXCEPTION 'Desteklenmeyen kategori seçim modu: %',v_category.selection_mode; END IF;
        PERFORM pg_advisory_xact_lock(hashtextextended(p_blueprint_id::text||':'||p_category_id::text,0));
        SELECT coalesce(sum(bs.question_count),0)::integer INTO v_section_topic_total FROM public.blueprint_sections bs WHERE bs.blueprint_id=p_blueprint_id;
        IF v_section_topic_total<>v_blueprint.total_questions THEN RAISE EXCEPTION 'Blueprint section toplamı (%) ile blueprint toplam soru sayısı (%) eşleşmiyor.',v_section_topic_total,v_blueprint.total_questions; END IF;

        CREATE TEMP TABLE IF NOT EXISTS tmp_topic_calc(
          blueprint_topic_id uuid primary key,section_id uuid not null,topic_name text not null,section_question_count integer not null,
          percentage integer not null,raw_count numeric not null,base_count integer not null,remainder numeric not null,extra_rank integer not null
        ) ON COMMIT DROP;
        TRUNCATE tmp_topic_calc;
        CREATE TEMP TABLE IF NOT EXISTS tmp_topic_allocations(blueprint_topic_id uuid primary key,section_id uuid not null,topic_name text not null,requested_count integer not null) ON COMMIT DROP;
        TRUNCATE tmp_topic_allocations;
        CREATE TEMP TABLE IF NOT EXISTS tmp_used_questions(question_id uuid primary key) ON COMMIT DROP; TRUNCATE tmp_used_questions;
        CREATE TEMP TABLE IF NOT EXISTS tmp_selected_questions(question_id uuid primary key,order_no integer not null) ON COMMIT DROP; TRUNCATE tmp_selected_questions;

        FOR v_section IN SELECT bs.id,bs.section_name,bs.question_count,bs.sort_order FROM public.blueprint_sections bs WHERE bs.blueprint_id=p_blueprint_id ORDER BY bs.sort_order,bs.id LOOP
          SELECT coalesce(sum(bt.percentage),0)::integer INTO v_section_topic_total FROM public.blueprint_topics bt WHERE bt.section_id=v_section.id;
          IF v_section_topic_total<>100 THEN RAISE EXCEPTION 'Section "%" konu yüzdeleri toplamı % değil, %.',v_section.section_name,100,v_section_topic_total; END IF;
          IF NOT EXISTS(SELECT 1 FROM public.blueprint_topics bt WHERE bt.section_id=v_section.id) THEN RAISE EXCEPTION 'Section "%" için blueprint topic bulunamadı.',v_section.section_name; END IF;
          IF EXISTS(SELECT 1 FROM public.blueprint_topics bt WHERE bt.section_id=v_section.id AND (bt.percentage IS NULL OR bt.percentage<0 OR bt.percentage>100)) THEN RAISE EXCEPTION 'Section "%" içinde geçersiz topic yüzdesi bulundu.',v_section.section_name; END IF;
        END LOOP;

        FOR v_section IN SELECT bs.id,bs.section_name,bs.question_count,bs.sort_order FROM public.blueprint_sections bs WHERE bs.blueprint_id=p_blueprint_id ORDER BY bs.sort_order,bs.id LOOP
          INSERT INTO tmp_topic_calc
          SELECT calc.blueprint_topic_id,calc.section_id,calc.topic_name,calc.section_question_count,calc.percentage,calc.raw_count,calc.base_count,calc.remainder,
                 row_number() OVER(PARTITION BY calc.section_id ORDER BY calc.remainder DESC,calc.blueprint_topic_id)::integer
          FROM (
            SELECT bt.id blueprint_topic_id,bt.section_id,bt.topic_name,v_section.question_count section_question_count,bt.percentage,
              v_section.question_count::numeric*bt.percentage::numeric/100.0 raw_count,
              floor(v_section.question_count::numeric*bt.percentage::numeric/100.0)::integer base_count,
              (v_section.question_count::numeric*bt.percentage::numeric/100.0)-floor(v_section.question_count::numeric*bt.percentage::numeric/100.0) remainder
            FROM public.blueprint_topics bt WHERE bt.section_id=v_section.id
          ) calc;
        END LOOP;

        FOR v_section IN SELECT bs.id,bs.question_count FROM public.blueprint_sections bs WHERE bs.blueprint_id=p_blueprint_id ORDER BY bs.sort_order,bs.id LOOP
          SELECT v_section.question_count-coalesce(sum(ttc.base_count),0)::integer INTO v_section_remaining FROM tmp_topic_calc ttc WHERE ttc.section_id=v_section.id;
          IF v_section_remaining<0 THEN RAISE EXCEPTION 'Section için hesaplanan topic soru sayısı section toplamını aşıyor.'; END IF;
          INSERT INTO tmp_topic_allocations
          SELECT ttc.blueprint_topic_id,ttc.section_id,ttc.topic_name,ttc.base_count+CASE WHEN ttc.extra_rank<=v_section_remaining THEN 1 ELSE 0 END
          FROM tmp_topic_calc ttc WHERE ttc.section_id=v_section.id;
        END LOOP;

        SELECT coalesce(max(et.test_no),0) INTO v_existing_test_count FROM public.exam_tests et
        WHERE et.blueprint_id=p_blueprint_id AND et.category_id IS NOT DISTINCT FROM p_category_id;

        FOR v_test_no IN SELECT generate_series(v_existing_test_count+1,v_existing_test_count+p_test_count) LOOP
          TRUNCATE tmp_used_questions; TRUNCATE tmp_selected_questions;
          INSERT INTO public.exam_tests(blueprint_id,test_no,title,is_active,is_free,credit_cost,test_type,exam_type,category_id)
          VALUES(p_blueprint_id,v_test_no,upper(v_exam_type)||' Türkiye Geneli Deneme '||lpad(v_test_no::text,2,'0'),true,p_is_free,
            CASE WHEN p_is_free THEN 0 ELSE p_credit_cost END,'blueprint',v_exam_type,p_category_id)
          RETURNING id INTO v_test_id;
          v_order_no:=1;
          FOR v_topic IN
            SELECT ta.blueprint_topic_id,ta.section_id,ta.topic_name,ta.requested_count,bs.sort_order
            FROM tmp_topic_allocations ta JOIN public.blueprint_sections bs ON bs.id=ta.section_id
            WHERE ta.requested_count>0 ORDER BY bs.sort_order,ta.blueprint_topic_id
          LOOP
            v_requested:=v_topic.requested_count;
            INSERT INTO tmp_selected_questions(question_id,order_no)
            SELECT picked.question_id,v_order_no+row_number() OVER(ORDER BY picked.reuse_rank,picked.random_key,picked.question_id)::integer-1
            FROM (
              SELECT q.id question_id,
                CASE WHEN EXISTS(
                  SELECT 1 FROM public.exam_tests old_et JOIN public.exam_test_questions old_etq ON old_etq.exam_test_id=old_et.id
                  WHERE old_et.id<>v_test_id AND old_et.test_type='blueprint' AND old_et.blueprint_id=p_blueprint_id
                    AND old_et.category_id=p_category_id AND old_etq.question_id=q.id
                ) THEN 1 ELSE 0 END reuse_rank,
                min(-ln(greatest(random(),0.000000000001))/greatest(coalesce(tsm.weight,1.0),0.000001)) random_key
              FROM public.questions q
              JOIN public.topic_subject_mappings tsm ON tsm.subject_id=q.subject_id AND tsm.blueprint_topic_id=v_topic.blueprint_topic_id
              JOIN public.question_exam_eligibility qe ON qe.question_id=q.id AND lower(trim(qe.exam_type))=v_exam_type
              WHERE q.is_active=true AND NOT EXISTS(SELECT 1 FROM tmp_used_questions tuq WHERE tuq.question_id=q.id)
                AND ((v_category.selection_mode='difficulty' AND lower(trim(q.difficulty))=lower(trim(v_category.difficulty)))
                  OR (v_category.selection_mode='tags' AND coalesce(q.tags,ARRAY[]::text[])@>v_category.required_tags)
                  OR (v_category.selection_mode='difficulty_and_tags' AND lower(trim(q.difficulty))=lower(trim(v_category.difficulty)) AND coalesce(q.tags,ARRAY[]::text[])@>v_category.required_tags))
              GROUP BY q.id ORDER BY reuse_rank,random_key,q.id LIMIT v_requested
            ) picked;
            SELECT count(*) INTO v_selected FROM tmp_selected_questions;
            IF v_selected<>v_requested THEN
              RAISE EXCEPTION 'Deneme % oluşturulamadı. "%" konusu için gerekli % soru yerine % uygun soru bulundu. İşlem tamamen iptal edildi.',v_test_no,v_topic.topic_name,v_requested,v_selected;
            END IF;
            INSERT INTO public.exam_test_questions(exam_test_id,question_id,order_no)
            SELECT v_test_id,tsq.question_id,tsq.order_no FROM tmp_selected_questions tsq ORDER BY tsq.order_no;
            INSERT INTO tmp_used_questions(question_id) SELECT tsq.question_id FROM tmp_selected_questions tsq ON CONFLICT(question_id) DO NOTHING;
            v_order_no:=v_order_no+v_selected; TRUNCATE tmp_selected_questions;
          END LOOP;
          SELECT count(*) INTO v_selected FROM public.exam_test_questions etq WHERE etq.exam_test_id=v_test_id;
          IF v_selected<>v_blueprint.total_questions THEN
            RAISE EXCEPTION 'Deneme % için soru sayısı hatalı. Beklenen: %, oluşturulan: %. İşlem tamamen iptal edildi.',v_test_no,v_blueprint.total_questions,v_selected;
          END IF;
          exam_test_id:=v_test_id; test_no:=v_test_no; title:=upper(v_exam_type)||' Türkiye Geneli Deneme '||lpad(v_test_no::text,2,'0'); question_count:=v_selected; RETURN NEXT;
        END LOOP;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.generate_exam_tests(uuid,integer,boolean,integer,uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.generate_exam_tests(uuid,integer,boolean,integer,uuid) TO authenticated, service_role';
  END IF;
END $install$;
