"use client";

import React, {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabaseClient";

type ExamType = "DHBT" | "MBSTS" | "DKAB";

interface SubjectRow {
  id: string;
  name: string;
  slug: string | null;
}

interface AdminProfile {
  role?: string | null;
}

interface EligibilityRow {
  exam_type: ExamType;
}

interface QuestionRow {
  id: string;
  subject: string | null;
  subject_id: string | null;
  topic: string | null;
  unit_name: string | null;
  text: string;
  options: unknown;
  correct_answer: string;
  explanation: string | null;
  difficulty: string | null;
  is_active: boolean;
  category: string | null;
  source_id: number | null;
  created_at: string;
  question_exam_eligibility?: EligibilityRow[];
}

type RawQuestionRow = Omit<QuestionRow, "question_exam_eligibility"> & {
  question_exam_eligibility?: EligibilityRow[] | null;
};

interface OptionItem {
  key: string;
  text: string;
}

interface QuestionForm {
  subjectId: string;
  topic: string;
  unitName: string;
  text: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  optionE: string;
  correctAnswer: string;
  explanation: string;
  difficulty: string;
  examTypes: ExamType[];
  isActive: boolean;
  sourceId: string;
}

type ModalMode = "create" | "edit" | null;

const EXAM_TYPES: ExamType[] = [
  "DHBT",
  "MBSTS",
  "DKAB",
];

const OPTION_KEYS = [
  "A",
  "B",
  "C",
  "D",
  "E",
] as const;

const PAGE_SIZE = 25;

const INITIAL_FORM: QuestionForm = {
  subjectId: "",
  topic: "",
  unitName: "",
  text: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  optionE: "",
  correctAnswer: "A",
  explanation: "",
  difficulty: "medium",
  examTypes: ["DHBT"],
  isActive: true,
  sourceId: "",
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (
    error &&
    typeof error === "object" &&
    "message" in error
  ) {
    const message = (error as { message?: unknown }).message;

    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  return fallback;
}

function getDifficultyLabel(
  value: string | null | undefined
) {
  switch ((value || "").toLowerCase()) {
    case "easy":
    case "kolay":
      return "Kolay";

    case "hard":
    case "zor":
      return "Zor";

    case "medium":
    case "orta":
      return "Orta";

    default:
      return value || "Belirtilmemiş";
  }
}

function getDifficultyClass(
  value: string | null | undefined
) {
  switch ((value || "").toLowerCase()) {
    case "easy":
    case "kolay":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";

    case "hard":
    case "zor":
      return "bg-red-500/10 text-red-400 border-red-500/20";

    case "medium":
    case "orta":
      return "bg-[#C1A15D]/10 text-[#C1A15D] border-[#C1A15D]/20";

    default:
      return "bg-white/5 text-slate-400 border-white/10";
  }
}

function getOptions(value: unknown): OptionItem[] {
  if (!value) {
    return [];
  }

  if (
    typeof value === "object" &&
    !Array.isArray(value) &&
    value !== null
  ) {
    return Object.entries(
      value as Record<string, unknown>
    )
      .map(([key, item]) => ({
        key: String(key),
        text:
          item === null ||
          item === undefined
            ? ""
            : String(item),
      }))
      .filter((item) => item.text.trim());
  }

  if (Array.isArray(value)) {
    return value
      .map((item, index) => {
        if (
          item &&
          typeof item === "object" &&
          !Array.isArray(item)
        ) {
          const objectItem =
            item as Record<string, unknown>;

          const key =
            objectItem.key ??
            objectItem.label ??
            objectItem.option ??
            String.fromCharCode(
              65 + index
            );

          const text =
            objectItem.text ??
            objectItem.value ??
            objectItem.content ??
            "";

          return {
            key: String(key),
            text: String(text),
          };
        }

        return {
          key: String.fromCharCode(
            65 + index
          ),
          text:
            item === null ||
            item === undefined
              ? ""
              : String(item),
        };
      })
      .filter((item) => item.text.trim());
  }

  return [];
}

function getFormOptions(form: QuestionForm) {
  return {
    A: form.optionA.trim(),
    B: form.optionB.trim(),
    C: form.optionC.trim(),
    D: form.optionD.trim(),
    E: form.optionE.trim(),
  };
}

function normalizeExamTypes(
  question: QuestionRow
): ExamType[] {
  const values =
    question.question_exam_eligibility?.map(
      (item) => item.exam_type
    ) || [];

  return values.filter((item) =>
    EXAM_TYPES.includes(item)
  );
}

export default function AdminSorularPage() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [loadingQuestions, setLoadingQuestions] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionRow | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [form, setForm] = useState<QuestionForm>(INITIAL_FORM);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [examType, setExamType] = useState<ExamType>("DHBT");
  const [subjectId, setSubjectId] = useState("");
  const [searchText, setSearchText] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [updatingQuestionId, setUpdatingQuestionId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadAuth = async () => {
      setAuthLoading(true);

      try {
        const {
          data: { user: currentUser },
          error: authError,
        } = await supabase.auth.getUser();

        if (!mounted) return;

        if (authError) {
          throw authError;
        }

        if (!currentUser) {
          setUser(null);
          setProfile(null);
          return;
        }

        setUser(currentUser);

        const {
          data: profileData,
          error: profileError,
        } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", currentUser.id)
          .maybeSingle();

        if (!mounted) return;

        if (profileError) {
          throw profileError;
        }

        setProfile(profileData as AdminProfile | null);
      } catch (err: unknown) {
        console.error("Auth/profile yükleme hatası:", err);
        if (mounted) {
          setError(
            getErrorMessage(
              err,
              "Oturum bilgileri yüklenirken hata oluştu."
            )
          );
        }
      } finally {
        if (mounted) {
          setAuthLoading(false);
        }
      }
    };

    loadAuth();

    return () => {
      mounted = false;
    };
  }, []);

  const fetchSubjects = useCallback(async () => {
    setLoadingSubjects(true);

    try {
      const { data, error: subjectsError } = await supabase
        .from("subjects")
        .select("id, name, slug")
        .order("name", { ascending: true });

      if (subjectsError) {
        throw subjectsError;
      }

      setSubjects((data || []) as SubjectRow[]);
    } catch (err: unknown) {
      console.error("Subjects yükleme hatası:", err);
      setError(
        getErrorMessage(
          err,
          "Branşlar yüklenirken hata oluştu."
        )
      );
    } finally {
      setLoadingSubjects(false);
    }
  }, []);

  const fetchQuestions = useCallback(
    async (targetPage: number, reset: boolean) => {
      if (!user) return;

      if (reset) {
        setLoadingQuestions(true);
      } else {
        setLoadingMore(true);
      }

      setError(null);

      try {
        const from = targetPage * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        let query = supabase
          .from("questions")
          .select(
            `
              id,
              subject,
              subject_id,
              topic,
              unit_name,
              text,
              options,
              correct_answer,
              explanation,
              difficulty,
              is_active,
              category,
              source_id,
              created_at,
              question_exam_eligibility!inner (
                exam_type
              )
            `,
            { count: "exact" }
          )
          .eq("question_exam_eligibility.exam_type", examType);

        if (subjectId) {
          query = query.eq("subject_id", subjectId);
        }

        if (activeOnly) {
          query = query.eq("is_active", true);
        }

        if (appliedSearch.trim()) {
          query = query.ilike("text", `%${appliedSearch.trim()}%`);
        }

        query = query
          .order("created_at", { ascending: false })
          .range(from, to);

        const { data, error: questionsError, count } = await query;

        if (questionsError) {
          throw questionsError;
        }

        const normalized = ((data || []) as RawQuestionRow[]).map(
          (item): QuestionRow => ({
            ...item,
            question_exam_eligibility:
              item.question_exam_eligibility || [],
          })
        );

        setTotalCount(count || 0);
        setPage(targetPage);

        if (reset) {
          setQuestions(normalized);
        } else {
          setQuestions((previous) => {
            const existingIds = new Set(previous.map((item) => item.id));
            const uniqueItems = normalized.filter((item) => !existingIds.has(item.id));
            return [...previous, ...uniqueItems];
          });
        }
      } catch (err: unknown) {
        console.error("Question yükleme hatası:", err);
        setError(
          getErrorMessage(
            err,
            "Sorular yüklenirken hata oluştu."
          )
        );
      } finally {
        if (reset) {
          setLoadingQuestions(false);
        } else {
          setLoadingMore(false);
        }
      }
    },
    [user, examType, subjectId, activeOnly, appliedSearch]
  );

  useEffect(() => {
    if (!user || profile?.role !== "admin") {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void fetchSubjects();
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [user, profile, fetchSubjects]);

  useEffect(() => {
    if (!user || profile?.role !== "admin") {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void fetchQuestions(0, true);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    user,
    profile,
    examType,
    subjectId,
    activeOnly,
    appliedSearch,
    fetchQuestions,
  ]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedSearch(searchText.trim());
  };

  const handleLoadMore = async () => {
    if (loadingMore || loadingQuestions || updatingQuestionId) {
      return;
    }

    if (questions.length >= totalCount) {
      return;
    }

    await fetchQuestions(page + 1, false);
  };

  const handleRefresh = async () => {
    if (!user || profile?.role !== "admin") {
      return;
    }

    setRefreshing(true);
    try {
      await fetchQuestions(0, true);
    } finally {
      setRefreshing(false);
    }
  };

  const toggleQuestionActive = async (question: QuestionRow) => {
    if (updatingQuestionId) {
      return;
    }

    const nextActive = !question.is_active;
    setUpdatingQuestionId(question.id);
    setError(null);

    try {
      const { error: updateError } = await supabase
        .from("questions")
        .update({ is_active: nextActive })
        .eq("id", question.id);

      if (updateError) {
        throw updateError;
      }

      setSelectedQuestion((current) => {
        if (!current || current.id !== question.id) {
          return current;
        }
        return { ...current, is_active: nextActive };
      });

      await fetchQuestions(0, true);
    } catch (err: unknown) {
      console.error("Question status update hatası:", err);
      setError(
        getErrorMessage(
          err,
          "Sorunun durumu güncellenirken hata oluştu."
        )
      );
    } finally {
      setUpdatingQuestionId(null);
    }
  };

  const updateForm = (
    field: keyof QuestionForm,
    value: string | boolean | ExamType[]
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const toggleFormExam = (exam: ExamType) => {
    setForm((current) => {
      const exists = current.examTypes.includes(exam);

      if (exists) {
        if (current.examTypes.length === 1) {
          return current;
        }
        return {
          ...current,
          examTypes: current.examTypes.filter((item) => item !== exam),
        };
      }

      return {
        ...current,
        examTypes: [...current.examTypes, exam],
      };
    });
  };

  const openCreateModal = () => {
    setForm({
      ...INITIAL_FORM,
      subjectId: subjectId || "",
      examTypes: [examType],
    });

    setFormError(null);
    setSelectedQuestion(null);
    setModalMode("create");
  };

  const openEditModal = (question: QuestionRow) => {
    const options = getOptions(question.options);

    const getOptionText = (key: string) =>
      options.find((item) => item.key.toUpperCase() === key)?.text || "";

    const eligibility = normalizeExamTypes(question);

    setForm({
      subjectId: question.subject_id || "",
      topic: question.topic || "",
      unitName: question.unit_name || "",
      text: question.text || "",
      optionA: getOptionText("A"),
      optionB: getOptionText("B"),
      optionC: getOptionText("C"),
      optionD: getOptionText("D"),
      optionE: getOptionText("E"),
      correctAnswer: String(question.correct_answer || "A").toUpperCase(),
      explanation: question.explanation || "",
      difficulty: question.difficulty || "medium",
      examTypes: eligibility.length > 0 ? eligibility : [examType],
      isActive: question.is_active,
      sourceId: question.source_id !== null ? String(question.source_id) : "",
    });

    setFormError(null);
    setSelectedQuestion(question);
    setModalMode("edit");
  };

  const closeFormModal = () => {
    if (formLoading) {
      return;
    }

    setModalMode(null);
    setFormError(null);
    setSelectedQuestion(null);
    setForm(INITIAL_FORM);
  };

  const validateForm = () => {
    const options = getFormOptions(form);

    if (!form.subjectId) {
      return "Branş seçmelisiniz.";
    }

    if (!form.text.trim()) {
      return "Soru metni boş bırakılamaz.";
    }

    for (const key of OPTION_KEYS) {
      if (!options[key]) {
        return `${key} şıkkı boş bırakılamaz.`;
      }
    }

    if (!(OPTION_KEYS as readonly string[]).includes(form.correctAnswer)) {
      return "Geçerli bir doğru cevap seçmelisiniz.";
    }

    if (form.examTypes.length === 0) {
      return "En az bir sınav seçmelisiniz.";
    }

    if (form.sourceId.trim()) {
      const sourceNumber = Number(form.sourceId);
      if (!Number.isInteger(sourceNumber)) {
        return "Source ID tam sayı olmalıdır.";
      }
    }

    return null;
  };

  const handleSaveQuestion = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const validationError = validateForm();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormLoading(true);
    setFormError(null);
    setError(null);

    try {
      if (modalMode === "edit" && !selectedQuestion) {
        throw new Error("Düzenlenecek soru bulunamadı.");
      }

      const options = getFormOptions(form);
      const sourceId = form.sourceId.trim() ? Number(form.sourceId) : null;

      const payload: Record<string, unknown> = {
        subject_id: form.subjectId,
        topic: form.topic.trim() || null,
        unit_name: form.unitName.trim() || null,
        text: form.text.trim(),
        options,
        correct_answer: form.correctAnswer,
        explanation: form.explanation.trim() || null,
        difficulty: form.difficulty,
        is_active: form.isActive,
        source_id: sourceId,
      };

      const questionId =
        modalMode === "edit" && selectedQuestion
          ? selectedQuestion.id
          : null;

      const { error: saveError } = await supabase.rpc(
        "admin_save_question",
        {
          p_question_id: questionId,
          p_payload: payload,
          p_exam_types: form.examTypes,
        }
      );

      if (saveError) {
        throw saveError;
      }

      await fetchQuestions(0, true);

      setModalMode(null);
      setSelectedQuestion(null);
      setFormError(null);
      setForm(INITIAL_FORM);
    } catch (err: unknown) {
      console.error("Soru kaydetme hatası:", err);
      setFormError(
        getErrorMessage(
          err,
          "Soru kaydedilirken bir hata oluştu."
        )
      );
    } finally {
      setFormLoading(false);
    }
  };

  const currentSubjectName = useMemo(() => {
    if (!subjectId) {
      return "Tüm branşlar";
    }

    return (
      subjects.find((item) => item.id === subjectId)?.name || "Seçili branş"
    );
  }, [subjects, subjectId]);

  const hasMore = questions.length < totalCount;

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#07111f] flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Yetki kontrol ediliyor...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#07111f] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
          <AlertCircle className="mx-auto mb-4 h-10 w-10 text-[#C1A15D]" />
          <h1 className="text-xl font-semibold text-white">Oturum gerekli</h1>
          <p className="mt-2 text-sm text-slate-400">
            Bu sayfaya erişebilmek için giriş yapmalısınız.
          </p>
        </div>
      </div>
    );
  }

  if (profile?.role !== "admin") {
    return (
      <div className="min-h-screen bg-[#07111f] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
          <AlertCircle className="mx-auto mb-4 h-10 w-10 text-red-400" />
          <h1 className="text-xl font-semibold text-white">Yetkisiz erişim</h1>
          <p className="mt-2 text-sm text-slate-400">
            Soru yönetimi yalnızca admin kullanıcılar tarafından kullanılabilir.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07111f] text-white">
      <div className="mx-auto max-w-[1600px] px-6 py-8 lg:px-8">
        {/* HEADER */}
        <div className="mb-8 flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="rounded-full border border-[#C1A15D]/20 bg-[#C1A15D]/10 px-3 py-1 text-xs font-medium text-[#C1A15D]">
                ADMIN
              </span>
              <span className="text-xs text-slate-500">Soru Havuzu</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-white">
              Soru Yönetimi
            </h1>

            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
              Merkezi soru havuzundaki soruları sınav, branş ve durum bazında yönetin.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={
                refreshing ||
                loadingQuestions ||
                !!updatingQuestionId ||
                formLoading
              }
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm font-medium text-slate-200 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
              Yenile
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              disabled={formLoading}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#C1A15D] px-4 text-sm font-semibold text-slate-950 transition hover:bg-[#b0914d]/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Yeni Soru
            </button>
          </div>
        </div>

        {/* ERROR */}
        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-red-300">
                İşlem sırasında hata oluştu
              </p>
              <p className="mt-1 break-words text-sm text-red-200/70">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-300/70 transition hover:text-red-200"
              aria-label="Hatayı kapat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* FILTERS */}
        <div className="mb-6 rounded-2xl border border-white/10 bg-white/[0.025] p-5">
          <div className="mb-4 flex items-center gap-2">
            <Filter className="h-4 w-4 text-[#C1A15D]" />
            <span className="text-sm font-semibold text-white">Filtreler</span>
          </div>

          <div className="grid gap-4 lg:grid-cols-4">
            {/* EXAM */}
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
                Sınav
              </label>
              <div className="relative">
                <select
                  value={examType}
                  onChange={(e) => setExamType(e.target.value as ExamType)}
                  className="h-11 w-full appearance-none rounded-xl border border-white/10 bg-[#0b1728] px-3 pr-10 text-sm text-white outline-none transition focus:border-[#C1A15D]/40"
                >
                  {EXAM_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              </div>
            </div>

            {/* SUBJECT */}
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
                Branş
              </label>
              <div className="relative">
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  disabled={loadingSubjects}
                  className="h-11 w-full appearance-none rounded-xl border border-white/10 bg-[#0b1728] px-3 pr-10 text-sm text-white outline-none transition focus:border-[#C1A15D]/40 disabled:opacity-60"
                >
                  <option value="">Tüm branşlar</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              </div>
            </div>

            {/* SEARCH */}
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
                Soru ara
              </label>
              <form onSubmit={handleSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Soru metninde ara..."
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0b1728] pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#C1A15D]/40"
                  />
                </div>
                <button
                  type="submit"
                  className="h-11 rounded-xl border border-[#C1A15D]/20 bg-[#C1A15D]/10 px-4 text-sm font-medium text-[#C1A15D] transition hover:bg-[#b0914d]/15"
                >
                  Ara
                </button>
              </form>
            </div>

            {/* STATUS */}
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
                Durum
              </label>
              <button
                type="button"
                onClick={() => setActiveOnly((curr) => !curr)}
                className={`flex h-11 w-full items-center justify-between rounded-xl border px-3 text-sm transition ${
                  activeOnly
                    ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
                    : "border-white/10 bg-[#0b1728] text-slate-300"
                }`}
              >
                <span className="flex items-center gap-2">
                  {activeOnly ? (
                    <Eye className="h-4 w-4" />
                  ) : (
                    <EyeOff className="h-4 w-4" />
                  )}
                  {activeOnly ? "Sadece aktif" : "Aktif + pasif"}
                </span>
                {activeOnly && <Check className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* SUMMARY */}
        <div className="mb-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <p className="text-xs uppercase tracking-wide text-slate-500">Toplam soru</p>
            <p className="mt-2 text-2xl font-bold text-white">
              {totalCount.toLocaleString("tr-TR")}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {examType} · {currentSubjectName}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <p className="text-xs uppercase tracking-wide text-slate-500">Listelenen</p>
            <p className="mt-2 text-2xl font-bold text-white">
              {questions.length.toLocaleString("tr-TR")}
            </p>
            <p className="mt-1 text-xs text-slate-500">Bu ekranda yüklenen kayıtlar</p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <p className="text-xs uppercase tracking-wide text-slate-500">Sayfa</p>
            <p className="mt-2 text-2xl font-bold text-white">
              {totalCount === 0 ? 0 : page + 1}
            </p>
            <p className="mt-1 text-xs text-slate-500">{PAGE_SIZE} kayıt / sayfa</p>
          </div>
        </div>

        {/* QUESTION LIST */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">
          <div className="border-b border-white/10 px-5 py-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">Soru Havuzu</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Merkezi soru havuzundaki kayıtlar
                </p>
              </div>

              {appliedSearch && (
                <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-400">
                  Arama: <span className="text-slate-200">“{appliedSearch}”</span>
                </div>
              )}
            </div>
          </div>

          {loadingQuestions ? (
            <div className="flex min-h-[320px] items-center justify-center">
              <div className="flex items-center gap-3 text-sm text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
                Sorular yükleniyor...
              </div>
            </div>
          ) : questions.length === 0 ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center px-6 text-center">
              <div className="mb-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <Search className="h-7 w-7 text-slate-500" />
              </div>
              <h3 className="text-base font-semibold text-white">Soru bulunamadı</h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
                Seçtiğiniz sınav, branş, durum veya arama kriterlerine uygun soru bulunmuyor.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {questions.map((question, index) => {
                const absoluteIndex = page * PAGE_SIZE + index + 1;
                const isUpdating = updatingQuestionId === question.id;

                return (
                  <div
                    key={question.id}
                    className="group p-5 transition hover:bg-white/[0.025]"
                  >
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="mb-3 flex flex-wrap items-center gap-2">
                          <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-400">
                            #{absoluteIndex}
                          </span>

                          {question.subject && (
                            <span className="rounded-lg border border-[#C1A15D]/10 bg-[#C1A15D]/5 px-2 py-1 text-[11px] text-[#C1A15D]">
                              {question.subject}
                            </span>
                          )}

                          {question.topic && (
                            <span className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-slate-400">
                              {question.topic}
                            </span>
                          )}

                          <span
                            className={`rounded-lg border px-2 py-1 text-[11px] ${getDifficultyClass(
                              question.difficulty
                            )}`}
                          >
                            {getDifficultyLabel(question.difficulty)}
                          </span>

                          {question.is_active ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[11px] font-medium text-emerald-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/20 bg-red-400/10 px-2 py-1 text-[11px] font-medium text-red-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                              Pasif
                            </span>
                          )}
                        </div>

                        <p className="line-clamp-3 text-sm leading-6 text-slate-200">
                          {question.text}
                        </p>

                        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>
                            Sınav: <span className="text-slate-300">{examType}</span>
                          </span>
                          <span className="text-slate-700">•</span>
                          <span>
                            ID:{" "}
                            <span className="font-mono text-slate-400">
                              {question.id.slice(0, 8)}
                            </span>
                          </span>
                          {question.source_id !== null && (
                            <>
                              <span className="text-slate-700">•</span>
                              <span>
                                Source:{" "}
                                <span className="text-slate-300">
                                  {question.source_id}
                                </span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 xl:justify-end">
                        <button
                          type="button"
                          onClick={() => setSelectedQuestion(question)}
                          className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                        >
                          <Eye className="h-4 w-4" />
                          İncele
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditModal(question)}
                          className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#C1A15D]/15 bg-[#C1A15D]/5 px-3 text-xs font-medium text-[#C1A15D] transition hover:bg-[#b0914d]/10"
                        >
                          <Edit3 className="h-4 w-4" />
                          Düzenle
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleQuestionActive(question)}
                          disabled={isUpdating}
                          className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                            question.is_active
                              ? "border-red-400/20 bg-red-400/10 text-red-300 hover:bg-red-400/15"
                              : "border-emerald-400/20 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/15"
                          }`}
                        >
                          {isUpdating ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : question.is_active ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Check className="h-4 w-4" />
                          )}
                          {isUpdating
                            ? "Güncelleniyor..."
                            : question.is_active
                            ? "Pasife Al"
                            : "Aktifleştir"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* PAGINATION */}
          {!loadingQuestions && questions.length > 0 && (
            <div className="border-t border-white/10 p-5">
              <div className="flex flex-col items-center gap-3">
                <div className="text-xs text-slate-500">
                  {questions.length} / {totalCount} soru gösteriliyor
                </div>

                {hasMore ? (
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore || !!updatingQuestionId}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-5 text-sm font-medium text-slate-200 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loadingMore ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Yükleniyor...
                      </>
                    ) : (
                      <>
                        Daha Fazla Göster
                        <ChevronRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/10 bg-emerald-400/5 px-4 py-2 text-xs text-emerald-300">
                    <Check className="h-4 w-4" />
                    Tüm sorular yüklendi
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* DETAIL MODAL */}
      {selectedQuestion && modalMode === null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedQuestion(null);
            }
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b1728] shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  {normalizeExamTypes(selectedQuestion).map((type) => (
                    <span
                      key={type}
                      className="rounded-lg border border-[#C1A15D]/10 bg-[#C1A15D]/5 px-2 py-1 text-[11px] text-[#C1A15D]"
                    >
                      {type}
                    </span>
                  ))}
                  {selectedQuestion.is_active ? (
                    <span className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[11px] text-emerald-300">
                      Aktif
                    </span>
                  ) : (
                    <span className="rounded-lg border border-red-400/20 bg-red-400/10 px-2 py-1 text-[11px] text-red-300">
                      Pasif
                    </span>
                  )}
                </div>

                <h2 className="text-lg font-semibold text-white">Soru Detayı</h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedQuestion(null)}
                className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.05] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-6">
              <div className="space-y-6">
                <section>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Soru
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.025] p-5">
                    <p className="text-sm leading-7 text-slate-100">
                      {selectedQuestion.text}
                    </p>
                  </div>
                </section>

                <section>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Şıklar
                  </div>
                  <div className="space-y-2">
                    {getOptions(selectedQuestion.options).map((option) => {
                      const isCorrect =
                        option.key.toUpperCase() ===
                        String(selectedQuestion.correct_answer).toUpperCase();

                      return (
                        <div
                          key={`${selectedQuestion.id}-${option.key}`}
                          className={`flex gap-3 rounded-xl border p-4 ${
                            isCorrect
                              ? "border-emerald-400/20 bg-emerald-400/5"
                              : "border-white/10 bg-white/[0.02]"
                          }`}
                        >
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                              isCorrect
                                ? "bg-emerald-400/15 text-emerald-300"
                                : "bg-white/[0.05] text-slate-400"
                            }`}
                          >
                            {option.key}
                          </div>

                          <div className="flex min-w-0 flex-1 items-center justify-between gap-4">
                            <p className="text-sm leading-6 text-slate-200">
                              {option.text}
                            </p>
                            {isCorrect && (
                              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-300">
                                <Check className="h-4 w-4" />
                                Doğru
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Açıklama
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.025] p-5">
                    {selectedQuestion.explanation ? (
                      <p className="text-sm leading-7 text-slate-300">
                        {selectedQuestion.explanation}
                      </p>
                    ) : (
                      <p className="text-sm text-slate-500">Açıklama bulunmuyor.</p>
                    )}
                  </div>
                </section>

                <section>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Bilgiler
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                      <div className="text-xs text-slate-500">Branş</div>
                      <div className="mt-1 text-sm text-slate-300">
                        {selectedQuestion.subject || "Yok"}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                      <div className="text-xs text-slate-500">Konu</div>
                      <div className="mt-1 text-sm text-slate-300">
                        {selectedQuestion.topic || "Yok"}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                      <div className="text-xs text-slate-500">Ünite</div>
                      <div className="mt-1 text-sm text-slate-300">
                        {selectedQuestion.unit_name || "Yok"}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                      <div className="text-xs text-slate-500">Zorluk</div>
                      <div className="mt-1 text-sm text-slate-300">
                        {getDifficultyLabel(selectedQuestion.difficulty)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                      <div className="text-xs text-slate-500">Category</div>
                      <div className="mt-1 break-all text-sm text-slate-300">
                        {selectedQuestion.category || "Yok"}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                      <div className="text-xs text-slate-500">Source ID</div>
                      <div className="mt-1 text-sm text-slate-300">
                        {selectedQuestion.source_id ?? "Yok"}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:col-span-2">
                      <div className="text-xs text-slate-500">Soru ID</div>
                      <div className="mt-1 break-all font-mono text-xs text-slate-300">
                        {selectedQuestion.id}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-white/10 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-slate-500">
                Soru durumunu veya içeriğini değiştirebilirsiniz.
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(selectedQuestion)}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#C1A15D]/15 bg-[#C1A15D]/5 px-4 text-sm font-medium text-[#C1A15D] transition hover:bg-[#b0914d]/10"
                >
                  <Edit3 className="h-4 w-4" />
                  Düzenle
                </button>

                <button
                  type="button"
                  onClick={() => toggleQuestionActive(selectedQuestion)}
                  disabled={updatingQuestionId === selectedQuestion.id}
                  className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium transition disabled:opacity-50 ${
                    selectedQuestion.is_active
                      ? "border-red-400/20 bg-red-400/10 text-red-300 hover:bg-red-400/15"
                      : "border-emerald-400/20 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/15"
                  }`}
                >
                  {updatingQuestionId === selectedQuestion.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : selectedQuestion.is_active ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {selectedQuestion.is_active ? "Pasife Al" : "Aktifleştir"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {modalMode !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !formLoading) {
              closeFormModal();
            }
          }}
        >
          <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b1728] shadow-2xl">
            {/* HEADER */}
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
              <div>
                <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#C1A15D]/15 bg-[#C1A15D]/5 px-3 py-1 text-[11px] font-medium text-[#C1A15D]">
                  {modalMode === "create" ? (
                    <>
                      <Plus className="h-3.5 w-3.5" />
                      Yeni Kayıt
                    </>
                  ) : (
                    <>
                      <Edit3 className="h-3.5 w-3.5" />
                      Düzenleme
                    </>
                  )}
                </div>

                <h2 className="text-xl font-semibold text-white">
                  {modalMode === "create" ? "Yeni Soru Ekle" : "Soruyu Düzenle"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Soru havuzuna kayıt oluşturun ve hangi sınavlarda kullanılacağını belirleyin.
                </p>
              </div>

              <button
                type="button"
                onClick={closeFormModal}
                disabled={formLoading}
                className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.05] hover:text-white disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* FORM */}
            <form onSubmit={handleSaveQuestion} className="overflow-y-auto">
              <div className="space-y-7 px-6 py-6">
                {formError && (
                  <div className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                    <div className="text-sm text-red-200/80">{formError}</div>
                  </div>
                )}

                {/* BASIC */}
                <section>
                  <div className="mb-4">
                    <h3 className="text-sm font-semibold text-white">Soru Bilgileri</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Soru kaydının temel sınıflandırması.
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
                        Branş
                      </label>
                      <select
                        value={form.subjectId}
                        onChange={(e) => updateForm("subjectId", e.target.value)}
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#07111f] px-3 text-sm text-white outline-none focus:border-[#C1A15D]/40"
                      >
                        <option value="">Branş seçin</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
                        Zorluk
                      </label>
                      <select
                        value={form.difficulty}
                        onChange={(e) => updateForm("difficulty", e.target.value)}
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#07111f] px-3 text-sm text-white outline-none focus:border-[#C1A15D]/40"
                      >
                        <option value="easy">Kolay</option>
                        <option value="medium">Orta</option>
                        <option value="hard">Zor</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
                        Konu
                      </label>
                      <input
                        type="text"
                        value={form.topic}
                        onChange={(e) => updateForm("topic", e.target.value)}
                        placeholder="Örn. Yahudilik"
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#07111f] px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#C1A15D]/40"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
                        Ünite
                      </label>
                      <input
                        type="text"
                        value={form.unitName}
                        onChange={(e) => updateForm("unitName", e.target.value)}
                        placeholder="İsteğe bağlı"
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#07111f] px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#C1A15D]/40"
                      />
                    </div>
                  </div>
                </section>

                {/* EXAMS */}
                <section>
                  <div className="mb-4">
                    <h3 className="text-sm font-semibold text-white">Sınav Uygunluğu</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Soru hangi sınavların soru havuzunda kullanılabilir?
                    </p>
                  </div>

                  <div className="grid gap-3 md:grid-cols-3">
                    {EXAM_TYPES.map((type) => {
                      const selected = form.examTypes.includes(type);

                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => toggleFormExam(type)}
                          className={`flex items-center justify-between rounded-xl border px-4 py-4 text-sm transition ${
                            selected
                              ? "border-[#C1A15D]/30 bg-[#C1A15D]/10 text-[#C1A15D]"
                              : "border-white/10 bg-white/[0.02] text-slate-400 hover:bg-white/[0.04]"
                          }`}
                        >
                          <span className="font-semibold">{type}</span>
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-lg border ${
                              selected
                                ? "border-[#C1A15D]/30 bg-[#C1A15D]/15"
                                : "border-white/10 bg-white/[0.03]"
                            }`}
                          >
                            {selected && <Check className="h-4 w-4" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* QUESTION */}
                <section>
                  <div className="mb-4">
                    <h3 className="text-sm font-semibold text-white">Soru Metni</h3>
                  </div>

                  <textarea
                    value={form.text}
                    onChange={(e) => updateForm("text", e.target.value)}
                    rows={6}
                    placeholder="Soru metnini yazın..."
                    className="w-full resize-y rounded-xl border border-white/10 bg-[#07111f] px-4 py-3 text-sm leading-6 text-white outline-none placeholder:text-slate-600 focus:border-[#C1A15D]/40"
                  />

                  <p className="mt-2 text-xs text-slate-600">
                    Aynı soru metni havuzda bulunuyorsa kayıt engellenir.
                  </p>
                </section>

                {/* OPTIONS */}
                <section>
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-white">Şıklar</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        A–E şıklarının tamamı zorunludur.
                      </p>
                    </div>

                    <div className="rounded-lg border border-emerald-400/15 bg-emerald-400/5 px-3 py-1.5 text-xs text-emerald-300">
                      Doğru cevap: <strong>{form.correctAnswer}</strong>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    {[
                      ["A", "optionA"],
                      ["B", "optionB"],
                      ["C", "optionC"],
                      ["D", "optionD"],
                      ["E", "optionE"],
                    ].map(([letter, field]) => (
                      <div
                        key={letter}
                        className="rounded-xl border border-white/10 bg-white/[0.02] p-3"
                      >
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => updateForm("correctAnswer", letter)}
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold transition ${
                              form.correctAnswer === letter
                                ? "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30"
                                : "bg-white/[0.04] text-slate-400 hover:bg-white/[0.08]"
                            }`}
                          >
                            {letter}
                          </button>

                          <input
                            type="text"
                            value={form[field as keyof QuestionForm] as string}
                            onChange={(e) =>
                              updateForm(
                                field as keyof QuestionForm,
                                e.target.value
                              )
                            }
                            placeholder={`${letter} şıkkı`}
                            className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#07111f] px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#C1A15D]/40"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* EXPLANATION */}
                <section>
                  <div className="mb-4">
                    <h3 className="text-sm font-semibold text-white">Açıklama</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Öğrenciye gösterilecek çözüm/açıklama.
                    </p>
                  </div>

                  <textarea
                    value={form.explanation}
                    onChange={(e) => updateForm("explanation", e.target.value)}
                    rows={5}
                    placeholder="Açıklama isteğe bağlıdır..."
                    className="w-full resize-y rounded-xl border border-white/10 bg-[#07111f] px-4 py-3 text-sm leading-6 text-white outline-none placeholder:text-slate-600 focus:border-[#C1A15D]/40"
                  />
                </section>

                {/* PUBLICATION */}
                <section>
                  <div className="mb-4">
                    <h3 className="text-sm font-semibold text-white">Yayın Ayarları</h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => updateForm("isActive", !form.isActive)}
                      className={`flex min-h-[72px] items-center justify-between rounded-xl border px-4 text-left transition ${
                        form.isActive
                          ? "border-emerald-400/20 bg-emerald-400/5"
                          : "border-red-400/20 bg-red-400/5"
                      }`}
                    >
                      <div>
                        <p
                          className={`text-sm font-semibold ${
                            form.isActive ? "text-emerald-300" : "text-red-300"
                          }`}
                        >
                          {form.isActive ? "Aktif" : "Pasif"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {form.isActive
                            ? "Soru sistem tarafından kullanılabilir."
                            : "Soru havuzda tutulur ancak kullanılmaz."}
                        </p>
                      </div>

                      {form.isActive ? (
                        <Eye className="h-5 w-5 text-emerald-300" />
                      ) : (
                        <EyeOff className="h-5 w-5 text-red-300" />
                      )}
                    </button>

                    <div>
                      <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
                        Source ID
                      </label>
                      <input
                        type="number"
                        value={form.sourceId}
                        onChange={(e) => updateForm("sourceId", e.target.value)}
                        placeholder="İsteğe bağlı"
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#07111f] px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#C1A15D]/40"
                      />
                    </div>
                  </div>
                </section>
              </div>

              {/* FOOTER */}
              <div className="flex flex-col gap-3 border-t border-white/10 bg-[#091524] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-500">
                  {modalMode === "create"
                    ? "Soru kaydedildiğinde merkezi soru havuzuna eklenir."
                    : "Değişiklikler mevcut soru kaydına uygulanır."}
                </p>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={closeFormModal}
                    disabled={formLoading}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm font-medium text-slate-300 transition hover:bg-white/[0.08] disabled:opacity-50"
                  >
                    Vazgeç
                  </button>

                  <button
                    type="submit"
                    disabled={formLoading}
                    className="inline-flex h-10 min-w-[150px] items-center justify-center gap-2 rounded-xl bg-[#C1A15D] px-5 text-sm font-semibold text-slate-950 transition hover:bg-[#b0914d]/20 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {formLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Kaydediliyor...
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        {modalMode === "create"
                          ? "Soruyu Kaydet"
                          : "Değişiklikleri Kaydet"}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}