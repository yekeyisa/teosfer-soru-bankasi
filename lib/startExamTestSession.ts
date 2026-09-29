import { supabase } from "@/lib/supabaseClient";

export async function startExamTestSession(
  userId: string,
  examTestId: string
): Promise<string> {
  const normalizedUserId = userId.trim();
  const normalizedExamTestId = examTestId.trim();

  if (!normalizedUserId || !normalizedExamTestId) {
    throw new Error(
      "Deneme başlatma bilgileri eksik."
    );
  }

  const { data, error } = await supabase.rpc(
    "generate_exam_test_session",
    {
      p_user_id: normalizedUserId,
      p_exam_test_id: normalizedExamTestId,
    }
  );

  if (error) {
    throw new Error(
      error.message ||
        "Deneme oturumu oluşturulamadı."
    );
  }

  if (
    typeof data !== "string" ||
    !data.trim()
  ) {
    throw new Error(
      "Deneme oturumu oluşturulamadı."
    );
  }

  return data.trim();
}
