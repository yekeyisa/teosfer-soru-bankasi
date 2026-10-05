"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useRouter } from "next/navigation";

import {
  ArrowRight,
  CheckCircle2,
  Crown,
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

interface PremiumDailyPlanResult {
  plan_id: string;
  exam_type?: string;
  question_ids: string[];
  completed_ids: string[];
  ai_rationale?: string;
  premium_question_count?: number;
  premium_completed_count?: number;
  premium_remaining_count?: number;
  questions?: unknown[];
}

interface AnswerFeedback {
  is_correct: boolean;
  correct_answer: string;
  explanation: string;
  duplicate?: boolean;
}

type PremiumAccessState =
  | "idle"
  | "checking"
  | "available"
  | "unavailable"
  | "error";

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

function toQuestionMap(
  rawQuestions: unknown[]
): Record<string, PlanQuestion> {
  const map: Record<
    string,
    PlanQuestion
  > = {};

  rawQuestions.forEach(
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

  return map;
}

function readErrorCode(
  error: unknown
): string | null {
  if (
    !error ||
    typeof error !== "object"
  ) {
    return null;
  }

  const value =
    (
      error as {
        code?: unknown;
      }
    ).code;

  return typeof value === "string"
    ? value
    : null;
}

function readErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (
    error instanceof Error &&
    error.message
  ) {
    return error.message;
  }

  if (
    error &&
    typeof error === "object"
  ) {
    const message =
      (
        error as {
          message?: unknown;
        }
      ).message;

    if (
      typeof message === "string" &&
      message.trim()
    ) {
      return message;
    }
  }

  return fallback;
}

function createClientAnswerId() {
  if (
    typeof crypto !==
      "undefined" &&
    typeof crypto.randomUUID ===
      "function"
  ) {
    return crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
    /[xy]/g,
    (char) => {
      const random =
        Math.floor(
          Math.random() * 16
        );

      const value =
        char === "x"
          ? random
          : (random & 0x3) | 0x8;

      return value.toString(16);
    }
  );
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

  const [
    actionError,
    setActionError,
  ] = useState<string | null>(
    null
  );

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

  const [
    premiumAccessResult,
    setPremiumAccessState,
  ] =
    useState<PremiumAccessState>(
      "idle"
    );

  const [
    premiumPlan,
    setPremiumPlan,
  ] =
    useState<PremiumDailyPlanResult | null>(
      null
    );

  const [
    premiumQuestions,
    setPremiumQuestions,
  ] = useState<
    Record<string, PlanQuestion>
  >({});

  const [
    premiumCompleted,
    setPremiumCompleted,
  ] = useState<Set<string>>(
    new Set()
  );

  const [
    premiumCurrentIndex,
    setPremiumCurrentIndex,
  ] = useState(0);

  const [
    premiumStarted,
    setPremiumStarted,
  ] = useState(false);

  const loadPlan =
    useCallback(async () => {
      if (!user) {
        return;
      }

      try {
        const {
          data: rpcData,
          error: rpcError,
        } = await supabase.rpc(
          "get_or_create_global_daily_plan"
        );

        setErrorMsg(null);
        setActionError(null);

        setPremiumAccessState(
          "idle"
        );

        setPremiumPlan(null);
        setPremiumQuestions({});
        setPremiumCompleted(
          new Set()
        );
        setPremiumCurrentIndex(0);
        setPremiumStarted(false);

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

          const map =
            toQuestionMap(
              (
                questionData as unknown[]
              ) ?? []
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
        } else {
          setQuestions({});
          setCurrentIndex(0);
        }
      } catch (
        error: unknown
      ) {
        console.error(
          "Günlük plan yüklenemedi:",
          error
        );

        setErrorMsg(
          readErrorMessage(
            error,
            "Günlük plan yüklenirken bir hata oluştu."
          )
        );
      } finally {
        setLoading(false);
      }
    }, [user]);

  const loadPremiumContinuation =
    useCallback(
      async (
        resumeExisting:
          boolean = false
      ): Promise<boolean> => {
        if (!user) {
          return false;
        }

        try {
          const {
            data,
            error,
          } = await supabase.rpc(
            "get_premium_daily_plan_questions"
          );

          setActionError(null);
          if (error) {
            if (
              readErrorCode(error) ===
              "42501"
            ) {
              setPremiumAccessState(
                "unavailable"
              );

              setPremiumPlan(null);
              setPremiumQuestions({});
              setPremiumCompleted(
                new Set()
              );

              return false;
            }

            throw error;
          }

          const result =
            data as PremiumDailyPlanResult;

          const questionIds =
            result.question_ids ?? [];

          const completedIds =
            result.completed_ids ?? [];

          const map =
            toQuestionMap(
              result.questions ?? []
            );

          if (
            questionIds.length !== 10
          ) {
            throw new Error(
              "Premium günlük plan devamı tam olarak 10 soru içermiyor."
            );
          }

          if (
            questionIds.some(
              (id) => !map[id]
            )
          ) {
            throw new Error(
              "Premium günlük plan soru içeriği eksik."
            );
          }

          setPremiumPlan(result);
          setPremiumQuestions(map);

          setPremiumCompleted(
            new Set(completedIds)
          );

          const firstPending =
            questionIds.findIndex(
              (id) =>
                !completedIds.includes(
                  id
                )
            );

          setPremiumCurrentIndex(
            firstPending === -1
              ? Math.max(
                  questionIds.length -
                    1,
                  0
                )
              : firstPending
          );

          setPremiumAccessState(
            "available"
          );

          if (
            resumeExisting &&
            completedIds.length > 0
          ) {
            setPremiumStarted(true);
          }

          return true;
        } catch (
          error: unknown
        ) {
          console.error(
            "Premium günlük plan yüklenemedi:",
            error
          );

          setPremiumAccessState(
            "error"
          );

          setActionError(
            readErrorMessage(
              error,
              "Premium plan devamı şu anda kontrol edilemiyor."
            )
          );

          return false;
        }
      },
      [user]
    );

  useEffect(() => {
    if (
      !authLoading &&
      !user
    ) {
      router.push("/sign-in");
      return;
    }

    if (user) {
      void (async () => { await loadPlan(); })();
    }
  }, [
    user,
    authLoading,
    loadPlan,
    router,
  ]);

  const freeTotalCount =
    plan?.question_ids.length ?? 0;

  const completedCount =
    sessionCompleted.size;

  const freeProgress =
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
  const isFreePlanFinished =
    freeTotalCount > 0 &&
    completedCount >=
      freeTotalCount &&
    feedback === null;

  const premiumQuestionIds =
    premiumPlan?.question_ids ?? [];

  const premiumTotalCount =
    premiumQuestionIds.length;

  const premiumCompletedCount =
    premiumCompleted.size;

  const isPremiumPlanFinished =
    premiumStarted &&
    premiumTotalCount > 0 &&
    premiumCompletedCount >=
      premiumTotalCount &&
    feedback === null;

  const premiumAccessState: PremiumAccessState =
    isFreePlanFinished && !premiumStarted && premiumAccessResult === "idle"
      ? "checking"
      : premiumAccessResult;

  useEffect(() => {
    if (
      !isFreePlanFinished ||
      premiumStarted ||
      premiumAccessResult !==
        "idle"
    ) {
      return;
    }

    void (async () => { await loadPremiumContinuation(true); })();
  }, [
    isFreePlanFinished,
    loadPremiumContinuation,
    premiumAccessResult,
    premiumStarted,
  ]);

  const activeQuestionIds =
    premiumStarted
      ? premiumQuestionIds
      : plan?.question_ids ?? [];

  const activeCompleted =
    premiumStarted
      ? premiumCompleted
      : sessionCompleted;

  const activeCurrentIndex =
    premiumStarted
      ? premiumCurrentIndex
      : currentIndex;

  const activeQuestionMap =
    premiumStarted
      ? premiumQuestions
      : questions;

  const currentQuestionId =
    activeQuestionIds[
      activeCurrentIndex
    ];

  const currentQuestion =
    currentQuestionId
      ? activeQuestionMap[
          currentQuestionId
        ]
      : null;

  const headerTotal =
    premiumStarted
      ? freeTotalCount +
        premiumTotalCount
      : freeTotalCount || 10;

  const headerCurrent =
    premiumStarted
      ? premiumCompletedCount >=
        premiumTotalCount &&
        premiumTotalCount > 0
        ? Math.max(
            headerTotal,
            1
          )
        : Math.min(
            freeTotalCount +
              premiumCurrentIndex +
              1,
            Math.max(
              headerTotal,
              1
            )
          )
      : completedCount >=
          freeTotalCount &&
        freeTotalCount > 0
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

  const headerProgress =
    premiumStarted
      ? headerTotal > 0
        ? Math.round(
            ((completedCount +
              premiumCompletedCount) /
              headerTotal) *
              100
          )
        : 0
      : completedCount >=
          freeTotalCount &&
        freeTotalCount > 0
      ? 100
      : freeProgress;

  const showQuestionMode =
    premiumStarted
      ? !isPremiumPlanFinished
      : !isFreePlanFinished;

  const examType =
    premiumStarted
      ? premiumPlan?.exam_type ??
        plan?.exam_type ??
        profile?.exam_type
      : plan?.exam_type ??
        profile?.exam_type;

  const activeRationale =
    premiumPlan?.ai_rationale ??
    plan?.ai_rationale;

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
        setActionError(null);

        const clientAnswerId =
          createClientAnswerId();

        if (premiumStarted) {
          const {
            data,
            error,
          } = await supabase.rpc(
            "submit_premium_daily_plan_answer",
            {
              p_question_id:
                currentQuestionId,

              p_selected_option:
                selectedOption,

              p_client_answer_id:
                clientAnswerId,
            }
          );

          if (error) {
            if (
              readErrorCode(error) ===
              "42501"
            ) {
              setPremiumAccessState(
                "unavailable"
              );

              setPremiumStarted(false);

              setFeedback(null);
              setSelectedOption(null);

              setActionError(
                "Premium erişimin artık aktif değil. Ücretsiz günlük çalışman tamamlanmış durumda."
              );

              return;
            }

            throw error;
          }

          setFeedback(
            data as AnswerFeedback
          );

          setPremiumCompleted(
            (previous) => {
              const next =
                new Set(previous);

              next.add(
                currentQuestionId
              );

              return next;
            }
          );

          return;
        }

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

        setActionError(
          readErrorMessage(
            error,
            "Cevap kaydedilirken bir hata oluştu."
          )
        );
      } finally {
        setSubmitting(false);
      }
    };

  const handleNext = () => {
    setSelectedOption(null);
    setFeedback(null);
    setActionError(null);

    const ids =
      activeQuestionIds;

    if (!ids.length) {
      return;
    }

    const nextPending =
      ids.findIndex(
        (id, index) =>
          index >
            activeCurrentIndex &&
          !activeCompleted.has(id)
      );

    if (nextPending !== -1) {
      if (premiumStarted) {
        setPremiumCurrentIndex(
          nextPending
        );
      } else {
        setCurrentIndex(
          nextPending
        );
      }

      return;
    }

    const firstRemaining =
      ids.findIndex(
        (id) =>
          !activeCompleted.has(id)
      );

    if (
      firstRemaining !== -1
    ) {
      if (premiumStarted) {
        setPremiumCurrentIndex(
          firstRemaining
        );
      } else {
        setCurrentIndex(
          firstRemaining
        );
      }
    }
  };

  const handleStartPremium =
    async () => {
      setActionError(null);

      if (
        premiumAccessState ===
          "available" &&
        premiumPlan
      ) {
        setPremiumStarted(true);
        return;
      }

      if (
        premiumAccessState ===
        "checking"
      ) {
        return;
      }

      setPremiumAccessState("checking");
      const available =
        await loadPremiumContinuation(
          false
        );

      if (available) {
        setPremiumStarted(true);
      }
    };

  const premiumCompletionCopy =
    useMemo(() => {
      if (
        premiumAccessState ===
        "available"
      ) {
        return {
          title:
            "Kişisel planında 10 soru daha hazır",
          text:
            "Premium üyeliğinle aynı günlük planın kişiselleştirilmiş 10 soruluk devamına geçebilirsin.",
          action:
            "Kişisel plana devam et",
        };
      }

      if (
        premiumAccessState ===
        "checking"
      ) {
        return {
          title:
            "Bugünkü ücretsiz çalışmanı tamamladın",
          text:
            "10 soruluk günlük hedefin tamamlandı. Kişisel planının devamı kontrol ediliyor.",
          action:
            "Kontrol ediliyor",
        };
      }

      if (
        premiumAccessState ===
        "error"
      ) {
        return {
          title:
            "Bugünkü ücretsiz çalışmanı tamamladın",
          text:
            "10 soruluk günlük hedefin tamamlandı. Premium plan devamı şu anda kontrol edilemedi.",
          action:
            "Tekrar dene",
        };
      }

      return {
        title:
          "Bugünkü ücretsiz çalışmanı tamamladın",
        text:
          "10 soruluk günlük hedefin tamamlandı. Premium ile aynı kişisel planın 10 soruluk devamına erişebilirsin.",
        action:
          "Premium'u incele",
      };
    }, [premiumAccessState]);

  if (
    loading ||
    authLoading
  ) {
    return null;
  }

  if (!user) {
    return null;
  }

  if (errorMsg) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-4 sm:px-6">
        <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 text-sm text-[var(--ts-text-secondary)]">
          {errorMsg}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-4 bg-[var(--ts-bg)] px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 sm:pb-8">
      <QuestionSolverHeader
        current={headerCurrent}
        total={headerTotal}
        progress={headerProgress}
        onBack={() =>
          router.push(
            "/panel/calisma"
          )
        }
        title="AI Koç"
      />

      {activeRationale &&
      showQuestionMode &&
      currentQuestion ? (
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
              {activeRationale}
            </p>
          </div>
        </details>
      ) : null}

      {showQuestionMode &&
        !currentQuestion && (
          <div className="rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-6 text-center shadow-sm sm:p-8">
            <FileQuestion className="mx-auto mb-3 h-8 w-8 text-[var(--ts-brand)]" />

            <h2 className="text-base font-extrabold text-[var(--ts-text)]">
              {!premiumStarted &&
              (freeTotalCount ===
                0 ||
                plan?.no_questions_available)
                ? "Bugün için uygun soru bulunamadı"
                : "Soru içeriği şu anda görüntülenemiyor"}
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--ts-text-secondary)]">
              {!premiumStarted &&
              (freeTotalCount ===
                0 ||
                plan?.no_questions_available)
                ? "Bugünkü çalışma için uygun soru bulunamadı. Daha sonra tekrar deneyebilirsin."
                : "Planın hazır ancak aktif sorunun içeriği yüklenemedi. Sayfayı yenileyerek tekrar deneyebilirsin."}
            </p>

            <button
              type="button"
              onClick={() => {
                if (premiumStarted) {
                  setPremiumAccessState("checking");
                  setActionError(null);
                  void loadPremiumContinuation(
                    true
                  );
                  return;
                }

                setLoading(true);
                void loadPlan();
              }}
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#063A70] px-5 text-sm font-bold text-white transition hover:bg-[#07345F]"
            >
              Yeniden dene
            </button>
          </div>
        )}

      {isFreePlanFinished &&
      !premiumStarted ? (
        <section className="rounded-[18px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-6 text-center shadow-sm">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E7F7F6] text-[#159A9C] dark:bg-[#159A9C]/15 dark:text-[#52C2C0]">
            <CheckCircle2
              size={22}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </div>

          <h2 className="mt-3 text-[16px] font-extrabold tracking-[-0.02em] text-[var(--ts-text)]">
            {premiumCompletionCopy.title}
          </h2>

          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-5 text-[var(--ts-text-secondary)]">
            {premiumCompletionCopy.text}
          </p>

          {premiumAccessState ===
          "available" ? (
            <div className="mt-5 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-4 text-left">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
                  <Crown
                    size={18}
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                </div>

                <div>
                  <p className="text-sm font-extrabold text-[var(--ts-text)]">
                    Premium devam
                  </p>

                  <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                    Ücretsiz 10 sorunun
                    ilerlemesi ve streak&apos;i
                    değişmeden, aynı kişisel
                    planın ikinci 10 sorusuna
                    geçersin.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {actionError ? (
            <p className="mx-auto mt-4 max-w-md text-xs leading-5 text-[var(--ts-text-secondary)]">
              {actionError}
            </p>
          ) : null}

          <div className="mt-5 flex flex-col items-stretch gap-2.5 sm:items-center">
            {premiumAccessState ===
            "available" ? (
              <button
                type="button"
                onClick={() =>
                  void handleStartPremium()
                }
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#063A70] px-5 text-sm font-bold text-white transition hover:bg-[#07345F]"
              >
                {
                  premiumCompletionCopy.action
                }

                <ArrowRight
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </button>
            ) : premiumAccessState ===
              "checking" ? (
              <button
                type="button"
                disabled
                className="inline-flex min-h-11 cursor-default items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-5 text-sm font-bold text-[var(--ts-text-secondary)]"
              >
                {
                  premiumCompletionCopy.action
                }
              </button>
            ) : premiumAccessState ===
              "error" ? (
              <button
                type="button"
                onClick={() =>
                  void handleStartPremium()
                }
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--ts-border-strong)] bg-[var(--ts-surface-soft)] px-5 text-sm font-bold text-[var(--ts-text)] transition hover:bg-[var(--ts-surface-muted)]"
              >
                {
                  premiumCompletionCopy.action
                }
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  router.push(
                    "/panel/premium"
                  )
                }
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#063A70] px-5 text-sm font-bold text-white transition hover:bg-[#07345F]"
              >
                {
                  premiumCompletionCopy.action
                }

                <ArrowRight
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                router.push(
                  "/panel/calisma"
                )
              }
              className="inline-flex min-h-10 items-center justify-center px-3 text-sm font-semibold text-[var(--ts-text-secondary)] transition hover:text-[var(--ts-text)]"
            >
              Çalışma merkezine dön
            </button>
          </div>
        </section>
      ) : null}

      {isPremiumPlanFinished ? (
        <section className="rounded-[18px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-6 text-center shadow-sm">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E7F7F6] text-[#159A9C] dark:bg-[#159A9C]/15 dark:text-[#52C2C0]">
            <CheckCircle2
              size={22}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </div>

          <h2 className="mt-3 text-[16px] font-extrabold tracking-[-0.02em] text-[var(--ts-text)]">
            Bugünkü kişisel planını
            tamamladın
          </h2>

          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-5 text-[var(--ts-text-secondary)]">
            10 ücretsiz ve 10 Premium
            olmak üzere 20 soruluk
            kişisel çalışmanı tamamladın.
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
            Çalışma merkezine dön

            <ArrowRight
              size={16}
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        </section>
      ) : null}

      {showQuestionMode &&
        currentQuestion && (
          <div className="exam-protected-content select-none pb-24 pt-2 sm:pb-8 sm:pt-3">
            <QuestionMetaBar
              examLabel={
                examType === "DKAB"
                  ? "DKAB ÖABT"
                  : examType
              }
              branchLabel={examBranchDisplayName(
                examType,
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

            {actionError ? (
              <p className="mt-3 text-xs leading-5 text-[var(--ts-text-secondary)]">
                {actionError}
              </p>
            ) : null}

            {!feedback ? (
              <QuestionSolverFooter
                primary={{
                  label: submitting
                    ? "Kontrol ediliyor..."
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
                    premiumStarted
                      ? premiumCompletedCount >=
                        premiumTotalCount
                        ? "Tamamla"
                        : "Sonraki soru"
                      : completedCount >=
                        freeTotalCount
                      ? "Tamamla"
                      : "Sonraki soru",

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
