CREATE OR REPLACE FUNCTION public.enforce_questions_flat_classification()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  NEW.topic := NULL;
  NEW.unit_name := NULL;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_questions_flat_classification
ON public.questions;

CREATE TRIGGER trg_questions_flat_classification
BEFORE INSERT OR UPDATE
ON public.questions
FOR EACH ROW
EXECUTE FUNCTION public.enforce_questions_flat_classification();

UPDATE public.questions
SET
  topic = NULL,
  unit_name = NULL
WHERE topic IS NOT NULL
   OR unit_name IS NOT NULL;
