-- TEOSFER final production security hardening.
-- Additive migration: preserve existing profile-authority behavior while also
-- preventing client-side privilege escalation through public.profiles.role.

CREATE OR REPLACE FUNCTION public.guard_profile_authority_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') THEN
    IF TG_OP = 'INSERT' THEN
      -- Credits and Premium state are always initialized by the trusted server
      -- model. A client must also never self-register as an administrator.
      NEW.credits := 10;
      NEW.is_premium := FALSE;

      IF LOWER(BTRIM(COALESCE(NEW.role::TEXT, ''))) = 'admin' THEN
        RAISE EXCEPTION 'profile role yalnızca sunucu yetkili akışından atanabilir';
      END IF;
    ELSIF NEW.credits IS DISTINCT FROM OLD.credits
       OR NEW.is_premium IS DISTINCT FROM OLD.is_premium
       OR NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'credits/is_premium/role yalnızca sunucu yetkili akışından değiştirilebilir';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Re-assert the trigger without dropping any schema object or data. The trigger
-- already exists on upgraded installations; this block only repairs an
-- incomplete installation safely.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'credits'
  ) AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'is_premium'
  ) AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'role'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'profiles'
      AND t.tgname = 'profiles_authority_columns_guard'
      AND NOT t.tgisinternal
  ) THEN
    CREATE TRIGGER profiles_authority_columns_guard
      BEFORE INSERT OR UPDATE ON public.profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_profile_authority_columns();
  END IF;
END;
$$;
