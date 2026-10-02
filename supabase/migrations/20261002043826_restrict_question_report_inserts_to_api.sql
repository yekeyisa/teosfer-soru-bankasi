-- Reports are created only through /api/question-reports after server validation.
-- Keep admin SELECT/UPDATE and server-side service_role access unchanged.
REVOKE INSERT ON TABLE public.question_reports FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Kullanıcılar soru hatası bildirebilir"
  ON public.question_reports;