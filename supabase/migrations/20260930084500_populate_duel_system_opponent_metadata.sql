-- TEOSFER — persist system-opponent metadata
-- Keeps the existing duel mechanics unchanged.
-- Keeps alias rotation and 4–11 second response timing unchanged; persists system metadata.

CREATE OR REPLACE FUNCTION public.start_system_duel_if_unmatched(
  p_duel_id uuid
)
RETURNS TABLE(
  duel_id uuid,
  status text,
  total_questions integer,
  current_question integer,
  player_one_id uuid,
  player_two_id uuid,
  exam_type text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
#variable_conflict use_column
DECLARE
  v_duel public.duels%ROWTYPE;
  v_p1 public.profiles%ROWTYPE;

  v_bot_names text[] := ARRAY[
    'Ahmet K.',
    'Mehmet A.',
    'Mustafa T.',
    'Yusuf E.',
    'Ömer H.',
    'İbrahim S.',
    'Hamza D.',
    'Emir K.',
    'Enes A.',
    'Ali R.',
    'Hasan M.',
    'Hüseyin Y.',
    'Abdullah T.',
    'Murat K.',
    'Burak A.',
    'Furkan E.',
    'Kerem S.',
    'Emre D.',
    'Fatih K.',
    'Samet A.',
    'Zeynep D.',
    'Elif Y.',
    'Merve A.',
    'Ayşe K.',
    'Esra T.',
    'Büşra E.',
    'Kübra S.',
    'Rabia D.',
    'Sena K.',
    'Sümeyye A.',
    'Beyza Y.',
    'Hilal T.',
    'Hatice E.',
    'Nisa K.',
    'Şeyma A.',
    'İrem D.',
    'Zehra S.',
    'Melek Y.',
    'Tuğba K.',
    'Betül A.'
  ];

  v_recent_bot_names text[] := ARRAY[]::text[];
  v_bot_name text;
  v_bot_rating integer;
  v_bot_accuracy numeric;
  v_seed text;
  v_q_count integer := 0;
BEGIN
  SELECT *
  INTO v_duel
  FROM public.duels d
  WHERE d.id = p_duel_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_duel.status <> 'waiting' THEN
    RETURN QUERY
    SELECT
      v_duel.id,
      v_duel.status,
      v_duel.total_questions,
      v_duel.current_question,
      v_duel.player_one_id,
      v_duel.player_two_id,
      v_duel.exam_type;
    RETURN;
  END IF;

  SELECT *
  INTO v_p1
  FROM public.profiles p
  WHERE p.id = v_duel.player_one_id;

  /*
   * Son 12 sistem karşılaşmasında bu kullanıcıya gösterilen
   * takma adları geçici olarak havuz dışına çıkar.
   */
  SELECT COALESCE(
    array_agg(recent.system_opponent_name),
    ARRAY[]::text[]
  )
  INTO v_recent_bot_names
  FROM (
    SELECT d.system_opponent_name
    FROM public.duels d
    WHERE d.player_one_id = v_duel.player_one_id
      AND d.opponent_type = 'system'
      AND d.system_opponent_name IS NOT NULL
      AND d.id <> v_duel.id
    ORDER BY d.created_at DESC
    LIMIT 12
  ) AS recent;

  /*
   * Duel ID üzerinden deterministik fakat geniş dağılımlı seçim.
   * Aynı oyuncunun yakın geçmişindeki isimler seçilemez.
   */
  SELECT candidate.name
  INTO v_bot_name
  FROM unnest(v_bot_names)
    WITH ORDINALITY AS candidate(name, position)
  WHERE NOT (
    candidate.name = ANY(v_recent_bot_names)
  )
  ORDER BY hashtextextended(
    v_duel.id::text ||
    ':system-name:' ||
    candidate.position::text,
    0
  )
  LIMIT 1;

  /*
   * Teorik olarak tüm havuz yakın geçmişte kullanılmışsa
   * yine deterministik bir fallback seç.
   */
  IF v_bot_name IS NULL THEN
    SELECT candidate.name
    INTO v_bot_name
    FROM unnest(v_bot_names)
      WITH ORDINALITY AS candidate(name, position)
    ORDER BY hashtextextended(
      v_duel.id::text ||
      ':system-name-fallback:' ||
      candidate.position::text,
      0
    )
    LIMIT 1;
  END IF;

  v_bot_rating :=
    GREATEST(
      800,
      LEAST(
        1800,
        COALESCE(v_p1.duel_rating, 1000) +
        (
          abs(
            hashtextextended(
              v_duel.id::text || ':r',
              0
            ) % 101
          ) - 50
        )::integer
      )
    );

  v_bot_accuracy :=
    GREATEST(
      40.0,
      LEAST(
        85.0,
        50.0 +
        ((v_bot_rating - 1000) / 20.0)
      )
    );

  v_seed :=
    v_duel.id::text ||
    ':' ||
    v_bot_rating::text;

  SELECT count(*)
  INTO v_q_count
  FROM public.duel_questions dq
  WHERE dq.duel_id = v_duel.id;

  IF v_q_count < 10 THEN
    INSERT INTO public.duel_questions (
      duel_id,
      question_id,
      order_no
    )
    SELECT
      v_duel.id,
      q.id,
      row_number() OVER ()
    FROM (
      SELECT q_sub.id
      FROM public.questions q_sub
      JOIN public.question_exam_eligibility qe
        ON qe.question_id = q_sub.id
      WHERE q_sub.is_active = true
        AND upper(trim(qe.exam_type)) =
            upper(trim(v_duel.exam_type))
        AND COALESCE(
          q_sub.tags,
          ARRAY[]::text[]
        ) @> ARRAY['duello-uygun']::text[]
        AND length(trim(q_sub.text)) <= 220
      ORDER BY hashtextextended(
        v_seed || ':' || q_sub.id::text,
        0
      )
      LIMIT 10
    ) q
    ON CONFLICT (duel_id, order_no)
    DO NOTHING;
  END IF;

  INSERT INTO public.duel_system_answers (
    duel_id,
    question_id,
    answer,
    is_correct,
    response_time_ms,
    answer_due_at,
    answered_at
  )
  SELECT
    v_duel.id,
    dqs.question_id,
    CASE
      WHEN (
        abs(
          hashtextextended(
            v_seed ||
            ':' ||
            dqs.question_id::text ||
            ':correct',
            0
          ) % 100000
        )::numeric / 100000
      ) < (v_bot_accuracy / 100)
      THEN upper(trim(dqs.correct_answer))
      ELSE
        CASE
          WHEN upper(trim(dqs.correct_answer)) = 'A'
          THEN 'B'
          ELSE 'A'
        END
    END,
    (
      abs(
        hashtextextended(
          v_seed ||
          ':' ||
          dqs.question_id::text ||
          ':correct',
          0
        ) % 100000
      )::numeric / 100000
    ) < (v_bot_accuracy / 100),
    4000 +
      abs(
        hashtextextended(
          v_seed ||
          ':' ||
          dqs.question_id::text ||
          ':time',
          0
        ) % 7001
      )::integer,
    NULL,
    NULL
  FROM public.duel_question_snapshots dqs
  WHERE dqs.duel_id = v_duel.id
  ON CONFLICT (duel_id, question_id)
  DO UPDATE SET
    answer = EXCLUDED.answer,
    is_correct = EXCLUDED.is_correct,
    response_time_ms = EXCLUDED.response_time_ms,
    answer_due_at = NULL,
    answered_at = NULL;

  UPDATE public.duels d
  SET
    opponent_type = 'system',
    system_opponent_name = v_bot_name,
    system_opponent_rating = v_bot_rating,
    system_opponent_accuracy = round(v_bot_accuracy, 2),
    system_opponent_seed = v_duel.id,
    system_opponent_created_at = clock_timestamp(),
    status = 'matched',
    updated_at = clock_timestamp()
  WHERE d.id = v_duel.id;

  RETURN QUERY
  SELECT
    v_duel.id,
    'matched'::text,
    v_duel.total_questions,
    v_duel.current_question,
    v_duel.player_one_id,
    NULL::uuid,
    v_duel.exam_type;
END;
$function$;