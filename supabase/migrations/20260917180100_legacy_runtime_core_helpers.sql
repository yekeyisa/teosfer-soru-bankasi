-- TEOSFER legacy runtime completeness: helper functions + triggers
-- Missing-only installation: production objects are not replaced.

DO $install$
BEGIN
  IF to_regprocedure('public.normalize_question_text(text)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.normalize_question_text(p_text text)
      RETURNS text
      LANGUAGE sql
      IMMUTABLE
      AS $body$
        SELECT lower(
          regexp_replace(
            trim(replace(coalesce(p_text, ''), chr(160), ' ')),
            '\s+',
            ' ',
            'g'
          )
        );
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.handle_new_user()') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.handle_new_user()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      AS $body$
      BEGIN
        INSERT INTO public.profiles (id, email, full_name, credits)
        VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name', 100);
        RETURN NEW;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.questions_set_normalized_text()') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.questions_set_normalized_text()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $body$
      BEGIN
        NEW.normalized_text := public.normalize_question_text(NEW.text);
        RETURN NEW;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.capture_test_session_question_snapshot()') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.capture_test_session_question_snapshot()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public', 'pg_temp'
      AS $body$
      BEGIN
        INSERT INTO public.test_session_question_snapshots (
          session_id, question_id, question_text, options, subject, correct_answer, explanation
        )
        SELECT NEW.session_id, NEW.question_id, q.text, q.options, q.subject,
               upper(btrim(q.correct_answer)), q.explanation
        FROM public.questions q
        WHERE q.id = NEW.question_id;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Session snapshot oluşturulamadı; soru bulunamadı.';
        END IF;

        RETURN NEW;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.set_test_session_updated_at()') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.set_test_session_updated_at()
      RETURNS trigger
      LANGUAGE plpgsql
      SET search_path TO 'public'
      AS $body$
      BEGIN
        NEW.updated_at = now();
        RETURN NEW;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.set_exam_tests_updated_at()') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.set_exam_tests_updated_at()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $body$
      BEGIN
        NEW.updated_at = now();
        RETURN NEW;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.prepare_duel_timestamps()') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.prepare_duel_timestamps()
      RETURNS trigger
      LANGUAGE plpgsql
      SET search_path TO 'public'
      AS $body$
      BEGIN
        IF NEW.status = 'waiting' THEN
          IF NEW.match_expires_at IS NULL THEN
            NEW.match_expires_at := COALESCE(NEW.created_at, now()) + interval '60 seconds';
          END IF;
        ELSIF NEW.status = 'matched' THEN
          NEW.question_started_at := NULL;
          NEW.match_expires_at := NULL;
        ELSIF NEW.status = 'active' THEN
          IF TG_OP = 'INSERT' THEN
            NEW.question_started_at := now();
          ELSIF OLD.status IS DISTINCT FROM NEW.status
             OR OLD.player_two_id IS DISTINCT FROM NEW.player_two_id THEN
            NEW.question_started_at := now();
          ELSE
            NEW.question_started_at := COALESCE(NEW.question_started_at, now());
          END IF;

          NEW.match_expires_at := NULL;
          IF NEW.player_one_last_seen_at IS NULL THEN
            NEW.player_one_last_seen_at := now();
          END IF;
          IF NEW.player_two_id IS NOT NULL AND NEW.player_two_last_seen_at IS NULL THEN
            NEW.player_two_last_seen_at := now();
          END IF;
        END IF;
        RETURN NEW;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.capture_duel_question_snapshot()') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.capture_duel_question_snapshot()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public', 'pg_temp'
      AS $body$
      DECLARE
        v_text text;
        v_options jsonb;
        v_correct text;
      BEGIN
        SELECT q.text, q.options, upper(trim(q.correct_answer))
        INTO v_text, v_options, v_correct
        FROM public.questions q
        WHERE q.id = NEW.question_id;

        IF NOT FOUND OR v_text IS NULL OR v_options IS NULL OR COALESCE(v_correct, '') = '' THEN
          RAISE EXCEPTION 'Düello sorusu snapshotlanamadı: %', NEW.question_id;
        END IF;

        INSERT INTO public.duel_question_snapshots (
          duel_question_id, duel_id, question_id, question_text, options, correct_answer
        )
        VALUES (NEW.id, NEW.duel_id, NEW.question_id, v_text, v_options, v_correct)
        ON CONFLICT (duel_question_id) DO NOTHING;
        RETURN NEW;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.guard_duel_question_immutability()') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.guard_duel_question_immutability()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public', 'pg_temp'
      AS $body$
      DECLARE
        v_duel_id uuid;
        v_status text;
      BEGIN
        IF TG_OP = 'DELETE' THEN
          v_duel_id := OLD.duel_id;
        ELSE
          v_duel_id := NEW.duel_id;
        END IF;

        SELECT d.status INTO v_status
        FROM public.duels d
        WHERE d.id = v_duel_id;

        IF v_status IN ('matched', 'active', 'finished') THEN
          RAISE EXCEPTION 'Eşleşmiş düellonun soru kümesi değiştirilemez.';
        END IF;

        IF TG_OP = 'DELETE' THEN
          RETURN OLD;
        END IF;
        RETURN NEW;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.prepare_authoritative_duel_question_set(uuid,text,uuid,uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.prepare_authoritative_duel_question_set(
        p_duel_id uuid,
        p_exam_type text,
        p_player_one_id uuid,
        p_player_two_id uuid DEFAULT NULL::uuid
      )
      RETURNS void
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public', 'pg_temp'
      AS $body$
      DECLARE
        v_exam_type text := upper(trim(p_exam_type));
        v_count integer := 0;
        v_needed integer := 0;
        v_eligible integer := 0;
      BEGIN
        IF v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
          RAISE EXCEPTION 'Geçersiz düello sınav türü.';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM public.duels d
          WHERE d.id = p_duel_id AND d.status = 'waiting'
        ) THEN
          RAISE EXCEPTION 'Düello soru seti yalnız waiting aşamasında hazırlanabilir.';
        END IF;

        SELECT count(DISTINCT q.id)::integer
        INTO v_eligible
        FROM public.questions q
        JOIN public.question_exam_eligibility qe ON qe.question_id = q.id
        WHERE q.is_active = true
          AND upper(trim(qe.exam_type)) = v_exam_type
          AND COALESCE(q.tags, ARRAY[]::text[]) @> ARRAY['duello-uygun']::text[]
          AND length(trim(q.text)) <= 220;

        IF COALESCE(v_eligible, 0) < 10 THEN
          RAISE EXCEPTION '% düellosu için 10 uygun soru bulunamadı. Mevcut: %.',
            v_exam_type, COALESCE(v_eligible, 0);
        END IF;

        DELETE FROM public.duel_system_answers WHERE duel_id = p_duel_id;
        DELETE FROM public.duel_questions WHERE duel_id = p_duel_id;

        INSERT INTO public.duel_questions (duel_id, question_id, order_no)
        SELECT p_duel_id, q.id, row_number() OVER (ORDER BY random())::integer
        FROM public.questions q
        WHERE q.is_active = true
          AND length(trim(q.text)) <= 220
          AND COALESCE(q.tags, ARRAY[]::text[]) @> ARRAY['duello-uygun']::text[]
          AND EXISTS (
            SELECT 1 FROM public.question_exam_eligibility qe
            WHERE qe.question_id = q.id AND upper(trim(qe.exam_type)) = v_exam_type
          )
          AND NOT EXISTS (
            SELECT 1
            FROM public.duel_questions old_dq
            JOIN public.duels old_d ON old_d.id = old_dq.duel_id
            WHERE old_d.id <> p_duel_id
              AND old_dq.question_id = q.id
              AND (
                old_d.player_one_id = p_player_one_id
                OR old_d.player_two_id = p_player_one_id
                OR (
                  p_player_two_id IS NOT NULL
                  AND (old_d.player_one_id = p_player_two_id OR old_d.player_two_id = p_player_two_id)
                )
              )
          )
        ORDER BY random()
        LIMIT 10;

        SELECT count(*)::integer INTO v_count
        FROM public.duel_questions dq WHERE dq.duel_id = p_duel_id;
        v_needed := 10 - v_count;

        IF v_needed > 0 THEN
          INSERT INTO public.duel_questions (duel_id, question_id, order_no)
          SELECT p_duel_id, q.id,
                 v_count + row_number() OVER (ORDER BY random())::integer
          FROM public.questions q
          WHERE q.is_active = true
            AND length(trim(q.text)) <= 220
            AND COALESCE(q.tags, ARRAY[]::text[]) @> ARRAY['duello-uygun']::text[]
            AND EXISTS (
              SELECT 1 FROM public.question_exam_eligibility qe
              WHERE qe.question_id = q.id AND upper(trim(qe.exam_type)) = v_exam_type
            )
            AND NOT EXISTS (
              SELECT 1 FROM public.duel_questions dq
              WHERE dq.duel_id = p_duel_id AND dq.question_id = q.id
            )
          ORDER BY random()
          LIMIT v_needed;
        END IF;

        SELECT count(*)::integer INTO v_count
        FROM public.duel_questions dq WHERE dq.duel_id = p_duel_id;
        IF v_count <> 10 THEN
          RAISE EXCEPTION 'Düello için tam 10 soru oluşturulamadı. Seçilen: %.', v_count;
        END IF;

        IF (
          SELECT count(*) FROM public.duel_question_snapshots dqs WHERE dqs.duel_id = p_duel_id
        ) <> 10 THEN
          RAISE EXCEPTION 'Düello snapshot seti tam oluşturulamadı.';
        END IF;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.advance_authoritative_duel_locked(uuid,boolean)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.advance_authoritative_duel_locked(
        p_duel_id uuid,
        p_force_timeout boolean DEFAULT false
      )
      RETURNS TABLE(duel_status text, current_question integer, winner_id uuid, winner_side text)
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public', 'pg_temp'
      AS $body$
      DECLARE
        v_duel public.duels%ROWTYPE;
        v_question_id uuid;
        v_ready boolean := false;
        v_now timestamptz := now();
        v_score_one integer := 0;
        v_score_two integer := 0;
        v_next_question_id uuid;
      BEGIN
        SELECT d.* INTO v_duel FROM public.duels d
        WHERE d.id = p_duel_id FOR UPDATE;

        IF NOT FOUND OR v_duel.status <> 'active' THEN
          RETURN QUERY SELECT COALESCE(v_duel.status, 'cancelled'), COALESCE(v_duel.current_question, 1),
                              v_duel.winner_id, v_duel.winner_side;
          RETURN;
        END IF;

        SELECT dq.question_id INTO v_question_id
        FROM public.duel_questions dq
        WHERE dq.duel_id = p_duel_id AND dq.order_no = v_duel.current_question;

        IF v_question_id IS NULL THEN
          UPDATE public.duels SET status='cancelled', finished_at=v_now, updated_at=v_now
          WHERE id=p_duel_id;
          RETURN QUERY SELECT 'cancelled'::text, v_duel.current_question, NULL::uuid, NULL::text;
          RETURN;
        END IF;

        IF v_duel.opponent_type = 'system' THEN
          UPDATE public.duel_system_answers dsa
          SET answered_at = COALESCE(dsa.answer_due_at, v_now)
          WHERE dsa.duel_id=p_duel_id AND dsa.question_id=v_question_id
            AND dsa.answered_at IS NULL
            AND (p_force_timeout OR (dsa.answer_due_at IS NOT NULL AND dsa.answer_due_at <= v_now));

          IF p_force_timeout AND NOT EXISTS (
            SELECT 1 FROM public.duel_answers da
            WHERE da.duel_id=p_duel_id AND da.question_id=v_question_id
              AND da.user_id=v_duel.player_one_id
          ) THEN
            INSERT INTO public.duel_answers
              (duel_id,question_id,user_id,answer,is_correct,response_time_ms,answered_at)
            VALUES (p_duel_id,v_question_id,v_duel.player_one_id,'',false,25000,v_now)
            ON CONFLICT (duel_id,question_id,user_id) DO NOTHING;
          END IF;

          v_ready := EXISTS (
            SELECT 1 FROM public.duel_answers da
            WHERE da.duel_id=p_duel_id AND da.question_id=v_question_id
              AND da.user_id=v_duel.player_one_id
          ) AND EXISTS (
            SELECT 1 FROM public.duel_system_answers dsa
            WHERE dsa.duel_id=p_duel_id AND dsa.question_id=v_question_id
              AND dsa.answered_at IS NOT NULL
          );
        ELSE
          IF p_force_timeout THEN
            INSERT INTO public.duel_answers
              (duel_id,question_id,user_id,answer,is_correct,response_time_ms,answered_at)
            SELECT p_duel_id,v_question_id,u.user_id,'',false,25000,v_now
            FROM (VALUES (v_duel.player_one_id),(v_duel.player_two_id)) u(user_id)
            WHERE u.user_id IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM public.duel_answers da
                WHERE da.duel_id=p_duel_id AND da.question_id=v_question_id
                  AND da.user_id=u.user_id
              )
            ON CONFLICT (duel_id,question_id,user_id) DO NOTHING;
          END IF;

          v_ready := v_duel.player_two_id IS NOT NULL AND (
            SELECT count(*) FROM public.duel_answers da
            WHERE da.duel_id=p_duel_id AND da.question_id=v_question_id
              AND da.user_id IN (v_duel.player_one_id,v_duel.player_two_id)
          ) = 2;
        END IF;

        IF NOT v_ready THEN
          RETURN QUERY SELECT v_duel.status,v_duel.current_question,v_duel.winner_id,v_duel.winner_side;
          RETURN;
        END IF;

        SELECT COALESCE(sum(CASE WHEN da.is_correct THEN 20 ELSE 0 END),0)::integer
        INTO v_score_one
        FROM public.duel_answers da
        JOIN public.duel_questions dq ON dq.duel_id=da.duel_id AND dq.question_id=da.question_id
        WHERE da.duel_id=p_duel_id AND da.user_id=v_duel.player_one_id;

        IF v_duel.opponent_type='system' THEN
          SELECT COALESCE(sum(CASE WHEN dsa.is_correct THEN 20 ELSE 0 END),0)::integer
          INTO v_score_two
          FROM public.duel_system_answers dsa
          JOIN public.duel_questions dq ON dq.duel_id=dsa.duel_id AND dq.question_id=dsa.question_id
          WHERE dsa.duel_id=p_duel_id AND dsa.answered_at IS NOT NULL;
        ELSE
          SELECT COALESCE(sum(CASE WHEN da.is_correct THEN 20 ELSE 0 END),0)::integer
          INTO v_score_two
          FROM public.duel_answers da
          JOIN public.duel_questions dq ON dq.duel_id=da.duel_id AND dq.question_id=da.question_id
          WHERE da.duel_id=p_duel_id AND da.user_id=v_duel.player_two_id;
        END IF;

        IF v_duel.current_question >= v_duel.total_questions THEN
          IF v_score_one > v_score_two THEN
            UPDATE public.duels SET status='finished',winner_id=v_duel.player_one_id,
              winner_side='player_one',finished_at=v_now,updated_at=v_now WHERE id=p_duel_id;
            RETURN QUERY SELECT 'finished'::text,v_duel.current_question,v_duel.player_one_id,'player_one'::text;
          ELSIF v_score_two > v_score_one THEN
            IF v_duel.opponent_type='system' THEN
              UPDATE public.duels SET status='finished',winner_id=NULL,winner_side='system',
                finished_at=v_now,updated_at=v_now WHERE id=p_duel_id;
              RETURN QUERY SELECT 'finished'::text,v_duel.current_question,NULL::uuid,'system'::text;
            ELSE
              UPDATE public.duels SET status='finished',winner_id=v_duel.player_two_id,winner_side='player_two',
                finished_at=v_now,updated_at=v_now WHERE id=p_duel_id;
              RETURN QUERY SELECT 'finished'::text,v_duel.current_question,v_duel.player_two_id,'player_two'::text;
            END IF;
          ELSE
            UPDATE public.duels SET status='finished',winner_id=NULL,winner_side='draw',
              finished_at=v_now,updated_at=v_now WHERE id=p_duel_id;
            RETURN QUERY SELECT 'finished'::text,v_duel.current_question,NULL::uuid,'draw'::text;
          END IF;
          RETURN;
        END IF;

        UPDATE public.duels
        SET current_question=v_duel.current_question+1,question_started_at=v_now,updated_at=v_now
        WHERE id=p_duel_id;

        IF v_duel.opponent_type='system' THEN
          SELECT dq.question_id INTO v_next_question_id
          FROM public.duel_questions dq
          WHERE dq.duel_id=p_duel_id AND dq.order_no=v_duel.current_question+1;

          UPDATE public.duel_system_answers dsa
          SET answer_due_at=v_now + make_interval(secs => dsa.response_time_ms::double precision / 1000.0)
          WHERE dsa.duel_id=p_duel_id AND dsa.question_id=v_next_question_id AND dsa.answered_at IS NULL;
        END IF;

        RETURN QUERY SELECT 'active'::text,v_duel.current_question+1,NULL::uuid,NULL::text;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

DO $install$
BEGIN
  IF to_regprocedure('public.start_system_duel_if_unmatched(uuid)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.start_system_duel_if_unmatched(p_duel_id uuid)
      RETURNS TABLE(duel_id uuid, status text, total_questions integer, current_question integer,
                    player_one_id uuid, player_two_id uuid, exam_type text)
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public', 'pg_temp'
      AS $body$
      #variable_conflict use_column
      DECLARE
        v_duel public.duels%ROWTYPE;
        v_p1 public.profiles%ROWTYPE;
        v_bot_names text[] := ARRAY['Demir Hoca','Hafız Ahmet','Fıkıh Ustası','Kelam Muallimi','Hadis Rehberi'];
        v_bot_name text;
        v_bot_rating integer;
        v_bot_accuracy numeric;
        v_seed text;
        v_q_count integer := 0;
      BEGIN
        SELECT * INTO v_duel FROM public.duels d WHERE d.id=p_duel_id FOR UPDATE;
        IF NOT FOUND THEN RETURN; END IF;

        IF v_duel.status <> 'waiting' THEN
          RETURN QUERY SELECT v_duel.id,v_duel.status,v_duel.total_questions,v_duel.current_question,
                              v_duel.player_one_id,v_duel.player_two_id,v_duel.exam_type;
          RETURN;
        END IF;

        SELECT * INTO v_p1 FROM public.profiles p WHERE p.id=v_duel.player_one_id;
        v_bot_name := v_bot_names[1 + abs(hashtextextended(v_duel.id::text,0) % array_length(v_bot_names,1))];
        v_bot_rating := GREATEST(800,LEAST(1800,COALESCE(v_p1.duel_rating,1000)
          + (abs(hashtextextended(v_duel.id::text || ':r',0) % 101) - 50)::integer));
        v_bot_accuracy := GREATEST(40.0,LEAST(85.0,50.0 + ((v_bot_rating - 1000) / 20.0)));
        v_seed := v_duel.id::text || ':' || v_bot_rating::text;

        SELECT count(*) INTO v_q_count FROM public.duel_questions dq WHERE dq.duel_id=v_duel.id;
        IF v_q_count < 10 THEN
          INSERT INTO public.duel_questions (duel_id,question_id,order_no)
          SELECT v_duel.id,q.id,row_number() OVER ()
          FROM (
            SELECT q_sub.id
            FROM public.questions q_sub
            JOIN public.question_exam_eligibility qe ON qe.question_id=q_sub.id
            WHERE q_sub.is_active=true
              AND upper(trim(qe.exam_type))=upper(trim(v_duel.exam_type))
              AND COALESCE(q_sub.tags,ARRAY[]::text[]) @> ARRAY['duello-uygun']::text[]
              AND length(trim(q_sub.text)) <= 220
            ORDER BY hashtextextended(v_seed || ':' || q_sub.id::text,0)
            LIMIT 10
          ) q
          ON CONFLICT (duel_id,order_no) DO NOTHING;
        END IF;

        INSERT INTO public.duel_system_answers
          (duel_id,question_id,answer,is_correct,response_time_ms,answer_due_at,answered_at)
        SELECT v_duel.id,dqs.question_id,
          CASE WHEN (
            abs(hashtextextended(v_seed || ':' || dqs.question_id::text || ':correct',0) % 100000)::numeric / 100000
          ) < (v_bot_accuracy/100)
          THEN upper(trim(dqs.correct_answer))
          ELSE CASE WHEN upper(trim(dqs.correct_answer))='A' THEN 'B' ELSE 'A' END END,
          (abs(hashtextextended(v_seed || ':' || dqs.question_id::text || ':correct',0) % 100000)::numeric / 100000)
            < (v_bot_accuracy/100),
          5000 + abs(hashtextextended(v_seed || ':' || dqs.question_id::text || ':time',0) % 12001)::integer,
          NULL,NULL
        FROM public.duel_question_snapshots dqs
        WHERE dqs.duel_id=v_duel.id
        ON CONFLICT (duel_id,question_id) DO UPDATE SET
          answer=EXCLUDED.answer,is_correct=EXCLUDED.is_correct,response_time_ms=EXCLUDED.response_time_ms,
          answer_due_at=NULL,answered_at=NULL;

        UPDATE public.duels d
        SET opponent_type='system',system_opponent_name=v_bot_name,system_opponent_rating=v_bot_rating,
            status='matched',updated_at=clock_timestamp()
        WHERE d.id=v_duel.id;

        RETURN QUERY SELECT v_duel.id,'matched'::text,v_duel.total_questions,v_duel.current_question,
                            v_duel.player_one_id,NULL::uuid,v_duel.exam_type;
      END;
      $body$;
    $ddl$;
  END IF;
END
$install$;

-- Install the legacy triggers only when missing.
DO $triggers$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='on_auth_user_created' AND NOT tgisinternal) THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_questions_set_normalized_text' AND NOT tgisinternal) THEN
    CREATE TRIGGER trg_questions_set_normalized_text
      BEFORE INSERT OR UPDATE OF text ON public.questions
      FOR EACH ROW EXECUTE FUNCTION public.questions_set_normalized_text();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_capture_test_session_question_snapshot' AND NOT tgisinternal) THEN
    CREATE TRIGGER trg_capture_test_session_question_snapshot
      AFTER INSERT ON public.test_session_questions
      FOR EACH ROW EXECUTE FUNCTION public.capture_test_session_question_snapshot();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_test_session_updated_at' AND NOT tgisinternal) THEN
    CREATE TRIGGER trg_test_session_updated_at
      BEFORE UPDATE ON public.test_sessions
      FOR EACH ROW EXECUTE FUNCTION public.set_test_session_updated_at();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_exam_tests_updated_at' AND NOT tgisinternal) THEN
    CREATE TRIGGER trg_exam_tests_updated_at
      BEFORE UPDATE ON public.exam_tests
      FOR EACH ROW EXECUTE FUNCTION public.set_exam_tests_updated_at();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_capture_duel_question_snapshot' AND NOT tgisinternal) THEN
    CREATE TRIGGER trg_capture_duel_question_snapshot
      AFTER INSERT ON public.duel_questions
      FOR EACH ROW EXECUTE FUNCTION public.capture_duel_question_snapshot();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_guard_duel_questions_immutable' AND NOT tgisinternal) THEN
    CREATE TRIGGER trg_guard_duel_questions_immutable
      BEFORE DELETE OR UPDATE ON public.duel_questions
      FOR EACH ROW EXECUTE FUNCTION public.guard_duel_question_immutability();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_prepare_duel_timestamps' AND NOT tgisinternal) THEN
    CREATE TRIGGER trg_prepare_duel_timestamps
      BEFORE INSERT OR UPDATE OF status, player_two_id ON public.duels
      FOR EACH ROW EXECUTE FUNCTION public.prepare_duel_timestamps();
  END IF;
END
$triggers$;
