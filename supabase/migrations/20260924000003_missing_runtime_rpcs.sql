BEGIN;

-- ============================================================================
-- TEOSFER — Missing runtime RPCs
--
-- Amaç:
--   1) admin_adjust_user_credits
--   2) admin_grant_premium
--   3) general_exam_question_capacity
--   4) branch_question_capacity
--   5) shared_branch_test_ids
--
-- Güvenlik prensipleri:
--   * SECURITY DEFINER fonksiyonlarda search_path sabittir.
--   * Finansal/yetki veren admin RPC'leri yalnız service_role tarafından
--     çağrılabilir.
--   * Admin kimliği ayrıca profiles.role üzerinden veritabanında doğrulanır.
--   * Kapasite RPC'leri yalnız gerçek authenticated admin tarafından çalışır.
--   * Öğrenci katalog RPC'si kullanıcının kendi sınav kapsamına bağlanır.
--   * PUBLIC/anon varsayılan EXECUTE yetkileri açıkça kaldırılır.
--   * Kredi ve Premium mutasyonları tek PostgreSQL transaction'ı içinde,
--     satır kilitleriyle atomik olarak gerçekleşir.
--
-- Not:
--   Canlı sistemde kullanılan admin Premium denetim tablosu da bu migration'a
--   alınmıştır; aksi halde admin_grant_premium temiz kurulumda eksik bağımlılığa
--   sahip olurdu.
-- ============================================================================


-- ============================================================================
-- 0. ADMIN PREMIUM AUDIT LEDGER
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.admin_premium_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  admin_user_id UUID NOT NULL
    REFERENCES public.profiles(id)
    ON DELETE RESTRICT,

  user_id UUID NOT NULL
    REFERENCES public.profiles(id)
    ON DELETE CASCADE,

  subscription_id UUID NOT NULL UNIQUE
    REFERENCES public.premium_subscriptions(id)
    ON DELETE CASCADE,

  plan_id TEXT NOT NULL
    REFERENCES public.premium_plans(id),

  reason TEXT NOT NULL
    CHECK (
      char_length(btrim(reason)) >= 3
      AND char_length(btrim(reason)) <= 300
    ),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS admin_premium_grants_admin_created_idx
  ON public.admin_premium_grants(admin_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_premium_grants_user_created_idx
  ON public.admin_premium_grants(user_id, created_at DESC);

ALTER TABLE public.admin_premium_grants
  ENABLE ROW LEVEL SECURITY;

-- Audit ledger istemci tarafından yazılamaz/değiştirilemez/silinemez.
REVOKE ALL
ON TABLE public.admin_premium_grants
FROM PUBLIC, anon, authenticated, service_role;

-- service_role yalnız audit okuyabilsin.
-- INSERT, UPDATE ve DELETE yalnız SECURITY DEFINER otoritesi üzerinden yapılır.
GRANT SELECT
ON TABLE public.admin_premium_grants
TO service_role;

COMMENT ON TABLE public.admin_premium_grants IS
  'Admin tarafından ödeme alınmadan verilen Premium üyeliklerinin gerekçeli, sunucu otoriteli audit kaydıdır.';


-- ============================================================================
-- 1. admin_adjust_user_credits
-- ============================================================================
--
-- Beklenen çağrı:
--   admin_adjust_user_credits(
--     p_admin_user_id uuid,
--     p_target_user_id uuid,
--     p_delta integer,
--     p_reason text
--   )
--
-- API:
--   app/api/admin/credits/route.ts
--
-- Dönüş:
--   {
--     success,
--     adjustment_id,
--     user_id,
--     delta,
--     previous_balance,
--     new_balance
--   }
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
  v_after BIGINT;
  v_admin_role TEXT;
  v_adjustment_id UUID;
  v_request_role TEXT;
BEGIN
  -- SECURITY DEFINER altında current_user fonksiyon sahibidir.
  -- Bu nedenle gerçek API isteğinin JWT rolünü ayrıca doğrula.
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

  v_after := v_before + p_delta::BIGINT;

  IF v_after < 0 THEN
    RAISE EXCEPTION
      'Kredi bakiyesi 0 altına düşürülemez'
      USING ERRCODE = '23514';
  END IF;

  IF v_after > 2147483647 THEN
    RAISE EXCEPTION
      'Kredi bakiyesi desteklenen üst sınırı aşamaz'
      USING ERRCODE = '22003';
  END IF;

  -- Aşağıdaki UPDATE + audit + ledger INSERT'leri aynı RPC transaction'ındadır.
  -- Herhangi biri hata verirse tamamı rollback olur.
  UPDATE public.profiles
  SET
    credits = v_after::INTEGER,
    updated_at = NOW()
  WHERE id = p_target_user_id;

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
    'delta', p_delta,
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
  'Yalnız service_role üzerinden çağrılan, admin rolünü DB içinde doğrulayan, bakiye + audit + credit ledger işlemlerini atomik yapan kredi yönetim RPC''sidir.';


-- ============================================================================
-- 2. admin_grant_premium
-- ============================================================================
--
-- Beklenen çağrı:
--   admin_grant_premium(
--     p_admin_user_id uuid,
--     p_target_user_id uuid,
--     p_plan_id text,
--     p_reason text
--   )
--
-- API:
--   app/api/admin/premium/route.ts
--
-- Davranış:
--   * ödeme kaydı oluşturmaz
--   * auto_renew = false
--   * aylık / yıllık plan snapshot'larını saklar
--   * ilk aylık bonusu mevcut premium_credit_grants otoritesi üzerinden verir
--   * admin gerekçesini audit tablosuna yazar
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_grant_premium(
  p_admin_user_id UUID,
  p_target_user_id UUID,
  p_plan_id TEXT,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_request_role TEXT;
  v_admin_role TEXT;
  v_reason TEXT := btrim(COALESCE(p_reason, ''));

  v_plan public.premium_plans%ROWTYPE;

  v_started_at TIMESTAMPTZ := NOW();
  v_ends_at TIMESTAMPTZ;
  v_duration_months INTEGER;

  v_subscription_id UUID;
  v_audit_id UUID;

  v_has_active_premium BOOLEAN := FALSE;
  v_is_premium BOOLEAN := FALSE;

  v_credit_result JSONB;
  v_credits_added INTEGER := 0;
BEGIN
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

  IF session_user <> 'postgres'
     AND v_request_role IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION
      'Admin Premium işlemi yalnızca güvenilir sunucu bağlamından çalıştırılabilir'
      USING ERRCODE = '42501';
  END IF;

  IF p_admin_user_id IS NULL
     OR p_target_user_id IS NULL THEN
    RAISE EXCEPTION
      'Admin ve hedef kullanıcı kimliği zorunludur'
      USING ERRCODE = '23502';
  END IF;

  IF p_plan_id IS NULL
     OR p_plan_id NOT IN (
       'premium_monthly',
       'premium_annual'
     ) THEN
    RAISE EXCEPTION
      'Geçersiz Premium planı'
      USING ERRCODE = '22000';
  END IF;

  IF char_length(v_reason) < 3
     OR char_length(v_reason) > 300 THEN
    RAISE EXCEPTION
      'İşlem gerekçesi 3-300 karakter arasında olmalıdır'
      USING ERRCODE = '22000';
  END IF;

  IF p_admin_user_id = p_target_user_id THEN
    RAISE EXCEPTION
      'Yönetici kendi hesabına Premium tanımlayamaz'
      USING ERRCODE = '42501';
  END IF;

  -- Admin DB rolünü doğrula.
  SELECT LOWER(btrim(COALESCE(p.role::TEXT, '')))
  INTO v_admin_role
  FROM public.profiles p
  WHERE p.id = p_admin_user_id
  FOR SHARE;

  IF NOT FOUND
     OR v_admin_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION
      'Yönetici yetkisi bulunamadı'
      USING ERRCODE = '42501';
  END IF;

  -- Yetkili planın güncel sunucu kataloğunu transaction süresince sabitle.
  SELECT pp.*
  INTO v_plan
  FROM public.premium_plans pp
  WHERE pp.id = p_plan_id
    AND pp.is_active = TRUE
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Premium planı kullanılamıyor'
      USING ERRCODE = '22000';
  END IF;

  v_duration_months := COALESCE(v_plan.duration_months, 0);

  -- API ve UI bu iki planı sabit 1 / 12 aylık ürün olarak sunuyor.
  IF (
       p_plan_id = 'premium_monthly'
       AND v_duration_months <> 1
     )
     OR (
       p_plan_id = 'premium_annual'
       AND v_duration_months <> 12
     ) THEN
    RAISE EXCEPTION
      'Premium plan süresi katalog sözleşmesiyle uyuşmuyor'
      USING ERRCODE = '23514';
  END IF;

  -- Aynı hedefe iki admin grant isteğinin yarışmasını önler.
  PERFORM 1
  FROM public.profiles p
  WHERE p.id = p_target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Kullanıcı bulunamadı'
      USING ERRCODE = 'P0002';
  END IF;

  -- Merkezi Premium otoritesiyle uyumlu aktif erişim kontrolü.
  --
  -- Web/admin/RevenueCat normalize edilmiş subscription satırları ile
  -- RevenueCat entitlement satırlarının ikisi de dikkate alınır.
  SELECT
    (
      EXISTS (
        SELECT 1
        FROM public.premium_subscriptions ps
        WHERE ps.user_id = p_target_user_id
          AND ps.ends_at IS NOT NULL
          AND ps.ends_at > NOW()
          AND LOWER(
                COALESCE(
                  ps.status,
                  'active'
                )
              ) NOT IN (
                'expired',
                'refunded',
                'revoked',
                'inactive'
              )
      )
      OR
      EXISTS (
        SELECT 1
        FROM public.premium_entitlements pe
        WHERE pe.user_id = p_target_user_id
          AND pe.status IN (
                'active',
                'cancelled',
                'grace_period',
                'billing_issue'
              )
          AND pe.revoked_at IS NULL
          AND pe.expires_at IS NOT NULL
          AND pe.expires_at > NOW()
      )
    )
  INTO v_has_active_premium;

  IF v_has_active_premium THEN
    RAISE EXCEPTION
      'Kullanıcının zaten aktif Premium üyeliği var'
      USING ERRCODE = '23505';
  END IF;

  v_ends_at :=
    v_started_at
    + make_interval(
        months => v_duration_months
      );

  -- Subscription, audit, Premium cache ve ilk bonus aynı transaction içindedir.
  INSERT INTO public.premium_subscriptions (
    user_id,
    plan_id,
    payment_provider,
    provider_subscription_id,
    provider_payment_id,
    status,
    started_at,
    ends_at,
    auto_renew,
    monthly_bonus_credits_snapshot,
    credit_bonus_percentage_snapshot,
    duration_months_snapshot
  )
  VALUES (
    p_target_user_id,
    v_plan.id,
    'admin',
    NULL,
    NULL,
    'active',
    v_started_at,
    v_ends_at,
    FALSE,
    GREATEST(
      COALESCE(
        v_plan.monthly_bonus_credits,
        0
      ),
      0
    ),
    GREATEST(
      COALESCE(
        v_plan.credit_bonus_percentage,
        0
      ),
      0
    ),
    v_duration_months
  )
  RETURNING id
  INTO v_subscription_id;

  INSERT INTO public.admin_premium_grants (
    admin_user_id,
    user_id,
    subscription_id,
    plan_id,
    reason
  )
  VALUES (
    p_admin_user_id,
    p_target_user_id,
    v_subscription_id,
    v_plan.id,
    v_reason
  )
  RETURNING id
  INTO v_audit_id;

  -- profiles.is_premium yalnız merkezi server authority tarafından güncellenir.
  v_is_premium :=
    public.refresh_user_premium(
      p_target_user_id
    );

  IF v_is_premium IS NOT TRUE THEN
    RAISE EXCEPTION
      'Premium üyeliği merkezi profil otoritesine yansıtılamadı'
      USING ERRCODE = '55000';
  END IF;

  -- İlk aylık bonus mevcut idempotent premium_credit_grants sistemi üzerinden
  -- ödenir. Yıllık üyeliğin sonraki bonusları kendi dönemlerinde verilir.
  v_credit_result :=
    public.grant_due_premium_credits(
      p_target_user_id
    );

  v_credits_added :=
    COALESCE(
      NULLIF(
        v_credit_result ->> 'credits_added',
        ''
      )::INTEGER,
      0
    );

  RETURN jsonb_build_object(
    'success', TRUE,
    'audit_id', v_audit_id,
    'subscription_id', v_subscription_id,
    'user_id', p_target_user_id,
    'plan_id', v_plan.id,
    'started_at', v_started_at,
    'ends_at', v_ends_at,
    'credits_added', v_credits_added,
    'is_premium', v_is_premium
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.admin_grant_premium(
  UUID,
  UUID,
  TEXT,
  TEXT
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.admin_grant_premium(
  UUID,
  UUID,
  TEXT,
  TEXT
)
TO service_role;

COMMENT ON FUNCTION public.admin_grant_premium(
  UUID,
  UUID,
  TEXT,
  TEXT
) IS
  'Yalnız service_role üzerinden çağrılan; admin rolü, aktif Premium çakışması, subscription, audit ve ilk bonus işlemlerini tek transaction içinde yöneten Premium yönetim RPC''sidir.';


-- ============================================================================
-- 3. general_exam_question_capacity
-- ============================================================================
--
-- Beklenen çağrı:
--   general_exam_question_capacity(
--     p_blueprint_id uuid,
--     p_category_id uuid,
--     p_test_count integer
--   )
--
-- UI:
--   app/admin/denemeler/page.tsx
--
-- Dönüş:
--   section_name
--   topic_name
--   mapped_subjects
--   percentage
--   per_test
--   needed
--   available
--   missing
--
-- "available":
--   * aktif soru
--   * doğru sınav eligibility
--   * kategori filtresi
--   * aktif eski kataloglarda kullanılmamış
--   * aktif legacy exam template içinde kullanılmamış
--
-- Branş denemesi ile genel deneme arasındaki mevcut paylaşım kuralı korunur.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.general_exam_question_capacity(
  p_blueprint_id UUID,
  p_category_id UUID,
  p_test_count INTEGER DEFAULT 1
)
RETURNS TABLE (
  section_name TEXT,
  topic_name TEXT,
  mapped_subjects TEXT,
  percentage INTEGER,
  per_test INTEGER,
  needed INTEGER,
  available INTEGER,
  missing INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_exam_type TEXT;
  v_category public.test_categories%ROWTYPE;
BEGIN
  IF v_user_id IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM public.profiles p
       WHERE p.id = v_user_id
         AND LOWER(
               btrim(
                 COALESCE(
                   p.role::TEXT,
                   ''
                 )
               )
             ) = 'admin'
     ) THEN
    RAISE EXCEPTION
      'Admin yetkisi gerekiyor'
      USING ERRCODE = '42501';
  END IF;

  IF p_blueprint_id IS NULL
     OR p_category_id IS NULL THEN
    RAISE EXCEPTION
      'Blueprint ve kategori zorunludur'
      USING ERRCODE = '23502';
  END IF;

  IF p_test_count IS NULL
     OR p_test_count < 1
     OR p_test_count > 100 THEN
    RAISE EXCEPTION
      'Deneme sayısı 1-100 olmalı'
      USING ERRCODE = '22003';
  END IF;

  SELECT LOWER(btrim(eb.exam_type))
  INTO v_exam_type
  FROM public.exam_blueprints eb
  WHERE eb.id = p_blueprint_id
    AND eb.is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Aktif blueprint bulunamadı'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_exam_type NOT IN (
       'dhbt',
       'dkab',
       'mbsts'
     ) THEN
    RAISE EXCEPTION
      'Blueprint sınav türü geçersiz'
      USING ERRCODE = '22000';
  END IF;

  SELECT tc.*
  INTO v_category
  FROM public.test_categories tc
  WHERE tc.id = p_category_id
    AND tc.is_active = TRUE
    AND tc.scope = 'general_exam'
    AND (
      tc.exam_type IS NULL
      OR LOWER(
           btrim(
             tc.exam_type
           )
         ) = v_exam_type
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Genel deneme kategorisi bulunamadı'
      USING ERRCODE = 'P0002';
  END IF;

  -- Mevcut general generator karma kategori üretmiyor.
  IF v_category.selection_mode NOT IN (
       'difficulty',
       'tags',
       'difficulty_and_tags'
     ) THEN
    RAISE EXCEPTION
      'Genel deneme kategorisi geçersiz'
      USING ERRCODE = '22000';
  END IF;

  IF v_category.selection_mode IN (
       'difficulty',
       'difficulty_and_tags'
     )
     AND LOWER(
           btrim(
             COALESCE(
               v_category.difficulty,
               ''
             )
           )
         ) NOT IN (
           'easy',
           'medium',
           'hard'
         ) THEN
    RAISE EXCEPTION
      'Kategori zorluk kuralı geçersiz'
      USING ERRCODE = '22000';
  END IF;

  IF v_category.selection_mode IN (
       'tags',
       'difficulty_and_tags'
     )
     AND COALESCE(
           cardinality(
             v_category.required_tags
           ),
           0
         ) = 0 THEN
    RAISE EXCEPTION
      'Kategori etiketi eksik'
      USING ERRCODE = '22000';
  END IF;

  RETURN QUERY

  WITH raw_allocation AS (
    SELECT
      bs.id AS section_id,
      bs.section_name::TEXT AS section_label,
      bs.sort_order,
      bs.question_count AS section_total,

      bt.id AS topic_id,
      bt.topic_name::TEXT AS topic_label,
      bt.percentage AS topic_percentage,

      floor(
        bs.question_count
        * bt.percentage
        / 100.0
      )::INTEGER AS base_count,

      (
        bs.question_count
        * bt.percentage
        / 100.0
      )
      -
      floor(
        bs.question_count
        * bt.percentage
        / 100.0
      ) AS fractional_remainder

    FROM public.blueprint_sections bs

    JOIN public.blueprint_topics bt
      ON bt.section_id = bs.id

    WHERE bs.blueprint_id = p_blueprint_id
  ),

  final_allocation AS (
    SELECT
      ra.*,

      (
        ra.base_count
        +
        CASE
          WHEN row_number() OVER (
                 PARTITION BY ra.section_id
                 ORDER BY
                   ra.fractional_remainder DESC,
                   ra.topic_id
               )
               <=
               (
                 ra.section_total
                 -
                 sum(
                   ra.base_count
                 ) OVER (
                   PARTITION BY ra.section_id
                 )
               )
          THEN 1
          ELSE 0
        END
      )::INTEGER AS allocation_count

    FROM raw_allocation ra
  ),

  capacity_pool AS (
    SELECT
      fa.section_id,
      fa.section_label,
      fa.sort_order,

      fa.topic_id,
      fa.topic_label,
      fa.topic_percentage,
      fa.allocation_count,

      string_agg(
        DISTINCT subj.name,
        ', '
        ORDER BY subj.name
      )::TEXT AS subject_labels,

      count(
        DISTINCT q.id
      )::INTEGER AS count_available

    FROM final_allocation fa

    LEFT JOIN public.topic_subject_mappings tsm
      ON tsm.blueprint_topic_id = fa.topic_id

    LEFT JOIN public.subjects subj
      ON subj.id = tsm.subject_id

    LEFT JOIN public.questions q
      ON q.subject_id = tsm.subject_id

     AND q.is_active = TRUE

     -- Canlı üretim kuralıyla uyumluluk:
     -- İslam İbadet Esasları özel topic'i yalnız aynı slug branşından soru alır.
     AND (
       fa.topic_label <> 'islam-ibadet-esaslari'
       OR subj.slug = 'islam-ibadet-esaslari'
     )

     AND EXISTS (
       SELECT 1
       FROM public.question_exam_eligibility qe
       WHERE qe.question_id = q.id
         AND LOWER(
               btrim(
                 qe.exam_type
               )
             ) = v_exam_type
     )

     AND (
       (
         v_category.selection_mode = 'difficulty'
         AND LOWER(
               btrim(
                 q.difficulty
               )
             )
             =
             LOWER(
               btrim(
                 v_category.difficulty
               )
             )

         -- "medium" havuzu ÖSYM tarzı tagged soruları otomatik olarak içermez.
         AND (
           LOWER(
             btrim(
               v_category.difficulty
             )
           ) <> 'medium'
           OR NOT (
             COALESCE(
               q.tags,
               ARRAY[]::TEXT[]
             )
             @>
             ARRAY['osym-tarzi']::TEXT[]
           )
         )
       )

       OR

       (
         v_category.selection_mode = 'tags'
         AND COALESCE(
               q.tags,
               ARRAY[]::TEXT[]
             )
             @>
             v_category.required_tags
       )

       OR

       (
         v_category.selection_mode = 'difficulty_and_tags'
         AND LOWER(
               btrim(
                 q.difficulty
               )
             )
             =
             LOWER(
               btrim(
                 v_category.difficulty
               )
             )
         AND COALESCE(
               q.tags,
               ARRAY[]::TEXT[]
             )
             @>
             v_category.required_tags
       )
     )

     -- Genel deneme için daha önce aktif katalogda kullanılan soru "fresh"
     -- kapasiteye sayılmaz.
     --
     -- Mevcut iş kuralı gereği branch_exam ile general_exam arasında soru
     -- paylaşımına izin verilir; branch_test kullanımı ise fresh havuzu tüketir.
     AND NOT EXISTS (
       SELECT 1
       FROM public.exam_test_questions prior_link

       JOIN public.exam_tests prior_test
         ON prior_test.id = prior_link.exam_test_id

       WHERE prior_link.question_id = q.id
         AND prior_test.is_active = TRUE

         AND NOT (
           prior_test.test_type = 'branch'

           AND EXISTS (
             SELECT 1
             FROM public.test_categories permitted_category
             WHERE permitted_category.id = prior_test.category_id
               AND permitted_category.scope = 'branch_exam'
           )
         )
     )

     -- Legacy aktif exam_templates içinde kullanılan sorular da fresh değildir.
     AND NOT EXISTS (
       SELECT 1
       FROM public.exam_template_questions template_link

       JOIN public.exam_templates active_template
         ON active_template.id = template_link.template_id

       WHERE template_link.question_id = q.id
         AND active_template.is_active = TRUE
     )

    GROUP BY
      fa.section_id,
      fa.section_label,
      fa.sort_order,
      fa.topic_id,
      fa.topic_label,
      fa.topic_percentage,
      fa.allocation_count
  )

  SELECT
    cp.section_label,
    cp.topic_label,

    COALESCE(
      cp.subject_labels,
      'Eşleşen ders yok'
    ),

    cp.topic_percentage,

    cp.allocation_count,

    cp.allocation_count
      * p_test_count,

    cp.count_available,

    GREATEST(
      cp.allocation_count
        * p_test_count
        - cp.count_available,
      0
    )::INTEGER

  FROM capacity_pool cp

  ORDER BY
    cp.sort_order,
    cp.topic_id;
END;
$function$;

REVOKE ALL
ON FUNCTION public.general_exam_question_capacity(
  UUID,
  UUID,
  INTEGER
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.general_exam_question_capacity(
  UUID,
  UUID,
  INTEGER
)
TO authenticated, service_role;

COMMENT ON FUNCTION public.general_exam_question_capacity(
  UUID,
  UUID,
  INTEGER
) IS
  'Admin genel deneme üretimi öncesi blueprint/kategori bazlı fresh soru kapasitesini, istenen tüm denemeler için hesaplar.';


-- ============================================================================
-- 4. branch_question_capacity
-- ============================================================================
--
-- Beklenen çağrı:
--   branch_question_capacity(
--     p_subject_id uuid,
--     p_exam_type text,
--     p_category_id uuid,
--     p_test_count integer
--   )
--
-- UI:
--   app/admin/denemeler/page.tsx
--
-- Her branch test / branch exam 25 sorudur.
--
-- "needed":
--   kategori zorluk dağılımı × p_test_count
--
-- "available":
--   aktif + eligibility uygun + kategoriye uygun + fresh soru sayısı
-- ============================================================================

CREATE OR REPLACE FUNCTION public.branch_question_capacity(
  p_subject_id UUID,
  p_exam_type TEXT,
  p_category_id UUID,
  p_test_count INTEGER DEFAULT 1
)
RETURNS TABLE (
  difficulty TEXT,
  needed INTEGER,
  available INTEGER,
  missing INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_exam_type TEXT := LOWER(
    btrim(
      COALESCE(
        p_exam_type,
        ''
      )
    )
  );

  v_category public.test_categories%ROWTYPE;
BEGIN
  IF v_user_id IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM public.profiles p
       WHERE p.id = v_user_id
         AND LOWER(
               btrim(
                 COALESCE(
                   p.role::TEXT,
                   ''
                 )
               )
             ) = 'admin'
     ) THEN
    RAISE EXCEPTION
      'Admin yetkisi gerekiyor'
      USING ERRCODE = '42501';
  END IF;

  IF p_subject_id IS NULL
     OR p_category_id IS NULL THEN
    RAISE EXCEPTION
      'Branş ve kategori zorunludur'
      USING ERRCODE = '23502';
  END IF;

  IF v_exam_type NOT IN (
       'dhbt',
       'dkab',
       'mbsts'
     ) THEN
    RAISE EXCEPTION
      'Sınav türü geçersiz'
      USING ERRCODE = '22000';
  END IF;

  IF p_test_count IS NULL
     OR p_test_count < 1
     OR p_test_count > 100 THEN
    RAISE EXCEPTION
      'Test sayısı 1-100 olmalıdır'
      USING ERRCODE = '22003';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.subjects s
    WHERE s.id = p_subject_id
      AND s.is_active = TRUE
  ) THEN
    RAISE EXCEPTION
      'Aktif branş bulunamadı'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT tc.*
  INTO v_category
  FROM public.test_categories tc
  WHERE tc.id = p_category_id
    AND tc.is_active = TRUE
    AND tc.scope IN (
      'branch_exam',
      'branch_test'
    )
    AND (
      tc.exam_type IS NULL
      OR LOWER(
           btrim(
             tc.exam_type
           )
         ) = v_exam_type
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Uygun branş kategorisi bulunamadı'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_category.selection_mode IN (
       'difficulty',
       'difficulty_and_tags'
     )
     AND LOWER(
           btrim(
             COALESCE(
               v_category.difficulty,
               ''
             )
           )
         ) NOT IN (
           'easy',
           'medium',
           'hard'
         ) THEN
    RAISE EXCEPTION
      'Kategori zorluk kuralı geçersiz'
      USING ERRCODE = '22000';
  END IF;

  IF v_category.selection_mode IN (
       'tags',
       'difficulty_and_tags'
     )
     AND COALESCE(
           cardinality(
             v_category.required_tags
           ),
           0
         ) = 0 THEN
    RAISE EXCEPTION
      'Kategori etiketi eksik'
      USING ERRCODE = '22000';
  END IF;

  IF v_category.selection_mode = 'mixed'
     AND (
       v_category.easy_percentage IS NULL
       OR v_category.medium_percentage IS NULL
       OR v_category.hard_percentage IS NULL
       OR LEAST(
            v_category.easy_percentage,
            v_category.medium_percentage,
            v_category.hard_percentage
          ) < 0
       OR (
            v_category.easy_percentage
            + v_category.medium_percentage
            + v_category.hard_percentage
          ) <> 100
     ) THEN
    RAISE EXCEPTION
      'Karma kategori yüzdeleri geçersiz'
      USING ERRCODE = '22000';
  END IF;

  IF v_category.selection_mode NOT IN (
       'difficulty',
       'tags',
       'difficulty_and_tags',
       'mixed'
     ) THEN
    RAISE EXCEPTION
      'Desteklenmeyen kategori modu'
      USING ERRCODE = '22000';
  END IF;


  -- --------------------------------------------------------------------------
  -- MIXED KATEGORİ
  -- --------------------------------------------------------------------------

  IF v_category.selection_mode = 'mixed' THEN
    RETURN QUERY

    WITH mix_input AS (
      SELECT
        v.mix_difficulty,
        v.sort_order,
        v.percentage

      FROM (
        VALUES
          (
            'easy'::TEXT,
            1,
            v_category.easy_percentage
          ),
          (
            'medium'::TEXT,
            2,
            v_category.medium_percentage
          ),
          (
            'hard'::TEXT,
            3,
            v_category.hard_percentage
          )
      ) AS v(
        mix_difficulty,
        sort_order,
        percentage
      )
    ),

    mix_calculation AS (
      SELECT
        mi.mix_difficulty,
        mi.sort_order,

        floor(
          25::NUMERIC
          * mi.percentage::NUMERIC
          / 100.0
        )::INTEGER AS base_count,

        (
          25::NUMERIC
          * mi.percentage::NUMERIC
          / 100.0
        )
        -
        floor(
          25::NUMERIC
          * mi.percentage::NUMERIC
          / 100.0
        ) AS fractional_remainder

      FROM mix_input mi
    ),

    mix_ranked AS (
      SELECT
        mc.mix_difficulty,
        mc.sort_order,
        mc.base_count,
        mc.fractional_remainder,

        row_number() OVER (
          ORDER BY
            mc.fractional_remainder DESC,
            mc.sort_order
        ) AS remainder_rank,

        (
          25
          -
          sum(
            mc.base_count
          ) OVER ()
        ) AS remaining_count

      FROM mix_calculation mc
    ),

    quotas AS (
      SELECT
        mr.mix_difficulty,
        mr.sort_order,

        (
          mr.base_count
          +
          CASE
            WHEN mr.remainder_rank <= mr.remaining_count
            THEN 1
            ELSE 0
          END
        )::INTEGER
        * p_test_count AS required_count

      FROM mix_ranked mr
    )

    SELECT
      quota.mix_difficulty,

      quota.required_count,

      count(
        q.id
      )::INTEGER,

      GREATEST(
        quota.required_count
        -
        count(
          q.id
        )::INTEGER,
        0
      )::INTEGER

    FROM quotas quota

    LEFT JOIN public.questions q
      ON q.subject_id = p_subject_id

     AND q.is_active = TRUE

     AND LOWER(
           btrim(
             q.difficulty
           )
         ) = quota.mix_difficulty

     -- Medium normal soru havuzu, ÖSYM tarzı tagged soruları içermez.
     AND (
       quota.mix_difficulty <> 'medium'
       OR NOT (
         COALESCE(
           q.tags,
           ARRAY[]::TEXT[]
         )
         @>
         ARRAY['osym-tarzi']::TEXT[]
       )
     )

     AND EXISTS (
       SELECT 1
       FROM public.question_exam_eligibility qe
       WHERE qe.question_id = q.id
         AND LOWER(
               btrim(
                 qe.exam_type
               )
             ) = v_exam_type
     )

     -- Daha önce aktif kataloglarda kullanılan soru fresh kapasiteye sayılmaz.
     --
     -- branch_exam oluşturulurken aktif general_exam sorularının yeniden
     -- kullanılmasına mevcut iş kuralı gereği izin verilir.
     AND NOT EXISTS (
       SELECT 1
       FROM public.exam_test_questions existing_link

       JOIN public.exam_tests existing_test
         ON existing_test.id = existing_link.exam_test_id

       WHERE existing_link.question_id = q.id
         AND existing_test.is_active = TRUE

         AND NOT (
           v_category.scope = 'branch_exam'
           AND existing_test.test_type = 'blueprint'

           AND EXISTS (
             SELECT 1
             FROM public.test_categories permitted_category
             WHERE permitted_category.id = existing_test.category_id
               AND permitted_category.scope = 'general_exam'
           )
         )
     )

     -- Aktif legacy template içinde kullanılan soru da fresh değildir.
     AND NOT EXISTS (
       SELECT 1
       FROM public.exam_template_questions template_link

       JOIN public.exam_templates active_template
         ON active_template.id = template_link.template_id

       WHERE template_link.question_id = q.id
         AND active_template.is_active = TRUE
     )

    GROUP BY
      quota.mix_difficulty,
      quota.sort_order,
      quota.required_count

    ORDER BY
      quota.sort_order;

    RETURN;
  END IF;


  -- --------------------------------------------------------------------------
  -- DIFFICULTY / TAGS / DIFFICULTY_AND_TAGS
  -- --------------------------------------------------------------------------

  RETURN QUERY

  SELECT
    COALESCE(
      v_category.name,
      'Kategori'
    )::TEXT AS difficulty_label,

    25
      * p_test_count AS required_count,

    count(
      q.id
    )::INTEGER AS available_count,

    GREATEST(
      25
        * p_test_count
        -
        count(
          q.id
        )::INTEGER,
      0
    )::INTEGER AS missing_count

  FROM (
    SELECT 1
  ) anchor

  LEFT JOIN public.questions q
    ON q.subject_id = p_subject_id

   AND q.is_active = TRUE

   AND EXISTS (
     SELECT 1
     FROM public.question_exam_eligibility qe
     WHERE qe.question_id = q.id
       AND LOWER(
             btrim(
               qe.exam_type
             )
           ) = v_exam_type
   )

   AND (
     (
       v_category.selection_mode = 'difficulty'

       AND LOWER(
             btrim(
               q.difficulty
             )
           )
           =
           LOWER(
             btrim(
               v_category.difficulty
             )
           )

       AND (
         LOWER(
           btrim(
             v_category.difficulty
           )
         ) <> 'medium'

         OR NOT (
           COALESCE(
             q.tags,
             ARRAY[]::TEXT[]
           )
           @>
           ARRAY['osym-tarzi']::TEXT[]
         )
       )
     )

     OR

     (
       v_category.selection_mode = 'tags'

       AND COALESCE(
             q.tags,
             ARRAY[]::TEXT[]
           )
           @>
           v_category.required_tags
     )

     OR

     (
       v_category.selection_mode = 'difficulty_and_tags'

       AND LOWER(
             btrim(
               q.difficulty
             )
           )
           =
           LOWER(
             btrim(
               v_category.difficulty
             )
           )

       AND COALESCE(
             q.tags,
             ARRAY[]::TEXT[]
           )
           @>
           v_category.required_tags
     )
   )

   AND NOT EXISTS (
     SELECT 1
     FROM public.exam_test_questions existing_link

     JOIN public.exam_tests existing_test
       ON existing_test.id = existing_link.exam_test_id

     WHERE existing_link.question_id = q.id
       AND existing_test.is_active = TRUE

       AND NOT (
         v_category.scope = 'branch_exam'
         AND existing_test.test_type = 'blueprint'

         AND EXISTS (
           SELECT 1
           FROM public.test_categories permitted_category
           WHERE permitted_category.id = existing_test.category_id
             AND permitted_category.scope = 'general_exam'
         )
       )
   )

   AND NOT EXISTS (
     SELECT 1
     FROM public.exam_template_questions template_link

     JOIN public.exam_templates active_template
       ON active_template.id = template_link.template_id

     WHERE template_link.question_id = q.id
       AND active_template.is_active = TRUE
   );
END;
$function$;

REVOKE ALL
ON FUNCTION public.branch_question_capacity(
  UUID,
  TEXT,
  UUID,
  INTEGER
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.branch_question_capacity(
  UUID,
  TEXT,
  UUID,
  INTEGER
)
TO authenticated, service_role;

COMMENT ON FUNCTION public.branch_question_capacity(
  UUID,
  TEXT,
  UUID,
  INTEGER
) IS
  'Admin branş denemesi/testi üretimi öncesi kategori ve zorluk dağılımına göre fresh soru kapasitesini istenen tüm testler için hesaplar.';


-- ============================================================================
-- 5. shared_branch_test_ids
-- ============================================================================
--
-- Beklenen çağrı:
--   shared_branch_test_ids(p_exam_type text)
--
-- Kullanım:
--   app/panel/brans-testleri/[slug]/page.tsx
--   app/panel/denemeler/page.tsx
--
-- Amaç:
--   Bir branch testinin requested exam_type altında gösterilebilmesi için:
--     * test aktif olmalı
--     * kategori aktif ve branch scope olmalı
--     * kategori requested exam ile uyumlu olmalı
--     * test boş olmamalı
--     * testteki HER soru aktif olmalı
--     * testteki HER soru requested exam için eligible olmalı
--
-- Kullanıcı başka sınav kapsamının branch katalog id'lerini sorgulayamaz.
-- Admin herhangi bir geçerli exam_type için katalog kontrolü yapabilir.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.shared_branch_test_ids(
  p_exam_type TEXT
)
RETURNS TABLE (
  exam_test_id UUID
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT t.id AS exam_test_id

  FROM public.exam_tests t

  JOIN public.test_categories c
    ON c.id = t.category_id

  WHERE LOWER(
          btrim(
            COALESCE(
              p_exam_type,
              ''
            )
          )
        ) IN (
          'dhbt',
          'dkab',
          'mbsts'
        )

    AND auth.uid() IS NOT NULL

    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()

        AND (
          LOWER(
            btrim(
              COALESCE(
                p.exam_type,
                ''
              )
            )
          )
          =
          LOWER(
            btrim(
              p_exam_type
            )
          )

          OR LOWER(
               btrim(
                 COALESCE(
                   p.role::TEXT,
                   ''
                 )
               )
             ) = 'admin'
        )
    )

    AND t.is_active = TRUE

    AND t.test_type = 'branch'

    AND c.is_active = TRUE

    AND c.scope IN (
      'branch_exam',
      'branch_test'
    )

    AND (
      c.exam_type IS NULL

      OR LOWER(
           btrim(
             c.exam_type
           )
         )
         =
         LOWER(
           btrim(
             p_exam_type
           )
         )
    )

    -- Boş test hiçbir sınav için paylaşılabilir katalog testi değildir.
    AND EXISTS (
      SELECT 1
      FROM public.exam_test_questions linked_question
      WHERE linked_question.exam_test_id = t.id
    )

    -- Bir tek uygunsuz/pasif soru dahi varsa test requested exam için görünmez.
    AND NOT EXISTS (
      SELECT 1

      FROM public.exam_test_questions linked_question

      LEFT JOIN public.questions q
        ON q.id = linked_question.question_id

      WHERE linked_question.exam_test_id = t.id

        AND (
          q.id IS NULL

          OR q.is_active IS NOT TRUE

          OR NOT EXISTS (
            SELECT 1
            FROM public.question_exam_eligibility eligibility

            WHERE eligibility.question_id =
                    linked_question.question_id

              AND LOWER(
                    btrim(
                      eligibility.exam_type
                    )
                  )
                  =
                  LOWER(
                    btrim(
                      p_exam_type
                    )
                  )
          )
        )
    );
$function$;

REVOKE ALL
ON FUNCTION public.shared_branch_test_ids(TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.shared_branch_test_ids(TEXT)
TO authenticated, service_role;

COMMENT ON FUNCTION public.shared_branch_test_ids(TEXT) IS
  'Kullanıcının kendi sınav kapsamı için, tüm soruları aktif ve exam-eligible olan paylaşılabilir branch katalog testlerinin id listesini döndürür.';


COMMIT;