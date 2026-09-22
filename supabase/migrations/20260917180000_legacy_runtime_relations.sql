-- TEOSFER legacy runtime completeness: relation layer
--
-- Production contains legacy runtime objects that pre-date the tracked
-- migration chain. This migration is intentionally additive/idempotent:
-- existing production objects are left in place, while fresh databases get
-- the missing relation contract required by the current application.
-- No production rows are copied.

DO $runtime$
BEGIN
  IF to_regprocedure('public.current_catalog_access_cycle()') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION public.current_catalog_access_cycle()
      RETURNS integer
      LANGUAGE sql
      STABLE
      SET search_path TO 'pg_catalog'
      AS $body$
        SELECT extract(year FROM (statement_timestamp() AT TIME ZONE 'Europe/Istanbul'))::integer;
      $body$;
    $fn$;
  END IF;
END
$runtime$;

CREATE TABLE IF NOT EXISTS public.exam_template_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid REFERENCES public.exam_templates(id) ON DELETE CASCADE,
  question_id uuid REFERENCES public.questions(id) ON DELETE CASCADE,
  order_no integer,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.question_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  report_reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'reviewed', 'resolved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_comment text
);

CREATE TABLE IF NOT EXISTS public.subject_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id text NOT NULL,
  title text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.unlocked_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  branch text NOT NULL,
  deneme_id text NOT NULL,
  test_id text NOT NULL,
  unlocked_at timestamptz DEFAULT now(),
  CONSTRAINT unlocked_tests_user_id_branch_deneme_id_test_id_key
    UNIQUE (user_id, branch, deneme_id, test_id)
);

CREATE INDEX IF NOT EXISTS idx_unlocked_tests_user
  ON public.unlocked_tests (user_id);

CREATE TABLE IF NOT EXISTS public.daily_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  text text NOT NULL,
  is_active boolean DEFAULT true,
  created_at timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_credit_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  target_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount integer NOT NULL CHECK (amount <> 0),
  balance_before integer NOT NULL CHECK (balance_before >= 0),
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_credit_adjustments_admin_created_idx
  ON public.admin_credit_adjustments (admin_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS admin_credit_adjustments_target_created_idx
  ON public.admin_credit_adjustments (target_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.catalog_test_unlocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  exam_test_id uuid NOT NULL REFERENCES public.exam_tests(id) ON DELETE CASCADE,
  credit_transaction_id uuid REFERENCES public.credit_transactions(id) ON DELETE SET NULL,
  access_cycle integer NOT NULL DEFAULT public.current_catalog_access_cycle(),
  CONSTRAINT catalog_test_unlocks_user_exam_test_cycle_unique
    UNIQUE (user_id, exam_test_id, access_cycle)
);

CREATE INDEX IF NOT EXISTS catalog_test_unlocks_user_test_idx
  ON public.catalog_test_unlocks (user_id, exam_test_id);
CREATE INDEX IF NOT EXISTS idx_catalog_test_unlocks_exam_test_id
  ON public.catalog_test_unlocks (exam_test_id);
CREATE INDEX IF NOT EXISTS idx_catalog_test_unlocks_user_id
  ON public.catalog_test_unlocks (user_id);

DO $runtime$
BEGIN
  IF to_regclass('public.current_catalog_test_unlocks') IS NULL THEN
    EXECUTE $view$
      CREATE VIEW public.current_catalog_test_unlocks AS
      SELECT exam_test_id, user_id
      FROM public.catalog_test_unlocks ctu
      WHERE user_id = auth.uid()
        AND access_cycle = public.current_catalog_access_cycle();
    $view$;
  END IF;
END
$runtime$;

CREATE TABLE IF NOT EXISTS public.duels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_type text CHECK (lower(btrim(exam_type)) IN ('dhbt', 'mbsts', 'dkab')),
  player_one_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  player_two_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'matched', 'active', 'finished', 'cancelled')),
  total_questions integer NOT NULL DEFAULT 10 CHECK (total_questions > 0),
  current_question integer NOT NULL DEFAULT 1,
  winner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  rewarded_at timestamptz,
  match_expires_at timestamptz,
  question_started_at timestamptz,
  player_one_last_seen_at timestamptz,
  player_two_last_seen_at timestamptz,
  opponent_type text NOT NULL DEFAULT 'human'
    CHECK (opponent_type IN ('human', 'system')),
  system_opponent_name text,
  system_opponent_rating integer
    CHECK (system_opponent_rating IS NULL OR system_opponent_rating >= 0),
  system_opponent_accuracy numeric
    CHECK (system_opponent_accuracy IS NULL OR (system_opponent_accuracy >= 0 AND system_opponent_accuracy <= 100)),
  system_opponent_seed uuid,
  system_opponent_created_at timestamptz,
  winner_side text
    CHECK (winner_side IS NULL OR winner_side IN ('player_one', 'player_two', 'system', 'draw')),
  CONSTRAINT duels_current_question_check
    CHECK (current_question >= 1 AND current_question <= total_questions),
  CONSTRAINT duels_players_different_check
    CHECK (player_two_id IS NULL OR player_one_id <> player_two_id)
);

CREATE INDEX IF NOT EXISTS idx_duels_active_question
  ON public.duels (status, question_started_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_duels_exam_type ON public.duels (exam_type);
CREATE INDEX IF NOT EXISTS idx_duels_opponent_type_status ON public.duels (opponent_type, status);
CREATE INDEX IF NOT EXISTS idx_duels_player_one ON public.duels (player_one_id);
CREATE INDEX IF NOT EXISTS idx_duels_player_one_presence
  ON public.duels (player_one_id, player_one_last_seen_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_duels_player_two ON public.duels (player_two_id);
CREATE INDEX IF NOT EXISTS idx_duels_player_two_presence
  ON public.duels (player_two_id, player_two_last_seen_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_duels_status ON public.duels (status);
CREATE INDEX IF NOT EXISTS idx_duels_waiting_match
  ON public.duels (status, match_expires_at, created_at) WHERE status = 'waiting';
CREATE UNIQUE INDEX IF NOT EXISTS uq_duels_one_waiting_per_player
  ON public.duels (player_one_id) WHERE status = 'waiting';

CREATE TABLE IF NOT EXISTS public.duel_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duel_id uuid NOT NULL REFERENCES public.duels(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  order_no integer NOT NULL CHECK (order_no > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT duel_questions_unique_order UNIQUE (duel_id, order_no),
  CONSTRAINT duel_questions_unique_question UNIQUE (duel_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_duel_questions_duel ON public.duel_questions (duel_id);
CREATE INDEX IF NOT EXISTS idx_duel_questions_question ON public.duel_questions (question_id);

CREATE TABLE IF NOT EXISTS public.duel_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duel_id uuid NOT NULL REFERENCES public.duels(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  answer text,
  is_correct boolean,
  response_time_ms integer CHECK (response_time_ms IS NULL OR response_time_ms >= 0),
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT duel_answers_unique_answer UNIQUE (duel_id, question_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_duel_answers_duel ON public.duel_answers (duel_id);
CREATE INDEX IF NOT EXISTS idx_duel_answers_question ON public.duel_answers (question_id);
CREATE INDEX IF NOT EXISTS idx_duel_answers_user ON public.duel_answers (user_id);

CREATE TABLE IF NOT EXISTS public.duel_system_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duel_id uuid NOT NULL REFERENCES public.duels(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  answer text,
  is_correct boolean,
  response_time_ms integer
    CHECK (response_time_ms IS NULL OR (response_time_ms >= 0 AND response_time_ms <= 25000)),
  answer_due_at timestamptz,
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT duel_system_answers_unique_answer UNIQUE (duel_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_duel_system_answers_due
  ON public.duel_system_answers (duel_id, answer_due_at) WHERE answered_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_duel_system_answers_duel ON public.duel_system_answers (duel_id);

CREATE TABLE IF NOT EXISTS public.duel_question_snapshots (
  duel_question_id uuid PRIMARY KEY REFERENCES public.duel_questions(id) ON DELETE CASCADE,
  duel_id uuid NOT NULL REFERENCES public.duels(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  question_text text NOT NULL,
  options jsonb NOT NULL,
  correct_answer text NOT NULL CHECK (length(btrim(correct_answer)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT duel_question_snapshots_duel_question_unique UNIQUE (duel_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.duel_reward_results (
  duel_id uuid NOT NULL REFERENCES public.duels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  outcome text NOT NULL CHECK (outcome IN ('win', 'loss', 'draw')),
  reward_amount integer NOT NULL DEFAULT 0 CHECK (reward_amount >= 0),
  rating_before integer NOT NULL CHECK (rating_before >= 0),
  rating_after integer NOT NULL CHECK (rating_after >= 0),
  rating_change integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (duel_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.rewarded_ad_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'pending',
  reward_type text NOT NULL DEFAULT 'duel_lives',
  reward_amount integer NOT NULL DEFAULT 3 CHECK (reward_amount > 0),
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'completed', 'cancelled', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_rewarded_ad_sessions_status ON public.rewarded_ad_sessions (status);
CREATE INDEX IF NOT EXISTS idx_rewarded_ad_sessions_user ON public.rewarded_ad_sessions (user_id, created_at DESC);

ALTER TABLE public.exam_template_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subject_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unlocked_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_credit_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_test_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_system_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_question_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_reward_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewarded_ad_sessions ENABLE ROW LEVEL SECURITY;

-- Legacy indexes/uniques on core tables that were historically created outside migrations.
CREATE UNIQUE INDEX IF NOT EXISTS question_attempts_session_question_unique
  ON public.question_attempts (test_session_id, question_id);
CREATE INDEX IF NOT EXISTS idx_question_attempts_test_session_id
  ON public.question_attempts (test_session_id);
CREATE INDEX IF NOT EXISTS idx_question_attempts_user_error
  ON public.question_attempts (user_id, is_correct);

CREATE UNIQUE INDEX IF NOT EXISTS questions_normalized_text_unique_idx
  ON public.questions (normalized_text);
CREATE UNIQUE INDEX IF NOT EXISTS questions_source_id_unique
  ON public.questions (source_id) WHERE source_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_questions_subject ON public.questions (subject, is_active);
CREATE INDEX IF NOT EXISTS idx_questions_subject_id ON public.questions (subject_id);

CREATE INDEX IF NOT EXISTS idx_qee_exam_type_question_id ON public.question_exam_eligibility (exam_type, question_id);
CREATE INDEX IF NOT EXISTS idx_qee_question_id ON public.question_exam_eligibility (question_id);

CREATE INDEX IF NOT EXISTS idx_exam_test_questions_exam_test_id ON public.exam_test_questions (exam_test_id);
CREATE INDEX IF NOT EXISTS idx_exam_test_questions_question_id ON public.exam_test_questions (question_id);
CREATE INDEX IF NOT EXISTS idx_exam_tests_active ON public.exam_tests (is_active);
CREATE INDEX IF NOT EXISTS idx_exam_tests_blueprint_id ON public.exam_tests (blueprint_id);
CREATE INDEX IF NOT EXISTS idx_exam_tests_category_id ON public.exam_tests (category_id);
CREATE UNIQUE INDEX IF NOT EXISTS exam_tests_blueprint_category_test_no_unique
  ON public.exam_tests (blueprint_id, category_id, test_no) WHERE blueprint_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS exam_tests_branch_category_test_no_unique
  ON public.exam_tests (exam_type, subject_id, category_id, test_no)
  WHERE test_type='branch' AND blueprint_id IS NULL AND exam_type IS NOT NULL AND subject_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_test_session_questions_question_id ON public.test_session_questions (question_id);
CREATE INDEX IF NOT EXISTS idx_test_session_questions_session_id ON public.test_session_questions (session_id);
CREATE INDEX IF NOT EXISTS idx_test_sessions_blueprint ON public.test_sessions (blueprint_id);
CREATE INDEX IF NOT EXISTS idx_test_sessions_exam_test_id ON public.test_sessions (exam_test_id);
CREATE INDEX IF NOT EXISTS idx_test_sessions_id_user ON public.test_sessions (id, user_id);
CREATE INDEX IF NOT EXISTS idx_test_sessions_id_user_status ON public.test_sessions (id, user_id, status);
CREATE INDEX IF NOT EXISTS idx_test_sessions_subject_id ON public.test_sessions (subject_id);
CREATE INDEX IF NOT EXISTS idx_test_sessions_user_date ON public.test_sessions (user_id, session_date DESC);
CREATE INDEX IF NOT EXISTS idx_test_sessions_user_status ON public.test_sessions (user_id, status);
CREATE INDEX IF NOT EXISTS idx_test_sessions_user_type ON public.test_sessions (user_id, session_type, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_daily_10_per_user_day
  ON public.test_sessions (user_id, session_date) WHERE session_type='daily_10';
