BEGIN;

-- ============================================================================
-- TEOSFER — Admin credit adjustment / refund-debt consistency
--
-- Problem:
--   profiles_refund_credit_debt_offset is a BEFORE UPDATE OF credits trigger.
--   A positive admin credit adjustment can therefore be partially consumed by
--   outstanding refunded RevenueCat credit debt.
--
--   The previous admin_adjust_user_credits implementation calculated v_after
--   before UPDATE and reused that stale value for audit/ledger/API output.
--
-- Fix:
--   Read the actual post-trigger balance with UPDATE ... RETURNING credits.
--   Preserve p_delta as the admin's requested adjustment for audit semantics.
--   Expose effective_delta and refund_offset separately.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_adjust_user_credits(
  p_admin_user_id UUID,
  p_target_user_id UUID,
  p_delta INTEGER,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_reason TEXT := btrim(COALESCE(p_reason, ''));
  v_before BIGINT;
  v_requested_after BIGINT;
  v_after BIGINT;
  v_effective_delta BIGINT;
  v_refund_offset BIGINT := 0;
  v_admin_role TEXT;
  v_adjustment_id UUID;
  v_request_role TEXT;
BEGIN
  -- SECURITY DEFINER altında current_user fonksiyon sahibidir.
  -- Gerçek API isteğinin JWT rolünü ayrıca doğrula.
  v_request_role := LOWER(
    btrim(
      COALESCE(
        NULLIF(
          current_setting('request.jwt.claim.role', TRUE),
          ''
        ),
        NULLIF(
          (
            COALESCE(
              NULLIF(
                current_setting('request.jwt.claims', TRUE),
                ''
              ),
              '{}'
            )::JSONB ->> 'role'
          ),
          ''
        ),
        ''
      )
    )
  );

  -- Production çağrısı yalnız service_role bağlamından kabul edilir.
  -- postgres yalnız SQL Editor / doğrudan DB bakım senaryosu içindir.
  IF session_user <> 'postgres'
     AND v_request_role IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION
      'Admin kredi işlemi yalnızca güvenilir sunucu bağlamından çalıştırılabilir'
      USING ERRCODE = '42501';
  END IF;

  IF p_admin_user_id IS NULL
     OR p_target_user_id IS NULL THEN
    RAISE EXCEPTION
      'Admin ve hedef kullanıcı kimliği zorunludur'
      USING ERRCODE = '23502';
  END IF;

  IF p_delta IS NULL
     OR p_delta = 0
     OR p_delta < -100000
     OR p_delta > 100000 THEN
    RAISE EXCEPTION
      'Kredi değişimi 0 dışında ve en fazla 100000 mutlak değerinde olmalıdır'
      USING ERRCODE = '22003';
  END IF;

  IF char_length(v_reason) < 3
     OR char_length(v_reason) > 300 THEN
    RAISE EXCEPTION
      'İşlem gerekçesi 3-300 karakter arasında olmalıdır'
      USING ERRCODE = '22000';
  END IF;

  -- Admin rolünü DB otoritesinden doğrula ve işlem boyunca sabitle.
  SELECT LOWER(btrim(COALESCE(p.role::TEXT, '')))
  INTO v_admin_role
  FROM public.profiles p
  WHERE p.id = p_admin_user_id
  FOR SHARE;

  IF NOT FOUND
     OR v_admin_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION
      'Kredi işlemi için admin rolü doğrulanamadı'
      USING ERRCODE = '42501';
  END IF;

  -- Aynı kullanıcıya gelen eşzamanlı bakiye değişikliklerini sırala.
  SELECT COALESCE(p.credits, 0)::BIGINT
  INTO v_before
  FROM public.profiles p
  WHERE p.id = p_target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Hedef kullanıcı profili bulunamadı'
      USING ERRCODE = 'P0002';
  END IF;

  v_requested_after := v_before + p_delta::BIGINT;

  IF v_requested_after < 0 THEN
    RAISE EXCEPTION
      'Kredi bakiyesi 0 altına düşürülemez'
      USING ERRCODE = '23514';
  END IF;

  IF v_requested_after > 2147483647 THEN
    RAISE EXCEPTION
      'Kredi bakiyesi desteklenen üst sınırı aşamaz'
      USING ERRCODE = '22003';
  END IF;

  -- Kritik:
  -- Refund-debt BEFORE UPDATE trigger'ı NEW.credits değerini değiştirebilir.
  -- Bu nedenle hesaplanan hedef bakiyeyi değil, gerçekten yazılan bakiyeyi al.
  UPDATE public.profiles
  SET
    credits = v_requested_after::INTEGER,
    updated_at = NOW()
  WHERE id = p_target_user_id
  RETURNING credits::BIGINT
  INTO v_after;

  v_effective_delta := v_after - v_before;

  IF p_delta > 0 THEN
    v_refund_offset :=
      GREATEST(
        p_delta::BIGINT - v_effective_delta,
        0
      );
  END IF;

  -- amount = adminin talep ettiği değişiklik.
  -- balance_after = refund trigger'ı dahil gerçek saklanan bakiye.
  INSERT INTO public.admin_credit_adjustments (
    admin_user_id,
    target_user_id,
    amount,
    balance_before,
    balance_after,
    reason
  )
  VALUES (
    p_admin_user_id,
    p_target_user_id,
    p_delta,
    v_before::INTEGER,
    v_after::INTEGER,
    v_reason
  )
  RETURNING id
  INTO v_adjustment_id;

  -- Refund trigger kendi negatif 'refund' ledger kaydını ayrıca bırakır.
  -- Buradaki amount adminin talep ettiği +/− düzeltmeyi temsil eder.
  INSERT INTO public.credit_transactions (
    user_id,
    amount,
    balance_after,
    transaction_type,
    description,
    source_id
  )
  VALUES (
    p_target_user_id,
    p_delta,
    v_after::INTEGER,
    'admin_adjustment',
    'Admin kredi düzeltmesi: ' || v_reason,
    v_adjustment_id
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'adjustment_id', v_adjustment_id,
    'user_id', p_target_user_id,

    -- Backward-compatible field:
    'delta', p_delta,

    -- Explicit accounting fields:
    'requested_delta', p_delta,
    'effective_delta', v_effective_delta,
    'refund_offset', v_refund_offset,

    'previous_balance', v_before,
    'new_balance', v_after
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.admin_adjust_user_credits(
  UUID,
  UUID,
  INTEGER,
  TEXT
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.admin_adjust_user_credits(
  UUID,
  UUID,
  INTEGER,
  TEXT
)
TO service_role;

COMMENT ON FUNCTION public.admin_adjust_user_credits(
  UUID,
  UUID,
  INTEGER,
  TEXT
) IS
  'Yalnız service_role üzerinden çağrılan; admin rolünü DB içinde doğrulayan; refund-debt trigger sonrası gerçek bakiyeyi audit, ledger ve API sonucuna yansıtan atomik kredi yönetim RPC''sidir.';

COMMIT;
