BEGIN;
DO $migration$
DECLARE removed_count integer;
BEGIN
  DELETE FROM public.question_exam_eligibility eligibility
  USING public.questions question, public.subjects subject
  WHERE eligibility.question_id = question.id
    AND question.subject_id = subject.id
    AND upper(trim(eligibility.exam_type)) = 'MBSTS'
    AND subject.slug IN ('siyer','islam-ibadet-esaslari');
  GET DIAGNOSTICS removed_count = ROW_COUNT;
  IF removed_count <> 90 THEN
    RAISE EXCEPTION 'Expected 90 MBSTS eligibility rows; got %', removed_count;
  END IF;
END
$migration$;
COMMIT;