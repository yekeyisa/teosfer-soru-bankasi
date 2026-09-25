BEGIN;

-- ============================================================================
-- TEOSFER — Profiles Authenticated Update Permission & Policy Normalization
--
-- Amaç:
--   * authenticated kullanıcının kendi profile satırını güncelleyebilmesini
--     yeniden etkinleştirmek.
--   * anon / PUBLIC UPDATE erişimini kapalı tutmak.
--   * RLS UPDATE erişimini yalnız id = auth.uid() sahiplik koşuluna bağlamak.
--   * guard_profile_authority_columns trigger'ını aynen korumak.
--
-- Güvenlik katmanları:
--
--   TABLE GRANT
--       authenticated -> UPDATE
--       anon          -> UPDATE YOK
--
--   RLS
--       yalnız auth.uid() = profiles.id
--
--   TRIGGER
--       credits
--       is_premium
--       role
--       avatar_url
--       duel_lives
--       duel_rating
--       duel_wins
--       duel_draws
--       duel_losses
--       streak_days
--       last_study_date
--
--   alanlarının istemci tarafından değiştirilmesini engellemeye devam eder.
-- ============================================================================


-- ============================================================================
-- 1. RLS zorunlu
-- ============================================================================

ALTER TABLE public.profiles
ENABLE ROW LEVEL SECURITY;


-- ============================================================================
-- 2. Table-level privileges
--
-- PUBLIC ve anon profilleri UPDATE edemez.
-- authenticated rolü Data API üzerinden UPDATE yapabilir; gerçek satır erişimi
-- aşağıdaki RLS policy tarafından sınırlandırılır.
--
-- SELECT açıkça korunur; PostgreSQL RLS UPDATE işlemleri için SELECT erişimi ve
-- SELECT policy de gereklidir.
-- ============================================================================

REVOKE UPDATE
ON TABLE public.profiles
FROM PUBLIC, anon;


GRANT SELECT, UPDATE
ON TABLE public.profiles
TO authenticated;


-- ============================================================================
-- 3. Eski geniş / implicit UPDATE policy'yi kaldır
--
-- Canlı DB'deki:
--
--   "Kullanıcılar sadece zararsız alanları güncelleyebilir"
--
-- policy'si PUBLIC rollerine uygulanıyordu. Trigger kritik kolonları korusa da
-- UPDATE sahiplik modelini açıkça yalnız authenticated rolüne bağlamak daha
-- deterministik ve denetlenebilir bir sözleşmedir.
-- ============================================================================

DROP POLICY IF EXISTS
  "Kullanıcılar sadece zararsız alanları güncelleyebilir"
ON public.profiles;


DROP POLICY IF EXISTS
  profiles_authenticated_update_own
ON public.profiles;


-- ============================================================================
-- 4. Canonical authenticated owner UPDATE policy
--
-- USING:
--   Var olan satır yalnız oturum sahibine aitse UPDATE için seçilebilir.
--
-- WITH CHECK:
--   UPDATE sonrasındaki satır da aynı kullanıcıya ait kalmalıdır.
--
-- Böylece kullanıcı kendi profile id değerini başka bir kullanıcıya taşıyamaz.
-- ============================================================================

CREATE POLICY profiles_authenticated_update_own
ON public.profiles
AS PERMISSIVE
FOR UPDATE
TO authenticated
USING (
  (SELECT auth.uid()) = id
)
WITH CHECK (
  (SELECT auth.uid()) = id
);


-- ============================================================================
-- 5. Restrictive defense-in-depth owner guard
--
-- Mevcut profiles_owner_update_guard mantığı korunur ve explicit olarak yeniden
-- tanımlanır.
--
-- PERMISSIVE policy erişim yolunu açar.
-- RESTRICTIVE policy ise authenticated UPDATE işlemlerinde sahiplik koşulunun
-- her durumda sağlanmasını zorunlu kılar.
-- ============================================================================

DROP POLICY IF EXISTS
  profiles_owner_update_guard
ON public.profiles;


CREATE POLICY profiles_owner_update_guard
ON public.profiles
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (
  id = (SELECT auth.uid())
)
WITH CHECK (
  id = (SELECT auth.uid())
);


-- ============================================================================
-- 6. Authority trigger safety assertion
--
-- Bu migration trigger'ı değiştirmez.
--
-- Ancak yanlışlıkla trigger kaldırılmış bir ortamda authenticated UPDATE iznini
-- açmak server-authoritative kolonları istemciye açabileceğinden migration
-- fail-closed davranır.
-- ============================================================================

DO $block$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t

    JOIN pg_proc p
      ON p.oid = t.tgfoid

    JOIN pg_namespace n
      ON n.oid = p.pronamespace

    WHERE t.tgrelid =
            'public.profiles'::regclass

      AND NOT t.tgisinternal

      AND n.nspname =
            'public'

      AND p.proname =
            'guard_profile_authority_columns'
  ) THEN
    RAISE EXCEPTION
      'guard_profile_authority_columns trigger profiles tablosunda bulunamadi.';
  END IF;
END;
$block$;


COMMENT ON POLICY profiles_authenticated_update_own
ON public.profiles IS
  'Allows authenticated users to update only their own profile row. Server-authoritative columns remain protected by guard_profile_authority_columns.';


COMMENT ON POLICY profiles_owner_update_guard
ON public.profiles IS
  'Restrictive defense-in-depth policy requiring auth.uid() = profiles.id for every authenticated profile update.';


COMMIT;