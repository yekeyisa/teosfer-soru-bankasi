-- TEOSFER legacy runtime completeness: duel RPCs.
-- Missing-only installation. Existing production functions are never replaced.

DO $install$
BEGIN
  IF to_regprocedure('public.activate_matched_duel(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.activate_matched_duel(p_duel_id uuid)
      RETURNS jsonb
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE
        v_duel public.duels%ROWTYPE;
        v_caller_id uuid := auth.uid();
        v_now timestamptz := clock_timestamp();
      BEGIN
        SELECT * INTO v_duel FROM public.duels WHERE id=p_duel_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Düello bulunamadı.'; END IF;
        IF v_duel.status NOT IN ('matched','active') THEN
          RAISE EXCEPTION 'Düello aktif edilebilir durumda değil (mevcut: %).',v_duel.status;
        END IF;
        IF v_caller_id IS NOT NULL
           AND v_caller_id<>v_duel.player_one_id
           AND v_caller_id<>COALESCE(v_duel.player_two_id,'00000000-0000-0000-0000-000000000000'::uuid)
        THEN RAISE EXCEPTION 'Bu düelloyu aktive etme yetkiniz yok.'; END IF;
        IF v_caller_id=v_duel.player_one_id THEN
          UPDATE public.duels d SET player_one_last_seen_at=v_now,updated_at=v_now
          WHERE d.id=p_duel_id AND d.status='matched';
        ELSIF v_caller_id=v_duel.player_two_id THEN
          UPDATE public.duels d SET player_two_last_seen_at=v_now,updated_at=v_now
          WHERE d.id=p_duel_id AND d.status='matched';
        END IF;
        IF v_duel.status='matched' AND (v_duel.opponent_type='system' OR (v_duel.player_one_id IS NOT NULL AND v_duel.player_two_id IS NOT NULL)) THEN
          UPDATE public.duels d SET status='active',started_at=COALESCE(d.started_at,v_now),
            question_started_at=COALESCE(d.question_started_at,v_now),current_question=GREATEST(d.current_question,1),updated_at=v_now
          WHERE d.id=p_duel_id AND d.status='matched';
        END IF;
        RETURN jsonb_build_object('success',true,'duel_id',p_duel_id,'status',(SELECT d.status FROM public.duels d WHERE d.id=p_duel_id));
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.activate_matched_duel(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.activate_matched_duel(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.advance_duel_timeouts(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.advance_duel_timeouts(p_duel_id uuid)
      RETURNS TABLE(duel_id uuid,duel_status text,current_question integer,winner_id uuid)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE
        v_user_id uuid:=auth.uid(); v_duel public.duels%ROWTYPE; v_deadline_passed boolean:=false;
        v_progress record; v_winner uuid; v_side text;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        SELECT d.* INTO v_duel FROM public.duels d WHERE d.id=p_duel_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Düello bulunamadı.'; END IF;
        IF v_user_id<>v_duel.player_one_id AND (v_duel.player_two_id IS NULL OR v_user_id<>v_duel.player_two_id) THEN
          RAISE EXCEPTION 'Bu düelloya erişim yetkin yok.';
        END IF;
        IF v_duel.status='waiting' AND v_duel.match_expires_at IS NOT NULL AND v_duel.match_expires_at<=now() THEN
          UPDATE public.duels SET status='cancelled',finished_at=now(),updated_at=now() WHERE id=p_duel_id AND status='waiting';
          RETURN QUERY SELECT p_duel_id,'cancelled'::text,v_duel.current_question,NULL::uuid; RETURN;
        END IF;
        IF v_duel.status<>'active' THEN
          RETURN QUERY SELECT p_duel_id,v_duel.status,v_duel.current_question,v_duel.winner_id; RETURN;
        END IF;
        IF v_duel.opponent_type<>'system' AND v_duel.player_two_id IS NOT NULL THEN
          IF v_duel.player_one_last_seen_at IS NULL OR v_duel.player_one_last_seen_at<now()-interval '45 seconds' THEN
            UPDATE public.duels SET status='finished',winner_id=v_duel.player_two_id,winner_side='player_two',finished_at=now(),updated_at=now()
            WHERE id=p_duel_id AND status='active';
            RETURN QUERY SELECT p_duel_id,'finished'::text,v_duel.current_question,v_duel.player_two_id; RETURN;
          END IF;
          IF v_duel.player_two_last_seen_at IS NULL OR v_duel.player_two_last_seen_at<now()-interval '45 seconds' THEN
            UPDATE public.duels SET status='finished',winner_id=v_duel.player_one_id,winner_side='player_one',finished_at=now(),updated_at=now()
            WHERE id=p_duel_id AND status='active';
            RETURN QUERY SELECT p_duel_id,'finished'::text,v_duel.current_question,v_duel.player_one_id; RETURN;
          END IF;
        END IF;
        IF v_duel.question_started_at IS NULL THEN
          UPDATE public.duels SET question_started_at=now(),updated_at=now() WHERE id=p_duel_id AND status='active' RETURNING * INTO v_duel;
        END IF;
        v_deadline_passed:=v_duel.question_started_at+interval '25 seconds'<=now();
        SELECT * INTO v_progress FROM public.advance_authoritative_duel_locked(p_duel_id,v_deadline_passed) LIMIT 1;
        v_winner:=v_progress.winner_id; v_side:=v_progress.winner_side;
        RETURN QUERY SELECT p_duel_id,COALESCE(v_progress.duel_status,v_duel.status),COALESCE(v_progress.current_question,v_duel.current_question),v_winner;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.advance_duel_timeouts(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.advance_duel_timeouts(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.cancel_waiting_duel(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.cancel_waiting_duel(p_duel_id uuid)
      RETURNS TABLE(duel_id uuid,duel_status text)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE v_user_id uuid:=auth.uid(); v_player_one_id uuid; v_status text;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        IF p_duel_id IS NULL THEN RAISE EXCEPTION 'Geçersiz düello.'; END IF;
        SELECT d.player_one_id,d.status INTO v_player_one_id,v_status FROM public.duels d WHERE d.id=p_duel_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Düello bulunamadı.'; END IF;
        IF v_player_one_id<>v_user_id THEN RAISE EXCEPTION 'Bu aramayı iptal etme yetkin yok.'; END IF;
        IF v_status='cancelled' THEN RETURN QUERY SELECT p_duel_id,'cancelled'::text; RETURN; END IF;
        IF v_status<>'waiting' THEN RAISE EXCEPTION 'Rakip araması artık iptal edilemez.'; END IF;
        UPDATE public.duels d SET status='cancelled',finished_at=now(),updated_at=now()
        WHERE d.id=p_duel_id AND d.player_one_id=v_user_id AND d.status='waiting';
        RETURN QUERY SELECT p_duel_id,'cancelled'::text;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.cancel_waiting_duel(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.cancel_waiting_duel(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.complete_duel_rewarded_ad(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.complete_duel_rewarded_ad(p_session_id uuid)
      RETURNS TABLE(remaining_lives integer,granted_reward integer)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE
        v_user_id uuid:=auth.uid(); v_session_user_id uuid; v_status text; v_reward_amount integer;
        v_created_at timestamptz; v_current_lives integer; v_new_lives integer;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        SELECT ras.user_id,ras.status,ras.reward_amount,ras.created_at
        INTO v_session_user_id,v_status,v_reward_amount,v_created_at
        FROM public.rewarded_ad_sessions ras WHERE ras.id=p_session_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Reklam oturumu bulunamadı.'; END IF;
        IF v_session_user_id<>v_user_id THEN RAISE EXCEPTION 'Bu reklam oturumu size ait değil.'; END IF;
        IF v_status='completed' THEN
          SELECT p.duel_lives INTO v_current_lives FROM public.profiles p WHERE p.id=v_user_id;
          RETURN QUERY SELECT GREATEST(0,LEAST(5,COALESCE(v_current_lives,0))),0; RETURN;
        END IF;
        IF v_status<>'created' THEN RAISE EXCEPTION 'Reklam oturumu artık kullanılamaz.'; END IF;
        IF v_created_at<now()-interval '10 minutes' THEN
          UPDATE public.rewarded_ad_sessions ras SET status='expired' WHERE ras.id=p_session_id;
          RAISE EXCEPTION 'Reklam oturumunun süresi dolmuş.';
        END IF;
        SELECT p.duel_lives INTO v_current_lives FROM public.profiles p WHERE p.id=v_user_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Profil bulunamadı.'; END IF;
        v_current_lives:=GREATEST(0,LEAST(5,COALESCE(v_current_lives,0)));
        v_new_lives:=LEAST(5,v_current_lives+v_reward_amount);
        UPDATE public.profiles p SET duel_lives=v_new_lives WHERE p.id=v_user_id;
        UPDATE public.rewarded_ad_sessions ras SET status='completed',completed_at=now() WHERE ras.id=p_session_id;
        RETURN QUERY SELECT v_new_lives,v_reward_amount;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.complete_duel_rewarded_ad(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.complete_duel_rewarded_ad(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.create_duel(integer)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.create_duel(p_total_questions integer DEFAULT 10)
      RETURNS TABLE(duel_id uuid,exam_type text,total_questions integer,question_count integer,payment_type text,remaining_lives integer)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE
        v_user_id uuid; v_duel_id uuid; v_lives integer; v_existing_lives integer; v_exam_type text;
        v_eligible_count integer; v_existing_duel public.duels%ROWTYPE;
      BEGIN
        v_user_id:=auth.uid();
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Düello oluşturmak için giriş yapmanız gerekiyor.'; END IF;
        IF p_total_questions IS NULL THEN p_total_questions:=10; END IF;
        IF p_total_questions<>10 THEN RAISE EXCEPTION 'Düello tam olarak 10 sorudan oluşmalıdır.'; END IF;
        SELECT p.duel_lives,upper(trim(p.exam_type)) INTO v_lives,v_exam_type
        FROM public.profiles p WHERE p.id=v_user_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Kullanıcı profili bulunamadı.'; END IF;
        IF v_exam_type IS NULL OR v_exam_type NOT IN ('DKAB','DHBT','MBSTS') THEN RAISE EXCEPTION 'Geçerli aktif sınav bulunamadı.'; END IF;
        SELECT d.* INTO v_existing_duel FROM public.duels d
        WHERE d.status IN ('matched','active') AND (d.player_one_id=v_user_id OR d.player_two_id=v_user_id)
        ORDER BY d.started_at DESC NULLS LAST,d.created_at DESC LIMIT 1 FOR UPDATE;
        IF FOUND THEN
          SELECT p.duel_lives INTO v_existing_lives FROM public.profiles p WHERE p.id=v_user_id;
          RETURN QUERY SELECT v_existing_duel.id,v_existing_duel.exam_type,COALESCE(v_existing_duel.total_questions,10),
            COALESCE((SELECT count(*)::integer FROM public.duel_questions dq WHERE dq.duel_id=v_existing_duel.id),0),
            'existing'::text,COALESCE(v_existing_lives,0); RETURN;
        END IF;
        SELECT d.* INTO v_existing_duel FROM public.duels d
        WHERE d.player_one_id=v_user_id AND d.status='waiting' AND (d.match_expires_at IS NULL OR d.match_expires_at>now())
        ORDER BY d.created_at ASC LIMIT 1 FOR UPDATE;
        IF FOUND THEN
          IF v_existing_duel.exam_type IS NULL THEN
            UPDATE public.duels SET exam_type=v_exam_type,total_questions=10,updated_at=now()
            WHERE id=v_existing_duel.id RETURNING * INTO v_existing_duel;
          END IF;
          SELECT p.duel_lives INTO v_existing_lives FROM public.profiles p WHERE p.id=v_user_id;
          RETURN QUERY SELECT v_existing_duel.id,v_existing_duel.exam_type,COALESCE(v_existing_duel.total_questions,10),
            COALESCE((SELECT count(*)::integer FROM public.duel_questions dq WHERE dq.duel_id=v_existing_duel.id),0),
            'existing'::text,COALESCE(v_existing_lives,0); RETURN;
        END IF;
        UPDATE public.duels d SET status='cancelled',finished_at=now(),updated_at=now()
        WHERE d.player_one_id=v_user_id AND d.status='waiting' AND d.match_expires_at IS NOT NULL AND d.match_expires_at<=now();
        SELECT count(DISTINCT q.id)::integer INTO v_eligible_count
        FROM public.questions q JOIN public.question_exam_eligibility qe ON qe.question_id=q.id
        WHERE q.is_active=true AND upper(trim(qe.exam_type))=v_exam_type
          AND COALESCE(q.tags,ARRAY[]::text[]) @> ARRAY['duello-uygun']::text[] AND length(trim(q.text))<=220;
        IF COALESCE(v_eligible_count,0)<10 THEN
          RAISE EXCEPTION '% düellosu için 10 adet Düello uygun soru gerekir. Şu anda % soru var.',v_exam_type,COALESCE(v_eligible_count,0);
        END IF;
        IF COALESCE(v_lives,0)>=3 THEN
          UPDATE public.profiles p SET duel_lives=COALESCE(p.duel_lives,0)-3,updated_at=now() WHERE p.id=v_user_id;
          payment_type:='life'; remaining_lives:=COALESCE(v_lives,0)-3;
        ELSE
          PERFORM public.spend_user_credits(v_user_id,9,'Düello');
          payment_type:='credit'; remaining_lives:=COALESCE(v_lives,0);
        END IF;
        INSERT INTO public.duels(exam_type,player_one_id,player_two_id,status,total_questions,current_question,started_at)
        VALUES(v_exam_type,v_user_id,NULL,'waiting',10,1,NULL) RETURNING id INTO v_duel_id;
        duel_id:=v_duel_id; exam_type:=v_exam_type; total_questions:=10; question_count:=0; RETURN NEXT;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.create_duel(integer) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.create_duel(integer) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.find_duel_match(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.find_duel_match(p_user_id uuid)
      RETURNS TABLE(duel_id uuid,status text,total_questions integer,current_question integer,player_one_id uuid,player_two_id uuid,exam_type text)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE v_user_id uuid:=auth.uid(); v_my public.duels%ROWTYPE; v_target public.duels%ROWTYPE; v_exam_type text;
      BEGIN
        IF v_user_id IS NULL OR v_user_id<>p_user_id THEN RAISE EXCEPTION 'Yetkisiz işlem.'; END IF;
        PERFORM pg_advisory_xact_lock(987654321);
        SELECT d.* INTO v_target FROM public.duels d
        WHERE d.status IN ('matched','active') AND (d.player_one_id=v_user_id OR d.player_two_id=v_user_id)
        ORDER BY d.started_at DESC NULLS LAST,d.created_at DESC LIMIT 1 FOR UPDATE;
        IF FOUND THEN
          RETURN QUERY SELECT v_target.id,v_target.status,v_target.total_questions,v_target.current_question,
            v_target.player_one_id,v_target.player_two_id,v_target.exam_type; RETURN;
        END IF;
        SELECT d.* INTO v_my FROM public.duels d
        WHERE d.player_one_id=v_user_id AND d.status='waiting' AND (d.match_expires_at IS NULL OR d.match_expires_at>now())
        ORDER BY d.created_at LIMIT 1 FOR UPDATE;
        IF NOT FOUND THEN
          UPDATE public.duels d SET status='cancelled',finished_at=now(),updated_at=now()
          WHERE d.player_one_id=v_user_id AND d.status='waiting' AND d.match_expires_at IS NOT NULL AND d.match_expires_at<=now();
          RAISE EXCEPTION 'Bekleyen düello bulunamadı.';
        END IF;
        v_exam_type:=upper(trim(v_my.exam_type));
        IF v_exam_type IS NULL OR v_exam_type NOT IN ('DKAB','DHBT','MBSTS') THEN
          SELECT upper(trim(p.exam_type)) INTO v_exam_type FROM public.profiles p WHERE p.id=v_user_id;
          IF v_exam_type IS NULL OR v_exam_type NOT IN ('DKAB','DHBT','MBSTS') THEN RAISE EXCEPTION 'Geçerli aktif sınav bulunamadı.'; END IF;
          UPDATE public.duels SET exam_type=v_exam_type,total_questions=10,updated_at=now() WHERE id=v_my.id RETURNING * INTO v_my;
        END IF;
        SELECT d.* INTO v_target FROM public.duels d
        WHERE d.status='waiting' AND d.player_two_id IS NULL AND d.player_one_id<>v_user_id
          AND upper(trim(d.exam_type))=v_exam_type AND (d.match_expires_at IS NULL OR d.match_expires_at>now())
          AND NOT EXISTS(SELECT 1 FROM public.duels other WHERE other.id<>d.id AND other.status IN ('waiting','matched','active')
            AND (other.player_one_id=d.player_one_id OR other.player_two_id=d.player_one_id))
        ORDER BY d.created_at LIMIT 1 FOR UPDATE SKIP LOCKED;
        IF FOUND THEN
          PERFORM public.prepare_authoritative_duel_question_set(v_target.id,v_exam_type,v_target.player_one_id,v_user_id);
          UPDATE public.duels d SET player_two_id=v_user_id,opponent_type='human',status='matched',total_questions=10,current_question=1,
            exam_type=v_exam_type,winner_id=NULL,winner_side=NULL,question_started_at=NULL,updated_at=now()
          WHERE d.id=v_target.id AND d.status='waiting' RETURNING d.* INTO v_target;
          IF NOT FOUND THEN RAISE EXCEPTION 'İnsan eşleşmesi yarış nedeniyle değişti.'; END IF;
          IF v_my.id<>v_target.id THEN DELETE FROM public.duels d WHERE d.id=v_my.id AND d.player_one_id=v_user_id AND d.status='waiting'; END IF;
          RETURN QUERY SELECT v_target.id,v_target.status,v_target.total_questions,v_target.current_question,v_target.player_one_id,v_target.player_two_id,v_target.exam_type; RETURN;
        END IF;
        IF COALESCE(v_my.created_at,now())+interval '8 seconds'<=now() THEN
          RETURN QUERY SELECT * FROM public.start_system_duel_if_unmatched(v_my.id); RETURN;
        END IF;
        RETURN QUERY SELECT v_my.id,v_my.status,10,COALESCE(v_my.current_question,1),v_my.player_one_id,v_my.player_two_id,v_exam_type;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.find_duel_match(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.find_duel_match(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.forfeit_duel(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.forfeit_duel(p_duel_id uuid)
      RETURNS TABLE(duel_id uuid,duel_status text,winner_id uuid)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE v_user_id uuid:=auth.uid(); v_player_one_id uuid; v_player_two_id uuid; v_status text; v_winner_id uuid;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        SELECT d.player_one_id,d.player_two_id,d.status INTO v_player_one_id,v_player_two_id,v_status
        FROM public.duels d WHERE d.id=p_duel_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Düello bulunamadı.'; END IF;
        IF v_user_id<>v_player_one_id AND v_user_id<>v_player_two_id THEN RAISE EXCEPTION 'Bu düelloya erişim yetkin yok.'; END IF;
        IF v_status='waiting' THEN
          UPDATE public.duels SET status='cancelled',finished_at=now(),updated_at=now() WHERE id=p_duel_id AND status='waiting';
          RETURN QUERY SELECT p_duel_id,'cancelled'::text,NULL::uuid; RETURN;
        END IF;
        IF v_status<>'active' THEN
          RETURN QUERY SELECT p_duel_id,v_status,(SELECT d.winner_id FROM public.duels d WHERE d.id=p_duel_id); RETURN;
        END IF;
        IF v_user_id=v_player_one_id THEN v_winner_id:=v_player_two_id; ELSE v_winner_id:=v_player_one_id; END IF;
        UPDATE public.duels SET status='finished',winner_id=v_winner_id,
          winner_side=CASE WHEN v_winner_id=v_player_one_id THEN 'player_one' ELSE 'player_two' END,
          finished_at=now(),updated_at=now() WHERE id=p_duel_id AND status='active';
        RETURN QUERY SELECT p_duel_id,'finished'::text,v_winner_id;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.forfeit_duel(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.forfeit_duel(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.get_duel_scores(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.get_duel_scores(p_duel_id uuid)
      RETURNS TABLE(user_score integer,opponent_score integer)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE v_user_id uuid:=auth.uid(); v_duel public.duels%ROWTYPE;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        SELECT d.* INTO v_duel FROM public.duels d WHERE d.id=p_duel_id;
        IF NOT FOUND OR (v_user_id<>v_duel.player_one_id AND (v_duel.player_two_id IS NULL OR v_user_id<>v_duel.player_two_id)) THEN
          RAISE EXCEPTION 'Bu düelloya erişim yetkin yok.';
        END IF;
        IF v_duel.opponent_type='system' THEN
          RETURN QUERY SELECT
            COALESCE((SELECT sum(CASE WHEN da.is_correct THEN 20 ELSE 0 END)::integer FROM public.duel_answers da
              JOIN public.duel_questions dq ON dq.duel_id=da.duel_id AND dq.question_id=da.question_id
              WHERE da.duel_id=p_duel_id AND da.user_id=v_duel.player_one_id),0),
            COALESCE((SELECT sum(CASE WHEN dsa.is_correct THEN 20 ELSE 0 END)::integer FROM public.duel_system_answers dsa
              JOIN public.duel_questions dq ON dq.duel_id=dsa.duel_id AND dq.question_id=dsa.question_id
              WHERE dsa.duel_id=p_duel_id AND dsa.answered_at IS NOT NULL),0); RETURN;
        END IF;
        RETURN QUERY SELECT
          COALESCE(sum(CASE WHEN da.user_id=v_user_id AND da.is_correct THEN 20 ELSE 0 END),0)::integer,
          COALESCE(sum(CASE WHEN da.user_id<>v_user_id AND da.is_correct THEN 20 ELSE 0 END),0)::integer
        FROM public.duel_answers da JOIN public.duel_questions dq ON dq.duel_id=da.duel_id AND dq.question_id=da.question_id
        WHERE da.duel_id=p_duel_id;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.get_duel_scores(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_duel_scores(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.get_duel_questions(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.get_duel_questions(p_duel_id uuid)
      RETURNS TABLE(id uuid,question_id uuid,order_no integer,question text,options jsonb)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE v_user_id uuid:=auth.uid();
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum açmanız gerekiyor.'; END IF;
        IF NOT EXISTS(SELECT 1 FROM public.duels d WHERE d.id=p_duel_id AND (d.player_one_id=v_user_id OR d.player_two_id=v_user_id)) THEN
          RAISE EXCEPTION 'Bu düelloya erişim yetkiniz yok.';
        END IF;
        RETURN QUERY SELECT dq.id,dq.question_id,dq.order_no,dqs.question_text,dqs.options
        FROM public.duel_questions dq JOIN public.duel_question_snapshots dqs ON dqs.duel_question_id=dq.id
        WHERE dq.duel_id=p_duel_id ORDER BY dq.order_no;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.get_duel_questions(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_duel_questions(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.get_duel_timing(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.get_duel_timing(p_duel_id uuid)
      RETURNS TABLE(server_now timestamptz,status text,current_question integer,total_questions integer,
                    question_started_at timestamptz,question_deadline_at timestamptz,match_deadline_at timestamptz)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE v_user_id uuid:=auth.uid();
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        RETURN QUERY SELECT now(),d.status,d.current_question,d.total_questions,d.question_started_at,
          CASE WHEN d.question_started_at IS NOT NULL THEN d.question_started_at+interval '25 seconds' ELSE NULL END,d.match_expires_at
        FROM public.duels d WHERE d.id=p_duel_id AND (d.player_one_id=v_user_id OR d.player_two_id=v_user_id);
        IF NOT FOUND THEN RAISE EXCEPTION 'Düello bulunamadı veya erişim yok.'; END IF;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.get_duel_timing(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_duel_timing(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.touch_duel_presence(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.touch_duel_presence(p_duel_id uuid)
      RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE v_user_id uuid:=auth.uid(); v_player_one_id uuid; v_player_two_id uuid; v_status text;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        SELECT d.player_one_id,d.player_two_id,d.status INTO v_player_one_id,v_player_two_id,v_status FROM public.duels d WHERE d.id=p_duel_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Düello bulunamadı.'; END IF;
        IF v_user_id<>v_player_one_id AND v_user_id<>v_player_two_id THEN RAISE EXCEPTION 'Bu düelloya erişim yetkin yok.'; END IF;
        IF v_status NOT IN ('waiting','active') THEN RETURN; END IF;
        IF v_user_id=v_player_one_id THEN
          UPDATE public.duels SET player_one_last_seen_at=now(),updated_at=now() WHERE id=p_duel_id;
        ELSE
          UPDATE public.duels SET player_two_last_seen_at=now(),updated_at=now() WHERE id=p_duel_id;
        END IF;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.touch_duel_presence(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.touch_duel_presence(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.start_duel_rewarded_ad()') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.start_duel_rewarded_ad()
      RETURNS TABLE(session_id uuid,reward_amount integer)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
      DECLARE v_user_id uuid:=auth.uid(); v_lives integer; v_session_id uuid;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        SELECT duel_lives INTO v_lives FROM public.profiles WHERE id=v_user_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Profil bulunamadı.'; END IF;
        v_lives:=GREATEST(0,LEAST(5,COALESCE(v_lives,0)));
        IF v_lives>=5 THEN RAISE EXCEPTION 'Canların zaten maksimum.'; END IF;
        SELECT id INTO v_session_id FROM public.rewarded_ad_sessions
        WHERE user_id=v_user_id AND status='created' AND created_at>now()-interval '2 minutes'
        ORDER BY created_at DESC LIMIT 1;
        IF v_session_id IS NOT NULL THEN RETURN QUERY SELECT v_session_id,3; RETURN; END IF;
        INSERT INTO public.rewarded_ad_sessions(user_id,provider,reward_type,reward_amount,status)
        VALUES(v_user_id,'pending','duel_lives',3,'created') RETURNING id INTO v_session_id;
        RETURN QUERY SELECT v_session_id,3;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.start_duel_rewarded_ad() FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.start_duel_rewarded_ad() TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.get_duel_state_authoritative(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.get_duel_state_authoritative(p_duel_id uuid)
      RETURNS TABLE(duel_id uuid,status text,exam_type text,opponent_type text,player_one_id uuid,player_two_id uuid,
                    player_one_name text,player_two_name text,total_questions integer,current_question integer,user_score integer,
                    opponent_score integer,winner_id uuid,winner_side text,started_at timestamptz,finished_at timestamptz,
                    created_at timestamptz,updated_at timestamptz,question_started_at timestamptz,match_expires_at timestamptz)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE v_user_id uuid:=auth.uid(); v_duel public.duels%ROWTYPE; v_scores record;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        SELECT d.* INTO v_duel FROM public.duels d WHERE d.id=p_duel_id AND (d.player_one_id=v_user_id OR d.player_two_id=v_user_id);
        IF NOT FOUND THEN RAISE EXCEPTION 'Bu düelloya erişim yetkin yok.'; END IF;
        SELECT * INTO v_scores FROM public.get_duel_scores(p_duel_id) LIMIT 1;
        RETURN QUERY SELECT v_duel.id,v_duel.status,v_duel.exam_type,v_duel.opponent_type,v_duel.player_one_id,v_duel.player_two_id,
          COALESCE(p1.full_name,'Aday'),CASE WHEN v_duel.opponent_type='system' THEN COALESCE(v_duel.system_opponent_name,'Sistem Rakibi') ELSE COALESCE(p2.full_name,'Aday') END,
          v_duel.total_questions,v_duel.current_question,COALESCE(v_scores.user_score,0),COALESCE(v_scores.opponent_score,0),
          v_duel.winner_id,v_duel.winner_side,v_duel.started_at,v_duel.finished_at,v_duel.created_at,v_duel.updated_at,
          v_duel.question_started_at,v_duel.match_expires_at
        FROM public.profiles p1 LEFT JOIN public.profiles p2 ON p2.id=v_duel.player_two_id WHERE p1.id=v_duel.player_one_id;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.get_duel_state_authoritative(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_duel_state_authoritative(uuid) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.get_duel_leaderboard(integer)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.get_duel_leaderboard(p_limit integer DEFAULT 50)
      RETURNS TABLE(rank bigint,user_id uuid,full_name text,avatar_url text,duel_rating integer,duel_wins integer,duel_draws integer,duel_losses integer,is_current_user boolean)
      LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
      AS $body$
        WITH ranked AS (
          SELECT row_number() OVER(ORDER BY p.duel_rating DESC,p.duel_wins DESC,p.duel_draws DESC,p.duel_losses ASC,p.id) AS rank,
            p.id AS user_id,COALESCE(NULLIF(trim(p.full_name),''),'Öğrenci') AS full_name,p.avatar_url,
            COALESCE(p.duel_rating,1000) AS duel_rating,COALESCE(p.duel_wins,0) AS duel_wins,
            COALESCE(p.duel_draws,0) AS duel_draws,COALESCE(p.duel_losses,0) AS duel_losses
          FROM public.profiles p
          WHERE COALESCE(p.duel_wins,0)>0 OR COALESCE(p.duel_draws,0)>0 OR COALESCE(p.duel_losses,0)>0 OR COALESCE(p.duel_rating,1000)<>1000
        ), selected AS (
          SELECT * FROM ranked WHERE rank<=greatest(1,least(coalesce(p_limit,50),100))
          UNION SELECT * FROM ranked WHERE user_id=auth.uid()
        )
        SELECT s.rank,s.user_id,s.full_name,s.avatar_url,s.duel_rating,s.duel_wins,s.duel_draws,s.duel_losses,s.user_id=auth.uid()
        FROM selected s ORDER BY s.rank;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.get_duel_leaderboard(integer) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_duel_leaderboard(integer) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.submit_duel_answer(uuid,uuid,text,integer)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.submit_duel_answer(p_duel_id uuid,p_question_id uuid,p_answer text,p_response_time_ms integer)
      RETURNS TABLE(is_correct boolean,user_score integer,opponent_score integer,duel_status text,winner_id uuid)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE
        v_user_id uuid:=auth.uid(); v_duel public.duels%ROWTYPE; v_current_question_id uuid;
        v_snapshot public.duel_question_snapshots%ROWTYPE; v_elapsed integer; v_answer text; v_correct boolean:=false;
        v_existing boolean; v_inserted integer:=0; v_progress record; v_user_score integer:=0; v_opponent_score integer:=0;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum gerekli.'; END IF;
        SELECT d.* INTO v_duel FROM public.duels d WHERE d.id=p_duel_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Düello bulunamadı.'; END IF;
        IF v_user_id<>v_duel.player_one_id AND (v_duel.player_two_id IS NULL OR v_user_id<>v_duel.player_two_id) THEN RAISE EXCEPTION 'Bu düelloya erişim yetkin yok.'; END IF;
        IF v_duel.opponent_type='system' AND v_user_id<>v_duel.player_one_id THEN RAISE EXCEPTION 'Sistem rakibi adına cevap gönderilemez.'; END IF;
        SELECT dq.question_id INTO v_current_question_id FROM public.duel_questions dq WHERE dq.duel_id=p_duel_id AND dq.order_no=v_duel.current_question;
        IF v_current_question_id IS NULL THEN RAISE EXCEPTION 'Aktif düello sorusu bulunamadı.'; END IF;
        IF v_current_question_id IS DISTINCT FROM p_question_id THEN RAISE EXCEPTION 'Soru senkronizasyonu değişti; güncel soruyu yükleyin.'; END IF;
        SELECT dqs.* INTO v_snapshot FROM public.duel_question_snapshots dqs WHERE dqs.duel_id=p_duel_id AND dqs.question_id=p_question_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Düello soru snapshotı bulunamadı.'; END IF;
        SELECT da.is_correct INTO v_existing FROM public.duel_answers da WHERE da.duel_id=p_duel_id AND da.question_id=p_question_id AND da.user_id=v_user_id;
        IF FOUND THEN
          SELECT s.user_score,s.opponent_score INTO v_user_score,v_opponent_score FROM public.get_duel_scores(p_duel_id) s;
          RETURN QUERY SELECT v_existing,v_user_score,v_opponent_score,v_duel.status,v_duel.winner_id; RETURN;
        END IF;
        IF v_duel.status<>'active' THEN
          SELECT s.user_score,s.opponent_score INTO v_user_score,v_opponent_score FROM public.get_duel_scores(p_duel_id) s;
          RETURN QUERY SELECT NULL::boolean,v_user_score,v_opponent_score,v_duel.status,v_duel.winner_id; RETURN;
        END IF;
        IF v_duel.question_started_at IS NULL THEN
          UPDATE public.duels SET question_started_at=now(),updated_at=now() WHERE id=p_duel_id AND status='active'
          RETURNING question_started_at INTO v_duel.question_started_at;
        END IF;
        v_elapsed:=GREATEST(0,floor(extract(epoch FROM(now()-v_duel.question_started_at))*1000)::integer);
        v_answer:=CASE trim(COALESCE(p_answer,'')) WHEN '0' THEN 'A' WHEN '1' THEN 'B' WHEN '2' THEN 'C' WHEN '3' THEN 'D' WHEN '4' THEN 'E' ELSE upper(trim(COALESCE(p_answer,''))) END;
        IF v_answer NOT IN ('A','B','C','D','E') THEN RAISE EXCEPTION 'Geçersiz cevap seçeneği.'; END IF;
        IF v_elapsed>=25000 THEN v_elapsed:=25000; v_correct:=false; ELSE v_correct:=v_answer=upper(trim(v_snapshot.correct_answer)); END IF;
        INSERT INTO public.duel_answers(duel_id,question_id,user_id,answer,is_correct,response_time_ms,answered_at)
        VALUES(p_duel_id,p_question_id,v_user_id,v_answer,v_correct,v_elapsed,now()) ON CONFLICT(duel_id,question_id,user_id) DO NOTHING;
        GET DIAGNOSTICS v_inserted=ROW_COUNT;
        IF v_inserted=0 THEN SELECT da.is_correct INTO v_correct FROM public.duel_answers da WHERE da.duel_id=p_duel_id AND da.question_id=p_question_id AND da.user_id=v_user_id; END IF;
        SELECT * INTO v_progress FROM public.advance_authoritative_duel_locked(p_duel_id,v_elapsed>=25000) LIMIT 1;
        SELECT s.user_score,s.opponent_score INTO v_user_score,v_opponent_score FROM public.get_duel_scores(p_duel_id) s;
        RETURN QUERY SELECT v_correct,v_user_score,v_opponent_score,COALESCE(v_progress.duel_status,v_duel.status),COALESCE(v_progress.winner_id,v_duel.winner_id);
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.submit_duel_answer(uuid,uuid,text,integer) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.submit_duel_answer(uuid,uuid,text,integer) TO authenticated, service_role';
  END IF;
END $install$;

DO $install$
BEGIN
  IF to_regprocedure('public.finish_duel_reward_authoritative(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.finish_duel_reward_authoritative(p_duel_id uuid)
      RETURNS TABLE(duel_id uuid,winner_id uuid,winner_side text,reward_amount integer,rewarded boolean,rating_change integer,new_rating integer)
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE
        v_user_id uuid:=auth.uid(); v_duel public.duels%ROWTYPE; v_side text;
        v_p1 public.profiles%ROWTYPE; v_p2 public.profiles%ROWTYPE;
        v_p1_score numeric; v_p2_score numeric; v_expected1 numeric; v_expected2 numeric;
        v_delta1 integer; v_delta2 integer; v_after1 integer; v_after2 integer;
        v_reward1 integer:=0; v_reward2 integer:=0; v_balance1 integer; v_balance2 integer;
        v_outcome1 text; v_outcome2 text; v_existing public.duel_reward_results%ROWTYPE;
      BEGIN
        IF v_user_id IS NULL THEN RAISE EXCEPTION 'Oturum açmanız gerekiyor.'; END IF;
        SELECT d.* INTO v_duel FROM public.duels d
        WHERE d.id=p_duel_id AND (d.player_one_id=v_user_id OR d.player_two_id=v_user_id) FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Düello bulunamadı veya erişim yetkiniz yok.'; END IF;
        IF v_duel.status<>'finished' THEN RAISE EXCEPTION 'Düello henüz tamamlanmadı.'; END IF;
        SELECT r.* INTO v_existing FROM public.duel_reward_results r WHERE r.duel_id=p_duel_id AND r.user_id=v_user_id;
        IF FOUND THEN
          RETURN QUERY SELECT v_duel.id,v_duel.winner_id,v_duel.winner_side,v_existing.reward_amount,false,v_existing.rating_change,v_existing.rating_after; RETURN;
        END IF;
        IF v_duel.rewarded_at IS NOT NULL THEN
          SELECT p.duel_rating INTO v_after1 FROM public.profiles p WHERE p.id=v_user_id;
          RETURN QUERY SELECT v_duel.id,v_duel.winner_id,v_duel.winner_side,0,false,0,COALESCE(v_after1,1000); RETURN;
        END IF;
        v_side:=COALESCE(v_duel.winner_side,CASE WHEN v_duel.winner_id IS NULL THEN 'draw' WHEN v_duel.winner_id=v_duel.player_one_id THEN 'player_one' WHEN v_duel.winner_id=v_duel.player_two_id THEN 'player_two' ELSE NULL END);
        IF v_side IS NULL THEN RAISE EXCEPTION 'Düello sonucu authoritative olarak belirlenemedi.'; END IF;

        IF v_duel.opponent_type='system' THEN
          IF v_user_id<>v_duel.player_one_id THEN RAISE EXCEPTION 'Sistem düellosunda yetkisiz reward isteği.'; END IF;
          SELECT p.* INTO v_p1 FROM public.profiles p WHERE p.id=v_duel.player_one_id FOR UPDATE;
          IF NOT FOUND OR v_duel.system_opponent_rating IS NULL THEN RAISE EXCEPTION 'Sistem düellosu rating verisi eksik.'; END IF;
          v_p1_score:=CASE v_side WHEN 'player_one' THEN 1.0 WHEN 'draw' THEN 0.5 WHEN 'system' THEN 0.0 ELSE NULL END;
          IF v_p1_score IS NULL THEN RAISE EXCEPTION 'Geçersiz sistem düellosu sonucu: %',v_side; END IF;
          v_expected1:=1/(1+power(10,(v_duel.system_opponent_rating-COALESCE(v_p1.duel_rating,1000))/400.0));
          v_delta1:=round(32*(v_p1_score-v_expected1));
          v_after1:=GREATEST(0,COALESCE(v_p1.duel_rating,1000)+v_delta1);
          v_delta1:=v_after1-COALESCE(v_p1.duel_rating,1000);
          IF v_side='player_one' THEN v_reward1:=CASE WHEN COALESCE(v_p1.duel_wins,0)=0 THEN 5 ELSE 3 END; v_outcome1:='win';
          ELSIF v_side='draw' THEN v_reward1:=1; v_outcome1:='draw'; ELSE v_reward1:=0; v_outcome1:='loss'; END IF;
          UPDATE public.profiles SET credits=credits+v_reward1,
            duel_wins=duel_wins+CASE WHEN v_outcome1='win' THEN 1 ELSE 0 END,
            duel_draws=duel_draws+CASE WHEN v_outcome1='draw' THEN 1 ELSE 0 END,
            duel_losses=duel_losses+CASE WHEN v_outcome1='loss' THEN 1 ELSE 0 END,
            duel_rating=v_after1,updated_at=now()
          WHERE id=v_duel.player_one_id RETURNING credits INTO v_balance1;
          IF v_reward1>0 THEN
            INSERT INTO public.credit_transactions(user_id,amount,balance_after,transaction_type,description,source_id)
            VALUES(v_duel.player_one_id,v_reward1,v_balance1,'duel_reward',
              CASE v_outcome1 WHEN 'win' THEN CASE WHEN COALESCE(v_p1.duel_wins,0)=0 THEN 'Düello ilk galibiyet ödülü' ELSE 'Düello galibiyet ödülü' END ELSE 'Düello beraberlik ödülü' END,
              v_duel.id);
          END IF;
          INSERT INTO public.duel_reward_results(duel_id,user_id,outcome,reward_amount,rating_before,rating_after,rating_change)
          VALUES(v_duel.id,v_duel.player_one_id,v_outcome1,v_reward1,COALESCE(v_p1.duel_rating,1000),v_after1,v_delta1);
          UPDATE public.duels SET rewarded_at=now(),updated_at=now() WHERE id=v_duel.id AND rewarded_at IS NULL;
          RETURN QUERY SELECT v_duel.id,v_duel.winner_id,v_side,v_reward1,true,v_delta1,v_after1; RETURN;
        END IF;

        IF v_duel.player_two_id IS NULL THEN RAISE EXCEPTION 'İnsan düellosunda ikinci oyuncu eksik.'; END IF;
        PERFORM 1 FROM public.profiles p WHERE p.id IN(v_duel.player_one_id,v_duel.player_two_id) ORDER BY p.id FOR UPDATE;
        SELECT p.* INTO v_p1 FROM public.profiles p WHERE p.id=v_duel.player_one_id;
        SELECT p.* INTO v_p2 FROM public.profiles p WHERE p.id=v_duel.player_two_id;
        IF v_side='player_one' THEN
          v_p1_score:=1.0; v_p2_score:=0.0; v_outcome1:='win'; v_outcome2:='loss';
          v_reward1:=CASE WHEN COALESCE(v_p1.duel_wins,0)=0 THEN 5 ELSE 3 END;
        ELSIF v_side='player_two' THEN
          v_p1_score:=0.0; v_p2_score:=1.0; v_outcome1:='loss'; v_outcome2:='win';
          v_reward2:=CASE WHEN COALESCE(v_p2.duel_wins,0)=0 THEN 5 ELSE 3 END;
        ELSIF v_side='draw' THEN
          v_p1_score:=0.5; v_p2_score:=0.5; v_outcome1:='draw'; v_outcome2:='draw'; v_reward1:=1; v_reward2:=1;
        ELSE RAISE EXCEPTION 'Geçersiz insan düellosu sonucu: %',v_side; END IF;
        v_expected1:=1/(1+power(10,(COALESCE(v_p2.duel_rating,1000)-COALESCE(v_p1.duel_rating,1000))/400.0));
        v_expected2:=1-v_expected1;
        v_delta1:=round(32*(v_p1_score-v_expected1)); v_delta2:=round(32*(v_p2_score-v_expected2));
        v_after1:=GREATEST(0,COALESCE(v_p1.duel_rating,1000)+v_delta1); v_after2:=GREATEST(0,COALESCE(v_p2.duel_rating,1000)+v_delta2);
        v_delta1:=v_after1-COALESCE(v_p1.duel_rating,1000); v_delta2:=v_after2-COALESCE(v_p2.duel_rating,1000);
        UPDATE public.profiles SET credits=credits+v_reward1,
          duel_wins=duel_wins+CASE WHEN v_outcome1='win' THEN 1 ELSE 0 END,
          duel_draws=duel_draws+CASE WHEN v_outcome1='draw' THEN 1 ELSE 0 END,
          duel_losses=duel_losses+CASE WHEN v_outcome1='loss' THEN 1 ELSE 0 END,
          duel_rating=v_after1,updated_at=now() WHERE id=v_duel.player_one_id RETURNING credits INTO v_balance1;
        UPDATE public.profiles SET credits=credits+v_reward2,
          duel_wins=duel_wins+CASE WHEN v_outcome2='win' THEN 1 ELSE 0 END,
          duel_draws=duel_draws+CASE WHEN v_outcome2='draw' THEN 1 ELSE 0 END,
          duel_losses=duel_losses+CASE WHEN v_outcome2='loss' THEN 1 ELSE 0 END,
          duel_rating=v_after2,updated_at=now() WHERE id=v_duel.player_two_id RETURNING credits INTO v_balance2;
        IF v_reward1>0 THEN
          INSERT INTO public.credit_transactions(user_id,amount,balance_after,transaction_type,description,source_id)
          VALUES(v_duel.player_one_id,v_reward1,v_balance1,'duel_reward',CASE WHEN v_outcome1='draw' THEN 'Düello beraberlik ödülü' WHEN COALESCE(v_p1.duel_wins,0)=0 THEN 'Düello ilk galibiyet ödülü' ELSE 'Düello galibiyet ödülü' END,v_duel.id);
        END IF;
        IF v_reward2>0 THEN
          INSERT INTO public.credit_transactions(user_id,amount,balance_after,transaction_type,description,source_id)
          VALUES(v_duel.player_two_id,v_reward2,v_balance2,'duel_reward',CASE WHEN v_outcome2='draw' THEN 'Düello beraberlik ödülü' WHEN COALESCE(v_p2.duel_wins,0)=0 THEN 'Düello ilk galibiyet ödülü' ELSE 'Düello galibiyet ödülü' END,v_duel.id);
        END IF;
        INSERT INTO public.duel_reward_results(duel_id,user_id,outcome,reward_amount,rating_before,rating_after,rating_change) VALUES
          (v_duel.id,v_duel.player_one_id,v_outcome1,v_reward1,COALESCE(v_p1.duel_rating,1000),v_after1,v_delta1),
          (v_duel.id,v_duel.player_two_id,v_outcome2,v_reward2,COALESCE(v_p2.duel_rating,1000),v_after2,v_delta2);
        UPDATE public.duels SET rewarded_at=now(),updated_at=now() WHERE id=v_duel.id AND rewarded_at IS NULL;
        SELECT r.* INTO v_existing FROM public.duel_reward_results r WHERE r.duel_id=v_duel.id AND r.user_id=v_user_id;
        RETURN QUERY SELECT v_duel.id,v_duel.winner_id,v_side,v_existing.reward_amount,true,v_existing.rating_change,v_existing.rating_after;
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.finish_duel_reward_authoritative(uuid) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.finish_duel_reward_authoritative(uuid) TO authenticated, service_role';
  END IF;
END $install$;
