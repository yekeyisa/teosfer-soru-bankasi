-- ============================================================================
-- TEOSFER
-- Catalog test session lifecycle hardening
--
-- Amaç:
-- 1. Legacy duplicate / stale in_progress catalog session'ları reconcile etmek.
-- 2. Aynı user + exam_test_id için aynı anda en fazla 1 in_progress garanti etmek.
-- 3. generate_exam_test_session() fonksiyonunu idempotent get-or-create yapmak.
--
-- ÖNEMLİ:
-- - completed geçmiş silinmez.
-- - question_attempts silinmez.
-- - test_session_questions silinmez.
-- - kredi / catalog unlock mantığı korunur.
-- - active-time mantığına dokunulmaz.
-- ============================================================================


begin;


-- Migration sırasında yeni duplicate catalog session oluşmasını engelle.
--
-- SHARE ROW EXCLUSIVE:
-- - SELECT'lere izin verir.
-- - INSERT / UPDATE / DELETE gibi concurrent writer'ları migration bitene kadar
--   bekletir.
lock table public.test_sessions
in share row exclusive mode;


-- ============================================================================
-- 1. STALE ZERO-ANSWER ACTIVE SESSION RECONCILIATION
--
-- Daha sonra aynı test için başka bir attempt completed olmuşsa,
-- yalnızca hiç cevap verilmemiş eski in_progress session otomatik stale kabul
-- edilir.
--
-- Cevaplı bir in_progress session bu adımda otomatik kapatılmaz.
-- Kayıtlar DELETE edilmez; audit/history ve child kayıtları korunur.
-- ============================================================================
with stale_before_completed as (
  select
    active_session.id
  from public.test_sessions active_session
  where active_session.status = 'in_progress'
    and active_session.exam_test_id is not null

    and not exists (
      select 1
      from public.question_attempts qa
      where qa.test_session_id = active_session.id
        and qa.user_id = active_session.user_id
    )

    and exists (
      select 1
      from public.test_sessions completed_session
      where completed_session.user_id =
              active_session.user_id
        and completed_session.exam_test_id =
              active_session.exam_test_id
        and completed_session.status = 'completed'
        and completed_session.completed_at is not null
        and completed_session.completed_at >
              active_session.created_at
    )
)
update public.test_sessions ts
set
  status = 'abandoned',
  active_started_at = null,
  updated_at = now()
from stale_before_completed stale
where ts.id = stale.id;


-- ============================================================================
-- 2. REMAINING DUPLICATE IN_PROGRESS RECONCILIATION
--
-- Yukarıdaki stale temizliğinden sonra hâlâ aynı
-- (user_id, exam_test_id) için birden fazla in_progress varsa:
--
-- 1. Cevap verilmiş session, cevapsız session'a tercih edilir.
-- 2. Birden fazla cevaplı session varsa updated_at en yeni olan korunur.
-- 3. Sonra created_at.
-- 4. Son deterministic tie-breaker olarak UUID.
--
-- Kazanan dışındaki session'lar DELETE edilmez; abandoned yapılır.
-- ============================================================================
with active_sessions as (
  select
    ts.id,
    ts.user_id,
    ts.exam_test_id,
    ts.updated_at,
    ts.created_at,
    exists (
      select 1
      from public.question_attempts qa
      where qa.test_session_id = ts.id
        and qa.user_id = ts.user_id
    ) as has_answer
  from public.test_sessions ts
  where ts.status = 'in_progress'
    and ts.exam_test_id is not null
),
ranked_sessions as (
  select
    active_sessions.id,
    row_number() over (
      partition by
        active_sessions.user_id,
        active_sessions.exam_test_id
      order by
        active_sessions.has_answer desc,
        active_sessions.updated_at desc,
        active_sessions.created_at desc,
        active_sessions.id desc
    ) as active_rank
  from active_sessions
),
sessions_to_abandon as (
  select id
  from ranked_sessions
  where active_rank > 1
)
update public.test_sessions ts
set
  status = 'abandoned',
  active_started_at = null,
  updated_at = now()
from sessions_to_abandon stale
where ts.id = stale.id;


-- ============================================================================
-- 3. MIGRATION SAFETY ASSERTION
-- ============================================================================
do $$
begin
  if exists (
    select 1
    from public.test_sessions ts
    where ts.status = 'in_progress'
      and ts.exam_test_id is not null
    group by
      ts.user_id,
      ts.exam_test_id
    having count(*) > 1
  ) then
    raise exception
      'Catalog test session reconciliation başarısız: duplicate in_progress session kaldı.';
  end if;
end;
$$;


-- ============================================================================
-- 4. DATABASE INVARIANT
--
-- Aynı user + katalog testi için aynı anda yalnızca bir aktif attempt olabilir.
--
-- completed / abandoned / expired geçmiş kayıtları bu constraint'e dahil
-- değildir; kullanıcı testi daha sonra explicit olarak tekrar çözebilir.
-- ============================================================================
create unique index if not exists
  uq_test_sessions_one_active_catalog_test_per_user
on public.test_sessions (
  user_id,
  exam_test_id
)
where
  status = 'in_progress'
  and exam_test_id is not null;


comment on index
  public.uq_test_sessions_one_active_catalog_test_per_user
is
  'A user may have at most one in_progress session for the same catalog exam_test.';


-- ============================================================================
-- 5. IDEMPOTENT CATALOG SESSION GET-OR-CREATE
--
-- Mevcut business logic korunmuştur.
--
-- Yeni davranış:
--
-- advisory lock
--   ↓
-- mevcut in_progress session var mı?
--   ├─ EVET -> aynı session_id'yi dön
--   └─ HAYIR
--        ↓
--      mevcut credit/unlock logic
--        ↓
--      yeni session oluştur
--
-- Böylece:
-- - double click duplicate session oluşturmaz
-- - tekrar "Başlat" aktif session'ı sıfırlamaz
-- - aktif session varken yeniden kredi düşülmez
-- - completed session varsa ve aktif session yoksa explicit tekrar çözme
--   yeni attempt oluşturabilir
-- ============================================================================
create or replace function public.generate_exam_test_session(
  p_user_id uuid,
  p_exam_test_id uuid
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$

declare
  v_auth_user_id uuid;

  v_test public.exam_tests%rowtype;

  v_category_scope text;
  v_session_type text;
  v_exam_type text;

  v_session_id uuid;

  v_question_count integer;
  v_session_question_count integer;

  v_already_unlocked boolean := false;
  v_access_cycle integer :=
    public.current_catalog_access_cycle();

  v_current_credits integer;
  v_new_balance integer;

  v_credit_transaction_id uuid;

begin

  -- ==========================================================
  -- 1. GERÇEK KULLANICI
  -- ==========================================================

  v_auth_user_id := auth.uid();

  if v_auth_user_id is null then
    raise exception
      'Kullanıcı oturumu bulunamadı.';
  end if;


  -- ==========================================================
  -- 2. CALLER / TOKEN EŞLEŞMESİ
  -- ==========================================================

  if p_user_id is null
     or p_user_id <> v_auth_user_id then

    raise exception
      'Kullanıcı doğrulaması başarısız.';

  end if;


  -- ==========================================================
  -- 3. AKTİF KATALOG TESTİ
  -- ==========================================================

  select *
  into v_test
  from public.exam_tests
  where id = p_exam_test_id
    and is_active = true;

  if not found then
    raise exception
      'Aktif deneme veya test bulunamadı.';
  end if;


  -- ==========================================================
  -- 4. TEST TYPE KONTROLÜ
  -- ==========================================================

  if v_test.test_type not in (
    'blueprint',
    'branch'
  ) then

    raise exception
      'Geçersiz test tipi.';

  end if;


  -- ==========================================================
  -- 5. KATEGORİ SCOPE
  -- ==========================================================

  if v_test.category_id is not null then

    select tc.scope
    into v_category_scope
    from public.test_categories tc
    where tc.id = v_test.category_id
      and tc.is_active = true;

    if not found then
      raise exception
        'Bu testin kategorisi bulunamadı veya aktif değil.';
    end if;

  else

    -- Eski kayıtlar için geriye dönük uyumluluk.
    v_category_scope :=
      case
        when v_test.test_type = 'blueprint'
          then 'general_exam'

        when v_test.test_type = 'branch'
          then 'branch_test'

        else null
      end;

  end if;


  -- ==========================================================
  -- 6. TEST TYPE / CATEGORY UYUMLULUĞU
  -- ==========================================================

  if v_category_scope = 'general_exam'
     and v_test.test_type <> 'blueprint' then

    raise exception
      'Genel deneme kategori yapısı geçersiz.';

  end if;


  if v_category_scope in (
       'branch_exam',
       'branch_test'
     )
     and v_test.test_type <> 'branch' then

    raise exception
      'Branş kategori yapısı geçersiz.';

  end if;


  if v_category_scope not in (
    'general_exam',
    'branch_exam',
    'branch_test'
  ) then

    raise exception
      'Desteklenmeyen test kategorisi.';

  end if;


  -- ==========================================================
  -- 7. SESSION TYPE
  -- ==========================================================

  v_session_type :=
    case v_category_scope

      when 'general_exam'
        then 'exam'

      when 'branch_exam'
        then 'branch_exam'

      when 'branch_test'
        then 'branch_test'

      else null

    end;


  -- ==========================================================
  -- 8. SINAV TÜRÜ
  -- ==========================================================

  v_exam_type :=
    lower(
      trim(
        coalesce(
          v_test.exam_type,
          ''
        )
      )
    );


  -- Eski genel denemelerde exam_type boşsa blueprint'ten al.
  if v_exam_type = ''
     and v_test.blueprint_id is not null then

    select lower(trim(eb.exam_type))
    into v_exam_type
    from public.exam_blueprints eb
    where eb.id = v_test.blueprint_id;

  end if;


  if v_exam_type not in (
    'dkab',
    'dhbt',
    'mbsts'
  ) then

    raise exception
      'Test için geçerli sınav türü bulunamadı.';

  end if;


  -- ==========================================================
  -- 9. SABİT SORU SETİ KONTROLÜ
  -- ==========================================================

  select count(*)::integer
  into v_question_count
  from public.exam_test_questions etq
  where etq.exam_test_id = v_test.id;


  if v_question_count <= 0 then
    raise exception
      'Bu deneme veya teste bağlı soru bulunamadı.';
  end if;


  -- ==========================================================
  -- 10. AYNI USER + TEST İÇİN TRANSACTION LOCK
  --
  -- Aynı user/test için eşzamanlı iki start request seri hale gelir.
  -- ==========================================================

  perform pg_advisory_xact_lock(
    hashtextextended(
      'catalog-test:'
      || v_auth_user_id::text
      || ':'
      || v_test.id::text,
      0
    )
  );


  -- ==========================================================
  -- 11. MEVCUT AKTİF SESSION'I YENİDEN KULLAN
  --
  -- KRİTİK:
  -- Bu kontrol credit/unlock işleminden ÖNCE yapılır.
  --
  -- Aktif session varsa:
  -- - yeni session oluşturulmaz
  -- - yeniden kredi kesilmez
  -- - question set yeniden kopyalanmaz
  -- - mevcut ilerleme korunur
  -- ==========================================================

  select ts.id
  into v_session_id
  from public.test_sessions ts
  where ts.user_id = v_auth_user_id
    and ts.exam_test_id = v_test.id
    and ts.status = 'in_progress'
  order by
    ts.updated_at desc,
    ts.created_at desc,
    ts.id desc
  limit 1
  for update;


  if found then
    return v_session_id;
  end if;


  -- Yeni session oluşturulacağı için local değer açıkça sıfırlanır.
  v_session_id := null;
  v_credit_transaction_id := null;


  -- ==========================================================
  -- 12. ÜCRETLİ TEST UNLOCK
  -- ==========================================================

  if coalesce(
       v_test.is_free,
       false
     ) = false
     and coalesce(
       v_test.credit_cost,
       0
     ) > 0 then


    select exists (
      select 1
      from public.catalog_test_unlocks ctu
      where ctu.user_id =
              v_auth_user_id
        and ctu.exam_test_id =
              v_test.id
        and ctu.access_cycle =
              v_access_cycle
    )
    into v_already_unlocked;


    -- İlk açılış.
    if v_already_unlocked = false then


      -- Bakiye satırını kilitle.
      select p.credits
      into v_current_credits
      from public.profiles p
      where p.id =
              v_auth_user_id
      for update;


      if not found then
        raise exception
          'Kullanıcı profili bulunamadı.';
      end if;


      v_current_credits :=
        coalesce(
          v_current_credits,
          0
        );


      if v_current_credits <
         v_test.credit_cost then

        raise exception
          'Yetersiz bakiye.';

      end if;


      v_new_balance :=
        v_current_credits -
        v_test.credit_cost;


      -- Bakiye düş.
      update public.profiles
      set
        credits =
          v_new_balance,
        updated_at =
          now()
      where id =
              v_auth_user_id;


      -- Kredi transaction kaydı.
      v_credit_transaction_id :=
        gen_random_uuid();


      insert into public.credit_transactions (
        id,
        user_id,
        amount,
        balance_after,
        transaction_type,
        description
      )
      values (
        v_credit_transaction_id,
        v_auth_user_id,
        -v_test.credit_cost,
        v_new_balance,
        'exam_fee',
        'Test açma: '
        || coalesce(
             v_test.title,
             'Deneme / Test'
           )
      );


      -- Kalıcı katalog unlock.
      insert into public.catalog_test_unlocks (
        user_id,
        exam_test_id,
        credit_transaction_id,
        access_cycle
      )
      values (
        v_auth_user_id,
        v_test.id,
        v_credit_transaction_id,
        v_access_cycle
      );

    end if;

  end if;


  -- ==========================================================
  -- 13. YENİ SESSION OLUŞTUR
  --
  -- Buraya yalnız:
  -- - mevcut in_progress session yoksa
  -- - gerekli access/unlock tamamlandıysa
  --
  -- gelinir.
  --
  -- Partial unique index ayrıca DB seviyesinde ikinci aktif
  -- session oluşturulmasına izin vermez.
  -- ==========================================================

  insert into public.test_sessions (
    user_id,
    blueprint_id,
    exam_test_id,
    exam_type,
    session_type,
    status,
    subject_id,
    credit_transaction_id
  )
  values (
    v_auth_user_id,
    v_test.blueprint_id,
    v_test.id,
    upper(v_exam_type),
    v_session_type,
    'in_progress',
    v_test.subject_id,
    v_credit_transaction_id
  )
  returning id
  into v_session_id;


  -- ==========================================================
  -- 14. SABİT KATALOG SORULARINI SESSION'A KOPYALA
  -- ==========================================================

  insert into public.test_session_questions (
    session_id,
    question_id,
    order_no
  )
  select
    v_session_id,
    etq.question_id,
    etq.order_no
  from public.exam_test_questions etq
  where etq.exam_test_id =
          v_test.id
  order by
    etq.order_no;


  -- ==========================================================
  -- 15. AKTARIM KONTROLÜ
  -- ==========================================================

  select count(*)::integer
  into v_session_question_count
  from public.test_session_questions tsq
  where tsq.session_id =
          v_session_id;


  if v_session_question_count <>
     v_question_count then

    raise exception
      'Test soruları oturuma eksik aktarıldı. Beklenen: %, aktarılan: %.',
      v_question_count,
      v_session_question_count;

  end if;


  return v_session_id;

end;

$function$;


commit;
