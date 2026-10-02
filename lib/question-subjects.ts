import { supabase } from "@/lib/supabaseClient";

type QuestionSubject = { id: string; subject: string | null };

export async function getMyQuestionSubjects(questionIds: readonly string[]) {
  const ids = [...new Set(questionIds)];
  const subjects = new Map<string, string | null>();

  for (let offset = 0; offset < ids.length; offset += 500) {
    const { data, error } = await supabase.rpc("get_my_question_subjects", {
      p_question_ids: ids.slice(offset, offset + 500),
    });

    if (error) throw error;

    for (const row of (data ?? []) as QuestionSubject[]) {
      subjects.set(row.id, row.subject);
    }
  }

  return subjects;
}

export async function withQuestionSubjects<
  T extends { question_id: string | null }
>(rows: readonly T[]) {
  const subjects = await getMyQuestionSubjects(
    rows.flatMap((row) => (row.question_id ? [row.question_id] : []))
  );

  return rows.map((row) => ({
    ...row,
    questions:
      row.question_id && subjects.has(row.question_id)
        ? { subject: subjects.get(row.question_id) ?? null }
        : null,
  }));
}