"use client";

import {
  pendingAnswersKey,
  readPendingAnswers,
  queuePendingAnswer,
  acknowledgePendingAnswer,
} from "@/lib/pending-test-answers";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { examBranchDisplayName, examBranches } from "@/lib/exams";
import {
  type ApiResponse,
  type Question,
  type ReviewFilter,
  type Solution,
  type TestSession,
  type TimeAction,
  type TimeActionResult,
  type TimeApiResponse,
  getInitialElapsedSeconds,
  matchesReviewFilter,
  normalizeExamType,
  normalizeTestType,
  normalizeTimeSeconds,
  safeTimestamp,
} from "@/lib/exam-session/examSessionTypes";

export function useExamSessionController() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session: authSession, loading: authLoading } = useAuth();
  const accessToken = authSession?.access_token ?? null;
  const authenticatedUserId = authSession?.user?.id ?? null;

  const [testSession, setTestSession] = useState<TestSession | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [sessionReloadKey, setSessionReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [annotationOpen, setAnnotationOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [finishConfirmOpen, setFinishConfirmOpen] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [selectedReviewQuestionId, setSelectedReviewQuestionId] = useState<string | null>(null);
  const [reviewExplanationOpen, setReviewExplanationOpen] = useState<Record<string, boolean>>({});
  const [solutions, setSolutions] = useState<Record<string, Solution>>({});
  const [solutionLoading, setSolutionLoading] = useState(false);
  const [solutionError, setSolutionError] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Hatalı bilgi veya cevap");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportMessage, setReportMessage] = useState("");
  const [markedQuestions, setMarkedQuestions] = useState<Record<string, boolean>>({});
  const markedQuestionsHydratedSessionRef = useRef<string | null>(null);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);

  /*
   * Async yarış durumlarını React render döngüsünden bağımsız izlemek için ref kullanılır.
   * Böylece hızlı tıklamalar ve timeout anında stale state problemi oluşmaz.
   */
  const pendingSaveCountRef = useRef(0);
  const answerSaveChainsRef = useRef<Record<string, Promise<void> | undefined>>({});
  const answerSaveVersionRef = useRef<Record<string, number>>({});
  const confirmedAnswersRef = useRef<Record<string, string>>({});
  const failedAnswerIdsRef = useRef<Set<string>>(new Set());
  const completingRef = useRef(false);

  /*
   * Aktif çözüm süresinin client tarafındaki gösterim state'i.
   *
   * Server authoritative kaynak: test_sessions.time_spent_seconds.
   * Client yalnızca görünür sayfadaki mevcut segmenti ekranda akıtır.
   */
  const activeTimeBaseRef = useRef(0);
  const activeTimeAnchorRef = useRef<number | null>(null);
  const activeTimeRunningRef = useRef(false);
  const timeActionChainRef = useRef<Promise<unknown>>(Promise.resolve());

  /*
   * Sınav içeriği koruması.
   *
   * Yalnızca bu sayfada .exam-protected-content alanında çalışır.
   * Admin paneli ve uygulamanın diğer ekranlarında metin seçimini etkilemez.
   *
   * CSS seçimi engeller; bu effect de copy/cut/select-all/context-menu/drag
   * davranışlarını koruma alanında durdurur.
   */
  useEffect(() => {
    const getElement = (target: EventTarget | null): Element | null => {
      if (target instanceof Element) return target;
      if (target instanceof Node) return target.parentElement;
      return null;
    };

    const isEditableTarget = (target: EventTarget | null): boolean => {
      const element = getElement(target);
      if (!element) return false;

      return Boolean(
        element.closest(
          'input, textarea, select, [contenteditable="true"], [contenteditable=""]'
        )
      );
    };

    const isProtectedTarget = (target: EventTarget | null): boolean => {
      const element = getElement(target);
      return Boolean(element?.closest(".exam-protected-content"));
    };

    const selectionTouchesProtectedContent = (): boolean => {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0) return false;

      const nodes = [
        selection.anchorNode,
        selection.focusNode,
        selection.getRangeAt(0).commonAncestorContainer,
      ];

      return nodes.some((node) => {
        if (!node) return false;

        const element =
          node instanceof Element
            ? node
            : node.parentElement;

        return Boolean(element?.closest(".exam-protected-content"));
      });
    };

    const preventProtectedAction = (event: Event) => {
      if (isEditableTarget(event.target)) return;

      if (
        isProtectedTarget(event.target) ||
        selectionTouchesProtectedContent()
      ) {
        event.preventDefault();
      }
    };

    const preventProtectedShortcut = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;

      const modifierPressed = event.ctrlKey || event.metaKey;
      if (!modifierPressed) return;

      const key = event.key.toLowerCase();

      if (
        (key === "c" || key === "x") &&
        selectionTouchesProtectedContent()
      ) {
        event.preventDefault();
        return;
      }

      /*
       * Bu component yalnız sınav/deneme sayfasında mount edildiği için,
       * koruma alanı varken Ctrl/Cmd+A ile tüm sınav metninin seçilmesini engeller.
       */
      if (
        key === "a" &&
        document.querySelector(".exam-protected-content")
      ) {
        event.preventDefault();
      }
    };

    document.addEventListener("copy", preventProtectedAction, true);
    document.addEventListener("cut", preventProtectedAction, true);
    document.addEventListener("contextmenu", preventProtectedAction, true);
    document.addEventListener("dragstart", preventProtectedAction, true);
    document.addEventListener("selectstart", preventProtectedAction, true);
    document.addEventListener("keydown", preventProtectedShortcut, true);

    return () => {
      document.removeEventListener("copy", preventProtectedAction, true);
      document.removeEventListener("cut", preventProtectedAction, true);
      document.removeEventListener("contextmenu", preventProtectedAction, true);
      document.removeEventListener("dragstart", preventProtectedAction, true);
      document.removeEventListener("selectstart", preventProtectedAction, true);
      document.removeEventListener("keydown", preventProtectedShortcut, true);
    };
  }, []);

  const sessionId = useMemo(() => {
    const value = params?.id;

    if (Array.isArray(value)) {
      return value[0] || "";
    }

    return typeof value === "string" ? value : "";
  }, [params]);

  const rememberQuestion = useCallback((index: number) => {
    const question = questions[index];
    if (!sessionId || !authenticatedUserId || !question?.session_question_id) return;

    try {
      window.sessionStorage.setItem(
        `teosfer:aktif-soru:${authenticatedUserId}:${sessionId}`,
        question.session_question_id
      );
    } catch {
      // Tarayıcı depolaması kapalıysa soru çözümü devam eder.
    }
  }, [authenticatedUserId, questions, sessionId]);

  const currentQuestion = questions[currentIndex] ?? null;

  const currentAnswer = currentQuestion
    ? answers[currentQuestion.question_id] ?? null
    : null;

  const sessionStatus = testSession?.status ?? null;
  const sessionExpiresAt = testSession?.expires_at ?? null;

  const markedCount = useMemo(
    () => Object.values(markedQuestions).filter(Boolean).length,
    [markedQuestions]
  );

  const normalizedSessionType = normalizeTestType(
    testSession?.session_type
  );

  /*
   * Katalog oturum tipi artık backend tarafından kesin olarak belirlenir:
   *
   * exam        → Genel Deneme
   * branch_exam → Branş / Konu Denemesi
   * branch_test → Branş Testi
   *
   * Böylece URL veya exam_tests.test_type üzerinden tahmin yapılmaz.
   */
  const isBranchTest =
    normalizedSessionType === "branch_test";

  const isBranchMock =
    normalizedSessionType === "branch_exam";

  const isGeneralExam =
    normalizedSessionType === "exam";

  const pageTitle = isBranchTest
    ? "Branş Testi"
    : isBranchMock
      ? "Branş / Konu Denemesi"
      : "Genel Deneme";

  const branchSubjectValue =
    testSession?.subject_name?.trim() ||
    questions[0]?.question?.subject?.trim() ||
    null;

  const branchCatalogSlug =
    isBranchTest && branchSubjectValue
      ? examBranches(testSession?.exam_type).find(
          (branch) =>
            branch.name ===
            examBranchDisplayName(testSession?.exam_type, branchSubjectValue)
        )?.slug ?? null
      : null;

  const cameFromToday =
    searchParams.get("from") === "today";

  const backHref =
    cameFromToday
      ? "/panel"
      : isBranchTest && branchCatalogSlug
        ? `/panel/brans-testleri/${branchCatalogSlug}`
        : isBranchTest
          ? "/panel/brans-testleri"
          : isBranchMock
            ? "/panel/denemeler/brans"
            : isGeneralExam
              ? "/panel/denemeler/genel"
              : "/panel/kesfet";

  const backLabel =
    cameFromToday
      ? "Bugüne Dön"
      : isBranchTest
        ? "Branş Testlerine Dön"
        : isBranchMock
          ? "Branş Denemelerine Dön"
          : isGeneralExam
            ? "Genel Denemelere Dön"
            : "Keşfet'e Dön";

  const testTitle = useMemo(() => {
    if (!testSession) {
      return pageTitle;
    }

    const directTitle =
      testSession.test_title?.trim() ||
      testSession.title?.trim();

    if (directTitle) {
      return directTitle;
    }

    if (
      isGeneralExam &&
      typeof testSession.test_no === "number" &&
      testSession.test_no > 0
    ) {
      return `${normalizeExamType(testSession.exam_type)} Genel Deneme ${String(
        testSession.test_no
      ).padStart(2, "0")}`;
    }

    if (
      isBranchMock &&
      typeof testSession.test_no === "number" &&
      testSession.test_no > 0
    ) {
      if (testSession.subject_name?.trim()) {
        return `${examBranchDisplayName(testSession.exam_type, testSession.subject_name)} Denemesi`;
      }

      return `${normalizeExamType(
        testSession.exam_type
      )} Branş / Konu Denemesi ${String(testSession.test_no).padStart(
        2,
        "0"
      )}`;
    }

    if (isGeneralExam) {
      return `${normalizeExamType(testSession.exam_type)} Genel Deneme`;
    }

    if (isBranchMock) {
      return testSession.subject_name
        ? examBranchDisplayName(testSession.exam_type, testSession.subject_name)
        : "Branş / Konu Denemesi";
    }

    return pageTitle;
  }, [isBranchMock, isGeneralExam, pageTitle, testSession]);

  const currentProgress =
    questions.length > 0
      ? ((currentIndex + 1) / questions.length) * 100
      : 0;

  const answeredCount = useMemo(
    () =>
      questions.reduce(
        (count, question) =>
          count + (answers[question.question_id] ? 1 : 0),
        0
      ),
    [answers, questions]
  );

  const reviewCounts = useMemo(() => {
    return questions.reduce(
      (counts, item) => {
        if (!item.selected_option) counts.empty += 1;
        else if (item.is_correct === true) counts.correct += 1;
        else if (item.is_correct === false) counts.wrong += 1;

        if (markedQuestions[item.question_id]) counts.marked += 1;
        return counts;
      },
      { correct: 0, wrong: 0, empty: 0, marked: 0 }
    );
  }, [markedQuestions, questions]);

  const filteredReviewQuestions = questions.filter((item) =>
    matchesReviewFilter(item, reviewFilter, markedQuestions)
  );

  const activeReviewCount = filteredReviewQuestions.length;

  const selectedReviewQuestion =
    questions.find(
      (item) => item.session_question_id === selectedReviewQuestionId
    ) ?? null;

  const selectedFilteredIndex = selectedReviewQuestion
    ? filteredReviewQuestions.findIndex(
        (item) =>
          item.session_question_id ===
          selectedReviewQuestion.session_question_id
      )
    : -1;

  useEffect(() => {
    if (!sessionId) return;

    markedQuestionsHydratedSessionRef.current = null;

    const hydrateTimer = window.setTimeout(() => {
      let nextMarkedQuestions: Record<string, boolean> = {};

      try {
        const saved = window.localStorage.getItem(`teosfer:işaretli:${sessionId}`);
        const parsed = saved ? JSON.parse(saved) : null;
        nextMarkedQuestions =
          parsed && typeof parsed === "object"
            ? (parsed as Record<string, boolean>)
            : {};
      } catch {
        nextMarkedQuestions = {};
      }

      markedQuestionsHydratedSessionRef.current = sessionId;
      setMarkedQuestions(nextMarkedQuestions);
    }, 0);

    return () => {
      window.clearTimeout(hydrateTimer);

      if (markedQuestionsHydratedSessionRef.current === sessionId) {
        markedQuestionsHydratedSessionRef.current = null;
      }
    };
  }, [sessionId]);

  useEffect(() => {
    if (
      !sessionId ||
      markedQuestionsHydratedSessionRef.current !== sessionId
    ) {
      return;
    }

    try {
      window.localStorage.setItem(
        `teosfer:işaretli:${sessionId}`,
        JSON.stringify(markedQuestions)
      );
    } catch {
      // İşaretler cihazda tutulamazsa sınav akışı devam eder.
    }
  }, [markedQuestions, sessionId]);

  const toggleMarked = useCallback((questionId: string) => {
    setMarkedQuestions((previous) => ({
      ...previous,
      [questionId]: !previous[questionId],
    }));
  }, []);

  const resetQuestionPanels = useCallback(() => {
    setAnnotationOpen(false);
    setNoteOpen(false);
    setReportOpen(false);
    setReportMessage("");
    setSolutionError("");
  }, []);

  const jumpToQuestion = useCallback((index: number) => {
    resetQuestionPanels();
    rememberQuestion(index);
    setCurrentIndex(index);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [rememberQuestion, resetQuestionPanels]);

  const saveAnswer = useCallback(
    (optionKey: string, replayQuestion?: Question) => {
      const selectedQuestion = replayQuestion ?? currentQuestion;
      if (
        !selectedQuestion ||
        !accessToken ||
        completingRef.current ||
        sessionStatus !== "in_progress" ||
        selectedQuestion.solution_revealed === true ||
        Boolean(solutions[selectedQuestion.question_id])
      ) {
        return;
      }

      setError("");

      const questionId = selectedQuestion.question_id;
      if (!authenticatedUserId) return;
      const outboxKey = pendingAnswersKey(authenticatedUserId, sessionId);
      let queued: { option: string; revision: string };
      try {
        queued = queuePendingAnswer(outboxKey, questionId, optionKey);
      } catch {
        setError("Cevap cihazda güvenle saklanamadı. Depolama erişimini kontrol edip tekrar dene.");
        return;
      }
      const version = (answerSaveVersionRef.current[questionId] ?? 0) + 1;
      answerSaveVersionRef.current[questionId] = version;

      /*
       * UX hızlı kalır: seçim ekranda anında görünür. Server-authoritative kayıt
       * arka planda aynı soru için sıralı bir zincirde tamamlanır. Kullanıcı
       * sonraki soruya geçmek için ağ turunu beklemek zorunda değildir.
       */
      setAnswers((previous) => ({
        ...previous,
        [questionId]: optionKey,
      }));
      setSolutions((previous) => {
        if (!previous[questionId]) return previous;
        const next = { ...previous };
        delete next[questionId];
        return next;
      });
      setSolutionError("");

      pendingSaveCountRef.current += 1;
      setSaving(true);

      const previousChain = answerSaveChainsRef.current[questionId] ?? Promise.resolve();

      const task = previousChain
        .catch(() => undefined)
        .then(async () => {
          const response = await fetch(`/api/test-sessions/${sessionId}/answers`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              question_id: questionId,
              user_answer: optionKey,
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(15000),
          });

          let result: { error?: string; session?: Partial<NonNullable<typeof testSession>> } | null = null;

          try {
            result = await response.json();
          } catch {
            result = null;
          }

          if (!response.ok) {
            throw new Error(result?.error || "Cevap kaydedilemedi.");
          }

          // Only an acknowledged response becomes the rollback baseline.
          confirmedAnswersRef.current[questionId] = optionKey;
          failedAnswerIdsRef.current.delete(questionId);
          acknowledgePendingAnswer(outboxKey, questionId, queued.revision);

          if (result?.session) {
            setTestSession((previous) =>
              previous
                ? {
                    ...previous,
                    ...result.session,
                  }
                : previous
            );
          }
        })
        .catch((err) => {
          failedAnswerIdsRef.current.add(questionId);
          /*
           * Aynı soru için daha yeni bir seçim yapılmışsa eski isteğin hatası
           * yeni cevabı geri alamaz. Başarısız seçim cihazdaki kuyrukta
           * korunur ve bağlantı geldiğinde yeniden gönderilir.
           */
          if (answerSaveVersionRef.current[questionId] === version) {
            setError(err instanceof Error ? err.message : "Cevap kaydedilirken hata oluştu.");
          }
        })
        .finally(() => {
          pendingSaveCountRef.current = Math.max(0, pendingSaveCountRef.current - 1);
          setSaving(pendingSaveCountRef.current > 0);

          if (answerSaveChainsRef.current[questionId] === task) {
            delete answerSaveChainsRef.current[questionId];
          }
        });

      answerSaveChainsRef.current[questionId] = task;
    },
    [
      authenticatedUserId,
      accessToken,
      currentQuestion,
      sessionId,
      sessionStatus,
      solutions,
    ]
  );

  useEffect(() => {
    if (loading || !authenticatedUserId || !accessToken || sessionStatus !== "in_progress") return;
    const retry = () => {
      if (!navigator.onLine || completingRef.current) return;
      try {
        const key = pendingAnswersKey(authenticatedUserId, sessionId);
        const pending = readPendingAnswers(key);
        for (const question of questions) {
          const entry = pending[question.question_id];
          if (!entry || answerSaveChainsRef.current[question.question_id]) continue;
          if (confirmedAnswersRef.current[question.question_id] === entry.option) {
            acknowledgePendingAnswer(key, question.question_id, entry.revision);
          } else if (!question.solution_revealed && !solutions[question.question_id]) {
            saveAnswer(entry.option, question);
          } else {
            failedAnswerIdsRef.current.add(question.question_id);
            setError("Bekleyen bir cevap, çözümü açılmış olduğu için kaydedilemedi. Lütfen kontrol et.");
          }
        }
      } catch {
        setError("Cihazdaki bekleyen cevaplar okunamadı. Testi bitirmeden önce kontrol et.");
      }
    };
    retry();
    window.addEventListener("online", retry);
    const timer = window.setInterval(retry, 10000);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(timer);
    };
  }, [loading, authenticatedUserId, accessToken, sessionId, sessionStatus, questions, solutions, saveAnswer]);

  useEffect(() => {
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pendingSaveCountRef.current > 0 || failedAnswerIdsRef.current.size > 0) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, []);

  const revealSolution = useCallback(async () => {
    if (!isBranchTest || !currentQuestion || !currentAnswer || !accessToken || saving || solutionLoading) {
      return;
    }

    const questionId = currentQuestion.question_id;
    if (solutions[questionId]) return;

    setSolutionLoading(true);
    setSolutionError("");

    try {
      const response = await fetch(
        `/api/test-sessions/${sessionId}/solution?question_id=${encodeURIComponent(questionId)}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        }
      );
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "Çözüm yüklenemedi.");

      setSolutions((previous) => ({
        ...previous,
        [questionId]: {
          selected_answer: result?.selected_answer ?? null,
          is_correct: typeof result?.is_correct === "boolean" ? result.is_correct : null,
          correct_answer: result?.correct_answer ?? null,
          explanation: result?.explanation ?? null,
        },
      }));
      setQuestions((previous) => previous.map((item) =>
        item.question_id === questionId
          ? { ...item, solution_revealed: true }
          : item
      ));
    } catch (err) {
      setSolutionError(err instanceof Error ? err.message : "Çözüm yüklenemedi.");
    } finally {
      setSolutionLoading(false);
    }
  }, [accessToken, currentAnswer, currentQuestion, isBranchTest, saving, sessionId, solutionLoading, solutions]);

  const reportCurrentQuestion = useCallback(async () => {
    if (!currentQuestion || !accessToken || reportSubmitting) return;
    setReportSubmitting(true);
    setReportMessage("");
    try {
      const response = await fetch("/api/question-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ question_id: currentQuestion.question_id, reason: reportReason }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "Bildirim gönderilemedi.");
      setReportMessage("Bildirimin alındı.");
      setReportOpen(false);
    } catch (error) {
      setReportMessage(error instanceof Error ? error.message : "Bildirim gönderilemedi.");
    } finally {
      setReportSubmitting(false);
    }
  }, [accessToken, currentQuestion, reportReason, reportSubmitting]);

  const completeTest = useCallback(
    async (reason: "manual" | "timeout" = "manual") => {
      if (
        !accessToken ||
        !sessionId ||
        sessionStatus !== "in_progress"
      ) {
        return;
      }

      /*
       * Aynı anda iki complete isteği gönderilmesini engeller.
       * State yerine ref kullanıldığı için aynı render turunda gelen ikinci çağrı da durur.
       */
      if (completingRef.current) {
        return;
      }

      /*
       * Cevaplar ekranda optimistik görünür ve arka planda kaydedilir. Manual
       * veya timeout tamamlamasında server-authoritative son kayıtların bitmesi
       * kısa süre beklenir; böylece hızlı gezinme veri kaybına dönüşmez.
       */
      completingRef.current = true;
      setFinishConfirmOpen(false);
      setError("");
      setCompleting(true);

      try {
        if (pendingSaveCountRef.current > 0) {
          /*
           * Cevap seçimi ekranda anında görünür ve kullanıcı diğer soruya
           * geçebilir. Test tamamlanırken ise server-authoritative son cevabın
           * kaybolmaması için yalnızca o anda devam eden kayıt kısa süre beklenir.
           */
          const deadline = Date.now() + 5000;

          while (pendingSaveCountRef.current > 0 && Date.now() < deadline) {
            await new Promise<void>((resolve) => {
              window.setTimeout(resolve, 40);
            });
          }

          if (pendingSaveCountRef.current > 0) {
            throw new Error("Son cevabın kaydı henüz tamamlanmadı. Lütfen birkaç saniye sonra tekrar dene.");
          }
        }

        // On manual finish, a settled but failed save still needs a retry.
        // At timeout the test must close using the server's saved answers;
        // expired sessions can no longer accept a retry.
        if (reason === "manual" && authenticatedUserId &&
            Object.keys(readPendingAnswers(pendingAnswersKey(authenticatedUserId, sessionId))).length > 0) {
          throw new Error("Cihazda henüz sunucuya kaydedilmemiş cevaplar var. Kaydın tamamlanmasını bekle.");
        }
        if (reason === "manual" && failedAnswerIdsRef.current.size > 0) {
          throw new Error(
            `${failedAnswerIdsRef.current.size} sorunun cevabı kaydedilemedi. ` +
            "Bitirmeden önce bu soruları yeniden işaretleyip kaydedilmesini bekle."
          );
        }

        const response = await fetch(
          `/api/test-sessions/${sessionId}/complete`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              ...(reason === "timeout"
                ? {
                    "X-Test-Complete-Reason": "timeout",
                  }
                : {}),
            },
            cache: "no-store",
          }
        );

        let result: { error?: string; session?: Partial<NonNullable<typeof testSession>> } | null = null;

        try {
          result = await response.json();
        } catch {
          result = null;
        }

        if (!response.ok) {
          throw new Error(
            result?.error || "Test tamamlanamadı."
          );
        }

        if (result?.session) {
          setTestSession((previous) =>
            previous
              ? {
                  ...previous,
                  ...result.session,
                }
              : previous
          );
        }

        try {
          window.sessionStorage.removeItem(
            `teosfer:aktif-soru:${authenticatedUserId}:${sessionId}`
          );
        } catch {
          // Test tamamlanması tarayıcı depolamasına bağlı değildir.
        }
        setLoading(true);
        setSessionReloadKey((current) => current + 1);
      } catch (err) {
        completingRef.current = false;

        setError(
          err instanceof Error
            ? err.message
            : "Test tamamlanırken hata oluştu."
        );

        setCompleting(false);
      }
    },
    [
      accessToken,
      authenticatedUserId,
      sessionId,
      sessionStatus,
    ]
  );

  const getDisplayedActiveSeconds = useCallback(() => {
    const base = Math.max(
      0,
      Math.floor(activeTimeBaseRef.current)
    );

    const anchor = activeTimeAnchorRef.current;

    if (
      !activeTimeRunningRef.current ||
      anchor === null
    ) {
      return base;
    }

    const segmentSeconds = Math.max(
      0,
      Math.floor((performance.now() - anchor) / 1000)
    );

    return base + segmentSeconds;
  }, []);

  const runTimeAction = useCallback(
    (action: TimeAction): Promise<TimeActionResult | null> => {
      const task = timeActionChainRef.current
        .catch(() => undefined)
        .then(async () => {
          if (!sessionId) {
            return null;
          }

          const {
            data: { session: currentSession },
            error: sessionError,
          } = await supabase.auth.getSession();

          if (sessionError || !currentSession) {
            throw new Error("Oturum doğrulanamadı. Lütfen yeniden giriş yapın.");
          }

          const response = await fetch(
            `/api/test-sessions/${sessionId}/time`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${currentSession.access_token}`,
              },
              body: JSON.stringify({ action }),
              cache: "no-store",
            }
          );

          const payload = (await response
            .json()
            .catch(() => null)) as TimeApiResponse | null;

          if (!response.ok) {
            throw new Error(
              payload?.error || "Test süresi güncellenemedi."
            );
          }

          return payload?.result ?? null;
        });

      timeActionChainRef.current = task.catch(() => null);

      return task;
    },
    [sessionId]
  );

  const resumeActiveTime = useCallback(async () => {
    if (
      sessionStatus !== "in_progress" ||
      !accessToken ||
      !sessionId ||
      completingRef.current ||
      document.visibilityState !== "visible"
    ) {
      return;
    }

    const result = await runTimeAction("resume");

    if (!result) {
      return;
    }

    const serverSeconds = normalizeTimeSeconds(
      result.time_spent_seconds
    );

    activeTimeBaseRef.current = serverSeconds;

    setTestSession((previous) =>
      previous
        ? {
            ...previous,
            time_spent_seconds: serverSeconds,
          }
        : previous
    );

    /*
     * Resume isteği ağdayken sayfa background'a geçmiş olabilir.
     * Böyle bir durumda local timer'ı yeniden başlatmayız.
     */
    if (
      completingRef.current ||
      document.visibilityState !== "visible"
    ) {
      activeTimeRunningRef.current = false;
      activeTimeAnchorRef.current = null;
      setElapsedSeconds(serverSeconds);

      try {
        await runTimeAction("pause");
      } catch (error) {
        console.warn(
          "Geç resume sonrası süre durdurulamadı:",
          error
        );
      }

      return;
    }

    activeTimeAnchorRef.current = performance.now();
    activeTimeRunningRef.current = true;
    setElapsedSeconds(serverSeconds);
  }, [
    accessToken,
    runTimeAction,
    sessionId,
    sessionStatus,
  ]);

  const checkpointActiveTime = useCallback(async () => {
    if (
      sessionStatus !== "in_progress" ||
      !activeTimeRunningRef.current ||
      completingRef.current ||
      document.visibilityState !== "visible"
    ) {
      return;
    }

    const result = await runTimeAction("checkpoint");

    if (!result) {
      return;
    }

    const displayedAtResponse = getDisplayedActiveSeconds();
    const serverSeconds = normalizeTimeSeconds(
      result.time_spent_seconds
    );

    activeTimeBaseRef.current = serverSeconds;

    setTestSession((previous) =>
      previous
        ? {
            ...previous,
            time_spent_seconds: serverSeconds,
          }
        : previous
    );

    /*
     * Server segmenti stale kabul ettiyse client'ın kabul edilmeyen
     * saniyeleri ekranda taşımaya devam etmesine izin verme.
     */
    if (result.discarded_stale_segment === true) {
      activeTimeAnchorRef.current = performance.now();
      activeTimeRunningRef.current = true;
      setElapsedSeconds(serverSeconds);
      return;
    }

    /*
     * Checkpoint ağ turu sırasında kullanıcı background'a geçmiş olabilir.
     */
    if (
      !activeTimeRunningRef.current ||
      document.visibilityState !== "visible" ||
      completingRef.current
    ) {
      return;
    }

    /*
     * Server yeni authoritative base'i verir. Ağ turu sırasında geçen
     * görünür süreyi koruyarak sayaçta geriye sıçramayı önleriz.
     */
    const visibleSeconds = Math.max(
      displayedAtResponse,
      serverSeconds
    );

    const localCarrySeconds = Math.max(
      0,
      visibleSeconds - serverSeconds
    );

    activeTimeAnchorRef.current =
      performance.now() - localCarrySeconds * 1000;

    setElapsedSeconds(visibleSeconds);
  }, [
    getDisplayedActiveSeconds,
    runTimeAction,
    sessionStatus,
  ]);

  const pauseActiveTime = useCallback(async () => {
    if (
      sessionStatus !== "in_progress" ||
      !accessToken ||
      !sessionId
    ) {
      return;
    }

    const frozenSeconds = getDisplayedActiveSeconds();

    activeTimeRunningRef.current = false;
    activeTimeAnchorRef.current = null;
    setElapsedSeconds(frozenSeconds);

    const result = await runTimeAction("pause");

    if (!result) {
      return;
    }

    const serverSeconds = normalizeTimeSeconds(
      result.time_spent_seconds
    );

    activeTimeBaseRef.current = serverSeconds;
    activeTimeAnchorRef.current = null;
    activeTimeRunningRef.current = false;

    setElapsedSeconds(serverSeconds);

    setTestSession((previous) =>
      previous
        ? {
            ...previous,
            time_spent_seconds: serverSeconds,
          }
        : previous
    );
  }, [
    accessToken,
    getDisplayedActiveSeconds,
    runTimeAction,
    sessionId,
    sessionStatus,
  ]);

  const sendPauseKeepalive = useCallback(() => {
    if (
      !accessToken ||
      !sessionId ||
      completingRef.current
    ) {
      return;
    }

    activeTimeRunningRef.current = false;
    activeTimeAnchorRef.current = null;

    void fetch(
      `/api/test-sessions/${sessionId}/time`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ action: "pause" }),
        cache: "no-store",
        keepalive: true,
      }
    ).catch(() => {
      /*
       * pagehide / process kill sırasında teslim garantisi yoktur.
       * Server stale-segment koruması ve checkpoint sistemi esas güvenlik ağıdır.
       */
    });
  }, [accessToken, sessionId]);

  const handleBack = useCallback(async () => {
    if (completingRef.current) {
      return;
    }

    if (sessionStatus === "in_progress") {
      const deadline = Date.now() + 15000;
      while (pendingSaveCountRef.current > 0 && Date.now() < deadline) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 40));
      }
      try {
        if (!authenticatedUserId || pendingSaveCountRef.current > 0 ||
            Object.keys(readPendingAnswers(pendingAnswersKey(authenticatedUserId, sessionId))).length > 0) {
          setError("Cevap kaydı tamamlanmadı. Cevabın cihazda saklanıyor; bağlantı geldiğinde tekrar gönderilecek. Kaydedildikten sonra çıkabilirsin.");
          return;
        }
        await pauseActiveTime();
      } catch (error) {
        console.warn(
          "Çıkış sırasında aktif süre durdurulamadı:",
          error
        );
        setError("Çıkış güvenli şekilde tamamlanamadı. Lütfen tekrar dene.");
        return;
      }
    }

    router.push(backHref);
  }, [
    authenticatedUserId,
    sessionId,
    backHref,
    pauseActiveTime,
    router,
    sessionStatus,
  ]);

  /*
   * Testi yükle.
   */
  useEffect(() => {
    if (!authenticatedUserId || !sessionId) {
      return;
    }

    let cancelled = false;

    const loadTest = async () => {
      setLoading(true);
      setError("");

      try {
        const {
          data: bootstrapData,
          error: bootstrapError,
        } = await supabase.rpc(
          "get_test_session_bootstrap",
          {
            p_session_id: sessionId,
          }
        );

        if (bootstrapError) {
          throw new Error(
            bootstrapError.message ||
              "Test yüklenemedi."
          );
        }

        const result =
          bootstrapData &&
          typeof bootstrapData === "object" &&
          !Array.isArray(bootstrapData)
            ? (bootstrapData as unknown as ApiResponse)
            : null;

        if (!result?.session) {
          throw new Error(
            "Test oturumu yüklenemedi."
          );
        }

        if (cancelled) {
          return;
        }

        const loadedSession = result?.session ?? null;

        const loadedQuestions = Array.isArray(result?.questions)
          ? result.questions
          : [];

        /*
         * API ayrı test objesi dönüyorsa session'a yalnızca
         * frontend'de ihtiyaç duyduğumuz metadata eklenir.
         * DB'de hiçbir değişiklik yapılmaz.
         */
        const mergedSession =
          loadedSession && result?.test
            ? {
                ...loadedSession,
                test_title:
                  result.test.title ??
                  loadedSession.test_title ??
                  null,
                test_no:
                  result.test.test_no ??
                  loadedSession.test_no ??
                  null,
                test_type:
                  result.test.test_type ??
                  loadedSession.test_type ??
                  null,
                subject_id:
                  result.test.subject_id ??
                  loadedSession.subject_id ??
                  null,
                subject_name:
                  result.test.subject_name ??
                  loadedSession.subject_name ??
                  null,
              }
            : loadedSession;

        const savedAnswers: Record<string, string> = {};

        for (const item of loadedQuestions) {
          if (
            item?.question_id &&
            item?.selected_option
          ) {
            savedAnswers[item.question_id] =
              item.selected_option;
          }
        }

        setTestSession(mergedSession);
        setQuestions(loadedQuestions);
        confirmedAnswersRef.current = { ...savedAnswers };
        failedAnswerIdsRef.current.clear();
        setAnswers(savedAnswers);

        if (String(mergedSession?.status ?? "").toLowerCase() === "completed") {
          completingRef.current = false;
          setCompleting(false);

          const defaultReviewQuestion =
            loadedQuestions.find(
              (item) =>
                Boolean(item.selected_option) &&
                item.is_correct === false
            ) ??
            loadedQuestions.find((item) => !item.selected_option) ??
            loadedQuestions[0] ??
            null;

          setSelectedReviewQuestionId(
            defaultReviewQuestion?.session_question_id ?? null
          );
        } else {
          setSelectedReviewQuestionId(null);
        }

        const positionKey = `teosfer:aktif-soru:${authenticatedUserId}:${sessionId}`;
        let savedQuestionId: string | null = null;
        try {
          savedQuestionId = window.sessionStorage.getItem(positionKey);
          if (mergedSession?.status === "completed") {
            window.sessionStorage.removeItem(positionKey);
          }
        } catch {
          // Depolama izni yoksa kayıtlı cevaplardan devam konumu bulunur.
        }

        const savedIndex = loadedQuestions.findIndex(
          (item) => item.session_question_id === savedQuestionId
        );
        const lastAnsweredIndex = loadedQuestions.reduce(
          (last, item, index) => item.selected_option ? index : last,
          -1
        );
        const firstUnansweredIndex = loadedQuestions.findIndex(
          (item) => !item.selected_option
        );
        const resumeIndex = savedIndex >= 0
          ? savedIndex
          : lastAnsweredIndex + 1 < loadedQuestions.length
            ? lastAnsweredIndex + 1
            : firstUnansweredIndex >= 0
              ? firstUnansweredIndex
              : 0;

        setCurrentIndex(
          mergedSession?.status === "completed" ? 0 : resumeIndex
        );

        if (mergedSession) {
          const initialElapsed = getInitialElapsedSeconds(
            mergedSession
          );

          activeTimeBaseRef.current = initialElapsed;
          activeTimeAnchorRef.current = null;
          activeTimeRunningRef.current = false;

          setElapsedSeconds(initialElapsed);

          const expiresAt = safeTimestamp(mergedSession.expires_at);
          setRemainingSeconds(
            expiresAt
              ? Math.max(
                  0,
                  Math.ceil((expiresAt - Date.now()) / 1000)
                )
              : null
          );
        } else {
          activeTimeBaseRef.current = 0;
          activeTimeAnchorRef.current = null;
          activeTimeRunningRef.current = false;

          setElapsedSeconds(0);
          setRemainingSeconds(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Test yüklenirken hata oluştu."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadTest();

    return () => {
      cancelled = true;
    };
  }, [authenticatedUserId, sessionId, sessionReloadKey]);

  /*
   * UI aktif süre göstergesi.
   *
   * started_at burada KULLANILMAZ.
   * Yalnızca server-authoritative persisted base + mevcut görünür local segment.
   */
  useEffect(() => {
    if (sessionStatus !== "in_progress") {
      return;
    }

    const timer = window.setInterval(() => {
      if (!activeTimeRunningRef.current) {
        return;
      }

      setElapsedSeconds(getDisplayedActiveSeconds());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [getDisplayedActiveSeconds, sessionStatus]);

  /*
   * expires_at varsa bu ayrı bir wall-clock deadline'dır.
   * Aktif çözüm süresiyle karıştırılmaz.
   */
  useEffect(() => {
    if (sessionStatus !== "in_progress") {
      return;
    }

    const expiresAt = safeTimestamp(sessionExpiresAt);

    if (!expiresAt) {
      const clearRemainingTimer = window.setTimeout(() => {
        setRemainingSeconds(null);
      }, 0);

      return () => {
        window.clearTimeout(clearRemainingTimer);
      };
    }

    const tick = () => {
      const now = Date.now();
      const remaining = Math.max(
        0,
        Math.ceil((expiresAt - now) / 1000)
      );

      setRemainingSeconds(remaining);

      if (remaining <= 0) {
        void completeTest("timeout");
      }
    };

    const initialTickTimer = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);

    return () => {
      window.clearTimeout(initialTickTimer);
      window.clearInterval(timer);
    };
  }, [
    completeTest,
    sessionExpiresAt,
    sessionStatus,
  ]);

  /*
   * Server-authoritative active-time lifecycle.
   *
   * visible  -> resume
   * ~30 sn   -> checkpoint
   * hidden   -> pause
   * pagehide -> best-effort pause
   */
  useEffect(() => {
    if (
      sessionStatus !== "in_progress" ||
      !accessToken ||
      !sessionId
    ) {
      return;
    }

    let disposed = false;

    const start = async () => {
      if (document.visibilityState !== "visible") {
        return;
      }

      try {
        await resumeActiveTime();

        /*
         * Component resume isteği sürerken unmount olduysa server'da açık
         * segment bırakmamak için best-effort pause yap.
         */
        if (disposed && !completingRef.current) {
          try {
            await pauseActiveTime();
          } catch {
            // Stale protection fallback.
          }
        }
      } catch (error) {
        console.warn("Aktif süre başlatılamadı:", error);
      }
    };

    void start();

    const checkpointTimer = window.setInterval(() => {
      if (
        disposed ||
        completingRef.current ||
        document.visibilityState !== "visible" ||
        !activeTimeRunningRef.current
      ) {
        return;
      }

      void checkpointActiveTime().catch((error) => {
        console.warn("Aktif süre checkpoint hatası:", error);
      });
    }, 30_000);

    const handleVisibilityChange = () => {
      if (disposed || completingRef.current) {
        return;
      }

      if (document.visibilityState === "hidden") {
        void pauseActiveTime().catch((error) => {
          console.warn("Background pause hatası:", error);
        });
        return;
      }

      void resumeActiveTime().catch((error) => {
        console.warn("Foreground resume hatası:", error);
      });
    };

    const handlePageHide = () => {
      if (!completingRef.current) {
        sendPauseKeepalive();
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      disposed = true;

      window.clearInterval(checkpointTimer);

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
      window.removeEventListener("pagehide", handlePageHide);

      if (!completingRef.current) {
        sendPauseKeepalive();
      }
    };
  }, [
    accessToken,
    checkpointActiveTime,
    pauseActiveTime,
    resumeActiveTime,
    sendPauseKeepalive,
    sessionId,
    sessionStatus,
  ]);

  const nextQuestion = () => {
    if (
      completing ||
      currentIndex >= questions.length - 1
    ) {
      return;
    }

    resetQuestionPanels();
    const nextIndex = currentIndex + 1;
    rememberQuestion(nextIndex);
    setCurrentIndex(nextIndex);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const previousQuestion = () => {
    if (completing || currentIndex <= 0) {
      return;
    }

    resetQuestionPanels();
    const previousIndex = currentIndex - 1;
    rememberQuestion(previousIndex);
    setCurrentIndex(previousIndex);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return {
    router,
    authSession,
    authLoading,
    sessionId,
    testSession,
    questions,
    currentIndex,
    currentQuestion,
    currentAnswer,
    currentProgress,
    answeredCount,
    markedCount,
    markedQuestions,
    answers,
    loading,
    saving,
    completing,
    error,
    elapsedSeconds,
    remainingSeconds,
    isBranchTest,
    isBranchMock,
    backHref,
    backLabel,
    testTitle,
    annotationOpen,
    setAnnotationOpen,
    noteOpen,
    setNoteOpen,
    finishConfirmOpen,
    setFinishConfirmOpen,
    reviewFilter,
    setReviewFilter,
    selectedReviewQuestionId,
    setSelectedReviewQuestionId,
    reviewExplanationOpen,
    setReviewExplanationOpen,
    reviewCounts,
    filteredReviewQuestions,
    activeReviewCount,
    selectedReviewQuestion,
    selectedFilteredIndex,
    solutions,
    solutionLoading,
    solutionError,
    reportOpen,
    setReportOpen,
    reportReason,
    setReportReason,
    reportSubmitting,
    reportMessage,
    setReportMessage,
    navigatorOpen,
    setNavigatorOpen,
    toolsOpen,
    setToolsOpen,
    toggleMarked,
    jumpToQuestion,
    saveAnswer,
    revealSolution,
    reportCurrentQuestion,
    completeTest,
    handleBack,
    nextQuestion,
    previousQuestion,
  };
}
