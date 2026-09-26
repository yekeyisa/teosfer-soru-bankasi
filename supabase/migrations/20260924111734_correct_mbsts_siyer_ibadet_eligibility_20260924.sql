BEGIN;
DO $migration$
DECLARE removed_count integer;
BEGIN
  -- Fresh/local bootstrap'ta production soru verisi mevcut değildir.
  -- Yalnız tamamen boş soru havuzunda tarihsel veri düzeltmesini atla.
  -- Herhangi bir soru varsa özgün 90/90 doğrulaması aynen çalışır.
  IF NOT EXISTS (SELECT 1 FROM public.questions) THEN
    RAISE NOTICE 'Historical MBSTS eligibility cleanup skipped because public.questions is empty.';
  ELSE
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
  END IF;
END
$migration$;
COMMIT;