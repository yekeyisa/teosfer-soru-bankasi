"use client";

import React, {
  useEffect,
  useState,
} from "react";
import Link from "next/link";

import { ArrowRight } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

type ExamType =
  | "DKAB"
  | "DHBT"
  | "MBSTS";

type ActiveStudy = {
  id: string;

  exam_type:
    | string
    | null;

  session_type:
    | string
    | null;

  exam_test_id:
    | string
    | null;

  test_title:
    | string
    | null;

  test_no:
    | number
    | null;

  answered_count:
    | number
    | null;

  total_questions:
    | number
    | null;
};

interface SessionProgressRpcResult {
  total_questions: number;
  total_answered: number;
  last_answered_at: string | null;
}

function parseExamType(
  value: string | null | undefined
): ExamType | null {
  const normalized = String(
    value ?? ""
  )
    .trim()
    .toUpperCase();

  if (
    normalized === "DKAB" ||
    normalized === "DHBT" ||
    normalized === "MBSTS"
  ) {
    return normalized;
  }

  return null;
}

function normalizeExamType(
  value: string | null | undefined
): ExamType {
  return (
    parseExamType(value) ??
    "DHBT"
  );
}

function examDisplayName(
  value: string | null | undefined
) {
  const examType =
    normalizeExamType(value);

  return examType === "DKAB"
    ? "DKAB ÖABT"
    : examType;
}

function sessionLabel(
  sessionType:
    | string
    | null
) {
  switch (
    String(
      sessionType ?? ""
    )
      .trim()
      .toLowerCase()
  ) {
    case "exam":
      return "Genel Deneme";

    case "branch_exam":
      return "Branş Denemesi";

    case "branch_test":
      return "Branş Testi";

    default:
      return "Çalışma";
  }
}

function fallbackStudyTitle(
  sessionType:
    | string
    | null,
  testNo:
    | number
    | null
) {
  const label =
    sessionLabel(sessionType);

  if (
    typeof testNo === "number" &&
    Number.isFinite(testNo) &&
    testNo > 0
  ) {
    return `${label} ${testNo}`;
  }

  return "Kaldığın yerden devam et";
}

function PlanBookIcon({
  size = 20,
}: {
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 6.2C10.45 4.65 8.35 3.8 5.8 3.8H3.75V17.65H5.8C8.35 17.65 10.45 18.5 12 20.05V6.2Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M12 6.2C13.55 4.65 15.65 3.8 18.2 3.8H20.25V17.65H18.2C15.65 17.65 13.55 18.5 12 20.05V6.2Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M12 6.2V20.05"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function ContinueStudyCard() {
  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [
    study,
    setStudy,
  ] =
    useState<ActiveStudy | null>(
      null
    );

  const [loading, setLoading] =
    useState(true);
  const [failed, setFailed] =
    useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadStudy() {
      if (!user?.id) {
        if (!cancelled) {
          setStudy(null);
          setLoading(false);
        }

        return;
      }

      /*
       * Veri sorgusu için DHBT fallback kullanılmaz.
       * Profil sınav bağlamı henüz yüklenmemişse veya
       * geçersizse yanlış sınava ait session sorgulanmaz.
       */
      const activeExamType =
        parseExamType(
          profile?.exam_type
        );

      if (!activeExamType) {
        if (!cancelled) {
          setStudy(null);
          setLoading(false);
        }

        return;
      }

      try {
        setLoading(true);
        setFailed(false);

        /*
         * Mevcut oturum seçme davranışı korunuyor:
         * - aktif kullanıcının oturumu
         * - seçili sınav bağlamı
         * - yalnız in_progress
         * - yalnız formal sınav / branş çalışma tipleri
         * - en son oluşturulan
         */
        const {
          data: session,
          error: sessionError,
        } = await supabase
          .from("test_sessions")
          .select(
            `
              id,
              exam_type,
              session_type,
              exam_test_id
            `
          )
          .eq(
            "user_id",
            user.id
          )
          .eq(
            "exam_type",
            activeExamType
          )
          .eq(
            "status",
            "in_progress"
          )
          .in(
            "session_type",
            [
              "exam",
              "branch_exam",
              "branch_test",
            ]
          )
          .order(
            "created_at",
            {
              ascending: false,
            }
          )
          .limit(1)
          .maybeSingle();

        if (sessionError) {
          throw sessionError;
        }

        if (!session) {
          if (!cancelled) {
            setStudy(null);
          }

          return;
        }

        let testTitle:
          | string
          | null = null;

        let testNo:
          | number
          | null = null;

        /*
         * Başlık, mümkün olduğunda gerçek yayınlanmış
         * exam_test metadata'sından gelir.
         *
         * Metadata okunamazsa aktif session yine kaybolmaz;
         * UI session_type üzerinden güvenli fallback üretir.
         */
        if (session.exam_test_id) {
          const {
            data: examTest,
            error: examTestError,
          } = await supabase
            .from("exam_tests")
            .select(
              `
                title,
                test_no
              `
            )
            .eq(
              "id",
              session.exam_test_id
            )
            .maybeSingle();

          if (examTestError) {
            console.warn(
              "Devam eden çalışma test metadata'sı yüklenemedi:",
              examTestError
            );
          } else if (examTest) {
            testTitle =
              examTest.title?.trim() ||
              null;

            testNo =
              typeof examTest.test_no ===
                "number"
                ? examTest.test_no
                : examTest.test_no
                  ? Number(
                      examTest.test_no
                    )
                  : null;
          }
        }

        /*
         * Progress artık iki tabloya doğrudan count sorgusu
         * göndermek yerine server-authoritative RPC'den gelir.
         *
         * get_session_progress:
         * - session sahipliğini auth.uid() ile doğrular,
         * - gerçek session soru setini sayar,
         * - yalnız bu session'a ait geçerli attempt'leri sayar,
         * - başka kullanıcının session UUID'si ile veri okunmasını engeller.
         */
        const {
          data: progressData,
          error: progressError,
        } = await supabase
          .rpc(
            "get_session_progress",
            {
              p_session_id:
                session.id,
            }
          )
          .single();

        if (progressError) {
          console.warn(
            "Devam eden çalışma ilerlemesi yüklenemedi:",
            progressError
          );
        }

        /*
         * supabaseClient generated Database tipiyle oluşturulmadığı için
         * rpc() dönüşü TypeScript tarafında {} olarak inferred edilebilir.
         *
         * Runtime sözleşmesi migration'daki:
         * total_questions,
         * total_answered,
         * last_answered_at
         * alanlarıdır.
         */
        const progressResult:
          | SessionProgressRpcResult
          | null =
          progressError
            ? null
            : (
                progressData as
                  | SessionProgressRpcResult
                  | null
              );

        const totalQuestions =
          typeof progressResult?.total_questions ===
            "number"
            ? progressResult.total_questions
            : progressError
              ? null
              : 0;

        const answeredCount =
          typeof progressResult?.total_answered ===
            "number"
            ? progressResult.total_answered
            : progressError
              ? null
              : 0;

        if (!cancelled) {
          setStudy({
            id: session.id,

            exam_type:
              session.exam_type ??
              null,

            session_type:
              session.session_type ??
              null,

            exam_test_id:
              session.exam_test_id ??
              null,

            test_title:
              testTitle,

            test_no:
              testNo,

            total_questions:
              totalQuestions,

            answered_count:
              answeredCount,
          });
        }
      } catch (error) {
        console.error(
          "Devam eden çalışma yüklenemedi:",
          error
        );

        if (!cancelled) {
          setStudy(null);
          setFailed(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!authLoading) {
      void loadStudy();
    }

    return () => {
      cancelled = true;
    };
  }, [
    user,
    profile?.exam_type,
    authLoading,
  ]);

  if (
    loading ||
    authLoading
  ) {
    return (
      <section
        aria-busy="true"
        aria-label="Devam eden çalışma yükleniyor"
        className="relative min-h-[176px] overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_60%,#117C91_100%)] p-4 text-white shadow-[0_18px_40px_-32px_rgba(9,58,102,0.72)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-14 h-36 w-36 rounded-full bg-white/[0.08] blur-2xl"
        />

        <div
          aria-hidden="true"
          className="relative min-h-[144px]"
        >
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 shrink-0 rounded-full bg-white/[0.13] ring-1 ring-inset ring-white/[0.13]" />

            <div className="min-w-0 flex-1 pt-[2px]">
              <div className="h-2.5 w-28 rounded-full bg-white/[0.16]" />
              <div className="mt-2 h-4 w-44 max-w-[75%] rounded-full bg-white/[0.20]" />
            </div>
          </div>

          <div className="mt-5 h-[5px] overflow-hidden rounded-full bg-white/[0.14]">
            <div className="h-full w-[42%] rounded-full bg-white/[0.16]" />
          </div>

          <div className="mt-2 flex items-center justify-between gap-4">
            <div className="h-2.5 w-20 rounded-full bg-white/[0.14]" />
            <div className="h-2.5 w-16 rounded-full bg-white/[0.14]" />
          </div>

          <div className="mt-4 h-11 w-full rounded-xl bg-white/[0.12] ring-1 ring-inset ring-white/[0.08]" />
        </div>
      </section>
    );
  }

  if (failed) {
    return (
      <section className="border-y border-[var(--ts-border)] py-5">
        <h3 className="text-base font-extrabold text-[var(--ts-text)]">
          Devam eden çalışma yüklenemedi
        </h3>
        <p className="mt-2 text-sm leading-6 text-[var(--ts-text-secondary)]">
          Oturum bilginiz şu anda alınamadı. Yeni bir çalışma başlatmadan önce
          bağlantınızı kontrol edip sayfayı yenileyin.
        </p>
        <Link
          href="/panel/konu-ogren"
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--ts-border-strong)] px-4 text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
        >
          Konu Öğren&apos;e git
        </Link>
      </section>
    );
  }

  /*
   * EMPTY STATE
   *
   * Aktif formal session yoksa sahte deneme veya
   * sahte progress oluşturulmaz.
   *
   * Mevcut ürün davranışı korunur:
   * /panel/calisma/bugun
   */
  if (!study) {
    const selectedExamType =
      parseExamType(
        profile?.exam_type
      );

    const selectedExam =
      selectedExamType
        ? examDisplayName(
            selectedExamType
          )
        : "Sınav";

    return (
      <section className="relative overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] p-4 text-white shadow-[0_18px_40px_-32px_rgba(9,58,102,0.78)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-14 h-36 w-36 rounded-full bg-white/[0.08] blur-2xl"
        />

        <div className="relative">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.13] text-white ring-1 ring-inset ring-white/[0.13]">
              <PlanBookIcon
                size={20}
              />
            </div>

            <div className="min-w-0 flex-1 pt-[1px]">
              <p className="text-[11px] font-semibold leading-none text-[#C6E1EF]">
                {selectedExam}
                <span
                  aria-hidden="true"
                  className="mx-1.5 text-white/45"
                >
                  •
                </span>
                Günlük Akış
              </p>

              <h3 className="mt-1.5 text-[17px] font-bold leading-tight tracking-[-0.025em] text-white">
                Bugünün çalışmasına başla
              </h3>
            </div>
          </div>

          <p className="mt-3 text-[12px] leading-[1.45] text-white/[0.76]">
            Sana ayrılan günlük çalışma akışını aç ve bugünün ritmini oluştur.
          </p>

          <Link
            href="/panel/calisma/bugun"
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(180deg,#2EA9E4,#168BC7)] px-4 text-[14px] font-bold text-white shadow-[0_9px_22px_-17px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-white/[0.12] transition-[filter,transform] hover:brightness-105 active:scale-[0.995] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            Çalışmaya Başla
            <ArrowRight
              size={17}
              strokeWidth={2.2}
              aria-hidden="true"
            />
          </Link>
        </div>
      </section>
    );
  }

  const examLabel =
    examDisplayName(
      study.exam_type
    );

  const typeLabel =
    sessionLabel(
      study.session_type
    );

  const title =
    study.test_title ||
    fallbackStudyTitle(
      study.session_type,
      study.test_no
    );

  const totalQuestions =
    typeof study.total_questions ===
      "number" &&
    study.total_questions > 0
      ? study.total_questions
      : null;

  const answeredQuestions =
    totalQuestions !== null &&
    typeof study.answered_count ===
      "number"
      ? Math.min(
          Math.max(
            study.answered_count,
            0
          ),
          totalQuestions
        )
      : null;

  const progress =
    totalQuestions !== null &&
    answeredQuestions !== null
      ? Math.round(
          (answeredQuestions /
            totalQuestions) *
            100
        )
      : null;

  const resumeHref =
    `/panel/denemeler/${study.id}?from=today`;

  const actionLabel =
    answeredQuestions === 0
      ? "Başla"
      : totalQuestions !== null &&
          answeredQuestions !== null &&
          answeredQuestions >=
            totalQuestions
        ? "Tamamla"
        : "Devam Et";

  return (
    <section className="relative overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] p-4 text-white shadow-[0_18px_40px_-32px_rgba(9,58,102,0.78)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full bg-white/[0.09] blur-2xl"
      />

      <div className="relative">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.13] text-white ring-1 ring-inset ring-white/[0.13]">
            <PlanBookIcon
              size={20}
            />
          </div>

          <div className="min-w-0 flex-1 pt-[1px]">
            <p className="truncate text-[11px] font-semibold leading-none text-[#C6E1EF]">
              {examLabel}
              <span
                aria-hidden="true"
                className="mx-1.5 text-white/45"
              >
                •
              </span>
              {typeLabel}
            </p>

            <h3 className="mt-1.5 line-clamp-1 text-[17px] font-bold leading-tight tracking-[-0.025em] text-white">
              {title}
            </h3>
          </div>
        </div>

        {progress !== null &&
        totalQuestions !== null &&
        answeredQuestions !== null ? (
          <div className="mt-4">
            <div
              role="progressbar"
              aria-label="Oturum tamamlanma oranı"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-[5px] overflow-hidden rounded-full bg-white/[0.18]"
            >
              <div
                className="h-full rounded-full bg-[#BFEAF5] transition-[width] duration-300"
                style={{
                  width: `${progress}%`,
                }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between gap-4 text-[11px] font-medium text-white/[0.82]">
              <span>
                %{progress} tamamlandı
              </span>

              <span className="tabular-nums">
                {answeredQuestions}
                {" / "}
                {totalQuestions} soru
              </span>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-[12px] leading-[1.45] text-white/[0.76]">
            Devam eden oturumun hazır.
          </p>
        )}

        <Link
          href={resumeHref}
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(180deg,#2EA9E4,#168BC7)] px-4 text-[14px] font-bold text-white shadow-[0_9px_22px_-17px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-white/[0.12] transition-[filter,transform] hover:brightness-105 active:scale-[0.995] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          {actionLabel}
          <ArrowRight
            size={17}
            strokeWidth={2.2}
            aria-hidden="true"
          />
        </Link>
      </div>
    </section>
  );
}
