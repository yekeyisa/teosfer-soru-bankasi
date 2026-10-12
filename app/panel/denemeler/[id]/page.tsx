"use client";

import { pendingAnswersKey, readPendingAnswers, queuePendingAnswer, acknowledgePendingAnswer } from "@/lib/pending-test-answers";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  CircleAlert,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  ListFilter,
  Loader2,
  PenLine,
  Send,
  StickyNote,
  XCircle,
} from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import CompletedResultInsights from "@/components/tests/CompletedResultInsights";
import { examBranchDisplayName, examBranches } from "@/lib/exams";
import QuestionAnnotationPad from "@/components/tests/QuestionAnnotationPad";
import QuestionNotePad from "@/components/tests/QuestionNotePad";
import QuestionTextContent from "@/components/tests/QuestionTextContent";
import SolutionTextContent from "@/components/tests/SolutionTextContent";
import BottomSheet from "@/components/ui/BottomSheet";
import QuestionMetaBar from "@/components/questions/QuestionMetaBar";
import QuestionOptions from "@/components/questions/QuestionOptions";
import QuestionSolverFooter from "@/components/questions/QuestionSolverFooter";
import QuestionSolverHeader from "@/components/questions/QuestionSolverHeader";

type Question = {
  session_question_id: string;
  question_id: string;
  order_no: number;
  selected_option: string | null;
  solution_revealed?: boolean;
  is_correct?: boolean | null;
  question: {
    id: string;
    text: string;
    options: Record<string, string> | string[] | null;
    subject?: string | null;
    correct_answer?: string | null;
    explanation?: string | null;
  } | null;
};

type TestSession = {
  id: string;
  exam_type: string;
  session_type: string;
  session_date: string;
  status: string;
  started_at: string | null;
  expires_at: string | null;
  completed_at: string | null;
  correct_count: number | null;
  wrong_count: number | null;
  empty_count: number | null;
  net_score: number | null;
  score: number | null;
  time_spent_seconds: number | null;

  // API bunları döndürüyorsa başlıklandırmada kullanılır.
  test_type?: string | null;
  test_title?: string | null;
  test_no?: number | null;
  title?: string | null;
  subject_id?: string | null;
  subject_name?: string | null;
};

type ApiResponse = {
  session?: TestSession | null;
  questions?: Question[];
  test?: {
    id?: string;
    title?: string | null;
    test_no?: number | null;
    test_type?: string | null;
    exam_type?: string | null;
    subject_id?: string | null;
    subject_name?: string | null;
  } | null;
};

type TimeAction = "resume" | "checkpoint" | "pause";

type TimeActionResult = {
  success?: boolean;
  noop?: boolean;
  status?: string;
  time_spent_seconds?: number;
  active_started_at?: string | null;
  server_now?: string | null;
  added_seconds?: number;
  discarded_stale_segment?: boolean;
};

type TimeApiResponse = {
  success?: boolean;
  action?: TimeAction;
  result?: TimeActionResult | null;
  error?: string;
};

type Solution = {
  selected_answer: string | null;
  is_correct: boolean | null;
  correct_answer: string | null;
  explanation: string | null;
};


type ReviewFilter = "all" | "wrong" | "empty" | "correct" | "marked";
type ReviewAnswerState = "correct" | "wrong" | "empty";

function getReviewAnswerState(item: Question): ReviewAnswerState {
  if (!item.selected_option) return "empty";
  if (item.is_correct === true) return "correct";
  return "wrong";
}

function matchesReviewFilter(
  item: Question,
  filter: ReviewFilter,
  markedQuestions: Record<string, boolean>
) {
  if (filter === "all") return true;
  if (filter === "marked") return Boolean(markedQuestions[item.question_id]);

  return getReviewAnswerState(item) === filter;
}

function normalizeOptions(options: unknown) {
  if (!options) return [];

  const asText = (value: unknown): string => {
    if (typeof value === "string" || typeof value === "number") return String(value);
    if (!value || typeof value !== "object") return "";

    const item = value as { text?: unknown; label?: unknown; value?: unknown };
    return asText(item.text ?? item.label ?? item.value);
  };

  if (Array.isArray(options)) {
    return options
      .map((item, index) => {
        const objectItem = item && typeof item === "object"
          ? item as { key?: unknown; text?: unknown; label?: unknown; value?: unknown }
          : null;
        const key = typeof objectItem?.key === "string" && objectItem.key.trim()
          ? objectItem.key.trim().toUpperCase()
          : String.fromCharCode(65 + index);
        const text = asText(objectItem ? objectItem.text ?? objectItem.label ?? objectItem.value : item);
        return { key, text };
      })
      .filter((item) => item.text.length > 0);
  }

  if (typeof options !== "object") return [];

  return Object.entries(options as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({
      key: key.toUpperCase(),
      text: asText(value),
    }))
    .filter((item) => item.text.length > 0);
}


function formatTime(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
      2,
      "0"
    )}:${String(seconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
    2,
    "0"
  )}`;
}

function normalizeExamType(value: string | null | undefined) {
  return String(value ?? "").trim().toUpperCase();
}

function normalizeTestType(value: string | null | undefined) {
  return String(value ?? "").trim().toLowerCase();
}

function safeTimestamp(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const timestamp = new Date(value).getTime();

  return Number.isNaN(timestamp) ? null : timestamp;
}

function normalizeTimeSeconds(value: unknown) {
  const seconds = Number(value ?? 0);

  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 0;
  }

  return Math.floor(seconds);
}

function getInitialElapsedSeconds(session: TestSession) {
  return normalizeTimeSeconds(session.time_spent_seconds);
}

export default function DenemeDetailPage() {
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

  /*
   * Auth yükleniyor / test yükleniyor.
   */
  if (authLoading || loading) {
    return (
      <div
        className="min-h-screen bg-[var(--ts-bg)] px-4 py-5"
        aria-busy="true"
        aria-label="Test yükleniyor"
      >
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="h-10 w-40 rounded-xl bg-slate-200/80 dark:bg-white/[0.08]" />

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
            <div className="h-4 w-24 rounded bg-slate-100 dark:bg-white/[0.06]" />
            <div className="mt-4 h-5 w-full rounded bg-slate-200/80 dark:bg-white/[0.08]" />
            <div className="mt-2 h-5 w-4/5 rounded bg-slate-200/80 dark:bg-white/[0.08]" />

            <div className="mt-6 space-y-2.5">
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className="h-14 rounded-xl border border-slate-100 bg-slate-50 dark:border-white/[0.06] dark:bg-white/[0.03]"
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /*
   * Auth yok.
   */
  if (!authSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--ts-bg)] px-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-white/10 dark:bg-slate-900">
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            Oturum gerekli
          </h1>

          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Testi görüntülemek için giriş yapmalısınız.
          </p>

          <button
            type="button"
            onClick={() => router.push("/sign-in")}
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--ts-brand-pressed)]"
          >
            Giriş Yap
          </button>
        </div>
      </div>
    );
  }

  /*
   * Session yüklenemedi.
   */
  if (error && !testSession) {
    return (
      <div className="min-h-screen bg-[var(--ts-bg)] px-4 py-10">
        <div className="mx-auto max-w-2xl rounded-3xl border border-red-200 bg-red-50 p-8 dark:border-red-500/20 dark:bg-red-500/10">
          <h1 className="text-xl font-black text-red-800 dark:text-red-200">
            Test açılamadı
          </h1>

          <p className="mt-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>

          <button
            type="button"
            onClick={() => void handleBack()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:text-[var(--ts-brand)] dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10"
          >
            <ArrowLeft size={16} />
            {backLabel}
          </button>
        </div>
      </div>
    );
  }

  /*
   * Session yok / soru yok.
   *
   * Completed session için de soru listesinin boş gelmesi durumunda
   * sonuç ekranını göstermek daha doğru olduğu için completed kontrolünü
   * soru kontrolünün önüne alıyoruz.
   */
  if (!testSession) {
    return (
      <div className="min-h-screen bg-[var(--ts-bg)] px-4 py-10">
        <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-white/10 dark:bg-slate-900">
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            Oturum bulunamadı
          </h1>

          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Test oturumu bulunamadı veya erişim yetkiniz yok.
          </p>

          <button
            type="button"
            onClick={() => void handleBack()}
            className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
          >
            {backLabel}
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

  /*
   * Test tamamlandı.
   *
   * GET /api/test-sessions/[id] yalnızca completed session için
   * correct_answer, explanation ve is_correct alanlarını döndürür.
   */
  if (testSession.status === "completed") {
    const completedRawNet = Number(testSession.net_score ?? 0);
    const completedDisplayNet = Math.max(
      0,
      Number.isFinite(completedRawNet) ? completedRawNet : 0
    ).toFixed(2);
    const completedNeedsReview =
      Number.isFinite(completedRawNet) && completedRawNet < 0;

    /*
     * Yalnızca server-authoritative aktif çözüm süresi gösterilir.
     * Legacy sessionlarda started_at -> completed_at farkı aktif süre değildir;
     * güvenilir persisted süre yoksa süre kartı gösterilmez.
     */
    const persistedDurationSeconds =
      typeof testSession.time_spent_seconds === "number" &&
      testSession.time_spent_seconds > 0
        ? Math.floor(testSession.time_spent_seconds)
        : null;

    const completedDurationSeconds = persistedDurationSeconds;

    return (
      <div className="exam-protected-content min-h-screen select-none bg-[var(--ts-bg)] px-4 py-10 [&_input]:select-text [&_select]:select-text [&_textarea]:select-text [&_[contenteditable]]:select-text">
        <div className="mx-auto max-w-5xl space-y-6">
          <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-white/10 dark:bg-slate-900">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
              <CheckCircle2 size={24} strokeWidth={1.75} />
            </div>

            <div className="mt-5 text-xs font-black uppercase tracking-[0.18em] text-slate-400">
              {normalizeExamType(testSession.exam_type) === "DKAB"
                ? "DKAB ÖABT"
                : normalizeExamType(testSession.exam_type)}
            </div>

            <h1 className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
              {testTitle} tamamlandı
            </h1>

            <div className="mt-6 grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
                <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                  {testSession.correct_count ?? 0}
                </div>
                <div className="mt-1 text-xs font-bold text-slate-400">
                  Doğru
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
                <div className="text-2xl font-black text-red-600 dark:text-red-400">
                  {testSession.wrong_count ?? 0}
                </div>
                <div className="mt-1 text-xs font-bold text-slate-400">
                  Yanlış
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
                <div className="text-2xl font-black text-slate-600 dark:text-slate-300">
                  {testSession.empty_count ?? 0}
                </div>
                <div className="mt-1 text-xs font-bold text-slate-400">
                  Boş
                </div>
              </div>
            </div>

            <div
              className={[
                "mt-5 grid gap-3",
                completedDurationSeconds !== null
                  ? "sm:grid-cols-2"
                  : "mx-auto max-w-sm grid-cols-1",
              ].join(" ")}
            >
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
                <div className="text-xl font-black tabular-nums text-slate-900 dark:text-white">
                  {completedDisplayNet}
                </div>
                <div className="mt-1 text-xs font-bold text-slate-400">
                  Net
                </div>
              </div>

              {completedDurationSeconds !== null ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
                  <div className="text-xl font-black tabular-nums text-slate-900 dark:text-white">
                    {formatTime(completedDurationSeconds)}
                  </div>
                  <div className="mt-1 text-xs font-bold text-slate-400">
                    Süre
                  </div>
                </div>
              ) : null}
            </div>

            {completedNeedsReview ? (
              <div className="mt-3 flex justify-center">
                <span className="inline-flex items-center rounded-full border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] px-3 py-1.5 text-xs font-bold text-[var(--ts-brand)]">
                  İncele &amp; Analiz Et
                </span>
              </div>
            ) : null}
          </section>

          <CompletedResultInsights
            questions={questions}
            examType={testSession.exam_type}
            returnHref={backHref}
            returnLabel={backLabel}
          />

          <section className="overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-[var(--ts-shadow)]">
            <div className="border-b border-slate-200 px-4 py-4 dark:border-white/10 sm:px-6">
              <div className="flex items-center gap-2">
                <ListFilter size={18} className="text-[var(--ts-brand)]" />
                <h2 className="text-[18px] font-black tracking-[-0.02em] text-slate-900 dark:text-white">
                  Soru İncelemesi
                </h2>
              </div>

              <p className="mt-1 text-[13px] font-medium leading-5 text-slate-500 dark:text-slate-400">
                Cevaplarını, doğru seçenekleri ve açıklamaları soru soru incele.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {([
                  ["all", `Tümü ${questions.length}`, questions.length],
                  ["wrong", `Yanlış ${reviewCounts.wrong}`, reviewCounts.wrong],
                  ["empty", `Boş ${reviewCounts.empty}`, reviewCounts.empty],
                  ["correct", `Doğru ${reviewCounts.correct}`, reviewCounts.correct],
                  ["marked", `İşaretli ${reviewCounts.marked}`, reviewCounts.marked],
                ] as Array<[ReviewFilter, string, number]>).map(
                  ([value, label, count]) => {
                    const disabled = count === 0;

                    return (
                      <button
                        key={value}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          const nextSelected =
                            questions.find((item) =>
                              matchesReviewFilter(
                                item,
                                value,
                                markedQuestions
                              )
                            ) ?? null;

                          setReviewFilter(value);
                          setSelectedReviewQuestionId(
                            nextSelected?.session_question_id ?? null
                          );
                          setReviewExplanationOpen({});
                        }}
                        className={[
                          "rounded-full border px-3 py-1.5 text-[11px] font-black transition",
                          disabled
                            ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                            : reviewFilter === value
                              ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:border-[var(--ts-brand)]/30 hover:text-[var(--ts-brand)] dark:border-white/10 dark:bg-white/5 dark:text-slate-300",
                        ].join(" ")}
                      >
                        {label}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {questions.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400 sm:px-6">
                Bu oturum için incelenecek soru bulunamadı.
              </div>
            ) : activeReviewCount === 0 ? (
              <div className="px-4 py-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400 sm:px-6">
                Bu filtrede gösterilecek soru yok.
              </div>
            ) : (
              <>
                <div className="px-4 py-3.5 sm:px-6">
                  <div
                    className="grid grid-cols-[repeat(5,48px)] justify-center gap-2 sm:justify-start"
                    role="group"
                    aria-label="Soru navigasyonu"
                  >
                    {questions.map((item, index) => {
                      const answerState = getReviewAnswerState(item);
                      const matchesActiveFilter = matchesReviewFilter(
                        item,
                        reviewFilter,
                        markedQuestions
                      );
                      const isSelected =
                        selectedReviewQuestionId === item.session_question_id;
                      const isMarked = Boolean(
                        markedQuestions[item.question_id]
                      );

                      const statusLabel =
                        answerState === "correct"
                          ? "doğru cevaplandı"
                          : answerState === "wrong"
                            ? "yanlış cevaplandı"
                            : "boş bırakıldı";

                      return (
                        <button
                          key={item.session_question_id}
                          type="button"
                          disabled={!matchesActiveFilter}
                          aria-label={`Soru ${index + 1}, ${statusLabel}`}
                          aria-pressed={isSelected}
                          aria-controls="review-question-detail-panel"
                          onClick={() => {
                            setSelectedReviewQuestionId(
                              item.session_question_id
                            );
                            setReviewExplanationOpen({});
                          }}
                          className={[
                            "relative flex h-12 w-12 flex-col items-center justify-center rounded-xl border text-[13px] font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 focus-visible:ring-offset-2",
                            isSelected
                              ? "border-2 border-[var(--ts-brand)] bg-white text-[var(--ts-brand)] shadow-sm"
                              : answerState === "correct"
                                ? "border-emerald-200/90 bg-emerald-50 text-emerald-700"
                                : answerState === "wrong"
                                  ? "border-rose-200/90 bg-rose-50 text-rose-700"
                                  : "border-slate-200/80 bg-slate-100 text-slate-600",
                            matchesActiveFilter
                              ? "opacity-100"
                              : "cursor-default opacity-25 grayscale",
                          ].join(" ")}
                        >
                          <span className="leading-none">
                            {String(index + 1).padStart(2, "0")}
                          </span>

                          {answerState !== "empty" ? (
                            <span
                              aria-hidden="true"
                              className={[
                                "mt-1 text-[9px] font-black leading-none",
                                answerState === "correct"
                                  ? "text-emerald-600"
                                  : "text-rose-600",
                              ].join(" ")}
                            >
                              {answerState === "correct" ? "✓" : "×"}
                            </span>
                          ) : null}

                          {isMarked ? (
                            <span
                              aria-hidden="true"
                              className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-500"
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedReviewQuestion ? (() => {
                  const item = selectedReviewQuestion;
                  const questionIndex = questions.findIndex(
                    (question) =>
                      question.session_question_id ===
                      item.session_question_id
                  );
                  const options = normalizeOptions(item.question?.options);
                  const correctAnswer =
                    item.question?.correct_answer?.trim().toUpperCase() ?? null;
                  const selectedAnswer =
                    item.selected_option?.trim().toUpperCase() ?? null;
                  const answerState = getReviewAnswerState(item);

                  const previousQuestion =
                    selectedFilteredIndex > 0
                      ? filteredReviewQuestions[selectedFilteredIndex - 1]
                      : null;
                  const nextQuestion =
                    selectedFilteredIndex >= 0 &&
                    selectedFilteredIndex < filteredReviewQuestions.length - 1
                      ? filteredReviewQuestions[selectedFilteredIndex + 1]
                      : null;

                  return (
                    <div
                      id="review-question-detail-panel"
                      className="border-t border-slate-200 bg-slate-50/45 px-4 py-5 dark:border-white/10 dark:bg-white/[0.015] sm:px-6"
                    >
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div className="text-[13px] font-black text-slate-900 dark:text-white">
                          Soru {questionIndex + 1} / {questions.length}
                        </div>

                        <span
                          className={[
                            "rounded-full px-2.5 py-1 text-[10.5px] font-black",
                            answerState === "correct"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : answerState === "wrong"
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                : "bg-slate-500/10 text-slate-500 dark:text-slate-400",
                          ].join(" ")}
                        >
                          {answerState === "correct"
                            ? "Doğru"
                            : answerState === "wrong"
                              ? "Yanlış"
                              : "Boş"}
                        </span>
                      </div>

                      <QuestionTextContent
                        text={item.question?.text || "Soru metni bulunamadı."}
                        options={item.question?.options}
                      />

                      <div className="mt-5 space-y-2.5">
                        {options.map((option) => {
                          const isCorrectOption =
                            correctAnswer !== null &&
                            option.key === correctAnswer;
                          const isSelectedOption =
                            selectedAnswer !== null &&
                            option.key === selectedAnswer;

                          return (
                            <div
                              key={option.key}
                              className={[
                                "flex items-start gap-3 rounded-xl border p-3.5",
                                isCorrectOption
                                  ? "border-emerald-500/40 bg-emerald-500/5"
                                  : isSelectedOption
                                    ? "border-rose-500/40 bg-rose-500/5"
                                    : "border-slate-200 bg-white dark:border-white/10 dark:bg-white/[0.03]",
                              ].join(" ")}
                            >
                              <span
                                className={[
                                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-bold",
                                  isCorrectOption
                                    ? "border-emerald-500 bg-emerald-500 text-white"
                                    : isSelectedOption
                                      ? "border-rose-500 bg-rose-500 text-white"
                                      : "border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-slate-950 dark:text-slate-300",
                                ].join(" ")}
                              >
                                {option.key}
                              </span>

                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium leading-6 text-slate-700 dark:text-slate-200">
                                  {option.text}
                                </div>

                                {(isCorrectOption || isSelectedOption) ? (
                                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-black uppercase tracking-wide">
                                    {isCorrectOption ? (
                                      <span className="text-emerald-600 dark:text-emerald-400">
                                        Doğru cevap
                                      </span>
                                    ) : null}

                                    {isSelectedOption ? (
                                      <span
                                        className={
                                          isCorrectOption
                                            ? "text-emerald-600 dark:text-emerald-400"
                                            : "text-rose-600 dark:text-rose-400"
                                        }
                                      >
                                        Senin cevabın
                                      </span>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
                          <div className="text-[10.5px] font-black uppercase tracking-[0.14em] text-slate-400">
                            Senin cevabın
                          </div>
                          <div className="mt-1 text-sm font-black text-slate-900 dark:text-white">
                            {selectedAnswer ?? "Boş"}
                          </div>
                        </div>

                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                          <div className="text-[10.5px] font-black uppercase tracking-[0.14em] text-emerald-600/70 dark:text-emerald-300/70">
                            Doğru cevap
                          </div>
                          <div className="mt-1 text-sm font-black text-emerald-700 dark:text-emerald-300">
                            {correctAnswer ?? "Belirtilmemiş"}
                          </div>
                        </div>
                      </div>

                      {item.question?.explanation?.trim() ? (
                        <div className="mt-4 overflow-hidden rounded-xl border border-[var(--ts-brand)]/20 bg-white dark:border-[var(--ts-brand)]/20 dark:bg-[var(--ts-surface)]">
                          <button
                            type="button"
                            onClick={() =>
                              setReviewExplanationOpen((current) => ({
                                ...current,
                                [item.question_id]:
                                  !current[item.question_id],
                              }))
                            }
                            className="flex min-h-11 w-full items-center justify-between gap-3 px-4 text-left text-sm font-black text-[var(--ts-brand-strong)] transition hover:bg-[var(--ts-brand-soft)]"
                            aria-expanded={Boolean(
                              reviewExplanationOpen[item.question_id]
                            )}
                            aria-controls={`question-explanation-${item.session_question_id}`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <Lightbulb size={16} />
                              {reviewExplanationOpen[item.question_id]
                                ? isBranchMock
                                  ? "Çözümü Gizle"
                                  : "Açıklamayı Gizle"
                                : isBranchMock
                                  ? "Çözümü Gör"
                                  : "Açıklamayı Gör"}
                            </span>

                            {reviewExplanationOpen[item.question_id] ? (
                              <ChevronUp size={18} />
                            ) : (
                              <ChevronDown size={18} />
                            )}
                          </button>

                          {reviewExplanationOpen[item.question_id] ? (
                            <div
                              id={`question-explanation-${item.session_question_id}`}
                              className="border-t border-[var(--ts-border)] bg-[var(--ts-brand-soft)]/45 px-5 py-4"
                            >
                              <SolutionTextContent text={item.question.explanation} />
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {answerState === "wrong" ? (
                        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                          Yanlış cevap test tamamlandığında Hata Defteri&apos;ne otomatik olarak işlenir.
                        </div>
                      ) : null}

                      <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-slate-200 pt-4 dark:border-white/10">
                        <button
                          type="button"
                          disabled={!previousQuestion}
                          onClick={() => {
                            if (!previousQuestion) return;
                            setSelectedReviewQuestionId(
                              previousQuestion.session_question_id
                            );
                            setReviewExplanationOpen({});
                          }}
                          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300"
                        >
                          <ArrowLeft size={15} />
                          Önceki Soru
                        </button>

                        <button
                          type="button"
                          disabled={!nextQuestion}
                          onClick={() => {
                            if (!nextQuestion) return;
                            setSelectedReviewQuestionId(
                              nextQuestion.session_question_id
                            );
                            setReviewExplanationOpen({});
                          }}
                          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] px-3 text-xs font-bold text-[var(--ts-brand-strong)] transition hover:border-[var(--ts-brand)]/35 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          Sonraki Soru
                          <ArrowRight size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })() : null}
              </>
            )}
          </section>
        </div>
      </div>
    );
  }

  /*
   * Oturum soru içermiyor.
   */
  if (questions.length === 0) {
    return (
      <div className="min-h-screen bg-[var(--ts-bg)] px-4 py-10">
        <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-white/10 dark:bg-slate-900">
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            Bu testte soru bulunamadı
          </h1>

          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Test oturumu oluşturulmuş ancak gösterilecek soru bulunmuyor.
          </p>

          <button
            type="button"
            onClick={() => void handleBack()}
            className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
          >
            {backLabel}
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

  const options = normalizeOptions(
    currentQuestion?.question?.options
  );

  const isLastQuestion =
    currentIndex === questions.length - 1;


  const timeIsCritical =
    remainingSeconds !== null && remainingSeconds <= 60;

  return (
    <div className="exam-protected-content min-h-screen select-none bg-[var(--ts-bg)] text-[var(--ts-text)] [&_input]:select-text [&_select]:select-text [&_textarea]:select-text [&_[contenteditable]]:select-text">
      <div className="mx-auto max-w-4xl px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 lg:px-8 xl:pb-8">
        <QuestionSolverHeader
          current={currentIndex + 1}
          total={questions.length}
          progress={currentProgress}
          onBack={() => void handleBack()}
          backDisabled={completing}
          timerText={remainingSeconds !== null ? formatTime(remainingSeconds) : formatTime(elapsedSeconds)}
          timerCritical={timeIsCritical}
          bookmarked={Boolean(currentQuestion && markedQuestions[currentQuestion.question_id])}
          bookmarkDisabled={completing}
          onToggleBookmark={currentQuestion ? () => toggleMarked(currentQuestion.question_id) : null}
          onOpenTools={() => setToolsOpen(true)}
        />

        <main className="exam-protected-content">
          <section>
            <div className="py-4 sm:py-6">
              <QuestionMetaBar
                examLabel={testSession.exam_type === "DKAB" ? "DKAB ÖABT" : testSession.exam_type}
                branchLabel={currentQuestion?.question?.subject ? examBranchDisplayName(testSession.exam_type, currentQuestion.question.subject) : null}
                compact
              />

              <div className="relative isolate">
                {sessionId && (
                  <div className="exam-question-watermark" aria-hidden="true">
                    <span>{authSession.user.email || sessionId}</span>
                  </div>
                )}
                <div className="relative z-10">
                  <QuestionTextContent
                    text={
                      currentQuestion?.question?.text ||
                      "Soru bulunamadı."
                    }
                  />
                </div>
              </div>

              <div className="mt-8">
                <QuestionOptions
                  options={options}
                  selectedKey={currentAnswer}
                  correctKey={currentQuestion ? solutions[currentQuestion.question_id]?.correct_answer ?? null : null}
                  locked={
                    completing ||
                    testSession.status !== "in_progress" ||
                    currentQuestion?.solution_revealed === true ||
                    Boolean(currentQuestion && solutions[currentQuestion.question_id])
                  }
                  onSelect={(key) => saveAnswer(key)}
                />
              </div>

              {currentAnswer &&
              isBranchTest &&
              !solutions[currentQuestion?.question_id ?? ""] ? (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => void revealSolution()}
                    disabled={saving || solutionLoading || completing}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[var(--ts-brand)]/25 bg-[var(--ts-brand-soft)] px-4 text-sm font-bold text-[var(--ts-brand-strong)] transition-colors hover:border-[var(--ts-brand)]/40 hover:bg-[var(--ts-brand-soft)]/80 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Lightbulb size={17} aria-hidden="true" />
                    {solutionLoading ? "Çözüm yükleniyor..." : currentQuestion?.solution_revealed ? "Çözümü Tekrar Gör" : "Çözümü Gör"}
                  </button>
                </div>
              ) : null}

              {reportOpen && (
                <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-500/20 dark:bg-rose-500/10">
                  <div className="flex items-start gap-3">
                    <CircleAlert size={18} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-300" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-black text-rose-800 dark:text-rose-200">Bu sorunda bir sorun mu var?</p>
                      <p className="mt-1 text-xs font-medium text-rose-700/80 dark:text-rose-200/80">Nedeni seç; soru admin incelemesine gönderilsin.</p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <select value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="min-h-10 flex-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-slate-700 outline-none focus:border-rose-400 dark:border-rose-400/20 dark:bg-slate-950 dark:text-slate-200">
                          <option>Hatalı bilgi veya cevap</option>
                          <option>Soru metni anlaşılmıyor</option>
                          <option>Şıklar veya biçim hatası</option>
                          <option>Diğer</option>
                        </select>
                        <button type="button" onClick={() => void reportCurrentQuestion()} disabled={reportSubmitting} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-black text-white transition hover:bg-rose-500 disabled:cursor-wait disabled:opacity-70">
                          {reportSubmitting && <Loader2 size={14} className="animate-spin" />}
                          Bildirimi gönder
                        </button>
                      </div>
                      {reportMessage && <p className="mt-2 text-xs font-bold text-rose-700 dark:text-rose-300">{reportMessage}</p>}
                    </div>
                  </div>
                </div>
              )}
              {!reportOpen && reportMessage && (
                <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">{reportMessage}</p>
              )}

              {noteOpen && currentQuestion && (
                <QuestionNotePad
                  key={`teosfer:soru-notu:${sessionId}:${currentQuestion.question_id}`}
                  storageKey={`teosfer:soru-notu:${sessionId}:${currentQuestion.question_id}`}
                  onClose={() => setNoteOpen(false)}
                />
              )}

              {annotationOpen && currentQuestion && (
                <QuestionAnnotationPad
                  key={`teosfer:kalem:${sessionId}:${currentQuestion.question_id}`}
                  storageKey={`teosfer:kalem:${sessionId}:${currentQuestion.question_id}`}
                  onClose={() => setAnnotationOpen(false)}
                />
              )}

              {solutionError && (
                <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                  {solutionError}
                </div>
              )}

              {currentQuestion && solutions[currentQuestion.question_id] && (() => {
                const solution = solutions[currentQuestion.question_id];
                const isCorrect = solution.is_correct === true;

                return (
                  <div className={`mt-6 rounded-2xl border p-5 ${isCorrect ? "border-emerald-200 bg-emerald-50 dark:border-emerald-500/20 dark:bg-emerald-500/10" : "border-red-200 bg-red-50 dark:border-red-500/20 dark:bg-red-500/10"}`}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className={`flex items-center gap-2 text-sm font-black ${isCorrect ? "text-emerald-800 dark:text-emerald-200" : "text-red-800 dark:text-red-200"}`}>
                        {isCorrect ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                        {isCorrect ? "Doğru cevap" : "Cevabın yanlış"}
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${isCorrect ? "bg-emerald-600 text-white" : "bg-red-600 text-white"}`}>
                        Doğru seçenek: {solution.correct_answer || "—"}
                      </span>
                    </div>

                    {solution.explanation?.trim() ? (
                      <div className="mt-4 rounded-xl bg-white/70 p-4 dark:bg-slate-950/30">
                        <div className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Açıklama</div>
                        <SolutionTextContent text={solution.explanation} className="mt-2 text-slate-700 dark:text-slate-200" />
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Bu soru için henüz açıklama eklenmemiş.</p>
                    )}

                    {!isCorrect && (
                      <div className="mt-4 text-xs font-bold text-red-700/80 dark:text-red-300/80">
                        Yanlış cevap test tamamlandığında Hata Defteri&apos;ne otomatik olarak işlenir.
                      </div>
                    )}
                  </div>
                );
              })()}

              {remainingSeconds !== null &&
                remainingSeconds <= 60 &&
                remainingSeconds > 0 && (
                  <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                    Sürenizin bitmesine{" "}
                    {formatTime(remainingSeconds)} kaldı.
                  </div>
                )}

              {error && (
                <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                  {error}
                </div>
              )}

              <QuestionSolverFooter
                keepFixedUntilDesktop
                secondary={{
                  label: "Önceki",
                  onClick: previousQuestion,
                  disabled: currentIndex === 0 || completing,
                  icon: ArrowLeft,
                }}
                primary={{
                  label: isLastQuestion ? (completing ? "Test tamamlanıyor..." : "Testi Bitir") : "Sonraki",
                  onClick: isLastQuestion ? () => setFinishConfirmOpen(true) : nextQuestion,
                  disabled: completing || (isLastQuestion && testSession.status !== "in_progress"),
                  icon: isLastQuestion ? Send : ArrowRight,
                }}
              />
            </div>
          </section>
        </main>
      </div>

      <BottomSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        title="Araçlar"
        description="Soru çözümünü bozmadan ihtiyacın olan aracı aç."
      >
        <div className="space-y-1">
          {currentQuestion && (
            <button
              type="button"
              onClick={() => { toggleMarked(currentQuestion.question_id); setToolsOpen(false); }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
            >
              <Bookmark size={18} fill={markedQuestions[currentQuestion.question_id] ? "currentColor" : "none"} className="text-[var(--ts-brand)]" />
              {markedQuestions[currentQuestion.question_id] ? "İşareti kaldır" : "İşaretle"}
            </button>
          )}
          <button type="button" onClick={() => { setNoteOpen(true); setAnnotationOpen(false); setToolsOpen(false); }} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]">
            <StickyNote size={18} className="text-[var(--ts-brand)]" /> Not
          </button>
          <button type="button" onClick={() => { setAnnotationOpen(true); setNoteOpen(false); setToolsOpen(false); }} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]">
            <PenLine size={18} className="text-[var(--ts-brand)]" /> Kalem
          </button>
          <button type="button" onClick={() => { setNavigatorOpen(true); setToolsOpen(false); }} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]">
            <ListFilter size={18} className="text-[var(--ts-brand)]" /> Soru Listesi
          </button>
          <button type="button" onClick={() => { setReportOpen(true); setReportMessage(""); setToolsOpen(false); }} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-rose-600 hover:bg-rose-500/[0.06] dark:text-rose-400">
            <CircleAlert size={18} /> Soruyu Bildir
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={navigatorOpen}
        onClose={() => setNavigatorOpen(false)}
        title="Soru Listesi"
        description={`${answeredCount} cevaplandı · ${questions.length - answeredCount} boş · ${markedCount} işaretli`}
      >
        <div className="grid grid-cols-5 gap-2.5 pb-1">
          {questions.map((question, index) => {
            const isCurrent = index === currentIndex;
            const isAnswered = Boolean(answers[question.question_id]);
            const isMarked = Boolean(markedQuestions[question.question_id]);
            return (
              <button
                key={question.session_question_id}
                type="button"
                onClick={() => { jumpToQuestion(index); setNavigatorOpen(false); }}
                className={[
                  "relative flex min-h-12 min-w-12 items-center justify-center rounded-xl border text-sm font-extrabold transition",
                  isCurrent
                    ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                    : isAnswered
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                      : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)]",
                ].join(" ")}
                aria-label={`Soru ${index + 1}${isMarked ? ", işaretli" : ""}`}
              >
                {index + 1}
                {isMarked ? <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-[var(--ts-surface)]" /> : null}
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {finishConfirmOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !completing) {
              setFinishConfirmOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-test-title"
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-slate-900 sm:p-7"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] dark:text-[var(--ts-brand-strong)]">
              <Send size={22} />
            </div>
            <h2 id="finish-test-title" className="mt-4 text-xl font-black text-slate-950 dark:text-white">
              Testi bitirmek istiyor musun?
            </h2>
            <p className="mt-2 text-sm font-medium leading-6 text-slate-500 dark:text-slate-400">
              Test tamamlandığında cevapların kilitlenir ve sonuç ekranı açılır.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-emerald-50 p-3 text-center dark:bg-emerald-500/10">
                <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">{answeredCount}</div>
                <div className="mt-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-700/60 dark:text-emerald-300/60">Cevaplandı</div>
              </div>
              <div className={`rounded-2xl p-3 text-center ${questions.length - answeredCount > 0 ? "bg-[var(--ts-brand-soft)] dark:bg-[var(--ts-brand-soft)]" : "bg-slate-50 dark:bg-white/5"}`}>
                <div className={`text-lg font-black ${questions.length - answeredCount > 0 ? "text-[var(--ts-brand)] dark:text-[var(--ts-brand)]" : "text-slate-600 dark:text-slate-300"}`}>{questions.length - answeredCount}</div>
                <div className="mt-0.5 text-[10px] font-black uppercase tracking-wide text-slate-400">Boş</div>
              </div>
              <div className="rounded-2xl bg-[var(--ts-brand-soft)] p-3 text-center dark:bg-[var(--ts-brand-soft)]">
                <div className="text-lg font-black text-[var(--ts-brand)] dark:text-[var(--ts-brand)]">{markedCount}</div>
                <div className="mt-0.5 text-[10px] font-black uppercase tracking-wide text-[var(--ts-brand)]/60 dark:text-[var(--ts-brand)]/60">İşaretli</div>
              </div>
            </div>

            {questions.length - answeredCount > 0 && (
              <div className="mt-4 rounded-xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] px-3.5 py-3 text-xs font-bold leading-5 text-[var(--ts-brand)] dark:border-[var(--ts-brand)]/20 dark:bg-[var(--ts-brand-soft)] dark:text-[var(--ts-brand)]">
                {questions.length - answeredCount} soru boş. İstersen teste dönüp bu soruları tamamlayabilirsin.
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFinishConfirmOpen(false)}
                disabled={completing}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-black text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-white/5"
              >
                Teste Dön
              </button>
              <button
                type="button"
                onClick={() => void completeTest("manual")}
                disabled={completing}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-3 text-sm font-black text-white transition hover:bg-[var(--ts-brand-pressed)] disabled:cursor-wait disabled:opacity-60"
              >
                {!completing && <CheckCircle2 size={16} />}
                {completing ? "Tamamlanıyor" : "Testi Bitir"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
