-- A question may be reclassified more than once; each audit event needs its own ID.
ALTER TABLE public.question_subject_reclassification_audit
  ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid();

ALTER TABLE public.question_subject_reclassification_audit
  ADD CONSTRAINT question_subject_reclassification_audit_pkey PRIMARY KEY (id);
