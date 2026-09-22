-- TEOSFER legacy runtime completeness: test-session content/answer RPCs.
-- Missing-only installation.

DO $install$
BEGIN
  IF to_regprocedure('public.get_test_session_content(uuid,uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.get_test_session_content(p_session_id uuid,p_question_id uuid)
      RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE
        v_user_id uuid:=auth.uid(); v_status text; v_session_type text; v_questions jsonb; v_solution jsonb; v_attempt_exists boolean;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.'; END IF;
        SELECT ts.status,ts.session_type INTO v_status,v_session_type FROM public.test_sessions ts
        WHERE ts.id=p_session_id AND ts.user_id=v_user_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Test oturumu bulunamadı veya kullanıcıya ait değil.'; END IF;
        IF p_question_id IS NULL THEN
          SELECT COALESCE(jsonb_agg(
            jsonb_build_object('session_question_id',tsq.id,'question_id',tsq.question_id,'order_no',tsq.order_no,
              'selected_option',qa.user_answer,'question',jsonb_build_object('id',tsq.question_id,'text',s.question_text,'options',s.options,'subject',s.subject)
                ||CASE WHEN v_status='completed' THEN jsonb_build_object('correct_answer',s.correct_answer,'explanation',s.explanation) ELSE '{}'::jsonb END)
            ||CASE WHEN v_status='completed' THEN jsonb_build_object('is_correct',qa.is_correct) ELSE '{}'::jsonb END
            ORDER BY tsq.order_no),'[]'::jsonb)
          INTO v_questions
          FROM public.test_session_questions tsq
          JOIN public.test_session_question_snapshots s ON s.session_id=tsq.session_id AND s.question_id=tsq.question_id
          LEFT JOIN public.question_attempts qa ON qa.test_session_id=tsq.session_id AND qa.question_id=tsq.question_id AND qa.user_id=v_user_id
          WHERE tsq.session_id=p_session_id;
          RETURN jsonb_build_object('questions',v_questions);
        END IF;
        SELECT EXISTS(SELECT 1 FROM public.question_attempts qa WHERE qa.test_session_id=p_session_id AND qa.question_id=p_question_id AND qa.user_id=v_user_id)
        INTO v_attempt_exists;
        IF NOT v_attempt_exists THEN RAISE EXCEPTION 'Önce bu soruyu cevaplayın.'; END IF;
        IF v_status<>'completed' AND lower(btrim(v_session_type))<>'branch_test' THEN
          RAISE EXCEPTION 'Deneme çözümleri test tamamlandıktan sonra görüntülenebilir.';
        END IF;
        SELECT jsonb_build_object('question_id',s.question_id,'selected_answer',qa.user_answer,'is_correct',qa.is_correct,
          'correct_answer',s.correct_answer,'explanation',s.explanation)
        INTO v_solution
        FROM public.test_session_question_snapshots s JOIN public.question_attempts qa
          ON qa.test_session_id=s.session_id AND qa.question_id=s.question_id AND qa.user_id=v_user_id
        WHERE s.session_id=p_session_id AND s.question_id=p_question_id;
        IF v_solution IS NULL THEN RAISE EXCEPTION 'Soru bu oturuma ait değil.'; END IF;
        RETURN v_solution;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.get_test_session_content(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_test_session_content(uuid,uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.save_question_answer(uuid,uuid,text)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.save_question_answer(p_session_id uuid,p_question_id uuid,p_user_answer text)
      RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE
        v_user_id uuid:=auth.uid(); v_session_status text; v_expires_at timestamptz; v_correct_answer text;
        v_options jsonb; v_answer text; v_is_correct boolean; v_valid_answer boolean:=false;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.'; END IF;
        SELECT ts.status,ts.expires_at INTO v_session_status,v_expires_at FROM public.test_sessions ts
        WHERE ts.id=p_session_id AND ts.user_id=v_user_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Test oturumu bulunamadı veya kullanıcıya ait değil.'; END IF;
        IF v_session_status<>'in_progress' THEN RAISE EXCEPTION 'Bu test artık cevap kabul etmiyor.'; END IF;
        IF v_expires_at IS NOT NULL AND v_expires_at<=now() THEN RAISE EXCEPTION 'Bu test oturumunun süresi dolmuş.'; END IF;
        SELECT s.correct_answer,s.options INTO v_correct_answer,v_options FROM public.test_session_question_snapshots s
        WHERE s.session_id=p_session_id AND s.question_id=p_question_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Bu soru belirtilen test oturumunda bulunmuyor.'; END IF;
        IF p_user_answer IS NULL OR btrim(p_user_answer)='' THEN RAISE EXCEPTION 'Geçerli bir cevap gönderilmelidir.'; END IF;
        v_answer:=upper(btrim(p_user_answer));
        IF v_correct_answer IS NULL OR btrim(v_correct_answer)='' THEN RAISE EXCEPTION 'Session snapshot doğru cevap bilgisi bulunamadı.'; END IF;
        IF v_options IS NULL THEN RAISE EXCEPTION 'Session snapshot seçenekleri bulunamadı.'; END IF;
        IF jsonb_typeof(v_options)='object' THEN
          SELECT EXISTS(SELECT 1 FROM jsonb_object_keys(v_options) option_key WHERE upper(btrim(option_key))=v_answer) INTO v_valid_answer;
        ELSIF jsonb_typeof(v_options)='array' THEN
          v_valid_answer:=length(v_answer)=1 AND ascii(v_answer) BETWEEN ascii('A') AND ascii('Z')
            AND (ascii(v_answer)-ascii('A'))<jsonb_array_length(v_options);
        ELSE v_valid_answer:=false; END IF;
        IF NOT v_valid_answer THEN RAISE EXCEPTION 'Gönderilen cevap bu sorunun geçerli seçeneklerinden biri değil.'; END IF;
        v_is_correct:=v_answer=upper(btrim(v_correct_answer));
        INSERT INTO public.question_attempts(user_id,question_id,test_session_id,user_answer,is_correct)
        VALUES(v_user_id,p_question_id,p_session_id,v_answer,v_is_correct)
        ON CONFLICT(test_session_id,question_id) DO UPDATE SET user_id=excluded.user_id,user_answer=excluded.user_answer,is_correct=excluded.is_correct;
        RETURN jsonb_build_object('success',true,'question_id',p_question_id);
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.save_question_answer(uuid,uuid,text) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.save_question_answer(uuid,uuid,text) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.generate_exam_test_session(uuid,uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.generate_exam_test_session(p_user_id uuid,p_exam_test_id uuid)
      RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE
        v_auth_user_id uuid:=auth.uid(); v_test public.exam_tests%ROWTYPE; v_category_scope text; v_session_type text; v_exam_type text;
        v_session_id uuid; v_question_count integer; v_session_question_count integer; v_already_unlocked boolean:=false;
        v_access_cycle integer:=public.current_catalog_access_cycle(); v_current_credits integer; v_new_balance integer; v_credit_transaction_id uuid;
      BEGIN
        IF v_auth_user_id IS NULL THEN RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.'; END IF;
        IF p_user_id IS NULL OR p_user_id<>v_auth_user_id THEN RAISE EXCEPTION 'Kullanıcı doğrulaması başarısız.'; END IF;
        SELECT * INTO v_test FROM public.exam_tests WHERE id=p_exam_test_id AND is_active=true;
        IF NOT FOUND THEN RAISE EXCEPTION 'Aktif deneme veya test bulunamadı.'; END IF;
        IF v_test.test_type NOT IN('blueprint','branch') THEN RAISE EXCEPTION 'Geçersiz test tipi.'; END IF;
        IF v_test.category_id IS NOT NULL THEN
          SELECT tc.scope INTO v_category_scope FROM public.test_categories tc WHERE tc.id=v_test.category_id AND tc.is_active=true;
          IF NOT FOUND THEN RAISE EXCEPTION 'Bu testin kategorisi bulunamadı veya aktif değil.'; END IF;
        ELSE
          v_category_scope:=CASE WHEN v_test.test_type='blueprint' THEN 'general_exam' WHEN v_test.test_type='branch' THEN 'branch_test' ELSE NULL END;
        END IF;
        IF v_category_scope='general_exam' AND v_test.test_type<>'blueprint' THEN RAISE EXCEPTION 'Genel deneme kategori yapısı geçersiz.'; END IF;
        IF v_category_scope IN('branch_exam','branch_test') AND v_test.test_type<>'branch' THEN RAISE EXCEPTION 'Branş kategori yapısı geçersiz.'; END IF;
        IF v_category_scope NOT IN('general_exam','branch_exam','branch_test') THEN RAISE EXCEPTION 'Desteklenmeyen test kategorisi.'; END IF;
        v_session_type:=CASE v_category_scope WHEN 'general_exam' THEN 'exam' WHEN 'branch_exam' THEN 'branch_exam' WHEN 'branch_test' THEN 'branch_test' END;
        v_exam_type:=lower(trim(coalesce(v_test.exam_type,'')));
        IF v_exam_type='' AND v_test.blueprint_id IS NOT NULL THEN
          SELECT lower(trim(eb.exam_type)) INTO v_exam_type FROM public.exam_blueprints eb WHERE eb.id=v_test.blueprint_id;
        END IF;
        IF v_exam_type NOT IN('dkab','dhbt','mbsts') THEN RAISE EXCEPTION 'Test için geçerli sınav türü bulunamadı.'; END IF;
        SELECT count(*)::integer INTO v_question_count FROM public.exam_test_questions etq WHERE etq.exam_test_id=v_test.id;
        IF v_question_count<=0 THEN RAISE EXCEPTION 'Bu deneme veya teste bağlı soru bulunamadı.'; END IF;
        PERFORM pg_advisory_xact_lock(hashtextextended('catalog-test:'||v_auth_user_id::text||':'||v_test.id::text,0));
        IF coalesce(v_test.is_free,false)=false AND coalesce(v_test.credit_cost,0)>0 THEN
          SELECT EXISTS(SELECT 1 FROM public.catalog_test_unlocks ctu WHERE ctu.user_id=v_auth_user_id AND ctu.exam_test_id=v_test.id AND ctu.access_cycle=v_access_cycle)
          INTO v_already_unlocked;
          IF v_already_unlocked=false THEN
            SELECT p.credits INTO v_current_credits FROM public.profiles p WHERE p.id=v_auth_user_id FOR UPDATE;
            IF NOT FOUND THEN RAISE EXCEPTION 'Kullanıcı profili bulunamadı.'; END IF;
            v_current_credits:=coalesce(v_current_credits,0);
            IF v_current_credits<v_test.credit_cost THEN RAISE EXCEPTION 'Yetersiz bakiye.'; END IF;
            v_new_balance:=v_current_credits-v_test.credit_cost;
            UPDATE public.profiles SET credits=v_new_balance,updated_at=now() WHERE id=v_auth_user_id;
            v_credit_transaction_id:=gen_random_uuid();
            INSERT INTO public.credit_transactions(id,user_id,amount,balance_after,transaction_type,description)
            VALUES(v_credit_transaction_id,v_auth_user_id,-v_test.credit_cost,v_new_balance,'exam_fee','Test açma: '||coalesce(v_test.title,'Deneme / Test'));
            INSERT INTO public.catalog_test_unlocks(user_id,exam_test_id,credit_transaction_id,access_cycle)
            VALUES(v_auth_user_id,v_test.id,v_credit_transaction_id,v_access_cycle);
          END IF;
        END IF;
        INSERT INTO public.test_sessions(user_id,blueprint_id,exam_test_id,exam_type,session_type,status,subject_id,credit_transaction_id)
        VALUES(v_auth_user_id,v_test.blueprint_id,v_test.id,upper(v_exam_type),v_session_type,'in_progress',v_test.subject_id,v_credit_transaction_id)
        RETURNING id INTO v_session_id;
        INSERT INTO public.test_session_questions(session_id,question_id,order_no)
        SELECT v_session_id,etq.question_id,etq.order_no FROM public.exam_test_questions etq WHERE etq.exam_test_id=v_test.id ORDER BY etq.order_no;
        SELECT count(*)::integer INTO v_session_question_count FROM public.test_session_questions tsq WHERE tsq.session_id=v_session_id;
        IF v_session_question_count<>v_question_count THEN
          RAISE EXCEPTION 'Test soruları oturuma eksik aktarıldı. Beklenen: %, aktarılan: %.',v_question_count,v_session_question_count;
        END IF;
        RETURN v_session_id;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.generate_exam_test_session(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.generate_exam_test_session(uuid,uuid) TO authenticated, service_role';
  END IF;
END $install$;
