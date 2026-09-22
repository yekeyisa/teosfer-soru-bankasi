-- TEOSFER avatar storage + profile authority hardening.
-- Additive migration. Existing public.profiles.avatar_url column is reused.
-- Preserves the verified commerce/profile authority guard and also closes the
-- existing direct-client gap for duel authority columns.

-- 1) Create/tighten the public avatar bucket.
-- Original JPG/PNG/WebP files are processed on the client; Storage receives
-- only the final 512x512 WebP output.
INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'avatars',
  'avatars',
  true,
  5242880,
  ARRAY['image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2) Authenticated users may mutate only WebP objects under their own UUID
-- folder. Public bucket reads use the public object endpoint; no broad object
-- listing policy is granted.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'avatars_insert_own_folder'
  ) THEN
    CREATE POLICY avatars_insert_own_folder
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND lower(storage.extension(name)) = 'webp'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'avatars_update_own_folder'
  ) THEN
    CREATE POLICY avatars_update_own_folder
      ON storage.objects
      FOR UPDATE
      TO authenticated
      USING (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      WITH CHECK (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND lower(storage.extension(name)) = 'webp'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'avatars_delete_own_folder'
  ) THEN
    CREATE POLICY avatars_delete_own_folder
      ON storage.objects
      FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END;
$$;

-- 3) Preserve the current verified profile authority behavior and extend it.
-- The current profiles UPDATE RLS is ownership-only; therefore every
-- server-authoritative profile field must be blocked by this trigger.
CREATE OR REPLACE FUNCTION public.guard_profile_authority_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') THEN
    IF TG_OP = 'INSERT' THEN
      -- Commerce authority defaults.
      NEW.credits := 10;
      NEW.is_premium := FALSE;

      -- Avatar metadata is server-authoritative.
      NEW.avatar_url := NULL;

      -- Duel authority defaults are server-owned.
      NEW.duel_lives := 5;
      NEW.duel_rating := 1000;
      NEW.duel_wins := 0;
      NEW.duel_draws := 0;
      NEW.duel_losses := 0;

      IF LOWER(BTRIM(COALESCE(NEW.role::TEXT, ''))) = 'admin' THEN
        RAISE EXCEPTION 'profile role yalnızca sunucu yetkili akışından atanabilir';
      END IF;

    ELSIF NEW.credits IS DISTINCT FROM OLD.credits
       OR NEW.is_premium IS DISTINCT FROM OLD.is_premium
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url
       OR NEW.duel_lives IS DISTINCT FROM OLD.duel_lives
       OR NEW.duel_rating IS DISTINCT FROM OLD.duel_rating
       OR NEW.duel_wins IS DISTINCT FROM OLD.duel_wins
       OR NEW.duel_draws IS DISTINCT FROM OLD.duel_draws
       OR NEW.duel_losses IS DISTINCT FROM OLD.duel_losses THEN
      RAISE EXCEPTION
        'server-authoritative profile alanları yalnızca sunucu yetkili akışından değiştirilebilir';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Re-assert the trigger without dropping data or schema.
DO $$
BEGIN
  IF NOT EXISTS (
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
