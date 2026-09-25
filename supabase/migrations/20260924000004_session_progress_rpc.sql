BEGIN;

-- ============================================================================
-- TEOSFER — Session progress authority
--
-- Amaç:
--   * Canlı DB'de bulunan get_session_progress RPC'sini migration geçmişine alır.
--   * question_attempts için doğru foreign-key alanı olan test_session_id'yi
--     kullanır.
--   * UI'nin test_session_questions ve question_attempts tablolarını doğrudan
--     saymasına gerek bırakmadan tek güvenli sözleşmede toplam + cevaplanan
--     soru sayısını döndürür.
--   * Yalnız oturum sahibinin kendi ilerlemesini okuyabilmesini sağlar.
-- ============================================================================

-- Mevcut canlı fonksiyon iki kolon döndürdüğü için dönüş tipi CREATE OR REPLACE
-- ile değiştirilemez. Aynı imzayı güvenli biçimde yeniden kuruyoruz.
DROP FUNCTION IF EXISTS public.get_session_progress(UUID);

CREATE FUNCTION public.get_session_progress(
  p_session_id UUID
)
RETURNS TABLE (
  total_questions INTEGER,
  total_answered INTEGER,
  last_answered_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Yetkisiz erişim'
      USING ERRCODE = '42501';
  END IF;

  IF p_session_id IS NULL THEN
    RAISE EXCEPTION 'Oturum kimliği zorunludur'
      USING ERRCODE = '23502';
  END IF;

  -- SECURITY DEFINER RLS'i aşabildiği için sahiplik fonksiyon gövdesinde
  -- açıkça doğrulanır. Başkasının session UUID'sini bilen kullanıcı dahi
  -- ilerleme bilgisini okuyamaz.
  IF NOT EXISTS (
    SELECT 1
    FROM public.test_sessions ts
    WHERE ts.id = p_session_id
      AND ts.user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'Oturum bulunamadı veya yetkisiz erişim'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    COUNT(DISTINCT tsq.question_id)::INTEGER AS total_questions,
    COUNT(DISTINCT qa.question_id)::INTEGER AS total_answered,
    MAX(qa.created_at) AS last_answered_at
  FROM public.test_session_questions tsq
  LEFT JOIN public.question_attempts qa
    ON qa.test_session_id = tsq.session_id
   AND qa.question_id = tsq.question_id
   AND qa.user_id = v_user_id
  WHERE tsq.session_id = p_session_id;
END;
$function$;

REVOKE ALL
ON FUNCTION public.get_session_progress(UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.get_session_progress(UUID)
TO authenticated, service_role;

COMMENT ON FUNCTION public.get_session_progress(UUID) IS
  'Oturum sahibine session toplam soru sayısını, geçerli cevaplanmış soru sayısını ve son cevap zamanını güvenli tek RPC sözleşmesiyle döndürür.';

COMMIT;