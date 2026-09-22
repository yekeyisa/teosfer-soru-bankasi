"use client";

import React, {
  useCallback,
  useEffect,
  useState,
} from "react";

import { useRouter } from "next/navigation";

import {
  ArrowRight,
  CheckCircle2,
  FileQuestion,
  Lightbulb,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import QuestionMetaBar from "@/components/questions/QuestionMetaBar";
import QuestionOptions from "@/components/questions/QuestionOptions";
import QuestionSolverFooter from "@/components/questions/QuestionSolverFooter";
import QuestionSolverHeader from "@/components/questions/QuestionSolverHeader";
import QuestionTextContent from "@/components/tests/QuestionTextContent";
import { examBranchDisplayName } from "@/lib/exams";
import { supabase } from "@/lib/supabaseClient";

interface QuestionOption {
  key: string;
  text: string;
}

interface PlanQuestion {
  id: string;
  subject: string;
  text: string;
  options: QuestionOption[];
}

interface DailyPlanResult {
  question_ids: string[];
  completed_ids: string[];
  ai_rationale: string;
  status:
    | "pending"
    | "in_progress"
    | "completed";
  cached: boolean;
  no_questions_available?: boolean;
  total_question_count?: number;
  free_question_limit?: number;
  locked_question_count?: number;
  exam_type?: string;
  global_daily_scope?: boolean;
}

interface AnswerFeedback {
  is_correct: boolean;
  correct_answer: string;
  explanation: string;
}

function normalizeOptions(
  raw: unknown
): QuestionOption[] {
  if (!raw) {
    return [];
  }

  if (Array.isArray(raw)) {
    if (
      raw.every(
        (item) =>
          typeof item === "string"
      )
    ) {
      return raw.map(
        (text, index) => ({
          key: String.fromCharCode(
            65 + index
          ),
          text,
        })
      );
    }

    return raw
      .map((item, index) => {
        if (
          !item ||
          typeof item !== "object"
        ) {
          return {
            key: String.fromCharCode(
              65 + index
            ),
            text: String(
              item ?? ""
            ),
          };
        }

        const option =
          item as Record<
            string,
            unknown
          >;

        const explicitKey =
          option.key ??
          option.label;

        const key =
          typeof explicitKey ===
            "string" &&
          explicitKey.trim()
            ? explicitKey
                .trim()
                .toUpperCase()
            : String.fromCharCode(
                65 + index
              );

        const value =
          option.text ??
          option.value ??
          "";

        return {
          key,
          text: String(value),
        };
      })
      .filter(
        (item) =>
          item.text.trim().length > 0
      );
  }

  if (
    typeof raw === "object"
  ) {
    return Object.entries(
      raw as Record<
        string,
        unknown
      >
    )
      .sort(([a], [b]) =>
        a.localeCompare(b)
      )
      .map(([key, value]) => ({
        key: key.toUpperCase(),
        text: String(
          value ?? ""
        ),
      }))
      .filter(
        (item) =>
          item.text.trim().length > 0
      );
  }

  return [];
}

export default function CalismaBugunPage() {
  const router = useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [loading, setLoading] =
    useState(true);

  const [errorMsg, setErrorMsg] =
    useState<string | null>(null);

  const [plan, setPlan] =
    useState<DailyPlanResult | null>(
      null
    );

  const [questions, setQuestions] =
    useState<
      Record<string, PlanQuestion>
    >({});

  const [
    currentIndex,
    setCurrentIndex,
  ] = useState(0);

  const [
    selectedOption,
    setSelectedOption,
  ] = useState<string | null>(null);

  const [feedback, setFeedback] =
    useState<AnswerFeedback | null>(
      null
    );

  const [
    submitting,
    setSubmitting,
  ] = useState(false);

  const [
    sessionCompleted,
    setSessionCompleted,
  ] = useState<Set<string>>(
    new Set()
  );

  const loadPlan =
    useCallback(async () => {
      if (!user) {
        return;
      }

      try {
        setLoading(true);
        setErrorMsg(null);

        const {
          data: rpcData,
          error: rpcError,
        } = await supabase.rpc(
          "get_or_create_global_daily_plan"
        );

        if (rpcError) {
          throw rpcError;
        }

        const result =
          rpcData as DailyPlanResult;

        const completedIds =
          result.completed_ids ?? [];

        setPlan(result);

        setSessionCompleted(
          new Set(completedIds)
        );

        if (
          result.question_ids?.length
        ) {
          const {
            data: questionData,
            error: questionError,
          } = await supabase.rpc(
            "get_global_daily_plan_free_questions"
          );

          if (questionError) {
            throw questionError;
          }

          const map: Record<
            string,
            PlanQuestion
          > = {};

          (
            (questionData as unknown[]) ??
            []
          ).forEach(
            (rawQuestion) => {
              if (
                !rawQuestion ||
                typeof rawQuestion !==
                  "object"
              ) {
                return;
              }

              const question =
                rawQuestion as Record<
                  string,
                  unknown
                >;

              const id = String(
                question.id ?? ""
              );

              if (!id) {
                return;
              }

              map[id] = {
                id,

                subject:
                  typeof question.subject ===
                  "string"
                    ? question.subject
                    : "Genel",

                text:
                  typeof question.text ===
                  "string"
                    ? question.text
                    : "",

                options:
                  normalizeOptions(
                    question.options
                  ),
              };
            }
          );

          setQuestions(map);

          const firstPending =
            result.question_ids.findIndex(
              (id) =>
                !completedIds.includes(
                  id
                )
            );

          setCurrentIndex(
            firstPending === -1
              ? Math.max(
                  result.question_ids
                    .length - 1,
                  0
                )
              : firstPending
          );
        }
      } catch (
        error: unknown
      ) {
        console.error(
          "Günlük plan yüklenemedi:",
          error
        );

        setErrorMsg(
          error instanceof Error
            ? error.message
            : "Günlük plan yüklenirken bir hata oluştu."
        );
      } finally {
        setLoading(false);
      }
    }, [user]);

  useEffect(() => {
    if (
      !authLoading &&
      !user
    ) {
      router.push("/sign-in");
      return;
    }

    if (user) {
      void loadPlan();
    }
  }, [
    user,
    authLoading,
    loadPlan,
    router,
  ]);

  const currentQuestionId =
    plan?.question_ids?.[
      currentIndex
    ];

  const currentQuestion =
    currentQuestionId
      ? questions[currentQuestionId]
      : null;

  const freeTotalCount =
    plan?.question_ids.length ?? 0;

  const completedCount =
    sessionCompleted.size;

  const progress =
    freeTotalCount > 0
      ? Math.round(
          (completedCount /
            freeTotalCount) *
            100
        )
      : 0;

  /*
   * Son soru server tarafında kaydedildiğinde completedCount
   * doğrudan toplam sayıya ulaşır. Ancak kullanıcı son sorunun
   * feedback'ini görmeden tamamlanma ekranına geçmemelidir.
   *
   * Bu nedenle son cevap feedback'i açıkken planı görsel olarak
   * tamamlanmış kabul etmiyoruz. Kullanıcı "Tamamla" dediğinde
   * feedback temizlenir ve completion ekranı açılır.
   */
  const isPlanFinished =
    freeTotalCount > 0 &&
    completedCount >=
      freeTotalCount &&
    feedback === null;

  const headerCurrent =
    completedCount >= freeTotalCount
      ? Math.max(
          freeTotalCount,
          1
        )
      : Math.min(
          currentIndex + 1,
          Math.max(
            freeTotalCount,
            1
          )
        );

  const handleSubmitAnswer =
    async () => {
      if (
        !currentQuestionId ||
        !selectedOption ||
        submitting
      ) {
        return;
      }

      try {
        setSubmitting(true);
        setErrorMsg(null);

        const clientAnswerId =
          typeof crypto !==
            "undefined" &&
          typeof crypto.randomUUID ===
            "function"
            ? crypto.randomUUID()
            : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
                /[xy]/g,
                (char) => {
                  const random =
                    Math.floor(
                      Math.random() *
                        16
                    );

                  const value =
                    char === "x"
                      ? random
                      : (random &
                          0x3) |
                        0x8;

                  return value.toString(
                    16
                  );
                }
              );

        const {
          data,
          error,
        } = await supabase.rpc(
          "submit_practice_answer",
          {
            p_question_id:
              currentQuestionId,

            p_selected_option:
              selectedOption,

            p_source_type:
              "daily_plan",

            p_client_answer_id:
              clientAnswerId,
          }
        );

        if (error) {
          throw error;
        }

        setFeedback(
          data as AnswerFeedback
        );

        setSessionCompleted(
          (previous) => {
            const next =
              new Set(previous);

            next.add(
              currentQuestionId
            );

            return next;
          }
        );
      } catch (
        error: unknown
      ) {
        console.error(
          "Cevap gönderilemedi:",
          error
        );

        setErrorMsg(
          error instanceof Error
            ? error.message
            : "Cevap kaydedilirken bir hata oluştu."
        );
      } finally {
        setSubmitting(false);
      }
    };

  const handleNext = () => {
    setSelectedOption(null);
    setFeedback(null);

    if (!plan) {
      return;
    }

    const nextPending =
      plan.question_ids.findIndex(
        (id, index) =>
          index > currentIndex &&
          !sessionCompleted.has(id)
      );

    if (nextPending !== -1) {
      setCurrentIndex(
        nextPending
      );
      return;
    }

    const firstRemaining =
      plan.question_ids.findIndex(
        (id) =>
          !sessionCompleted.has(id)
      );

    if (
      firstRemaining !== -1
    ) {
      setCurrentIndex(
        firstRemaining
      );
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-[var(--ts-text-secondary)]">
        Bugünkü çalışma programın
        hazırlanıyor...
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 text-sm text-[var(--ts-text-secondary)]">
        {errorMsg}
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-4 bg-[var(--ts-bg)] px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 sm:pb-8">
      <QuestionSolverHeader
        current={headerCurrent}
        total={
          freeTotalCount || 10
        }
        progress={
          completedCount >=
          freeTotalCount &&
          freeTotalCount > 0
            ? 100
            : progress
        }
        onBack={() =>
          router.push(
            "/panel/calisma"
          )
        }
        title="AI Koç"
      />

      {plan?.ai_rationale &&
      !isPlanFinished ? (
        <details className="group rounded-2xl bg-[var(--ts-brand-soft)] px-4 py-3 text-[13px] text-[var(--ts-text-secondary)]">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-extrabold text-[var(--ts-brand-strong)]">
            <Lightbulb className="h-4 w-4 shrink-0 text-[var(--ts-brand)]" />

            AI Koç önerisi

            <span className="ml-auto text-xs font-semibold text-[var(--ts-muted)] group-open:hidden">
              Göster
            </span>
          </summary>

          <div className="mt-3 border-t border-[var(--ts-brand)]/10 pt-3 leading-5">
            <p>
              {plan.ai_rationale}
            </p>
          </div>
        </details>
      ) : null}

      {!isPlanFinished &&
        !currentQuestion && (
          <div className="rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-6 text-center shadow-sm sm:p-8">
            <FileQuestion className="mx-auto mb-3 h-8 w-8 text-[var(--ts-brand)]" />

            <h2 className="text-base font-extrabold text-[var(--ts-text)]">
              {freeTotalCount ===
                0 ||
              plan?.no_questions_available
                ? "Bugün için uygun soru bulunamadı"
                : "Soru içeriği şu anda görüntülenemiyor"}
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--ts-text-secondary)]">
              {freeTotalCount ===
                0 ||
              plan?.no_questions_available
                ? "Bugünkü çalışma için uygun soru bulunamadı. Daha sonra tekrar deneyebilirsin."
                : "Planın hazır ancak aktif sorunun içeriği yüklenemedi. Sayfayı yenileyerek tekrar deneyebilirsin."}
            </p>

            <button
              type="button"
              onClick={() =>
                void loadPlan()
              }
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#063A70] px-5 text-sm font-bold text-white transition hover:bg-[#07345F]"
            >
              Yeniden Dene
            </button>
          </div>
        )}

      {isPlanFinished && (
        <section className="rounded-[18px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-6 text-center shadow-sm">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E7F7F6] text-[#159A9C] dark:bg-[#159A9C]/15 dark:text-[#52C2C0]">
            <CheckCircle2
              size={22}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </div>

          <h2 className="mt-3 text-[16px] font-extrabold tracking-[-0.02em] text-[var(--ts-text)]">
            Bugünkü Çalışmanı Tamamladın
          </h2>

          <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-5 text-[var(--ts-text-secondary)]">
            10 soruluk günlük
            çalışmanı tamamladın ve
            bugünün hedefini bitirdin.
          </p>

          <button
            type="button"
            onClick={() =>
              router.push(
                "/panel/calisma"
              )
            }
            className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#063A70] px-5 text-sm font-bold text-white transition hover:bg-[#07345F]"
          >
            Çalışma Merkezine Dön

            <ArrowRight
              size={16}
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        </section>
      )}

      {!isPlanFinished &&
        currentQuestion && (
          <div className="pb-24 pt-2 sm:pb-8 sm:pt-3">
            <QuestionMetaBar
              examLabel={
                (
                  plan?.exam_type ??
                  profile?.exam_type
                ) === "DKAB"
                  ? "DKAB ÖABT"
                  : plan?.exam_type ??
                    profile?.exam_type
              }
              branchLabel={examBranchDisplayName(
                plan?.exam_type ??
                  profile?.exam_type,
                currentQuestion.subject
              )}
            />

            <QuestionTextContent
              text={
                currentQuestion.text
              }
            />

            <div className="mt-7">
              <QuestionOptions
                options={
                  currentQuestion.options
                }
                selectedKey={
                  selectedOption
                }
                correctKey={
                  feedback?.correct_answer ??
                  null
                }
                locked={Boolean(
                  feedback
                )}
                onSelect={
                  setSelectedOption
                }
              />
            </div>

            {feedback && (
              <div className="mt-4 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-3 text-sm text-[var(--ts-text)]">
                <p className="font-semibold">
                  {feedback.is_correct
                    ? "Doğru"
                    : `Doğru cevap: ${feedback.correct_answer}`}
                </p>

                {feedback.explanation && (
                  <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                    {
                      feedback.explanation
                    }
                  </p>
                )}

                {!feedback.is_correct && (
                  <p className="mt-1 text-xs text-[var(--ts-text-secondary)]">
                    Bu soru tekrar
                    sistemine alındı.
                  </p>
                )}
              </div>
            )}

            {!feedback ? (
              <QuestionSolverFooter
                primary={{
                  label: submitting
                    ? "Kontrol Ediliyor..."
                    : "Cevapla",

                  onClick:
                    handleSubmitAnswer,

                  disabled:
                    !selectedOption ||
                    submitting,
                }}
              />
            ) : (
              <QuestionSolverFooter
                primary={{
                  label:
                    completedCount >=
                    freeTotalCount
                      ? "Tamamla"
                      : "Sonraki Soru",

                  onClick:
                    handleNext,

                  icon:
                    ArrowRight,
                }}
              />
            )}
          </div>
        )}
    </div>
  );
}