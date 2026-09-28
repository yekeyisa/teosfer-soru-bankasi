-- Cap the legacy personalized daily-plan tail at the product contract:
-- 10 canonical free questions + at most 10 Premium continuation questions.

DO $$
DECLARE
  v_def text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(p.oid)
  INTO v_def
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'generate_daily_plan'
    AND p.prokind = 'f'
  LIMIT 1;

  IF v_def IS NULL THEN
    RAISE EXCEPTION 'public.generate_daily_plan was not found';
  END IF;

  v_old :=
'  v_total_count :=
    cardinality(v_final_ids);

  v_free_ids :=
    v_final_ids[1:10];

  v_locked_ids :=
    CASE
      WHEN v_total_count > 10
        THEN v_final_ids[11:v_total_count]
      ELSE ''{}''::UUID[]
    END;';

  v_new :=
'  v_free_ids :=
    v_final_ids[1:10];

  -- Product contract: Daily 10 is the canonical free set and Premium may
  -- continue with at most ten additional questions. Never persist a larger
  -- locked tail, even if the legacy personalization builder assembled more.
  v_locked_ids :=
    CASE
      WHEN cardinality(v_final_ids) > 10
        THEN v_final_ids[
          11:LEAST(cardinality(v_final_ids), 20)
        ]
      ELSE ''{}''::UUID[]
    END;

  v_total_count :=
    cardinality(v_free_ids)
    + cardinality(v_locked_ids);';

  IF position(v_old IN v_def) = 0 THEN
    RAISE EXCEPTION 'Expected generate_daily_plan tail fragment was not found; migration aborted';
  END IF;

  EXECUTE replace(v_def, v_old, v_new);
END
$$;

-- Normalize historical metadata. No answer/performance rows are deleted.
WITH normalized AS (
  SELECT
    dlq.plan_id,
    COALESCE(
      dlq.question_ids[1:10],
      '{}'::UUID[]
    ) AS keep_ids,
    ARRAY(
      SELECT completed.question_id
      FROM unnest(
        COALESCE(dlq.completed_ids, '{}'::UUID[])
      ) WITH ORDINALITY AS completed(question_id, ordinality)
      WHERE completed.question_id = ANY(
        COALESCE(dlq.question_ids[1:10], '{}'::UUID[])
      )
      ORDER BY completed.ordinality
    )::UUID[] AS keep_completed_ids,
    cardinality(
      COALESCE(dp.question_ids, '{}'::UUID[])
    )
    +
    cardinality(
      COALESCE(dlq.question_ids[1:10], '{}'::UUID[])
    ) AS normalized_total
  FROM public.daily_plan_locked_questions dlq
  JOIN public.daily_plans dp
    ON dp.id = dlq.plan_id
  WHERE cardinality(
          COALESCE(dlq.question_ids, '{}'::UUID[])
        ) > 10
     OR COALESCE(
          dlq.total_question_count,
          cardinality(COALESCE(dp.question_ids, '{}'::UUID[]))
        ) > 20
)
UPDATE public.daily_plan_locked_questions dlq
SET
  question_ids = n.keep_ids,
  completed_ids = n.keep_completed_ids,
  total_question_count = n.normalized_total
FROM normalized n
WHERE dlq.plan_id = n.plan_id;