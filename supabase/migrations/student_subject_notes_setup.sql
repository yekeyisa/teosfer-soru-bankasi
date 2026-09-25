-- Öğrencinin kişisel notları; yayımlanmış subject_notes tablosundan ayrıdır.
CREATE TABLE IF NOT EXISTS public.student_subject_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exam_type text NOT NULL CHECK (exam_type IN ('DKAB', 'DHBT', 'MBSTS')),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS student_subject_notes_user_exam_updated_idx
  ON public.student_subject_notes (user_id, exam_type, updated_at DESC);

ALTER TABLE public.student_subject_notes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.student_subject_notes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_subject_notes TO authenticated;

DROP POLICY IF EXISTS "student_notes_select_own" ON public.student_subject_notes;
DROP POLICY IF EXISTS "student_notes_insert_own" ON public.student_subject_notes;
DROP POLICY IF EXISTS "student_notes_update_own" ON public.student_subject_notes;
DROP POLICY IF EXISTS "student_notes_delete_own" ON public.student_subject_notes;

CREATE POLICY "student_notes_select_own" ON public.student_subject_notes
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "student_notes_insert_own" ON public.student_subject_notes
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "student_notes_update_own" ON public.student_subject_notes
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "student_notes_delete_own" ON public.student_subject_notes
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);
