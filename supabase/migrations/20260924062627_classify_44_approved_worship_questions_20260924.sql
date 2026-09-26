-- Curated classification; 44 worship questions only. No question text or eligibility changes.
CREATE TABLE IF NOT EXISTS public.question_subject_reclassification_audit (
  question_id uuid NOT NULL REFERENCES public.questions(id),
  from_subject_id uuid NOT NULL REFERENCES public.subjects(id),
  to_subject_id uuid NOT NULL REFERENCES public.subjects(id),
  from_subject_label text,
  from_category text,
  reason text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.question_subject_reclassification_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.question_subject_reclassification_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.question_subject_reclassification_audit TO service_role;

DO $classification$
DECLARE
  v_old_subject uuid;
  v_new_subject uuid;
  v_ids uuid[] := ARRAY[
    '1d3a6f02-e721-4dfd-9b0c-59276130d284'::uuid,
    '2890b3d8-fe46-4485-9433-75cf3fd748de'::uuid,
    '2d8c4141-3402-4c72-b858-07069c42bc1b'::uuid,
    '2f742d0e-b4b2-4a0a-bdc0-f7ff501c03d4'::uuid,
    '31cdac03-29ef-44fe-b525-d2b997b12636'::uuid,
    '32229bf1-1ada-4190-bb0a-ac95f919f21e'::uuid,
    '3a17913b-7faa-489b-82b4-82888bc3c89f'::uuid,
    '3d70ea52-0dfd-49c0-be1f-e699ba1ad9b2'::uuid,
    '3e751dee-e553-4f6b-89f2-f8d04ddeb598'::uuid,
    '42f8e6e0-6169-4b4b-939f-fe88a1a92527'::uuid,
    '46d25aee-388c-4441-90aa-bec9122a5725'::uuid,
    '47064692-9c3e-4efa-bf70-5325bea5eb18'::uuid,
    '4b772d26-d28b-456c-a4d2-07a7adcceb7b'::uuid,
    '589c189d-2f6d-43f7-aa89-bfe41e521862'::uuid,
    '61911026-1d7b-44b5-8eee-dbbe0b13d382'::uuid,
    '673f15d7-cd42-4631-90df-b034634cf272'::uuid,
    '6cbb2317-bd40-4723-a1df-2019db4d1936'::uuid,
    '72406deb-2489-4749-8b6a-d226bb365295'::uuid,
    '72f5e61f-e86f-47d5-b9d8-242b42f37e84'::uuid,
    '7ced6254-5c77-4c99-91c6-b5c75f4d51e4'::uuid,
    '84effa2a-e34b-4df5-9fd5-52f40fdd5c21'::uuid,
    '8ab47345-ebad-4a45-b795-4eccfbf33d4c'::uuid,
    '8df99873-4461-4191-8eb0-76ec0572b367'::uuid,
    '98f32395-1abf-4e51-8a5c-a89f6c506019'::uuid,
    '9cead919-71e0-4d5b-9dd0-0713437a4940'::uuid,
    'a0801906-dae5-46ce-9b8b-e13a5289399e'::uuid,
    'a1fe7844-6312-4fce-8f9b-4fb7180b9e24'::uuid,
    'a805a558-fa63-4cda-aefa-8185e142bf66'::uuid,
    'aa517c37-4259-4059-af94-316c252a8c1b'::uuid,
    'aaba6396-f983-42c4-a1c1-dfe189a1ae6d'::uuid,
    'af160f3f-7946-4f45-b4a7-55214c349399'::uuid,
    'b669bfce-d42d-4f4d-8d39-51b6d48ff478'::uuid,
    'c745c736-4978-4e95-8881-ee8460b3fc1e'::uuid,
    'c7e4323f-0faf-471d-9d72-1c307550704a'::uuid,
    'cbe94234-dd12-4941-9358-7f4d6a763ca9'::uuid,
    'cda25131-a511-415e-9d41-52b7920833f3'::uuid,
    'cfd7e353-72e4-4eb1-a60d-68407ea28ea5'::uuid,
    'd861118f-3df6-40dc-b3b7-0f6b77586bd1'::uuid,
    'e280b690-d846-4e9f-b321-7b9e822ccbc5'::uuid,
    'ead64025-be79-43cb-8f57-c6d53d114e21'::uuid,
    'ec5525e3-8370-4f07-9e11-c3dee5c1fd67'::uuid,
    'f6057f63-0563-4d83-b842-99cfb6423374'::uuid,
    'f81090a7-d0b1-47fc-9e3c-aa52aa47adc5'::uuid,
    'fdafd3c3-5287-4bdc-b86e-7fc344b57ea4'::uuid
  ];
  v_count integer;
BEGIN
  -- Fresh/local bootstrap'ta production soru verisi henüz yoktur.
  -- Yalnız tamamen boş soru havuzunda tarihsel data migration'ını atla.
  -- Herhangi bir soru varsa aşağıdaki özgün STRICT ve 44/44 kontrolleri aynen çalışır.
  IF NOT EXISTS (SELECT 1 FROM public.questions) THEN
    RAISE NOTICE 'Historical 44-question classification skipped because public.questions is empty.';
  ELSE
    SELECT id INTO STRICT v_old_subject FROM public.subjects WHERE slug = 'fikih-ilmihal';
  SELECT id INTO STRICT v_new_subject FROM public.subjects WHERE slug = 'islam-ibadet-esaslari';
  IF cardinality(v_ids) <> 44 OR
     (SELECT count(DISTINCT x.question_id) FROM unnest(v_ids) AS x(question_id)) <> 44 THEN
    RAISE EXCEPTION 'İncelenen soru listesi değişti';
  END IF;
  SELECT count(*) INTO v_count FROM public.questions q
  WHERE q.id = ANY(v_ids) AND q.subject_id = v_old_subject
    AND q.subject = 'Fıkıh & İlmihal' AND q.category = 'fikih-ilmihal'
    AND q.is_active = true;
  IF v_count <> 44 THEN
    RAISE EXCEPTION 'Beklenen 44 soru Fıkıh havuzunda bulunamadı (% bulundu)', v_count;
  END IF;
  -- Keep worship questions eligible in each exam blueprint that previously mapped Fıkıh.
  INSERT INTO public.topic_subject_mappings (blueprint_topic_id, subject_id, weight)
  SELECT tsm.blueprint_topic_id, v_new_subject, tsm.weight
  FROM public.topic_subject_mappings tsm WHERE tsm.subject_id = v_old_subject
  ON CONFLICT (blueprint_topic_id, subject_id) DO NOTHING;

  INSERT INTO public.question_subject_reclassification_audit
    (question_id, from_subject_id, to_subject_id, from_subject_label, from_category, reason)
  SELECT q.id, v_old_subject, v_new_subject, q.subject, q.category,
    'İbadet esaslarına ait sorular içerik incelemesiyle sınıflandırıldı'
  FROM public.questions q WHERE q.id = ANY(v_ids);

  UPDATE public.questions SET subject_id = v_new_subject,
    subject = 'İslam İbadet Esasları', category = 'islam-ibadet-esaslari'
  WHERE id = ANY(v_ids) AND subject_id = v_old_subject;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 44 THEN RAISE EXCEPTION 'Soru taşıma sayısı beklenenden farklı'; END IF;
  END IF;
END;
$classification$;
