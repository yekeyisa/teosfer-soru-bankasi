-- 0103_daily_plans.sql
-- Günlük reçete önbelleği. Sıfır ek hesaplama maliyeti için (gün içinde
-- kaç kez açılırsa açılsın aynı satır döner).

CREATE TABLE IF NOT EXISTS public.daily_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    exam_type VARCHAR(20) NOT NULL,
    plan_date DATE NOT NULL DEFAULT CURRENT_DATE,
    question_ids UUID[] NOT NULL DEFAULT '{}',
    completed_ids UUID[] NOT NULL DEFAULT '{}',
    total_duration_minutes INT NOT NULL DEFAULT 40,
    ai_rationale TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_progress', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, exam_type, plan_date)
);

ALTER TABLE public.daily_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS daily_plans_owner_select ON public.daily_plans;
CREATE POLICY daily_plans_owner_select ON public.daily_plans
    FOR SELECT USING (auth.uid() = user_id);

-- INSERT/UPDATE yalnızca generate_daily_plan / submit_practice_answer
-- (SECURITY DEFINER) üzerinden yapılır.
