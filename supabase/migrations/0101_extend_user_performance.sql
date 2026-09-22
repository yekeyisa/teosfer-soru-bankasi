-- 0101_extend_user_performance.sql
CREATE TABLE IF NOT EXISTS public.user_performance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    question_id UUID REFERENCES public.questions(id) ON DELETE CASCADE,
    is_correct BOOLEAN NOT NULL,
    topic_name VARCHAR(128),
    source_type VARCHAR(20) NOT NULL DEFAULT 'legacy',
    client_answer_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_performance
  ADD COLUMN IF NOT EXISTS source_type VARCHAR(20) NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS client_answer_id UUID,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_performance_client_answer
  ON public.user_performance (user_id, client_answer_id)
  WHERE client_answer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_performance_user_topic
  ON public.user_performance (user_id, topic_name);

ALTER TABLE public.user_performance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_performance_owner_select ON public.user_performance;
CREATE POLICY user_performance_owner_select ON public.user_performance
    FOR SELECT USING (auth.uid() = user_id);
