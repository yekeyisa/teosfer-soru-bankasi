-- TEOSFER 3B-1
-- Blueprint availability hardening + legacy session entrypoint retirement.
--
-- Goals:
-- 1) Count only questions eligible for the blueprint exam_type.
-- 2) Keep blueprint allocation deterministic and exam-isolated.
-- 3) Retire the legacy generate_test_session(uuid, uuid) RPC completely.
-- 4) Leave generate_exam_test_session(uuid, uuid) as the only student-facing
--    catalog exam/test session authority in later migrations.
--
-- IMPORTANT:
-- generate_test_session was an older blueprint-driven session creator. It did
-- not enforce the catalog credit/unlock contract used by generate_exam_test_session.
-- Keeping it callable would allow a parallel session-start path outside the
-- current commerce/access-control boundary.

CREATE OR REPLACE FUNCTION public.check_blueprint_question_availability(
  p_blueprint_id uuid
)
RETURNS TABLE(
  section_name text,
  topic_name text,
  required_questions integer,
  available_questions bigint,
  is_sufficient boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH blueprint AS (
    SELECT
      eb.id,
      lower(trim(eb.exam_type)) AS exam_type
    FROM public.exam_blueprints eb
    WHERE eb.id = p_blueprint_id
  ),

  topic_requirements AS (
    SELECT
      bs.section_name,
      bs.question_count AS section_question_count,
      bt.id AS blueprint_topic_id,
      bt.topic_name,
      bt.percentage,
      bp.exam_type,
      floor(
        bs.question_count * bt.percentage / 100.0
      )::integer AS base_count,
      (
        bs.question_count * bt.percentage / 100.0
        - floor(
            bs.question_count * bt.percentage / 100.0
          )
      ) AS remainder
    FROM blueprint bp
    JOIN public.blueprint_sections bs
      ON bs.blueprint_id = bp.id
    JOIN public.blueprint_topics bt
      ON bt.section_id = bs.id
  ),

  allocated AS (
    SELECT
      *,
      sum(base_count) OVER (
        PARTITION BY section_name
      ) AS base_total,
      row_number() OVER (
        PARTITION BY section_name
        ORDER BY remainder DESC, blueprint_topic_id
      ) AS remainder_rank
    FROM topic_requirements
  ),

  final_requirements AS (
    SELECT
      *,
      (
        base_count
        + CASE
            WHEN remainder_rank <= (
              section_question_count - base_total
            )
            THEN 1
            ELSE 0
          END
      )::integer AS required_questions
    FROM allocated
  ),

  available AS (
    SELECT
      fr.section_name,
      fr.topic_name,
      fr.required_questions,
      count(DISTINCT q.id) FILTER (
        WHERE q.is_active = true
          AND qee.question_id IS NOT NULL
      ) AS available_questions
    FROM final_requirements fr

    LEFT JOIN public.topic_subject_mappings tsm
      ON tsm.blueprint_topic_id = fr.blueprint_topic_id

    LEFT JOIN public.questions q
      ON q.subject_id = tsm.subject_id

    LEFT JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND lower(trim(qee.exam_type)) = fr.exam_type

    GROUP BY
      fr.section_name,
      fr.topic_name,
      fr.required_questions
  )

  SELECT
    section_name,
    topic_name,
    required_questions,
    available_questions,
    available_questions >= required_questions AS is_sufficient
  FROM available
  ORDER BY
    section_name,
    topic_name;
$function$;


-- ============================================================================
-- LEGACY SESSION ENTRYPOINT RETIREMENT
--
-- generate_test_session(uuid, uuid) is intentionally removed instead of merely
-- hidden from the current UI. The supported catalog authority is
-- generate_exam_test_session(uuid, uuid), defined/hardened by later migrations.
--
-- DROP is preferred here because an unused SECURITY DEFINER RPC should not
-- remain as a second session-creation authority at all.
-- ============================================================================
DROP FUNCTION IF EXISTS public.generate_test_session(uuid, uuid);