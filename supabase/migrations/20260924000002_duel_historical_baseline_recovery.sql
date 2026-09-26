-- ============================================================================
-- TEOSFER — Historical Duel Baseline Recovery
--
-- Bu migration, daha önce Supabase SQL Editor üzerinden manuel olarak kurulmuş
-- Duel Phase 1 / Phase 2 / Phase 3 yapısını migration zincirine geri kazandırır.
--
-- Fresh/local database reset için gereklidir.
--
-- ÖNEMLİ:
-- Mevcut bir duel şeması üzerinde çalıştırılmamalıdır.
-- Production zaten bu nesnelere sahiptir; production migration history
-- ayrıca repair edilmelidir.
-- ============================================================================

DO $guard$
BEGIN
  IF to_regclass('public.duel_matches') IS NOT NULL
     OR to_regclass('public.duel_participants') IS NOT NULL
     OR to_regclass('public.duel_rounds') IS NOT NULL
     OR to_regnamespace('duel_private') IS NOT NULL THEN
    RAISE EXCEPTION
      'Historical duel baseline cannot run on an existing duel schema. Repair migration history instead.';
  END IF;
END
$guard$;
-- TEOSFER Live Duel / phase 1. Run as project owner in Supabase SQL Editor.
-- Assumes public.profiles.id and public.questions.id are uuid.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.profiles'::regclass AND attname = 'id'
      AND atttypid = 'uuid'::regtype AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.questions'::regclass AND attname = 'id'
      AND atttypid = 'uuid'::regtype AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'Expected UUID id columns on profiles and questions; adapt migration to actual schema';
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS duel_private;
REVOKE ALL ON SCHEMA duel_private FROM PUBLIC, anon, authenticated;

CREATE TABLE public.duel_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_type text NOT NULL CHECK (exam_type IN ('DKAB', 'DHBT', 'MBSTS')),
  status text NOT NULL DEFAULT 'searching'
    CHECK (status IN ('searching', 'in_progress', 'completed', 'cancelled')),
  question_count smallint NOT NULL DEFAULT 5 CHECK (question_count = 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  CONSTRAINT duel_match_state_times CHECK (
    (status = 'searching' AND started_at IS NULL AND completed_at IS NULL AND cancelled_at IS NULL)
    OR (status = 'in_progress' AND started_at IS NOT NULL AND completed_at IS NULL AND cancelled_at IS NULL)
    OR (status = 'completed' AND started_at IS NOT NULL AND completed_at IS NOT NULL AND cancelled_at IS NULL)
    OR (status = 'cancelled' AND completed_at IS NULL AND cancelled_at IS NOT NULL)
  )
);

CREATE TABLE public.duel_participants (
  match_id uuid NOT NULL REFERENCES public.duel_matches(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  slot smallint NOT NULL CHECK (slot IN (1, 2)),
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  remaining_ms integer CHECK (remaining_ms IS NULL OR remaining_ms >= 0),
  joined_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  PRIMARY KEY (match_id, user_id),
  UNIQUE (match_id, slot)
);

-- Public metadata contains no text, options, correct answer, or explanation.
CREATE TABLE public.duel_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.duel_matches(id) ON DELETE RESTRICT,
  round_no smallint NOT NULL CHECK (round_no BETWEEN 1 AND 5),
  opens_at timestamptz,
  closes_at timestamptz,
  UNIQUE (match_id, round_no),
  UNIQUE (id, match_id),
  CHECK (closes_at IS NULL OR (opens_at IS NOT NULL AND closes_at > opens_at))
);

-- Match-specific question material is held outside the exposed public schema.
-- Populate only through a later trusted server function, before starting rounds.
CREATE TABLE duel_private.round_content (
  round_id uuid PRIMARY KEY REFERENCES public.duel_rounds(id) ON DELETE RESTRICT,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  question_text text NOT NULL,
  options jsonb NOT NULL,
  correct_answer text NOT NULL CHECK (correct_answer IN ('A', 'B', 'C', 'D', 'E')),
  explanation text,
  UNIQUE (question_id, round_id)
);

-- No client SELECT/INSERT/UPDATE/DELETE on this table. A later trusted RPC
-- checks round membership, deadlines and replay before writing a single answer.
CREATE TABLE duel_private.answers (
  match_id uuid NOT NULL,
  round_id uuid NOT NULL,
  user_id uuid NOT NULL,
  selected_option text NOT NULL CHECK (selected_option IN ('A', 'B', 'C', 'D', 'E')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  is_correct boolean NOT NULL,
  points_awarded integer NOT NULL CHECK (points_awarded >= 0),
  PRIMARY KEY (round_id, user_id),
  FOREIGN KEY (round_id, match_id) REFERENCES public.duel_rounds(id, match_id) ON DELETE RESTRICT,
  FOREIGN KEY (match_id, user_id) REFERENCES public.duel_participants(match_id, user_id) ON DELETE RESTRICT
);

CREATE INDEX duel_search_queue_idx ON public.duel_matches (exam_type, created_at, id)
  WHERE status = 'searching';
CREATE INDEX duel_participant_user_idx ON public.duel_participants (user_id, match_id);
CREATE INDEX duel_rounds_match_idx ON public.duel_rounds (match_id, round_no);

ALTER TABLE public.duel_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE duel_private.round_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE duel_private.answers ENABLE ROW LEVEL SECURITY;

-- All client access is through specifically reviewed RPCs; there are no table policies.
REVOKE ALL ON public.duel_matches, public.duel_participants, public.duel_rounds
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON duel_private.round_content, duel_private.answers
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.find_or_create_duel_match()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_exam text;
  v_lives integer;
  v_match uuid;
  v_status text;
  v_match_exam text;
  v_opponent uuid;
  v_count integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  -- Lock order: user, then exam queue. Serializes repeated user requests and
  -- concurrent joins to the same exam queue, including across server instances.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 489017));

  SELECT p.exam_type::text, p.duel_lives
    INTO v_exam, v_lives
    FROM public.profiles AS p
   WHERE p.id = v_user;
  IF NOT FOUND OR v_exam IS NULL OR v_exam NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Valid exam profile required';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('duel-exam:' || v_exam, 489018));

  -- Expire stale empty-wait rooms; no lives are spent on waiting rooms.
  UPDATE public.duel_matches AS m
     SET status = 'cancelled', cancelled_at = now()
   WHERE m.status = 'searching'
     AND m.exam_type = v_exam
     AND m.created_at < now() - interval '2 minutes';

  SELECT m.id, m.status, m.exam_type INTO v_match, v_status, v_match_exam
    FROM public.duel_participants AS p
    JOIN public.duel_matches AS m ON m.id = p.match_id
   WHERE p.user_id = v_user AND m.status IN ('searching', 'in_progress')
   ORDER BY m.created_at DESC, m.id
   LIMIT 1;
  IF FOUND THEN
    SELECT p.user_id INTO v_opponent
      FROM public.duel_participants AS p
     WHERE p.match_id = v_match AND p.user_id <> v_user;
    SELECT count(*) INTO v_count FROM public.duel_participants WHERE match_id = v_match;
    RETURN pg_catalog.jsonb_build_object('match_id', v_match, 'status', v_status,
      'exam_type', v_match_exam, 'participant_count', v_count, 'opponent_user_id', v_opponent);
  END IF;

  IF v_lives IS NULL OR v_lives < 1 THEN
    RAISE EXCEPTION 'No duel lives available';
  END IF;

  SELECT m.id INTO v_match
    FROM public.duel_matches AS m
    JOIN public.duel_participants AS p ON p.match_id = m.id AND p.slot = 1
   WHERE m.status = 'searching' AND m.exam_type = v_exam
     AND p.user_id <> v_user
     AND m.created_at >= now() - interval '2 minutes'
     AND NOT EXISTS (
       SELECT 1 FROM public.duel_participants AS second
        WHERE second.match_id = m.id AND second.slot = 2
     )
   ORDER BY m.created_at, m.id
   LIMIT 1
   FOR UPDATE OF m SKIP LOCKED;

  IF v_match IS NOT NULL THEN
    INSERT INTO public.duel_participants (match_id, user_id, slot)
      VALUES (v_match, v_user, 2);
    UPDATE public.duel_matches
       SET status = 'in_progress', started_at = now()
     WHERE id = v_match AND status = 'searching';
    SELECT p.user_id INTO v_opponent
      FROM public.duel_participants AS p
     WHERE p.match_id = v_match AND p.slot = 1;
    RETURN pg_catalog.jsonb_build_object('match_id', v_match, 'status', 'in_progress',
      'exam_type', v_exam, 'participant_count', 2, 'opponent_user_id', v_opponent);
  END IF;

  INSERT INTO public.duel_matches (exam_type) VALUES (v_exam) RETURNING id INTO v_match;
  INSERT INTO public.duel_participants (match_id, user_id, slot)
    VALUES (v_match, v_user, 1);
  RETURN pg_catalog.jsonb_build_object('match_id', v_match, 'status', 'searching',
    'exam_type', v_exam, 'participant_count', 1, 'opponent_user_id', NULL);
END;
$function$;

REVOKE ALL ON FUNCTION public.find_or_create_duel_match() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_or_create_duel_match() TO authenticated;

COMMIT;
-- TEOSFER Live Duel / phase 2. Apply once, after duel_phase1.sql.
-- SQL Editor owner must be postgres (the existing profile authority trigger trusts it).
-- No client may execute functions in duel_private or SELECT its tables.
BEGIN;

DO $$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run as postgres: profile authority guard requires postgres owner';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='questions'
                   AND column_name='is_active' AND data_type='boolean')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='questions'
                   AND column_name='options' AND data_type IN ('json', 'jsonb'))
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='questions'
                   AND column_name='correct_answer')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='questions'
                   AND column_name='explanation')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='question_exam_eligibility'
                   AND column_name='question_id')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='question_exam_eligibility'
                   AND column_name='exam_type') THEN
    RAISE EXCEPTION 'Questions / question_exam_eligibility schema differs; inspect before migrating';
  END IF;
END $$;

-- The caller already holds FOR UPDATE on the match row. Do not expose this
-- internal function through the Data API. Advances on two answers or timeout.
CREATE OR REPLACE FUNCTION duel_private.advance_match_locked(p_match_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_match public.duel_matches%ROWTYPE;
  v_current public.duel_rounds%ROWTYPE;
  v_next_id uuid;
  v_answers integer;
  v_open timestamptz;
  v_now timestamptz;
BEGIN
  LOOP
    SELECT * INTO v_match FROM public.duel_matches WHERE id=p_match_id FOR UPDATE;
    IF NOT FOUND OR v_match.status <> 'in_progress' THEN RETURN; END IF;
    SELECT * INTO v_current FROM public.duel_rounds
     WHERE match_id=p_match_id AND opens_at IS NOT NULL
     ORDER BY round_no DESC LIMIT 1;
    IF NOT FOUND THEN RETURN; END IF;
    SELECT count(*) INTO v_answers FROM duel_private.answers WHERE round_id=v_current.id;
    v_now := pg_catalog.clock_timestamp();
    IF v_answers < 2 AND v_now < v_current.closes_at THEN RETURN; END IF;
    IF v_current.round_no = v_match.question_count THEN
      UPDATE public.duel_participants SET finished_at=v_now, remaining_ms=0
       WHERE match_id=p_match_id AND finished_at IS NULL;
      UPDATE public.duel_matches SET status='completed', completed_at=v_now
       WHERE id=p_match_id AND status='in_progress';
      RETURN;
    END IF;
    SELECT id INTO v_next_id FROM public.duel_rounds
     WHERE match_id=p_match_id AND round_no=v_current.round_no+1;
    IF v_next_id IS NULL THEN
      RAISE EXCEPTION 'Duel rounds incomplete';
    END IF;
    -- Early resolution starts next round now. An expired round retains its
    -- original deadline, so multiple unattended rounds can expire in one call.
    v_open := CASE WHEN v_answers=2 AND v_now < v_current.closes_at
                   THEN v_now ELSE v_current.closes_at END;
    UPDATE public.duel_rounds SET opens_at=v_open,
      closes_at=v_open+interval '25 seconds'
     WHERE id=v_next_id AND opens_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Next round was already opened'; END IF;
    UPDATE public.duel_participants SET remaining_ms=25000
     WHERE match_id=p_match_id AND finished_at IS NULL;
  END LOOP;
END
$fn$;
REVOKE ALL ON FUNCTION duel_private.advance_match_locked(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_duel_match(p_match_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_match public.duel_matches%ROWTYPE;
  v_count integer;
  v_debited integer;
  v_round_no integer := 0;
  v_question record;
  v_round_id uuid;
  v_started timestamptz;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_match FROM public.duel_matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.duel_participants
                 WHERE match_id=p_match_id AND user_id=v_user) THEN
    RAISE EXCEPTION 'Not a match participant';
  END IF;
  IF v_match.status <> 'in_progress' THEN RAISE EXCEPTION 'Match is not ready'; END IF;
  SELECT count(*) INTO v_count FROM public.duel_participants WHERE match_id=p_match_id;
  IF v_count <> 2 THEN RAISE EXCEPTION 'Two participants required'; END IF;
  SELECT count(*) INTO v_count FROM public.duel_rounds WHERE match_id=p_match_id;
  IF v_count = v_match.question_count THEN
    RETURN pg_catalog.jsonb_build_object('match_id',p_match_id,'status','in_progress',
      'started',true);
  END IF;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Partial duel setup'; END IF;

  -- A single atomic UPDATE either debits BOTH participants or rolls back.
  UPDATE public.profiles AS profile SET duel_lives=profile.duel_lives-1
   WHERE profile.id IN (SELECT user_id FROM public.duel_participants WHERE match_id=p_match_id)
     AND profile.duel_lives >= 1;
  GET DIAGNOSTICS v_debited = ROW_COUNT;
  IF v_debited <> 2 THEN RAISE EXCEPTION 'Insufficient duel lives'; END IF;

  FOR v_question IN
    SELECT q.id, q.text, q.options::jsonb AS options,
           q.correct_answer::text AS correct_answer, q.explanation::text AS explanation
      FROM public.questions AS q
     WHERE q.is_active IS TRUE
       AND q.text IS NOT NULL AND q.options IS NOT NULL
       AND upper(btrim(q.correct_answer::text)) IN ('A','B','C','D','E')
       AND EXISTS (
         SELECT 1 FROM public.question_exam_eligibility AS qe
          WHERE qe.question_id=q.id AND qe.exam_type::text=v_match.exam_type
       )
     ORDER BY pg_catalog.random(), q.id
     LIMIT 5
  LOOP
    v_round_no := v_round_no+1;
    INSERT INTO public.duel_rounds(match_id,round_no)
      VALUES (p_match_id,v_round_no) RETURNING id INTO v_round_id;
    INSERT INTO duel_private.round_content
      (round_id,question_id,question_text,options,correct_answer,explanation)
      VALUES (v_round_id,v_question.id,v_question.text,v_question.options,
        upper(btrim(v_question.correct_answer)),v_question.explanation);
  END LOOP;
  IF v_round_no <> v_match.question_count THEN
    RAISE EXCEPTION 'Five eligible questions required';
  END IF;
  v_started := pg_catalog.clock_timestamp();
  UPDATE public.duel_rounds SET opens_at=v_started,
    closes_at=v_started+interval '25 seconds'
   WHERE match_id=p_match_id AND round_no=1;
  UPDATE public.duel_participants SET remaining_ms=25000 WHERE match_id=p_match_id;
  RETURN pg_catalog.jsonb_build_object('match_id',p_match_id,'status','in_progress',
    'started',true);
END
$fn$;
REVOKE ALL ON FUNCTION public.start_duel_match(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_duel_match(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_duel_current_round(p_match_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_match public.duel_matches%ROWTYPE;
  v_round public.duel_rounds%ROWTYPE;
  v_text text;
  v_options jsonb;
  v_scores jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_match FROM public.duel_matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.duel_participants
                 WHERE match_id=p_match_id AND user_id=v_user) THEN
    RAISE EXCEPTION 'Not a match participant';
  END IF;
  IF v_match.status='in_progress' THEN
    PERFORM duel_private.advance_match_locked(p_match_id);
    SELECT * INTO v_match FROM public.duel_matches WHERE id=p_match_id;
  END IF;
  SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('user_id',user_id,
           'score',score) ORDER BY slot) INTO v_scores
    FROM public.duel_participants WHERE match_id=p_match_id;
  IF v_match.status <> 'in_progress' THEN
    RETURN pg_catalog.jsonb_build_object('status',v_match.status,'scores',v_scores);
  END IF;
  SELECT * INTO v_round FROM public.duel_rounds
   WHERE match_id=p_match_id AND opens_at IS NOT NULL
   ORDER BY round_no DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('status','preparing','scores',v_scores);
  END IF;
  SELECT question_text, options INTO v_text, v_options
    FROM duel_private.round_content WHERE round_id=v_round.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Round content missing'; END IF;
  RETURN pg_catalog.jsonb_build_object('status','in_progress',
    'round_id',v_round.id,'round_no',v_round.round_no,
    'question_text',v_text,'options',v_options,
    'opens_at',v_round.opens_at,'closes_at',v_round.closes_at,
    'scores',v_scores);
END
$fn$;
REVOKE ALL ON FUNCTION public.get_duel_current_round(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_duel_current_round(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_duel_answer(
  p_match_id uuid, p_round_id uuid, p_selected_option text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_match public.duel_matches%ROWTYPE;
  v_round public.duel_rounds%ROWTYPE;
  v_answer text := upper(btrim(p_selected_option));
  v_correct text;
  v_now timestamptz;
  v_remaining integer;
  v_points integer;
  v_score integer;
  v_status text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF v_answer IS NULL OR v_answer NOT IN ('A','B','C','D','E') THEN
    RAISE EXCEPTION 'Invalid option';
  END IF;
  SELECT * INTO v_match FROM public.duel_matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.duel_participants
                 WHERE match_id=p_match_id AND user_id=v_user) THEN
    RAISE EXCEPTION 'Not a match participant';
  END IF;
  IF v_match.status <> 'in_progress' THEN RAISE EXCEPTION 'Match is not active'; END IF;
  PERFORM duel_private.advance_match_locked(p_match_id);
  SELECT * INTO v_match FROM public.duel_matches WHERE id=p_match_id;
  IF v_match.status <> 'in_progress' THEN RAISE EXCEPTION 'Match has ended'; END IF;
  SELECT * INTO v_round FROM public.duel_rounds
   WHERE id=p_round_id AND match_id=p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Round not found'; END IF;
  IF v_round.opens_at IS NULL OR v_round.round_no <> (
    SELECT max(round_no) FROM public.duel_rounds
     WHERE match_id=p_match_id AND opens_at IS NOT NULL
  ) THEN RAISE EXCEPTION 'Round is not current'; END IF;
  v_now := pg_catalog.clock_timestamp();
  IF v_now < v_round.opens_at OR v_now >= v_round.closes_at THEN
    RAISE EXCEPTION 'Answer window closed';
  END IF;
  IF EXISTS (SELECT 1 FROM duel_private.answers
             WHERE round_id=p_round_id AND user_id=v_user) THEN
    RAISE EXCEPTION 'Already answered';
  END IF;
  SELECT correct_answer INTO v_correct FROM duel_private.round_content
   WHERE round_id=p_round_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Round content missing'; END IF;
  v_remaining := greatest(0, floor(extract(epoch FROM (v_round.closes_at-v_now))*1000)::integer);
  v_points := CASE WHEN v_answer=v_correct THEN 100 + v_remaining/250 ELSE 0 END;
  INSERT INTO duel_private.answers
    (match_id,round_id,user_id,selected_option,submitted_at,is_correct,points_awarded)
    VALUES (p_match_id,p_round_id,v_user,v_answer,v_now,v_answer=v_correct,v_points);
  UPDATE public.duel_participants
     SET score=score+v_points, remaining_ms=v_remaining
   WHERE match_id=p_match_id AND user_id=v_user RETURNING score INTO v_score;
  PERFORM duel_private.advance_match_locked(p_match_id);
  SELECT status INTO v_status FROM public.duel_matches WHERE id=p_match_id;
  -- No correctness flag or answer key; reveal policy belongs to a later RPC.
  RETURN pg_catalog.jsonb_build_object('accepted',true,'score',v_score,
    'status',v_status);
END
$fn$;
REVOKE ALL ON FUNCTION public.submit_duel_answer(uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_duel_answer(uuid,uuid,text) TO authenticated;

COMMIT;
-- TEOSFER Live Duel / phase 3. Apply once after phase 1 and phase 2.
-- Assumes phase-2 functions and tables are owned by postgres.
BEGIN;

DO $$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run as postgres: existing profile authority guard requires postgres owner';
  END IF;
  IF to_regclass('duel_private.answers') IS NULL
    OR to_regclass('duel_private.round_content') IS NULL
    OR to_regclass('public.duel_rounds') IS NULL THEN
    RAISE EXCEPTION 'Duel phase 1 and phase 2 must be installed first';
  END IF;
END $$;

-- Durable settlement ledger: retrying the RPC cannot reapply rating or counters.
CREATE TABLE duel_private.match_settlements (
  match_id uuid PRIMARY KEY REFERENCES public.duel_matches(id) ON DELETE RESTRICT,
  settled_at timestamptz NOT NULL DEFAULT now(),
  winner_user_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT
);
CREATE TABLE duel_private.participant_settlements (
  match_id uuid NOT NULL REFERENCES duel_private.match_settlements(match_id) ON DELETE RESTRICT,
  user_id uuid NOT NULL,
  final_score integer NOT NULL CHECK (final_score >= 0),
  outcome text NOT NULL CHECK (outcome IN ('win','loss','draw')),
  rating_before integer NOT NULL CHECK (rating_before >= 0),
  rating_after integer NOT NULL CHECK (rating_after >= 0),
  rating_delta integer GENERATED ALWAYS AS (rating_after - rating_before) STORED,
  PRIMARY KEY (match_id,user_id),
  FOREIGN KEY (match_id,user_id)
    REFERENCES public.duel_participants(match_id,user_id) ON DELETE RESTRICT
);
ALTER TABLE duel_private.match_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE duel_private.participant_settlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON duel_private.match_settlements,
  duel_private.participant_settlements FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.finalize_duel_match(p_match_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_match public.duel_matches%ROWTYPE;
  v_p1 public.duel_participants%ROWTYPE;
  v_p2 public.duel_participants%ROWTYPE;
  v_r1 integer;
  v_r2 integer;
  v_new1 integer;
  v_new2 integer;
  v_delta integer;
  v_expected double precision;
  v_actual double precision;
  v_winner uuid;
  v_count integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_match FROM public.duel_matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.duel_participants
                 WHERE match_id=p_match_id AND user_id=v_user) THEN
    RAISE EXCEPTION 'Not a match participant';
  END IF;
  IF v_match.status <> 'completed' THEN RAISE EXCEPTION 'Match is not completed'; END IF;

  -- The match row serializes all attempts, including a summary-triggered attempt.
  IF EXISTS (SELECT 1 FROM duel_private.match_settlements WHERE match_id=p_match_id) THEN
    RETURN pg_catalog.jsonb_build_object('match_id',p_match_id,'settled',true);
  END IF;

  SELECT * INTO v_p1 FROM public.duel_participants
   WHERE match_id=p_match_id AND slot=1;
  SELECT * INTO v_p2 FROM public.duel_participants
   WHERE match_id=p_match_id AND slot=2;
  IF v_p1.user_id IS NULL OR v_p2.user_id IS NULL
     OR v_p1.finished_at IS NULL OR v_p2.finished_at IS NULL THEN
    RAISE EXCEPTION 'Match participants are incomplete';
  END IF;
  SELECT count(*) INTO v_count FROM public.duel_rounds AS r
    JOIN duel_private.round_content AS c ON c.round_id=r.id
   WHERE r.match_id=p_match_id AND r.opens_at IS NOT NULL;
  IF v_count <> v_match.question_count THEN
    RAISE EXCEPTION 'Completed match requires all round snapshots';
  END IF;

  -- Fixed lock order for profile rows, independent of participant slots.
  PERFORM 1 FROM public.profiles AS p
    WHERE p.id IN (v_p1.user_id,v_p2.user_id)
    ORDER BY p.id FOR UPDATE;
  SELECT duel_rating INTO v_r1 FROM public.profiles WHERE id=v_p1.user_id;
  SELECT duel_rating INTO v_r2 FROM public.profiles WHERE id=v_p2.user_id;
  IF v_r1 IS NULL OR v_r2 IS NULL OR v_r1 < 0 OR v_r2 < 0 THEN
    RAISE EXCEPTION 'Both participants require nonnegative ratings';
  END IF;

  -- ELO K=32; cap the rating gap used in the expectation at +/-800.
  v_expected := 1.0/(1.0+pg_catalog.power(10.0,
    greatest(-800,least(800,v_r2::bigint-v_r1::bigint))::double precision/400.0));
  v_actual := CASE WHEN v_p1.score>v_p2.score THEN 1.0
                   WHEN v_p1.score<v_p2.score THEN 0.0 ELSE 0.5 END;
  v_delta := pg_catalog.round(32.0*(v_actual-v_expected))::integer;
  IF v_actual=1.0 THEN
    v_delta := least(greatest(1,v_delta),v_r2);
    v_winner := v_p1.user_id;
  ELSIF v_actual=0.0 THEN
    v_delta := -least(greatest(1,-v_delta),v_r1);
    v_winner := v_p2.user_id;
  ELSE
    -- A draw can change ratings if opponents had different prior ratings.
    v_delta := least(greatest(v_delta,-v_r1),v_r2);
    v_winner := NULL;
  END IF;
  v_new1 := v_r1+v_delta;
  v_new2 := v_r2-v_delta;

  INSERT INTO duel_private.match_settlements(match_id,winner_user_id)
    VALUES (p_match_id,v_winner);
  INSERT INTO duel_private.participant_settlements
    (match_id,user_id,final_score,outcome,rating_before,rating_after)
    VALUES
    (p_match_id,v_p1.user_id,v_p1.score,
      CASE WHEN v_winner IS NULL THEN 'draw' WHEN v_winner=v_p1.user_id THEN 'win' ELSE 'loss' END,
      v_r1,v_new1),
    (p_match_id,v_p2.user_id,v_p2.score,
      CASE WHEN v_winner IS NULL THEN 'draw' WHEN v_winner=v_p2.user_id THEN 'win' ELSE 'loss' END,
      v_r2,v_new2);

  UPDATE public.profiles SET duel_rating=v_new1,
    duel_wins=coalesce(duel_wins,0)+CASE WHEN v_winner=v_p1.user_id THEN 1 ELSE 0 END,
    duel_losses=coalesce(duel_losses,0)+CASE WHEN v_winner=v_p2.user_id THEN 1 ELSE 0 END,
    duel_draws=coalesce(duel_draws,0)+CASE WHEN v_winner IS NULL THEN 1 ELSE 0 END
    WHERE id=v_p1.user_id;
  UPDATE public.profiles SET duel_rating=v_new2,
    duel_wins=coalesce(duel_wins,0)+CASE WHEN v_winner=v_p2.user_id THEN 1 ELSE 0 END,
    duel_losses=coalesce(duel_losses,0)+CASE WHEN v_winner=v_p1.user_id THEN 1 ELSE 0 END,
    duel_draws=coalesce(duel_draws,0)+CASE WHEN v_winner IS NULL THEN 1 ELSE 0 END
    WHERE id=v_p2.user_id;
  -- Inserts and profile updates commit together; an exception rolls all back.
  RETURN pg_catalog.jsonb_build_object('match_id',p_match_id,'settled',true);
END
$fn$;
REVOKE ALL ON FUNCTION public.finalize_duel_match(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finalize_duel_match(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_duel_summary(p_match_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_match public.duel_matches%ROWTYPE;
  v_players jsonb;
  v_rounds jsonb;
  v_winner uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_match FROM public.duel_matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.duel_participants
                 WHERE match_id=p_match_id AND user_id=v_user) THEN
    RAISE EXCEPTION 'Not a match participant';
  END IF;
  -- No private answer, correctness, or explanation reaches the caller yet.
  IF v_match.status <> 'completed' THEN
    RETURN pg_catalog.jsonb_build_object('match_id',p_match_id,'status',v_match.status);
  END IF;

  PERFORM public.finalize_duel_match(p_match_id);
  SELECT winner_user_id INTO v_winner FROM duel_private.match_settlements
   WHERE match_id=p_match_id;
  SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'user_id',p.user_id,'score',s.final_score,'outcome',s.outcome,
    'rating_before',s.rating_before,'rating_after',s.rating_after,
    'rating_delta',s.rating_delta) ORDER BY p.slot)
    INTO v_players FROM public.duel_participants AS p
    JOIN duel_private.participant_settlements AS s
      ON s.match_id=p.match_id AND s.user_id=p.user_id
   WHERE p.match_id=p_match_id;

  -- Exactly the caller's selected_option and awarded points, plus the
  -- released answer key for each completed round. No opponent answer history.
  SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'round_no',r.round_no,'round_id',r.id,
    'selected_option',a.selected_option,
    'correct_answer',c.correct_answer,
    'points_awarded',coalesce(a.points_awarded,0),
    'explanation',c.explanation) ORDER BY r.round_no)
    INTO v_rounds FROM public.duel_rounds AS r
    JOIN duel_private.round_content AS c ON c.round_id=r.id
    LEFT JOIN duel_private.answers AS a
      ON a.round_id=r.id AND a.match_id=p_match_id AND a.user_id=v_user
   WHERE r.match_id=p_match_id;
  RETURN pg_catalog.jsonb_build_object('match_id',p_match_id,'status','completed',
    'winner_user_id',v_winner,'participants',v_players,'rounds',v_rounds);
END
$fn$;
REVOKE ALL ON FUNCTION public.get_duel_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_duel_summary(uuid) TO authenticated;

COMMIT;
