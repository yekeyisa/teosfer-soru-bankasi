-- Admin-only read-only capacity report. Does not change blueprint percentages.
-- A dedicated subject allows DHBT-1 worship questions to be curated separately.
-- Existing Fıkıh questions and topic mappings are preserved without reclassification.
INSERT INTO public.subjects (name, slug)
VALUES ('İslam İbadet Esasları', 'islam-ibadet-esaslari')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.topic_subject_mappings (blueprint_topic_id, subject_id)
SELECT bt.id, s.id
FROM public.blueprint_topics bt
JOIN public.blueprint_sections bs ON bs.id = bt.section_id
JOIN public.exam_blueprints eb ON eb.id = bs.blueprint_id
CROSS JOIN public.subjects s
WHERE eb.exam_type = 'dhbt' AND bt.topic_name = 'islam-ibadet-esaslari'
  AND s.slug = 'islam-ibadet-esaslari'
ON CONFLICT (blueprint_topic_id, subject_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.general_exam_question_capacity(
  p_blueprint_id uuid,
  p_category_id uuid,
  p_test_count integer DEFAULT 1
)
RETURNS TABLE (
  section_name text,
  topic_name text,
  mapped_subjects text,
  percentage integer,
  per_test integer,
  needed integer,
  available integer,
  missing integer
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $function$
DECLARE
  v_exam_type text;
  v_category public.test_categories%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Admin yetkisi gerekiyor';
  END IF;
  IF p_test_count IS NULL OR p_test_count NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Deneme sayısı 1–100 olmalı';
  END IF;
  SELECT lower(trim(eb.exam_type)) INTO v_exam_type
  FROM public.exam_blueprints eb
  WHERE eb.id = p_blueprint_id AND eb.is_active = true;
  IF v_exam_type IS NULL THEN RAISE EXCEPTION 'Aktif blueprint bulunamadı'; END IF;
  SELECT * INTO v_category FROM public.test_categories tc
  WHERE tc.id = p_category_id AND tc.is_active = true
    AND tc.scope = 'general_exam'
    AND (tc.exam_type IS NULL OR lower(trim(tc.exam_type)) = v_exam_type);
  IF NOT FOUND OR v_category.selection_mode NOT IN ('difficulty', 'tags', 'difficulty_and_tags') THEN
    RAISE EXCEPTION 'Genel deneme kategorisi geçersiz';
  END IF;
  IF v_category.selection_mode IN ('difficulty','difficulty_and_tags')
     AND lower(trim(coalesce(v_category.difficulty,''))) NOT IN ('easy','medium','hard') THEN
    RAISE EXCEPTION 'Kategori zorluk kuralı geçersiz';
  END IF;
  IF v_category.selection_mode IN ('tags','difficulty_and_tags')
     AND coalesce(cardinality(v_category.required_tags),0) = 0 THEN
    RAISE EXCEPTION 'Kategori etiketi eksik';
  END IF;

  RETURN QUERY
  WITH raw AS (
    SELECT bs.id section_id, bs.section_name::text section_label,
      bs.sort_order, bs.question_count section_total,
      bt.id topic_id, bt.topic_name::text topic_label, bt.percentage topic_percentage,
      floor(bs.question_count * bt.percentage / 100.0)::integer base,
      (bs.question_count * bt.percentage / 100.0)
        - floor(bs.question_count * bt.percentage / 100.0) fraction
    FROM public.blueprint_sections bs
    JOIN public.blueprint_topics bt ON bt.section_id = bs.id
    WHERE bs.blueprint_id = p_blueprint_id
  ), allocation AS (
    SELECT raw.*,
      (base + CASE WHEN
        row_number() OVER (PARTITION BY section_id ORDER BY fraction DESC, topic_id)
        <= section_total - sum(base) OVER (PARTITION BY section_id)
      THEN 1 ELSE 0 END)::integer allocation_count
    FROM raw
  ), pool AS (
    SELECT a.section_id,a.section_label,a.sort_order,a.topic_id,a.topic_label,
      a.topic_percentage,a.allocation_count,
      string_agg(DISTINCT subj.name, ', ' ORDER BY subj.name)::text subject_labels,
      count(DISTINCT q.id)::integer count_available
    FROM allocation a
    LEFT JOIN public.topic_subject_mappings tsm ON tsm.blueprint_topic_id = a.topic_id
    LEFT JOIN public.subjects subj ON subj.id = tsm.subject_id
    LEFT JOIN public.questions q ON q.subject_id = tsm.subject_id
      AND q.is_active = true
      AND (a.topic_label <> 'islam-ibadet-esaslari'
        OR subj.slug = 'islam-ibadet-esaslari')
      AND EXISTS (
        SELECT 1 FROM public.question_exam_eligibility qe
        WHERE qe.question_id = q.id AND lower(trim(qe.exam_type)) = v_exam_type
      )
      AND (
        (v_category.selection_mode = 'difficulty'
          AND lower(trim(q.difficulty)) = lower(trim(v_category.difficulty)))
        OR (v_category.selection_mode = 'tags'
          AND coalesce(q.tags,ARRAY[]::text[]) @> v_category.required_tags)
        OR (v_category.selection_mode = 'difficulty_and_tags'
          AND lower(trim(q.difficulty)) = lower(trim(v_category.difficulty))
          AND coalesce(q.tags,ARRAY[]::text[]) @> v_category.required_tags)
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.exam_test_questions prior_link
        JOIN public.exam_tests prior_test ON prior_test.id = prior_link.exam_test_id
        WHERE prior_link.question_id = q.id
          AND prior_test.test_type = 'blueprint'
          AND prior_test.blueprint_id = p_blueprint_id
      )
    GROUP BY a.section_id,a.section_label,a.sort_order,a.topic_id,
      a.topic_label,a.topic_percentage,a.allocation_count
  )
  SELECT pool.section_label,pool.topic_label,coalesce(pool.subject_labels,'Eşleşen ders yok'),
    pool.topic_percentage,pool.allocation_count,
    pool.allocation_count * p_test_count,pool.count_available,
    greatest(pool.allocation_count * p_test_count - pool.count_available,0)
  FROM pool
  ORDER BY pool.sort_order,pool.topic_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.general_exam_question_capacity(uuid,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.general_exam_question_capacity(uuid,uuid,integer) TO authenticated;
