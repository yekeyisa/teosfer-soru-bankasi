-- 0100_extend_profiles.sql
-- Yeni bir student_states tablosu AÇMIYORUZ; profiles zaten bu rolü üstleniyor.
-- Sadece Leitner/günlük plan motoru için eksik kolonları ekliyoruz.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS target_exam VARCHAR(20),           -- 'DHBT' | 'MBSTS' | 'DKAB' | 'AGS'
  ADD COLUMN IF NOT EXISTS target_score NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS daily_minutes_target INT NOT NULL DEFAULT 40,
  ADD COLUMN IF NOT EXISTS streak_days INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_study_date DATE,
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.profiles.target_exam IS 'Günlük plan motorunun hangi sınav için soru seçeceğini belirler.';
COMMENT ON COLUMN public.profiles.streak_days IS 'Üst üste çalışılan gün sayısı; daily_plans tamamlandığında client tarafından artırılır.';
