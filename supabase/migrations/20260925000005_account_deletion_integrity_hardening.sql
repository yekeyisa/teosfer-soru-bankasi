BEGIN;

-- ============================================================================
-- TEOSFER — Account Deletion Integrity Hardening
--
-- Amaç:
--
-- 1. Normal kullanıcının auth.users kaydı silinirken profiles zincirindeki
--    RESTRICT / NO ACTION foreign key'lerin silme işlemini bloke etmesini
--    engellemek.
--
-- 2. Admin kredi denetim geçmişini silmeden hedef kullanıcı bağlantısını
--    anonimleştirmek.
--
-- 3. Düello geçmişini, skorları, cevapları ve settlement kayıtlarını silmeden
--    silinen kullanıcının kimlik bağlantısını kaldırabilmek.
--
-- 4. RevenueCat silme işlemi local Supabase silmesinden SONRA yapılacağı için,
--    geçici üçüncü taraf hatasının kaybolmaması adına service-role-only bir
--    cleanup kuyruğu oluşturmak.
--
-- Önemli:
--   Admin hesapları uygulamadaki self-service delete endpoint'i tarafından
--   zaten reddedildiği için admin_user_id tarafındaki audit FK'leri bu
--   migration kapsamında değiştirilmez.
-- ============================================================================


-- ============================================================================
-- 1. ADMIN CREDIT AUDIT
--
-- target_user_id canlı profile ilişkisi silme sırasında NULL olur.
--
-- target_user_id_snapshot ise audit amacıyla immutable UUID snapshot olarak
-- korunur. Böylece denetim satırı silinmez ve hangi kullanıcıya işlem yapıldığı
-- tarihsel olarak kaybolmaz.
-- ============================================================================

ALTER TABLE public.admin_credit_adjustments
  ADD COLUMN IF NOT EXISTS target_user_id_snapshot UUID;


UPDATE public.admin_credit_adjustments
SET target_user_id_snapshot = target_user_id
WHERE target_user_id_snapshot IS NULL
  AND target_user_id IS NOT NULL;


ALTER TABLE public.admin_credit_adjustments
  ALTER COLUMN target_user_id DROP NOT NULL;


ALTER TABLE public.admin_credit_adjustments
  DROP CONSTRAINT IF EXISTS admin_credit_adjustments_target_user_id_fkey;


ALTER TABLE public.admin_credit_adjustments
  ADD CONSTRAINT admin_credit_adjustments_target_user_id_fkey
  FOREIGN KEY (target_user_id)
  REFERENCES public.profiles(id)
  ON DELETE SET NULL;


CREATE OR REPLACE FUNCTION public.preserve_admin_credit_adjustment_target_snapshot()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.target_user_id_snapshot IS NULL THEN
      NEW.target_user_id_snapshot := NEW.target_user_id;
    END IF;

  ELSE
    IF NEW.target_user_id_snapshot
         IS DISTINCT FROM OLD.target_user_id_snapshot THEN

      RAISE EXCEPTION
        'admin credit target snapshot is immutable'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;


REVOKE ALL
ON FUNCTION public.preserve_admin_credit_adjustment_target_snapshot()
FROM PUBLIC, anon, authenticated, service_role;


DROP TRIGGER IF EXISTS trg_preserve_admin_credit_adjustment_target_snapshot
ON public.admin_credit_adjustments;


CREATE TRIGGER trg_preserve_admin_credit_adjustment_target_snapshot
BEFORE INSERT OR UPDATE
ON public.admin_credit_adjustments
FOR EACH ROW
EXECUTE FUNCTION public.preserve_admin_credit_adjustment_target_snapshot();


COMMENT ON COLUMN public.admin_credit_adjustments.target_user_id_snapshot IS
  'Immutable historical UUID of the adjusted user. target_user_id may become NULL after account deletion, while this audit snapshot remains.';


-- ============================================================================
-- 2. MATCH SETTLEMENT WINNER
--
-- Kazanan kullanıcı hesabı silinse bile match settlement kaydı korunur.
-- Outcome/rating geçmişi participant settlement satırlarında kalır.
-- ============================================================================

ALTER TABLE duel_private.match_settlements
  DROP CONSTRAINT IF EXISTS match_settlements_winner_user_id_fkey;


ALTER TABLE duel_private.match_settlements
  ADD CONSTRAINT match_settlements_winner_user_id_fkey
  FOREIGN KEY (winner_user_id)
  REFERENCES public.profiles(id)
  ON DELETE SET NULL;


-- ============================================================================
-- 3. LEGACY DUELS HISTORY
--
-- Legacy public.duels.player_one_id daha önce ON DELETE CASCADE idi.
--
-- Bu durum player-one hesabı silindiğinde karşı oyuncunun bütün duel row'unun
-- da silinmesine neden olabilirdi.
--
-- Tarihsel düello kaydını korumak için SET NULL yapılır.
-- ============================================================================

ALTER TABLE public.duels
  ALTER COLUMN player_one_id DROP NOT NULL;


ALTER TABLE public.duels
  DROP CONSTRAINT IF EXISTS duels_player_one_id_fkey;


ALTER TABLE public.duels
  ADD CONSTRAINT duels_player_one_id_fkey
  FOREIGN KEY (player_one_id)
  REFERENCES public.profiles(id)
  ON DELETE SET NULL;


-- ============================================================================
-- 4. CURRENT DUEL MODEL — STABLE PARTICIPANT IDENTITY
--
-- duel_participants.user_id mevcut şemada:
--
--   PRIMARY KEY (match_id, user_id)
--
-- idi.
--
-- Bu nedenle user_id doğrudan SET NULL yapılamazdı.
--
-- Historical participant identity artık:
--
--   PRIMARY KEY (match_id, slot)
--
-- olarak tutulur.
--
-- user_id yalnız canlı kullanıcı bağlantısıdır ve hesap silindiğinde NULL olur.
-- slot ise oyuncunun maçtaki tarihsel kimliğidir ve silinmez.
-- ============================================================================


-- --------------------------------------------------------------------------
-- Child tablolarına kalıcı participant slot ekle.
-- --------------------------------------------------------------------------

ALTER TABLE duel_private.answers
  ADD COLUMN IF NOT EXISTS participant_slot SMALLINT;


ALTER TABLE duel_private.participant_settlements
  ADD COLUMN IF NOT EXISTS participant_slot SMALLINT;


-- --------------------------------------------------------------------------
-- Mevcut verileri participant tablosundan backfill et.
-- --------------------------------------------------------------------------

UPDATE duel_private.answers a
SET participant_slot = p.slot
FROM public.duel_participants p
WHERE p.match_id = a.match_id
  AND p.user_id = a.user_id
  AND a.participant_slot IS NULL;


UPDATE duel_private.participant_settlements s
SET participant_slot = p.slot
FROM public.duel_participants p
WHERE p.match_id = s.match_id
  AND p.user_id = s.user_id
  AND s.participant_slot IS NULL;


-- --------------------------------------------------------------------------
-- Backfill eksik kaldıysa migration fail-closed davranır.
-- --------------------------------------------------------------------------

DO $block$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM duel_private.answers a
    WHERE a.participant_slot IS NULL
  ) THEN
    RAISE EXCEPTION
      'duel_private.answers participant_slot backfill tamamlanamadi.';
  END IF;


  IF EXISTS (
    SELECT 1
    FROM duel_private.participant_settlements s
    WHERE s.participant_slot IS NULL
  ) THEN
    RAISE EXCEPTION
      'duel_private.participant_settlements participant_slot backfill tamamlanamadi.';
  END IF;
END;
$block$;


-- --------------------------------------------------------------------------
-- Eski composite user FK / PK sözleşmelerini kaldır.
-- --------------------------------------------------------------------------

ALTER TABLE duel_private.answers
  DROP CONSTRAINT IF EXISTS answers_match_id_user_id_fkey,
  DROP CONSTRAINT IF EXISTS answers_pkey;


ALTER TABLE duel_private.participant_settlements
  DROP CONSTRAINT IF EXISTS participant_settlements_match_id_user_id_fkey,
  DROP CONSTRAINT IF EXISTS participant_settlements_pkey;


ALTER TABLE public.duel_participants
  DROP CONSTRAINT IF EXISTS duel_participants_pkey,
  DROP CONSTRAINT IF EXISTS duel_participants_match_id_slot_key,
  DROP CONSTRAINT IF EXISTS duel_participants_user_id_fkey;


-- --------------------------------------------------------------------------
-- user_id artık hesap silindiğinde anonimleşebilir.
-- --------------------------------------------------------------------------

ALTER TABLE public.duel_participants
  ALTER COLUMN user_id DROP NOT NULL;


ALTER TABLE duel_private.answers
  ALTER COLUMN user_id DROP NOT NULL,
  ALTER COLUMN participant_slot SET NOT NULL;


ALTER TABLE duel_private.participant_settlements
  ALTER COLUMN user_id DROP NOT NULL,
  ALTER COLUMN participant_slot SET NOT NULL;


-- --------------------------------------------------------------------------
-- Canonical historical participant identity:
--
--   match_id + slot
-- --------------------------------------------------------------------------

ALTER TABLE public.duel_participants
  ADD CONSTRAINT duel_participants_pkey
  PRIMARY KEY (match_id, slot);


-- Aynı canlı user aynı match'e iki kez katılamaz.
-- NULL kullanıcılar historical anonymized rows olduğu için partial unique
-- index NULL kayıtları bloke etmez.
CREATE UNIQUE INDEX IF NOT EXISTS duel_participants_match_user_active_key
ON public.duel_participants (
  match_id,
  user_id
)
WHERE user_id IS NOT NULL;


-- --------------------------------------------------------------------------
-- Kullanıcı hesabı silinince participant row silinmez; yalnız bağlantı NULL olur.
-- --------------------------------------------------------------------------

ALTER TABLE public.duel_participants
  ADD CONSTRAINT duel_participants_user_id_fkey
  FOREIGN KEY (user_id)
  REFERENCES public.profiles(id)
  ON DELETE SET NULL;


-- ============================================================================
-- 5. DUEL ANSWERS
--
-- Cevap geçmişi artık kullanıcı UUID yerine match participant slot ile
-- yapısal olarak bağlıdır.
--
-- user_id canlı kullanıcı olduğu sürece kullanılmaya devam eder.
-- Hesap silinince user_id NULL olur fakat answer row kalır.
-- ============================================================================

ALTER TABLE duel_private.answers
  ADD CONSTRAINT answers_pkey
  PRIMARY KEY (
    round_id,
    participant_slot
  );


ALTER TABLE duel_private.answers
  DROP CONSTRAINT IF EXISTS answers_participant_slot_check;


ALTER TABLE duel_private.answers
  ADD CONSTRAINT answers_participant_slot_check
  CHECK (
    participant_slot IN (1, 2)
  );


ALTER TABLE duel_private.answers
  ADD CONSTRAINT answers_match_id_participant_slot_fkey
  FOREIGN KEY (
    match_id,
    participant_slot
  )
  REFERENCES public.duel_participants(
    match_id,
    slot
  )
  ON DELETE RESTRICT;


ALTER TABLE duel_private.answers
  ADD CONSTRAINT answers_user_id_fkey
  FOREIGN KEY (user_id)
  REFERENCES public.profiles(id)
  ON DELETE SET NULL;


-- ============================================================================
-- 6. PARTICIPANT SETTLEMENTS
--
-- Rating/outcome geçmişi de aynı slot identity modeline taşınır.
-- ============================================================================

ALTER TABLE duel_private.participant_settlements
  ADD CONSTRAINT participant_settlements_pkey
  PRIMARY KEY (
    match_id,
    participant_slot
  );


ALTER TABLE duel_private.participant_settlements
  DROP CONSTRAINT IF EXISTS participant_settlements_participant_slot_check;


ALTER TABLE duel_private.participant_settlements
  ADD CONSTRAINT participant_settlements_participant_slot_check
  CHECK (
    participant_slot IN (1, 2)
  );


ALTER TABLE duel_private.participant_settlements
  ADD CONSTRAINT participant_settlements_match_id_participant_slot_fkey
  FOREIGN KEY (
    match_id,
    participant_slot
  )
  REFERENCES public.duel_participants(
    match_id,
    slot
  )
  ON DELETE RESTRICT;


ALTER TABLE duel_private.participant_settlements
  ADD CONSTRAINT participant_settlements_user_id_fkey
  FOREIGN KEY (user_id)
  REFERENCES public.profiles(id)
  ON DELETE SET NULL;


-- ============================================================================
-- 7. RUNTIME COMPATIBILITY TRIGGER
--
-- Mevcut duel RPC'leri INSERT sırasında participant_slot göndermiyor.
--
-- Bu trigger user_id + match_id üzerinden slot'u server-side doldurur.
-- Böylece mevcut start/answer/finalize fonksiyonlarının çağrı sözleşmesi
-- değişmez.
-- ============================================================================

CREATE OR REPLACE FUNCTION duel_private.fill_participant_slot_from_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, duel_private, pg_temp
AS $function$
DECLARE
  v_slot SMALLINT;
BEGIN
  IF NEW.participant_slot IS NULL THEN
    IF NEW.user_id IS NULL THEN
      RAISE EXCEPTION
        'participant_slot or user_id is required'
        USING ERRCODE = '23502';
    END IF;


    SELECT p.slot
    INTO v_slot
    FROM public.duel_participants p
    WHERE p.match_id = NEW.match_id
      AND p.user_id = NEW.user_id;


    IF NOT FOUND THEN
      RAISE EXCEPTION
        'Duel participant not found'
        USING ERRCODE = '23503';
    END IF;


    NEW.participant_slot :=
      v_slot;
  END IF;


  IF NEW.user_id IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.duel_participants p
       WHERE p.match_id = NEW.match_id
         AND p.slot = NEW.participant_slot
         AND p.user_id = NEW.user_id
     ) THEN

    RAISE EXCEPTION
      'Duel participant slot mismatch'
      USING ERRCODE = '23503';
  END IF;


  RETURN NEW;
END;
$function$;


REVOKE ALL
ON FUNCTION duel_private.fill_participant_slot_from_user()
FROM PUBLIC, anon, authenticated, service_role;


DROP TRIGGER IF EXISTS trg_answers_fill_participant_slot
ON duel_private.answers;


CREATE TRIGGER trg_answers_fill_participant_slot
BEFORE INSERT OR UPDATE OF
  match_id,
  user_id,
  participant_slot
ON duel_private.answers
FOR EACH ROW
EXECUTE FUNCTION duel_private.fill_participant_slot_from_user();


DROP TRIGGER IF EXISTS trg_participant_settlements_fill_participant_slot
ON duel_private.participant_settlements;


CREATE TRIGGER trg_participant_settlements_fill_participant_slot
BEFORE INSERT OR UPDATE OF
  match_id,
  user_id,
  participant_slot
ON duel_private.participant_settlements
FOR EACH ROW
EXECUTE FUNCTION duel_private.fill_participant_slot_from_user();


-- ============================================================================
-- 8. DUEL SUMMARY COMPATIBILITY
--
-- participant_settlements artık user_id yerine stable participant_slot
-- üzerinden duel_participants ile eşleştirilir.
--
-- Aktif kullanıcı cevaplarının okunması user_id üzerinden devam eder.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_duel_summary(
  p_match_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user UUID := auth.uid();
  v_match public.duel_matches%ROWTYPE;
  v_players JSONB;
  v_rounds JSONB;
  v_winner UUID;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION
      'Authentication required';
  END IF;


  SELECT *
  INTO v_match
  FROM public.duel_matches
  WHERE id = p_match_id
  FOR UPDATE;


  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Match not found';
  END IF;


  IF NOT EXISTS (
    SELECT 1
    FROM public.duel_participants
    WHERE match_id = p_match_id
      AND user_id = v_user
  ) THEN
    RAISE EXCEPTION
      'Not a match participant';
  END IF;


  IF v_match.status <> 'completed' THEN
    RETURN pg_catalog.jsonb_build_object(
      'match_id',
      p_match_id,

      'status',
      v_match.status
    );
  END IF;


  PERFORM public.finalize_duel_match(
    p_match_id
  );


  SELECT winner_user_id
  INTO v_winner
  FROM duel_private.match_settlements
  WHERE match_id = p_match_id;


  SELECT pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'user_id',
      p.user_id,

      'score',
      s.final_score,

      'outcome',
      s.outcome,

      'rating_before',
      s.rating_before,

      'rating_after',
      s.rating_after,

      'rating_delta',
      s.rating_delta
    )
    ORDER BY p.slot
  )
  INTO v_players

  FROM public.duel_participants AS p

  JOIN duel_private.participant_settlements AS s
    ON s.match_id = p.match_id
   AND s.participant_slot = p.slot

  WHERE p.match_id = p_match_id;


  SELECT pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'round_no',
      r.round_no,

      'round_id',
      r.id,

      'selected_option',
      a.selected_option,

      'correct_answer',
      c.correct_answer,

      'points_awarded',
      pg_catalog.coalesce(
        a.points_awarded,
        0
      ),

      'explanation',
      c.explanation
    )
    ORDER BY r.round_no
  )
  INTO v_rounds

  FROM public.duel_rounds AS r

  JOIN duel_private.round_content AS c
    ON c.round_id = r.id

  LEFT JOIN duel_private.answers AS a
    ON a.round_id = r.id
   AND a.match_id = p_match_id
   AND a.user_id = v_user

  WHERE r.match_id = p_match_id;


  RETURN pg_catalog.jsonb_build_object(
    'match_id',
    p_match_id,

    'status',
    'completed',

    'winner_user_id',
    v_winner,

    'participants',
    v_players,

    'rounds',
    v_rounds
  );
END;
$function$;


REVOKE ALL
ON FUNCTION public.get_duel_summary(UUID)
FROM PUBLIC, anon, authenticated, service_role;


GRANT EXECUTE
ON FUNCTION public.get_duel_summary(UUID)
TO authenticated, service_role;


-- ============================================================================
-- 9. THIRD-PARTY ACCOUNT DELETION CLEANUP QUEUE
--
-- Local auth user silindikten sonra RevenueCat geçici olarak erişilemezse,
-- kullanıcının artık login yapamayacağı için cleanup talebinin kaybolmaması
-- gerekir.
--
-- Bu tablo yalnız service_role tarafından erişilebilir.
--
-- app_user_id başarılı RevenueCat silmesinden hemen sonra silinir.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.account_deletion_external_cleanup_jobs (
  id UUID PRIMARY KEY
    DEFAULT gen_random_uuid(),

  provider TEXT NOT NULL
    CHECK (
      provider IN (
        'revenuecat'
      )
    ),

  app_user_id UUID NOT NULL,

  status TEXT NOT NULL
    DEFAULT 'prepared'
    CHECK (
      status IN (
        'prepared',
        'pending'
      )
    ),

  attempt_count INTEGER NOT NULL
    DEFAULT 0
    CHECK (
      attempt_count >= 0
    ),

  last_error TEXT,

  created_at TIMESTAMPTZ NOT NULL
    DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL
    DEFAULT NOW(),

  UNIQUE (
    provider,
    app_user_id
  )
);


ALTER TABLE public.account_deletion_external_cleanup_jobs
  ENABLE ROW LEVEL SECURITY;


REVOKE ALL
ON TABLE public.account_deletion_external_cleanup_jobs
FROM PUBLIC, anon, authenticated, service_role;


GRANT
  SELECT,
  INSERT,
  UPDATE,
  DELETE
ON TABLE public.account_deletion_external_cleanup_jobs
TO service_role;


COMMENT ON TABLE public.account_deletion_external_cleanup_jobs IS
  'Service-role-only retry ledger for third-party account deletion after local Supabase account deletion. Contains no profile FK so local deletion cannot be blocked.';


COMMENT ON COLUMN public.account_deletion_external_cleanup_jobs.app_user_id IS
  'Temporary RevenueCat App User ID retained only until provider deletion succeeds.';


COMMIT;