DO $verify$
DECLARE
  v_with_check text;
  v_guard text;
BEGIN
  SELECT with_check
  INTO v_with_check
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'profiles'
    AND policyname = 'Kullanıcılar sadece zararsız alanları güncelleyebilir';

  IF v_with_check IS NULL THEN
    RAISE EXCEPTION 'profiles UPDATE policy missing';
  END IF;

  IF lower(v_with_check) LIKE '%from profiles%'
     OR lower(v_with_check) LIKE '%from public.profiles%' THEN
    RAISE EXCEPTION 'profiles UPDATE policy still recursively queries profiles';
  END IF;

  IF lower(v_with_check) NOT LIKE '%auth.uid()%'
     OR lower(v_with_check) NOT LIKE '%= id%' THEN
    RAISE EXCEPTION 'profiles UPDATE policy does not bind row ownership to auth.uid()';
  END IF;

  SELECT lower(pg_get_functiondef(p.oid))
  INTO v_guard
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.oid = to_regprocedure('public.guard_profile_authority_columns()');

  IF v_guard IS NULL THEN
    RAISE EXCEPTION 'guard_profile_authority_columns() missing';
  END IF;

  IF v_guard NOT LIKE '%new.credits is distinct from old.credits%'
     OR v_guard NOT LIKE '%new.is_premium is distinct from old.is_premium%'
     OR v_guard NOT LIKE '%new.role is distinct from old.role%'
     OR v_guard NOT LIKE '%new.duel_lives is distinct from old.duel_lives%'
     OR v_guard NOT LIKE '%new.duel_rating is distinct from old.duel_rating%'
  THEN
    RAISE EXCEPTION 'profile authority trigger guard is incomplete';
  END IF;
END
$verify$;

SELECT 'PROFILES_UPDATE_RLS_RECURSION_VERIFY' AS check_name, true AS passed;
