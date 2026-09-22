create or replace function public.get_global_daily_plan_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_user_id uuid := auth.uid();

  v_today date :=
    (current_timestamp at time zone 'Europe/Istanbul')::date;

  v_start timestamptz :=
    (
      (current_timestamp at time zone 'Europe/Istanbul')::date
    )::timestamp
    at time zone 'Europe/Istanbul';

  v_end timestamptz :=
    (
      (
        (current_timestamp at time zone 'Europe/Istanbul')::date
        + 1
      )::timestamp
      at time zone 'Europe/Istanbul'
    );

  v_bound_plan_id uuid;
  v_scope_exam_type varchar(20);

  v_plan_id uuid;
  v_plan_question_ids uuid[];
  v_plan_completed_ids uuid[];

  v_legacy_question_ids uuid[];

  v_plan_count integer := 0;
  v_total integer := 10;
  v_completed integer := 0;

  v_exists boolean := false;
  v_resolved boolean := true;

  v_status text := 'not_started';
begin
  ---------------------------------------------------------------------------
  -- AUTH
  ---------------------------------------------------------------------------

  if v_user_id is null then
    raise exception 'Yetkisiz erisim.';
  end if;


  ---------------------------------------------------------------------------
  -- 1. AUTHORITATIVE DAILY BINDING
  ---------------------------------------------------------------------------

  select
    b.plan_id
  into
    v_bound_plan_id
  from public.daily_plan_day_bindings b
  where b.user_id = v_user_id
    and b.plan_date = v_today
  limit 1;


  if v_bound_plan_id is not null then

    select
      dp.id,
      dp.question_ids,
      coalesce(
        dp.completed_ids,
        '{}'::uuid[]
      )
    into
      v_plan_id,
      v_plan_question_ids,
      v_plan_completed_ids
    from public.daily_plans dp
    where dp.id = v_bound_plan_id
      and dp.user_id = v_user_id
      and dp.plan_date = v_today
    limit 1;


    -- Binding exists but target plan is invalid/missing.
    -- Do not guess another plan.
    if v_plan_id is null then
      return jsonb_build_object(
        'resolved', false,
        'exists', true,
        'total', 10,
        'completed', 0,
        'status', 'not_started',
        'is_completed', false
      );
    end if;

  end if;


  ---------------------------------------------------------------------------
  -- 2. NO BINDING:
  --    READ EXISTING DAILY SCOPE WITHOUT CREATING / LOCKING ANYTHING
  ---------------------------------------------------------------------------

  if v_plan_id is null then

    select
      upper(
        btrim(
          s.exam_type
        )
      )
    into
      v_scope_exam_type
    from public.daily_free_access_scopes s
    where s.user_id = v_user_id
      and s.access_date = v_today
    limit 1;


    if v_scope_exam_type is not null then

      select
        dp.id,
        dp.question_ids,
        coalesce(
          dp.completed_ids,
          '{}'::uuid[]
        )
      into
        v_plan_id,
        v_plan_question_ids,
        v_plan_completed_ids
      from public.daily_plans dp
      where dp.user_id = v_user_id
        and dp.plan_date = v_today
        and upper(
          btrim(
            dp.exam_type
          )
        ) = v_scope_exam_type
      limit 1;

    end if;

  end if;


  ---------------------------------------------------------------------------
  -- 3. CURRENT / LEGACY DAILY PLAN FOUND
  ---------------------------------------------------------------------------

  if v_plan_id is not null then

    v_exists := true;

    v_total :=
      cardinality(
        coalesce(
          v_plan_question_ids,
          '{}'::uuid[]
        )
      );


    -- Canonical free set must be exactly 10.
    -- If data is inconsistent, fail safe instead of displaying a false state.
    if v_total <> 10 then
      return jsonb_build_object(
        'resolved', false,
        'exists', true,
        'total', 10,
        'completed', 0,
        'status', 'not_started',
        'is_completed', false
      );
    end if;


    -- Count only completed IDs that actually belong to the canonical ten.
    select
      count(
        distinct q.question_id
      )::integer
    into
      v_completed
    from unnest(
      v_plan_question_ids
    ) as q(question_id)
    where q.question_id = any(
      coalesce(
        v_plan_completed_ids,
        '{}'::uuid[]
      )
    );


    v_completed :=
      least(
        greatest(
          coalesce(
            v_completed,
            0
          ),
          0
        ),
        v_total
      );


    v_status :=
      case
        when v_completed >= v_total
          then 'completed'

        when v_completed > 0
          then 'in_progress'

        else 'not_started'
      end;


    return jsonb_build_object(
      'resolved', true,
      'exists', v_exists,
      'total', v_total,
      'completed', v_completed,
      'status', v_status,
      'is_completed',
        (
          v_total > 0
          and v_completed >= v_total
        )
    );

  end if;


  ---------------------------------------------------------------------------
  -- 4. LEGACY DAILY 10 FALLBACK
  --
  -- Only reads existing legacy state.
  -- Does not create a plan, scope or binding.
  ---------------------------------------------------------------------------

  if v_scope_exam_type is not null then

    select
      d10.question_ids
    into
      v_legacy_question_ids
    from public.daily_10_sets d10
    where d10.user_id = v_user_id
      and d10.day_date = v_today
      and upper(
        btrim(
          d10.exam_type
        )
      ) = v_scope_exam_type
    limit 1;


    if v_legacy_question_ids is not null then

      v_exists := true;

      v_total :=
        cardinality(
          v_legacy_question_ids
        );


      if v_total <> 10 then
        return jsonb_build_object(
          'resolved', false,
          'exists', true,
          'total', 10,
          'completed', 0,
          'status', 'not_started',
          'is_completed', false
        );
      end if;


      select
        count(
          distinct up.question_id
        )::integer
      into
        v_completed
      from public.user_performance up
      where up.user_id = v_user_id

        and up.source_type in (
          'daily_10',
          'daily_plan'
        )

        and up.created_at >= v_start
        and up.created_at < v_end

        and up.question_id = any(
          v_legacy_question_ids
        );


      v_completed :=
        least(
          greatest(
            coalesce(
              v_completed,
              0
            ),
            0
          ),
          v_total
        );


      v_status :=
        case
          when v_completed >= v_total
            then 'completed'

          when v_completed > 0
            then 'in_progress'

          else 'not_started'
        end;


      return jsonb_build_object(
        'resolved', true,
        'exists', true,
        'total', v_total,
        'completed', v_completed,
        'status', v_status,
        'is_completed',
          (
            v_total > 0
            and v_completed >= v_total
          )
      );

    end if;

  end if;


  ---------------------------------------------------------------------------
  -- 5. VERY OLD LEGACY FALLBACK
  --
  -- No binding and no daily scope exists.
  -- If exactly one same-day plan exists, it can be read deterministically.
  -- If multiple plans exist, do not guess.
  ---------------------------------------------------------------------------

  select
    count(*)::integer
  into
    v_plan_count
  from public.daily_plans dp
  where dp.user_id = v_user_id
    and dp.plan_date = v_today;


  if v_plan_count > 1 then
    return jsonb_build_object(
      'resolved', false,
      'exists', true,
      'total', 10,
      'completed', 0,
      'status', 'not_started',
      'is_completed', false
    );
  end if;


  if v_plan_count = 1 then

    select
      dp.question_ids,
      coalesce(
        dp.completed_ids,
        '{}'::uuid[]
      )
    into
      v_plan_question_ids,
      v_plan_completed_ids
    from public.daily_plans dp
    where dp.user_id = v_user_id
      and dp.plan_date = v_today
    limit 1;


    v_total :=
      cardinality(
        coalesce(
          v_plan_question_ids,
          '{}'::uuid[]
        )
      );


    if v_total <> 10 then
      return jsonb_build_object(
        'resolved', false,
        'exists', true,
        'total', 10,
        'completed', 0,
        'status', 'not_started',
        'is_completed', false
      );
    end if;


    select
      count(
        distinct q.question_id
      )::integer
    into
      v_completed
    from unnest(
      v_plan_question_ids
    ) as q(question_id)
    where q.question_id = any(
      coalesce(
        v_plan_completed_ids,
        '{}'::uuid[]
      )
    );


    v_completed :=
      least(
        greatest(
          coalesce(
            v_completed,
            0
          ),
          0
        ),
        v_total
      );


    v_status :=
      case
        when v_completed >= v_total
          then 'completed'

        when v_completed > 0
          then 'in_progress'

        else 'not_started'
      end;


    return jsonb_build_object(
      'resolved', true,
      'exists', true,
      'total', v_total,
      'completed', v_completed,
      'status', v_status,
      'is_completed',
        (
          v_total > 0
          and v_completed >= v_total
        )
    );

  end if;


  ---------------------------------------------------------------------------
  -- 6. NOTHING EXISTS TODAY
  ---------------------------------------------------------------------------

  return jsonb_build_object(
    'resolved', true,
    'exists', false,
    'total', 10,
    'completed', 0,
    'status', 'not_started',
    'is_completed', false
  );

end;
$function$;


revoke all
on function public.get_global_daily_plan_status()
from public;

revoke all
on function public.get_global_daily_plan_status()
from anon;

grant execute
on function public.get_global_daily_plan_status()
to authenticated;


comment on function public.get_global_daily_plan_status()
is
'Read-only Europe/Istanbul daily canonical free-plan status for the authenticated user. Performs no inserts, updates, deletes, scope resolution, plan creation or binding creation.';