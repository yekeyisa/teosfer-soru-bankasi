-- ============================================================
-- TEOSFER
-- Server-authoritative active test session time tracking
--
-- Product invariant:
-- - Only ACTIVE solving time counts.
-- - Time spent outside/background must never be counted.
-- - Client never submits authoritative elapsed seconds.
-- - started_at remains audit metadata only.
-- - time_spent_seconds stores accumulated confirmed active time.
-- - active_started_at stores the beginning of the current
--   uncommitted active segment.
--
-- Existing migrations are not modified.
-- ============================================================


-- ============================================================
-- 1. ACTIVE SEGMENT COLUMN
-- ============================================================

alter table public.test_sessions
  add column if not exists active_started_at timestamptz null;

comment on column public.test_sessions.active_started_at is
  'Server timestamp for the currently active solving segment. NULL means the test timer is paused.';


-- ============================================================
-- 2. RESUME ACTIVE TEST TIME
--
-- Important:
-- If active_started_at was left behind by a killed/crashed
-- client, the old segment is intentionally NOT added here.
--
-- This favors slight under-counting over ever counting
-- background/offline time as active solving time.
-- ============================================================

create or replace function public.resume_test_session_time(
  p_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_user_id uuid;
  v_status text;
  v_time_spent_seconds integer;
  v_previous_active_started_at timestamptz;
  v_now timestamptz;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Kullanıcı oturumu bulunamadı.';
  end if;

  if p_session_id is null then
    raise exception 'Test oturumu kimliği gerekli.';
  end if;

  select
    ts.status,
    ts.time_spent_seconds,
    ts.active_started_at
  into
    v_status,
    v_time_spent_seconds,
    v_previous_active_started_at
  from public.test_sessions ts
  where ts.id = p_session_id
    and ts.user_id = v_user_id
  for update;

  if not found then
    raise exception
      'Test oturumu bulunamadı veya kullanıcıya ait değil.';
  end if;

  if v_status <> 'in_progress' then
    raise exception
      'Bu test oturumu aktif değil. Mevcut durum: %.',
      v_status;
  end if;

  v_now := clock_timestamp();

  /*
   * If active_started_at is already populated, it may belong
   * to a previous page instance/process that disappeared
   * without pausing.
   *
   * Do NOT flush it here.
   *
   * Resetting the active segment guarantees that hours spent
   * away from the app can never be converted into study time.
   */
  update public.test_sessions
  set
    active_started_at = v_now,
    updated_at = v_now
  where id = p_session_id
    and user_id = v_user_id
    and status = 'in_progress';

  return jsonb_build_object(
    'success', true,
    'session_id', p_session_id,
    'status', v_status,
    'time_spent_seconds', coalesce(v_time_spent_seconds, 0),
    'active_started_at', v_now,
    'server_now', v_now,
    'replaced_previous_active_segment',
      v_previous_active_started_at is not null
  );
end;
$function$;


-- ============================================================
-- 3. CHECKPOINT ACTIVE TEST TIME
--
-- Expected frontend cadence: approximately every 30 seconds.
--
-- Freshness rule:
-- Only a segment <= 60 seconds is accepted.
--
-- If a checkpoint arrives after a suspiciously long gap,
-- that segment is discarded instead of counting possible
-- background/offline time.
-- ============================================================

create or replace function public.checkpoint_test_session_time(
  p_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_user_id uuid;
  v_status text;
  v_time_spent_seconds integer;
  v_active_started_at timestamptz;

  v_now timestamptz;

  v_raw_segment_seconds integer := 0;
  v_accepted_segment_seconds integer := 0;

  v_segment_discarded boolean := false;

  v_max_segment_seconds constant integer := 60;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Kullanıcı oturumu bulunamadı.';
  end if;

  if p_session_id is null then
    raise exception 'Test oturumu kimliği gerekli.';
  end if;

  select
    ts.status,
    ts.time_spent_seconds,
    ts.active_started_at
  into
    v_status,
    v_time_spent_seconds,
    v_active_started_at
  from public.test_sessions ts
  where ts.id = p_session_id
    and ts.user_id = v_user_id
  for update;

  if not found then
    raise exception
      'Test oturumu bulunamadı veya kullanıcıya ait değil.';
  end if;

  /*
   * A late checkpoint after completion/cancellation must be
   * harmless. Do not reopen the timer.
   */
  if v_status <> 'in_progress' then
    return jsonb_build_object(
      'success', true,
      'noop', true,
      'session_id', p_session_id,
      'status', v_status,
      'time_spent_seconds', coalesce(v_time_spent_seconds, 0),
      'active_started_at', null
    );
  end if;

  /*
   * No active segment means there is nothing to checkpoint.
   * The checkpoint RPC itself must never implicitly resume
   * a paused timer.
   */
  if v_active_started_at is null then
    return jsonb_build_object(
      'success', true,
      'noop', true,
      'session_id', p_session_id,
      'status', v_status,
      'time_spent_seconds', coalesce(v_time_spent_seconds, 0),
      'active_started_at', null
    );
  end if;

  v_now := clock_timestamp();

  v_raw_segment_seconds :=
    greatest(
      0,
      round(
        extract(
          epoch from (
            v_now - v_active_started_at
          )
        )
      )::integer
    );

  if v_raw_segment_seconds <= v_max_segment_seconds then
    v_accepted_segment_seconds :=
      v_raw_segment_seconds;
  else
    /*
     * Fail closed:
     *
     * A very long segment can mean:
     * - process kill
     * - background execution
     * - connection loss
     * - suspended browser/webview
     *
     * None of these are guaranteed active solving time.
     */
    v_accepted_segment_seconds := 0;
    v_segment_discarded := true;
  end if;

  v_time_spent_seconds :=
    greatest(
      0,
      coalesce(v_time_spent_seconds, 0)
    ) + v_accepted_segment_seconds;

  update public.test_sessions
  set
    time_spent_seconds = v_time_spent_seconds,
    active_started_at = v_now,
    updated_at = v_now
  where id = p_session_id
    and user_id = v_user_id
    and status = 'in_progress';

  return jsonb_build_object(
    'success', true,
    'noop', false,
    'session_id', p_session_id,
    'status', v_status,
    'added_seconds', v_accepted_segment_seconds,
    'time_spent_seconds', v_time_spent_seconds,
    'active_started_at', v_now,
    'server_now', v_now,
    'discarded_stale_segment', v_segment_discarded
  );
end;
$function$;


-- ============================================================
-- 4. PAUSE ACTIVE TEST TIME
--
-- Called when:
-- - user explicitly leaves test screen
-- - app/page becomes hidden/backgrounded
--
-- Idempotent:
-- active_started_at NULL => no-op.
-- ============================================================

create or replace function public.pause_test_session_time(
  p_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_user_id uuid;
  v_status text;
  v_time_spent_seconds integer;
  v_active_started_at timestamptz;

  v_now timestamptz;

  v_raw_segment_seconds integer := 0;
  v_accepted_segment_seconds integer := 0;

  v_segment_discarded boolean := false;

  v_max_segment_seconds constant integer := 60;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Kullanıcı oturumu bulunamadı.';
  end if;

  if p_session_id is null then
    raise exception 'Test oturumu kimliği gerekli.';
  end if;

  select
    ts.status,
    ts.time_spent_seconds,
    ts.active_started_at
  into
    v_status,
    v_time_spent_seconds,
    v_active_started_at
  from public.test_sessions ts
  where ts.id = p_session_id
    and ts.user_id = v_user_id
  for update;

  if not found then
    raise exception
      'Test oturumu bulunamadı veya kullanıcıya ait değil.';
  end if;

  /*
   * Completion can race with pagehide/back.
   * A pause arriving after completion must be harmless.
   */
  if v_status <> 'in_progress' then
    return jsonb_build_object(
      'success', true,
      'noop', true,
      'session_id', p_session_id,
      'status', v_status,
      'time_spent_seconds', coalesce(v_time_spent_seconds, 0),
      'active_started_at', null
    );
  end if;

  if v_active_started_at is null then
    return jsonb_build_object(
      'success', true,
      'noop', true,
      'session_id', p_session_id,
      'status', v_status,
      'time_spent_seconds', coalesce(v_time_spent_seconds, 0),
      'active_started_at', null
    );
  end if;

  v_now := clock_timestamp();

  v_raw_segment_seconds :=
    greatest(
      0,
      round(
        extract(
          epoch from (
            v_now - v_active_started_at
          )
        )
      )::integer
    );

  if v_raw_segment_seconds <= v_max_segment_seconds then
    v_accepted_segment_seconds :=
      v_raw_segment_seconds;
  else
    v_accepted_segment_seconds := 0;
    v_segment_discarded := true;
  end if;

  v_time_spent_seconds :=
    greatest(
      0,
      coalesce(v_time_spent_seconds, 0)
    ) + v_accepted_segment_seconds;

  update public.test_sessions
  set
    time_spent_seconds = v_time_spent_seconds,
    active_started_at = null,
    updated_at = v_now
  where id = p_session_id
    and user_id = v_user_id
    and status = 'in_progress';

  return jsonb_build_object(
    'success', true,
    'noop', false,
    'session_id', p_session_id,
    'status', v_status,
    'added_seconds', v_accepted_segment_seconds,
    'time_spent_seconds', v_time_spent_seconds,
    'active_started_at', null,
    'server_now', v_now,
    'discarded_stale_segment', v_segment_discarded
  );
end;
$function$;


-- ============================================================
-- 5. COMPLETE TEST SESSION
--
-- Existing business logic is preserved:
-- - ownership
-- - status
-- - score
-- - correct/wrong/empty
-- - user_performance
-- - Error Notebook / Leitner transition
-- - idempotent already-completed response
--
-- Added invariant:
-- Before status becomes completed, the final fresh active
-- segment is flushed atomically into time_spent_seconds.
-- ============================================================

create or replace function public.complete_test_session(
  p_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_user_id uuid;

  v_status text;
  v_exam_type text;
  v_session_type text;

  v_total_questions integer;
  v_answered_questions integer;

  v_correct_count integer;
  v_wrong_count integer;
  v_empty_count integer;

  v_net_score numeric;

  v_attempt record;
  v_stage smallint;

  -- Active-time tracking
  v_time_spent_seconds integer;
  v_active_started_at timestamptz;

  v_now timestamptz;

  v_raw_segment_seconds integer := 0;
  v_accepted_segment_seconds integer := 0;

  v_max_segment_seconds constant integer := 60;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Kullanıcı oturumu bulunamadı.';
  end if;

  select
    status,
    exam_type,
    session_type,
    time_spent_seconds,
    active_started_at
  into
    v_status,
    v_exam_type,
    v_session_type,
    v_time_spent_seconds,
    v_active_started_at
  from public.test_sessions
  where id = p_session_id
    and user_id = v_user_id
  for update;

  if not found then
    raise exception
      'Test oturumu bulunamadı veya kullanıcıya ait değil.';
  end if;

  v_exam_type :=
    upper(
      trim(
        coalesce(
          v_exam_type,
          ''
        )
      )
    );

  if v_exam_type not in (
    'DKAB',
    'DHBT',
    'MBSTS'
  ) then
    raise exception
      'Test oturumunda geçerli bir sınav tipi bulunamadı.';
  end if;

  /*
   * Existing idempotency contract.
   */
  if v_status = 'completed' then
    return (
      select jsonb_build_object(
        'success', true,
        'already_completed', true,
        'session_id', id,
        'total_questions',
          correct_count +
          wrong_count +
          empty_count,
        'correct_count', correct_count,
        'wrong_count', wrong_count,
        'empty_count', empty_count,
        'net_score', net_score,
        'score', score,
        'time_spent_seconds',
          time_spent_seconds
      )
      from public.test_sessions
      where id = p_session_id
        and user_id = v_user_id
    );
  end if;

  if v_status <> 'in_progress' then
    raise exception
      'Bu test artık tamamlanamaz. Mevcut durum: %.',
      v_status;
  end if;

  -- ==========================================================
  -- FINAL ACTIVE-TIME FLUSH
  -- ==========================================================

  v_now := clock_timestamp();

  v_time_spent_seconds :=
    greatest(
      0,
      coalesce(
        v_time_spent_seconds,
        0
      )
    );

  if v_active_started_at is not null then
    v_raw_segment_seconds :=
      greatest(
        0,
        round(
          extract(
            epoch from (
              v_now -
              v_active_started_at
            )
          )
        )::integer
      );

    if v_raw_segment_seconds <=
       v_max_segment_seconds then
      v_accepted_segment_seconds :=
        v_raw_segment_seconds;
    else
      /*
       * Stale segment:
       * never convert possible background/offline time
       * into active solving time.
       */
      v_accepted_segment_seconds := 0;
    end if;

    v_time_spent_seconds :=
      v_time_spent_seconds +
      v_accepted_segment_seconds;
  end if;

  -- ==========================================================
  -- EXISTING COMPLETION BUSINESS LOGIC
  -- ==========================================================

  select count(*)
  into v_total_questions
  from public.test_session_questions
  where session_id = p_session_id;

  if v_total_questions = 0 then
    raise exception
      'Test oturumunda soru bulunmuyor.';
  end if;

  select
    count(*) filter (
      where is_correct = true
    ),
    count(*) filter (
      where is_correct = false
    ),
    count(*)
  into
    v_correct_count,
    v_wrong_count,
    v_answered_questions
  from public.question_attempts
  where test_session_id =
        p_session_id
    and user_id =
        v_user_id;

  v_empty_count :=
    v_total_questions -
    v_answered_questions;

  if v_empty_count < 0 then
    raise exception
      'Cevap kayıtları test soru sayısından fazla.';
  end if;

  v_net_score :=
    round(
      v_correct_count -
      (
        v_wrong_count /
        4.0
      ),
      2
    );

  update public.test_sessions
  set
    status = 'completed',
    completed_at = v_now,

    correct_count =
      v_correct_count,

    wrong_count =
      v_wrong_count,

    empty_count =
      v_empty_count,

    net_score =
      v_net_score,

    score =
      v_net_score,

    time_spent_seconds =
      v_time_spent_seconds,

    active_started_at =
      null,

    updated_at =
      v_now
  where id = p_session_id
    and user_id = v_user_id
    and status = 'in_progress';

  if not found then
    select status
    into v_status
    from public.test_sessions
    where id = p_session_id
      and user_id = v_user_id;

    if v_status = 'completed' then
      return (
        select jsonb_build_object(
          'success', true,
          'already_completed', true,
          'session_id', id,
          'total_questions',
            correct_count +
            wrong_count +
            empty_count,
          'correct_count',
            correct_count,
          'wrong_count',
            wrong_count,
          'empty_count',
            empty_count,
          'net_score',
            net_score,
          'score',
            score,
          'time_spent_seconds',
            time_spent_seconds
        )
        from public.test_sessions
        where id = p_session_id
          and user_id = v_user_id
      );
    end if;

    raise exception
      'Test tamamlanırken session güncellenemedi.';
  end if;

  /*
   * Existing performance history.
   */
  insert into public.user_performance (
    user_id,
    exam_type,
    question_id,
    is_correct,
    topic_name,
    source_type,
    test_session_id
  )
  select
    v_user_id,
    v_exam_type,
    qa.question_id,
    qa.is_correct,
    q.subject,
    v_session_type,
    p_session_id
  from public.question_attempts qa
  join public.questions q
    on q.id =
       qa.question_id
  where qa.test_session_id =
        p_session_id
    and qa.user_id =
        v_user_id
  on conflict do nothing;

  /*
   * Existing Error Notebook / Leitner transitions.
   */
  for v_attempt in
    select
      qa.question_id,
      qa.is_correct
    from public.question_attempts qa
    where qa.test_session_id =
          p_session_id
      and qa.user_id =
          v_user_id
    order by
      qa.question_id asc
  loop
    if v_attempt.is_correct = false then
      perform
        public.transition_error_notebook_internal(
          v_user_id,
          v_exam_type,
          v_attempt.question_id,
          'EXTERNAL_WRONG'
        );
    end if;
  end loop;

  return jsonb_build_object(
    'success', true,
    'already_completed', false,
    'session_id', p_session_id,

    'total_questions',
      v_total_questions,

    'answered_questions',
      v_answered_questions,

    'correct_count',
      v_correct_count,

    'wrong_count',
      v_wrong_count,

    'empty_count',
      v_empty_count,

    'net_score',
      v_net_score,

    'score',
      v_net_score,

    'time_spent_seconds',
      v_time_spent_seconds
  );
end;
$function$;


-- ============================================================
-- 6. FUNCTION PRIVILEGES
-- ============================================================

revoke all
on function public.resume_test_session_time(uuid)
from public;

revoke all
on function public.resume_test_session_time(uuid)
from anon;

grant execute
on function public.resume_test_session_time(uuid)
to authenticated;

grant execute
on function public.resume_test_session_time(uuid)
to service_role;


revoke all
on function public.checkpoint_test_session_time(uuid)
from public;

revoke all
on function public.checkpoint_test_session_time(uuid)
from anon;

grant execute
on function public.checkpoint_test_session_time(uuid)
to authenticated;

grant execute
on function public.checkpoint_test_session_time(uuid)
to service_role;


revoke all
on function public.pause_test_session_time(uuid)
from public;

revoke all
on function public.pause_test_session_time(uuid)
from anon;

grant execute
on function public.pause_test_session_time(uuid)
to authenticated;

grant execute
on function public.pause_test_session_time(uuid)
to service_role;


revoke all
on function public.complete_test_session(uuid)
from public;

revoke all
on function public.complete_test_session(uuid)
from anon;

grant execute
on function public.complete_test_session(uuid)
to authenticated;

grant execute
on function public.complete_test_session(uuid)
to service_role;


-- ============================================================
-- 7. DOCUMENTATION
-- ============================================================

comment on function
  public.resume_test_session_time(uuid)
is
  'Starts a fresh server-authoritative active solving segment. Any previously abandoned active segment is discarded rather than counted as background time.';


comment on function
  public.checkpoint_test_session_time(uuid)
is
  'Commits a fresh active solving segment into time_spent_seconds and immediately starts the next active segment. Intended for approximately 30-second checkpoints.';


comment on function
  public.pause_test_session_time(uuid)
is
  'Commits the current fresh active solving segment and pauses the test timer by clearing active_started_at.';