-- TEOSFER legacy core schema baseline
--
-- Purpose:
--   The production project contains a set of core tables that pre-date the
--   tracked migration history (which starts at 0100). Fresh local databases
--   therefore cannot replay the repository migrations unless those legacy
--   objects are reconstructed first.
--
-- Safety:
--   * additive only (CREATE ... IF NOT EXISTS / ENABLE RLS)
--   * no DROP / TRUNCATE / DELETE / data copy from production
--   * tables that are intentionally created by later tracked migrations are
--     NOT created here (error_notebook, daily_plans, commerce authority,
--     daily-free-scope tables, etc.) so their historical transitions remain
--     authoritative.
--   * this file contains schema only; it does not copy production rows.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  credits INTEGER NOT NULL DEFAULT 10 CHECK (credits >= 0),
  target_score NUMERIC(5,2) DEFAULT 85.00,
  target_exam TEXT DEFAULT 'AGS/ÖABT',
  role TEXT NOT NULL DEFAULT 'student'
    CHECK (role IN ('student', 'admin', 'moderator')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_premium BOOLEAN DEFAULT FALSE,
  daily_study_hours NUMERIC DEFAULT 2.5,
  weekly_study_days INTEGER DEFAULT 6,
  duel_lives INTEGER NOT NULL DEFAULT 5 CHECK (duel_lives BETWEEN 0 AND 5),
  duel_rating INTEGER NOT NULL DEFAULT 1000,
  duel_wins INTEGER NOT NULL DEFAULT 0,
  duel_draws INTEGER NOT NULL DEFAULT 0,
  duel_losses INTEGER NOT NULL DEFAULT 0,
  daily_minutes_target INTEGER NOT NULL DEFAULT 40,
  streak_days INTEGER NOT NULL DEFAULT 0,
  last_study_date DATE,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  exam_type VARCHAR(20) DEFAULT 'DHBT'
);

CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject TEXT NOT NULL,
  topic TEXT,
  text TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_answer VARCHAR NOT NULL,
  explanation TEXT,
  difficulty TEXT DEFAULT 'medium'
    CHECK (difficulty IN ('easy', 'medium', 'hard')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  category TEXT DEFAULT 'dhbt',
  unit_name TEXT,
  tags TEXT[],
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  source_id INTEGER,
  normalized_text TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.exam_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  template_id UUID,
  exam_title TEXT NOT NULL,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  empty_count INTEGER NOT NULL DEFAULT 0,
  net_score NUMERIC NOT NULL DEFAULT 0.00,
  score NUMERIC NOT NULL DEFAULT 0.00,
  time_spent TEXT,
  question_details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.question_exam_eligibility (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  exam_type TEXT NOT NULL CHECK (exam_type IN ('DHBT', 'MBSTS', 'DKAB')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT question_exam_eligibility_unique UNIQUE (question_id, exam_type)
);

CREATE TABLE IF NOT EXISTS public.credit_packages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  credits INTEGER NOT NULL,
  price_tl NUMERIC NOT NULL,
  badge TEXT,
  is_popular BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', NOW())
);

CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  transaction_type TEXT NOT NULL CHECK (
    transaction_type IN (
      'signup_bonus', 'exam_fee', 'purchase', 'streak_reward', 'refund',
      'admin_adjustment', 'duel_reward', 'SPEND'
    )
  ),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_id UUID
);

CREATE TABLE IF NOT EXISTS public.purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  package_id TEXT REFERENCES public.credit_packages(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  payment_provider TEXT NOT NULL DEFAULT 'iyzico',
  provider_payment_id TEXT,
  amount NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.premium_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_tl NUMERIC NOT NULL CHECK (price_tl > 0),
  monthly_bonus_credits INTEGER NOT NULL DEFAULT 0
    CHECK (monthly_bonus_credits >= 0),
  credit_bonus_percentage INTEGER NOT NULL DEFAULT 0
    CHECK (credit_bonus_percentage BETWEEN 0 AND 100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_months INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS public.premium_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES public.premium_plans(id) ON UPDATE CASCADE,
  payment_provider TEXT NOT NULL DEFAULT 'iyzico',
  provider_subscription_id TEXT,
  provider_payment_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN (
      'pending', 'active', 'cancelled', 'grace_period', 'billing_issue',
      'expired', 'revoked', 'refunded', 'failed', 'inactive'
    )
  ),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  auto_renew BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  monthly_bonus_credits_snapshot INTEGER,
  credit_bonus_percentage_snapshot INTEGER,
  duration_months_snapshot INTEGER,
  provider_original_transaction_id TEXT
);

CREATE TABLE IF NOT EXISTS public.exam_blueprints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_type TEXT NOT NULL,
  year INTEGER NOT NULL,
  name TEXT NOT NULL,
  total_questions INTEGER NOT NULL DEFAULT 50,
  is_active BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT exam_blueprints_exam_type_year_key UNIQUE (exam_type, year)
);

CREATE TABLE IF NOT EXISTS public.blueprint_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_id UUID NOT NULL REFERENCES public.exam_blueprints(id) ON DELETE CASCADE,
  section_name TEXT NOT NULL,
  question_count INTEGER NOT NULL CHECK (question_count > 0),
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT blueprint_sections_name_key UNIQUE (blueprint_id, section_name),
  CONSTRAINT blueprint_sections_sort_key UNIQUE (blueprint_id, sort_order)
    DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE IF NOT EXISTS public.blueprint_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_id UUID REFERENCES public.exam_blueprints(id) ON DELETE CASCADE,
  topic_name TEXT NOT NULL,
  percentage INTEGER NOT NULL CHECK (percentage BETWEEN 0 AND 100),
  section_id UUID REFERENCES public.blueprint_sections(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.topic_subject_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_topic_id UUID NOT NULL
    REFERENCES public.blueprint_topics(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  weight NUMERIC NOT NULL DEFAULT 1.00 CHECK (weight > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT topic_subject_mappings_unique
    UNIQUE (blueprint_topic_id, subject_id)
);

CREATE TABLE IF NOT EXISTS public.exam_templates (
  id UUID PRIMARY KEY DEFAULT extensions.uuid_generate_v4(),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'dhbt',
  exam_type TEXT DEFAULT 'genel',
  description TEXT,
  duration_minutes INTEGER DEFAULT 60,
  total_questions INTEGER DEFAULT 20,
  credit_cost INTEGER DEFAULT 75,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.test_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('general_exam', 'branch_exam', 'branch_test')),
  exam_type TEXT CHECK (exam_type IS NULL OR lower(exam_type) IN ('dkab', 'dhbt', 'mbsts')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  selection_mode TEXT NOT NULL DEFAULT 'difficulty'
    CHECK (selection_mode IN ('difficulty', 'mixed', 'tags', 'difficulty_and_tags')),
  difficulty TEXT CHECK (difficulty IS NULL OR difficulty IN ('easy', 'medium', 'hard')),
  required_tags TEXT[],
  easy_percentage INTEGER,
  medium_percentage INTEGER,
  hard_percentage INTEGER
);

CREATE TABLE IF NOT EXISTS public.exam_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_id UUID REFERENCES public.exam_blueprints(id) ON DELETE CASCADE,
  test_no INTEGER NOT NULL CHECK (test_no > 0),
  title TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_free BOOLEAN NOT NULL DEFAULT FALSE,
  credit_cost INTEGER NOT NULL DEFAULT 0 CHECK (credit_cost >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  test_type TEXT NOT NULL CHECK (test_type IN ('blueprint', 'branch')),
  exam_type TEXT CHECK (exam_type IS NULL OR exam_type IN ('dhbt', 'mbsts', 'dkab')),
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  category_id UUID REFERENCES public.test_categories(id) ON DELETE SET NULL,
  CONSTRAINT exam_tests_test_type_blueprint_check CHECK (
    (test_type = 'blueprint' AND blueprint_id IS NOT NULL)
    OR (test_type = 'branch' AND blueprint_id IS NULL)
  ),
  CONSTRAINT exam_tests_active_blueprint_requires_category_check CHECK (
    test_type <> 'blueprint' OR is_active IS NOT TRUE OR category_id IS NOT NULL
  ),
  CONSTRAINT exam_tests_active_branch_requires_category_check CHECK (
    test_type <> 'branch' OR is_active IS NOT TRUE OR category_id IS NOT NULL
  )
);

CREATE TABLE IF NOT EXISTS public.exam_test_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_test_id UUID NOT NULL REFERENCES public.exam_tests(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  order_no INTEGER NOT NULL CHECK (order_no > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT exam_test_questions_exam_test_order_unique UNIQUE (exam_test_id, order_no),
  CONSTRAINT exam_test_questions_exam_test_question_unique UNIQUE (exam_test_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.test_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.exam_templates(id) ON DELETE SET NULL,
  blueprint_id UUID REFERENCES public.exam_blueprints(id) ON DELETE SET NULL,
  exam_type TEXT NOT NULL CHECK (exam_type IN ('DKAB', 'DHBT', 'MBSTS')),
  session_type TEXT NOT NULL CHECK (
    session_type IN ('test', 'exam', 'daily_10', 'review', 'ai_practice', 'branch_exam', 'branch_test')
  ),
  session_date DATE NOT NULL DEFAULT (timezone('Europe/Istanbul', NOW()))::date,
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'completed', 'abandoned', 'expired')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  empty_count INTEGER NOT NULL DEFAULT 0,
  net_score NUMERIC NOT NULL DEFAULT 0 CHECK (net_score >= -100),
  score NUMERIC NOT NULL DEFAULT 0,
  time_spent_seconds INTEGER NOT NULL DEFAULT 0,
  credit_transaction_id UUID REFERENCES public.credit_transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  exam_test_id UUID REFERENCES public.exam_tests(id) ON DELETE SET NULL,
  CONSTRAINT test_sessions_counts_check CHECK (
    correct_count >= 0 AND wrong_count >= 0 AND empty_count >= 0 AND time_spent_seconds >= 0
  )
);

CREATE TABLE IF NOT EXISTS public.test_session_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.test_sessions(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  order_no INTEGER NOT NULL CHECK (order_no > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT test_session_questions_unique_order UNIQUE (session_id, order_no),
  CONSTRAINT test_session_questions_unique_question UNIQUE (session_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.test_session_question_snapshots (
  session_id UUID NOT NULL,
  question_id UUID NOT NULL,
  question_text TEXT NOT NULL,
  options JSONB NOT NULL CHECK (jsonb_typeof(options) IN ('object', 'array')),
  subject TEXT NOT NULL,
  correct_answer VARCHAR NOT NULL
    CHECK (upper(btrim(correct_answer)) IN ('A', 'B', 'C', 'D', 'E')),
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, question_id),
  CONSTRAINT test_session_question_snapshots_session_question_fkey
    FOREIGN KEY (session_id, question_id)
    REFERENCES public.test_session_questions(session_id, question_id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.question_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  exam_attempt_id UUID REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  user_answer VARCHAR,
  is_correct BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  test_session_id UUID REFERENCES public.test_sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.user_performance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id UUID REFERENCES public.questions(id) ON DELETE CASCADE,
  is_correct BOOLEAN NOT NULL,
  topic_name VARCHAR(128),
  source_type VARCHAR(20) NOT NULL DEFAULT 'legacy',
  client_answer_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  test_session_id UUID REFERENCES public.test_sessions(id) ON DELETE CASCADE,
  exam_type VARCHAR(20) CHECK (exam_type IS NULL OR exam_type IN ('DKAB', 'DHBT', 'MBSTS'))
);


-- ---------------------------------------------------------------------------
-- Legacy RPC prerequisites that existed in production before the tracked
-- commerce migrations began. Later migrations deliberately revoke/re-scope
-- these routines, so a fresh replay must have the signatures available.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.spend_user_credits(
  p_user_id UUID,
  p_amount INTEGER,
  p_reason TEXT DEFAULT 'Kredi Harcaması'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth_user_id UUID;
  v_current_credits INTEGER;
  v_new_balance INTEGER;
BEGIN
  v_auth_user_id := auth.uid();

  IF v_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.';
  END IF;

  IF p_user_id IS NULL OR p_user_id <> v_auth_user_id THEN
    RAISE EXCEPTION 'Kullanıcı doğrulaması başarısız.';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Kredi harcama tutarı 0''dan büyük olmalıdır.';
  END IF;

  SELECT credits
  INTO v_current_credits
  FROM public.profiles
  WHERE id = v_auth_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kullanıcı bulunamadı.';
  END IF;

  v_current_credits := COALESCE(v_current_credits, 0);

  IF v_current_credits < p_amount THEN
    RAISE EXCEPTION 'Yetersiz bakiye.';
  END IF;

  v_new_balance := v_current_credits - p_amount;

  UPDATE public.profiles
  SET credits = v_new_balance,
      updated_at = NOW()
  WHERE id = v_auth_user_id;

  INSERT INTO public.credit_transactions (
    user_id,
    amount,
    balance_after,
    transaction_type,
    description
  )
  VALUES (
    v_auth_user_id,
    -p_amount,
    v_new_balance,
    'SPEND',
    COALESCE(NULLIF(TRIM(p_reason), ''), 'Kredi Harcaması')
  );

  RETURN v_new_balance;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_credit_purchase(
  p_user_id UUID,
  p_package_id TEXT,
  p_payment_id TEXT,
  p_amount_paid NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_package public.credit_packages%ROWTYPE;
  v_existing_purchase public.purchases%ROWTYPE;
  v_premium_bonus_percentage INTEGER := 0;
  v_premium_bonus_credits INTEGER := 0;
  v_total_credits INTEGER := 0;
  v_new_balance INTEGER;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı bilgisi eksik.';
  END IF;

  IF COALESCE(TRIM(p_package_id), '') = '' THEN
    RAISE EXCEPTION 'Paket bilgisi eksik.';
  END IF;

  IF COALESCE(TRIM(p_payment_id), '') = '' THEN
    RAISE EXCEPTION 'Ödeme kimliği eksik.';
  END IF;

  SELECT *
  INTO v_package
  FROM public.credit_packages
  WHERE id = p_package_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kredi paketi bulunamadı.';
  END IF;

  IF ROUND(p_amount_paid, 2) <> ROUND(v_package.price_tl, 2) THEN
    RAISE EXCEPTION 'Ödeme tutarı paket fiyatıyla uyuşmuyor.';
  END IF;

  SELECT *
  INTO v_existing_purchase
  FROM public.purchases
  WHERE provider_payment_id = p_payment_id
  LIMIT 1;

  IF FOUND THEN
    IF v_existing_purchase.user_id <> p_user_id
       OR v_existing_purchase.package_id IS DISTINCT FROM p_package_id THEN
      RAISE EXCEPTION 'Ödeme kimliği farklı bir satın alma ile eşleşiyor.';
    END IF;

    RETURN jsonb_build_object('success', TRUE, 'already_processed', TRUE);
  END IF;

  SELECT COALESCE(pp.credit_bonus_percentage, 0)
  INTO v_premium_bonus_percentage
  FROM public.premium_subscriptions ps
  JOIN public.premium_plans pp ON pp.id = ps.plan_id
  WHERE ps.user_id = p_user_id
    AND ps.status = 'active'
    AND ps.ends_at > NOW()
    AND pp.is_active = TRUE
  ORDER BY ps.ends_at DESC
  LIMIT 1;

  v_premium_bonus_percentage := COALESCE(v_premium_bonus_percentage, 0);
  v_premium_bonus_credits := FLOOR(
    v_package.credits * v_premium_bonus_percentage::NUMERIC / 100
  )::INTEGER;
  v_total_credits := v_package.credits + v_premium_bonus_credits;

  UPDATE public.profiles
  SET credits = COALESCE(credits, 0) + v_total_credits,
      is_premium = (v_premium_bonus_percentage > 0),
      updated_at = NOW()
  WHERE id = p_user_id
  RETURNING credits INTO v_new_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kullanıcı profili bulunamadı.';
  END IF;

  INSERT INTO public.purchases (
    user_id,
    package_id,
    payment_provider,
    provider_payment_id,
    amount,
    status
  )
  VALUES (
    p_user_id,
    v_package.id,
    'iyzico',
    p_payment_id,
    p_amount_paid,
    'completed'
  );

  INSERT INTO public.credit_transactions (
    user_id,
    amount,
    balance_after,
    transaction_type,
    description
  )
  VALUES (
    p_user_id,
    v_total_credits,
    v_new_balance,
    'purchase',
    CASE
      WHEN v_premium_bonus_credits > 0 THEN
        v_package.name || ' satın alımı + Premium %'
        || v_premium_bonus_percentage || ' bonus'
      ELSE v_package.name || ' satın alımı'
    END
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'already_processed', FALSE,
    'package_id', v_package.id,
    'base_credits', v_package.credits,
    'premium_bonus_percentage', v_premium_bonus_percentage,
    'premium_bonus_credits', v_premium_bonus_credits,
    'credits_added', v_total_credits,
    'new_balance', v_new_balance
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_premium_purchase(
  p_user_id UUID,
  p_plan_id TEXT,
  p_payment_id TEXT,
  p_amount_paid NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plan public.premium_plans%ROWTYPE;
  v_existing_id UUID;
  v_new_balance INTEGER;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı bilgisi eksik.';
  END IF;

  IF COALESCE(TRIM(p_plan_id), '') = '' THEN
    RAISE EXCEPTION 'Premium plan bilgisi eksik.';
  END IF;

  IF COALESCE(TRIM(p_payment_id), '') = '' THEN
    RAISE EXCEPTION 'Ödeme kimliği eksik.';
  END IF;

  SELECT *
  INTO v_plan
  FROM public.premium_plans
  WHERE id = p_plan_id
    AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aktif Premium plan bulunamadı.';
  END IF;

  IF ROUND(p_amount_paid, 2) <> ROUND(v_plan.price_tl, 2) THEN
    RAISE EXCEPTION 'Ödeme tutarı Premium plan fiyatıyla uyuşmuyor.';
  END IF;

  SELECT id
  INTO v_existing_id
  FROM public.premium_subscriptions
  WHERE provider_payment_id = p_payment_id
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN jsonb_build_object('success', TRUE, 'already_processed', TRUE);
  END IF;

  UPDATE public.profiles
  SET is_premium = TRUE,
      credits = COALESCE(credits, 0) + v_plan.monthly_bonus_credits,
      updated_at = NOW()
  WHERE id = p_user_id
  RETURNING credits INTO v_new_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kullanıcı profili bulunamadı.';
  END IF;

  INSERT INTO public.premium_subscriptions (
    user_id,
    plan_id,
    payment_provider,
    provider_payment_id,
    status,
    started_at,
    ends_at,
    auto_renew
  )
  VALUES (
    p_user_id,
    v_plan.id,
    'iyzico',
    p_payment_id,
    'active',
    NOW(),
    NOW() + INTERVAL '1 month',
    FALSE
  );

  IF v_plan.monthly_bonus_credits > 0 THEN
    INSERT INTO public.credit_transactions (
      user_id,
      amount,
      balance_after,
      transaction_type,
      description
    )
    VALUES (
      p_user_id,
      v_plan.monthly_bonus_credits,
      v_new_balance,
      'purchase',
      v_plan.name || ' bonus kredisi'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'already_processed', FALSE,
    'plan_id', v_plan.id,
    'bonus_credits', v_plan.monthly_bonus_credits,
    'new_balance', v_new_balance
  );
END;
$$;

-- Phase 1 Daily 10 still delegates streak authority to this legacy helper.
CREATE OR REPLACE FUNCTION public.complete_daily_10_streak(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today DATE;
  v_yesterday DATE;
  v_current_streak INTEGER;
  v_last_study_date DATE;
  v_new_streak INTEGER;
  v_reward INTEGER := 0;
  v_new_balance INTEGER;
BEGIN
  v_today := (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE;
  v_yesterday := v_today - 1;

  SELECT COALESCE(streak_days, 0), last_study_date
  INTO v_current_streak, v_last_study_date
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kullanici profili bulunamadi.';
  END IF;

  IF v_last_study_date = v_today THEN
    SELECT credits INTO v_new_balance
    FROM public.profiles
    WHERE id = p_user_id;

    RETURN jsonb_build_object(
      'success', TRUE,
      'already_processed', TRUE,
      'streak_days', v_current_streak,
      'reward_credits', 0,
      'balance', v_new_balance
    );
  END IF;

  IF v_last_study_date = v_yesterday THEN
    v_new_streak := v_current_streak + 1;
  ELSE
    v_new_streak := 1;
  END IF;

  v_reward := CASE v_new_streak
    WHEN 3 THEN 2
    WHEN 7 THEN 5
    WHEN 14 THEN 8
    WHEN 30 THEN 15
    ELSE 0
  END;

  UPDATE public.profiles
  SET streak_days = v_new_streak,
      last_study_date = v_today,
      credits = credits + v_reward,
      updated_at = NOW()
  WHERE id = p_user_id
  RETURNING credits INTO v_new_balance;

  IF v_reward > 0 THEN
    INSERT INTO public.credit_transactions (
      user_id,
      amount,
      balance_after,
      transaction_type,
      description
    )
    VALUES (
      p_user_id,
      v_reward,
      v_new_balance,
      'streak_reward',
      v_new_streak || ' gunluk seri odulu'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'already_processed', FALSE,
    'streak_days', v_new_streak,
    'reward_credits', v_reward,
    'balance', v_new_balance
  );
END;
$$;

-- Fail closed on a fresh bootstrap until explicit policies/functions grant access.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_exam_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.premium_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.premium_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_blueprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blueprint_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blueprint_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_subject_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_test_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_session_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_session_question_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_performance ENABLE ROW LEVEL SECURITY;
