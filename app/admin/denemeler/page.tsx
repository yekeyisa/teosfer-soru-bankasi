"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  PlusCircle,
  Trash2,
  Search,
  Loader2,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Check,
  Database,
  RefreshCw,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";

interface ExamTemplate {
  id: string;
  title: string;
  category: string | null;
  exam_type: string | null;
  description: string | null;
  duration_minutes: number | null;
  total_questions: number | null;
  credit_cost: number | null;
  is_active: boolean;
  created_at: string;
}

interface BlueprintRow {
  id: string;
  exam_type: string;
  year: number;
  name: string;
  total_questions: number;
  is_active: boolean;
}

interface ExamTest {
  id: string;
  blueprint_id: string | null;
  test_no: number;
  title: string;
  is_active: boolean;
  is_free: boolean;
  credit_cost: number;
  test_type: "blueprint" | "branch";
  exam_type: string | null;
  subject_id: string | null;
  category_id: string | null;
  created_at: string;
  updated_at: string;
}

interface QuestionRow {
  id: string;
  text: string;
  subject: string;
  subject_id: string | null;
  category: string;
}

interface TemplateQuestionLink {
  id: string;
  template_id: string;
  question_id: string;
  order_no: number | null;
  questions: QuestionRow | null;
}

interface TestQuestionLink {
  id: string;
  exam_test_id: string;
  question_id: string;
  order_no: number;
  questions: QuestionRow | null;
}

interface SubjectRow {
  id: string;
  name: string;
  slug: string;
}

interface TestCategoryRow {
  id: string;
  name: string;
  slug: string;
  scope:
    | "general_exam"
    | "branch_exam"
    | "branch_test";
  exam_type: string | null;
  is_active: boolean;
  sort_order: number;
  selection_mode:
    | "difficulty"
    | "mixed"
    | "tags"
    | "difficulty_and_tags";
  difficulty: string | null;
  required_tags: string[] | null;
  easy_percentage: number | null;
  medium_percentage: number | null;
  hard_percentage: number | null;
}

interface BranchCapacityRow {
  difficulty: string;
  needed: number;
  available: number;
  missing: number;
}

interface GenerateExamTestsRow {
  exam_test_id: string;
  test_no: number;
  title: string;
  question_count: number;
}

interface GeneralExamCapacityRow {
  section_name: string;
  topic_name: string;
  mapped_subjects: string;
  percentage: number;
  per_test: number;
  needed: number;
  available: number;
  missing: number;
}

interface GenerateBranchTestsRow {
  exam_test_id: string;
  test_no: number;
  title: string;
  question_count: number;
}

const EXAM_TYPES = [
  {
    id: "dhbt",
    label: "DHBT",
  },
  {
    id: "mbsts",
    label: "MBSTS",
  },
  {
    id: "dkab",
    label: "DKAB ÖABT",
  },
];

const AUTO_EXAM_TYPES = [
  {
    id: "DHBT",
    label: "DHBT",
  },
  {
    id: "MBSTS",
    label: "MBSTS",
  },
  {
    id: "DKAB",
    label: "DKAB ÖABT",
  },
];

const STANDALONE_POOL_PAGE_SIZE = 30;
const EXAM_TEST_PAGE_SIZE = 20;
const BRANCH_QUESTION_COUNT = 25;

function normalizeExamType(
  value: string | null | undefined
): string {
  return value?.trim().toUpperCase() || "";
}

function normalizeRpcExamType(
  value: string
): string {
  return value.trim().toLowerCase();
}

function getSupabaseErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (
    error &&
    typeof error === "object"
  ) {
    const e = error as {
      message?: string;
      details?: string;
      hint?: string;
      code?: string;
    };

    const parts = [
      e.message,
      e.details,
      e.hint,
    ].filter(
      (value): value is string => Boolean(value)
    );

    if (parts.length > 0) {
      return parts.join(" ");
    }

    if (e.code) {
      return (
        fallback +
        " Kod: " +
        e.code
      );
    }
  }

  return fallback;
}

export default function AdminDenemelerPage() {
  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();
  const { toast, confirm } = useAppFeedback();

  // ==================================================
  // MANUEL DENEMELER
  // ==================================================

  const [templates, setTemplates] =
    useState<ExamTemplate[]>([]);

  const [
    loadingTemplates,
    setLoadingTemplates,
  ] = useState(false);

  const [message, setMessage] =
    useState<string | null>(null);

  // ==================================================
  // TÜRKİYE GENELİ OTOMATİK DENEMELER (GENEL DENEMELER)
  // ==================================================

  const [blueprints, setBlueprints] =
    useState<BlueprintRow[]>([]);

  const [selectedBlueprint, setSelectedBlueprint] =
    useState<BlueprintRow | null>(null);

  const [blueprintLoading, setBlueprintLoading] =
    useState(false);

  const [examTests, setExamTests] =
    useState<ExamTest[]>([]);

  const [examTestPage, setExamTestPage] =
    useState(0);

  const [examTestTotal, setExamTestTotal] =
    useState(0);

  const [autoExamType, setAutoExamType] =
    useState("DHBT");

  const [autoCategoryId, setAutoCategoryId] =
    useState("");

  const [
    generalExamCategories,
    setGeneralExamCategories,
  ] = useState<TestCategoryRow[]>([]);

  const [autoTestCount, setAutoTestCount] =
    useState(1);

  const [autoCapacity, setAutoCapacity] =
    useState<GeneralExamCapacityRow[]>([]);
  const [autoCapacityKey, setAutoCapacityKey] =
    useState("");
  const [autoCapacityLoading, setAutoCapacityLoading] =
    useState(false);
  const [autoCapacityError, setAutoCapacityError] =
    useState<string | null>(null);

  const [autoIsFree, setAutoIsFree] =
    useState(false);

  const [autoCreditCost, setAutoCreditCost] =
    useState(20);

  const [autoCreating, setAutoCreating] =
    useState(false);

  const [autoLoading, setAutoLoading] =
    useState(false);

  const [autoExpandedId, setAutoExpandedId] =
    useState<string | null>(null);

  const [autoQuestions, setAutoQuestions] =
    useState<
      Record<string, TestQuestionLink[]>
    >({});

  const [
    autoQuestionLoading,
    setAutoQuestionLoading,
  ] = useState<
    Record<string, boolean>
  >({});

  const [autoMessage, setAutoMessage] =
    useState<string | null>(null);

  const [autoError, setAutoError] =
    useState<string | null>(null);

  // ==================================================
  // BRANŞ DENEMELERİ (test_type: "branch")
  // ==================================================

  const [branchExamTests, setBranchExamTests] =
    useState<ExamTest[]>([]);

  const [branchExamType, setBranchExamType] =
    useState("DHBT");

  const [branchSubjectId, setBranchSubjectId] =
    useState("");

  const [
    branchExamCategoryId,
    setBranchExamCategoryId,
  ] = useState("");

  const [
    branchTestCategoryId,
    setBranchTestCategoryId,
  ] = useState("");

  const [
    branchExamCategories,
    setBranchExamCategories,
  ] = useState<TestCategoryRow[]>([]);

  const [
    branchTestCategories,
    setBranchTestCategories,
  ] = useState<TestCategoryRow[]>([]);

  const [branchExamTestCount, setBranchExamTestCount] =
    useState(1);

  const [branchExamIsFree, setBranchExamIsFree] =
    useState(false);

  const [branchExamCreditCost, setBranchExamCreditCost] =
    useState(5);

  const [branchExamTestPage, setBranchExamTestPage] =
    useState(0);

  const [branchExamTestTotal, setBranchExamTestTotal] =
    useState(0);

  const [branchCreating, setBranchCreating] =
    useState(false);

  const [branchExpandedId, setBranchExpandedId] =
    useState<string | null>(null);

  const [branchQuestions, setBranchQuestions] =
    useState<
      Record<string, TestQuestionLink[]>
    >({});

  const [
    branchQuestionLoading,
    setBranchQuestionLoading,
  ] = useState<
    Record<string, boolean>
  >({});

  const [branchMessage, setBranchMessage] =
    useState<string | null>(null);

  const [branchError, setBranchError] =
    useState<string | null>(null);

  const [branchCapacity, setBranchCapacity] = useState<BranchCapacityRow[]>([]);
  const [branchCapacityKey, setBranchCapacityKey] = useState("");
  const [branchCapacityLoading, setBranchCapacityLoading] = useState(false);

  const [
    branchQuestionCounts,
    setBranchQuestionCounts,
  ] = useState<
    Record<string, number>
  >({});

  const [
    branchCountsLoading,
    setBranchCountsLoading,
  ] = useState(false);

  // ==================================================
  // BRANŞ TESTLERİ (test_type: "branch" + scope: "branch_test")
  // ==================================================

  const [branchTests, setBranchTests] =
    useState<ExamTest[]>([]);

  const [branchTestExamType, setBranchTestExamType] =
    useState("DHBT");

  const [branchTestSubjectId, setBranchTestSubjectId] =
    useState("");

  const [branchTestCount, setBranchTestCount] =
    useState(1);

  const [branchTestIsFree, setBranchTestIsFree] =
    useState(false);

  const [branchTestCreditCost, setBranchTestCreditCost] =
    useState(5);

  const [branchTestPage, setBranchTestPage] =
    useState(0);

  const [branchTestTotal, setBranchTestTotal] =
    useState(0);

  const [branchTestCreating, setBranchTestCreating] =
    useState(false);

  const [branchTestExpandedId, setBranchTestExpandedId] =
    useState<string | null>(null);

  const [branchTestQuestions, setBranchTestQuestions] =
    useState<Record<string, TestQuestionLink[]>>({});

  const [
    branchTestQuestionLoading,
    setBranchTestQuestionLoading,
  ] = useState<Record<string, boolean>>({});

  const [branchTestMessage, setBranchTestMessage] =
    useState<string | null>(null);

  const [branchTestError, setBranchTestError] =
    useState<string | null>(null);

  const [branchTestCapacity, setBranchTestCapacity] = useState<BranchCapacityRow[]>([]);
  const [branchTestCapacityKey, setBranchTestCapacityKey] = useState("");
  const [branchTestCapacityLoading, setBranchTestCapacityLoading] = useState(false);

  const [
    branchTestQuestionCounts,
    setBranchTestQuestionCounts,
  ] = useState<Record<string, number>>({});

  const [
    branchTestCountsLoading,
    setBranchTestCountsLoading,
  ] = useState(false);

  // ==================================================
  // MANUEL DENEME FORMU
  // ==================================================

  const [title, setTitle] =
    useState("");

  const [examType, setExamType] =
    useState(EXAM_TYPES[0].id);

  const [description, setDescription] =
    useState("");

  const [
    durationMinutes,
    setDurationMinutes,
  ] = useState(40);

  const [creditCost, setCreditCost] =
    useState(20);

  const [creating, setCreating] =
    useState(false);

  const [expandedId, setExpandedId] =
    useState<string | null>(null);

  const [
    templateQuestions,
    setTemplateQuestions,
  ] = useState<
    Record<
      string,
      TemplateQuestionLink[]
    >
  >({});

  const [poolResults, setPoolResults] =
    useState<QuestionRow[]>([]);

  const [poolSearch, setPoolSearch] =
    useState("");

  const [poolLoading, setPoolLoading] =
    useState(false);

  // ==================================================
  // BAĞIMSIZ SORU HAVUZU
  // ==================================================

  const [
    standalonePoolVisible,
    setStandalonePoolVisible,
  ] = useState(false);

  const [
    standalonePoolExamType,
    setStandalonePoolExamType,
  ] = useState("DHBT");

  const [
    standalonePoolSubject,
    setStandalonePoolSubject,
  ] = useState("");

  const [
    standalonePoolSearch,
    setStandalonePoolSearch,
  ] = useState("");

  const [
    standalonePoolResults,
    setStandalonePoolResults,
  ] = useState<QuestionRow[]>([]);

  const [
    standalonePoolLoading,
    setStandalonePoolLoading,
  ] = useState(false);
  const standalonePoolLoadingRef = useRef(false);

  const [poolSubjects, setPoolSubjects] =
    useState<SubjectRow[]>([]);

  const [poolInitialized, setPoolInitialized] =
    useState(false);

  const [
    standalonePoolPage,
    setStandalonePoolPage,
  ] = useState(0);

  const [
    standalonePoolHasMore,
    setStandalonePoolHasMore,
  ] = useState(false);

  // ==================================================
  // SUBJECT MAP
  // ==================================================

  const subjectMap = useMemo(() => {
    const map = new Map<
      string,
      SubjectRow
    >();

    for (const subject of poolSubjects) {
      map.set(
        subject.id,
        subject
      );
    }

    return map;
  }, [poolSubjects]);

  // ==================================================
  // SEÇİLİ BRANŞIN SORU SAYISI
  // ==================================================

  const selectedBranchQuestionCount =
    branchSubjectId
      ? branchQuestionCounts[
          branchSubjectId
        ] ?? 0
      : 0;

  const selectedBranchTestQuestionCount =
    branchTestSubjectId
      ? branchTestQuestionCounts[
          branchTestSubjectId
        ] ?? 0
      : 0;


  // ==================================================
  // BLUEPRINT
  // ==================================================

  const activeBlueprint =
    selectedBlueprint;

  const blueprintMap = useMemo(() => {
    const map = new Map<
      string,
      BlueprintRow
    >();

    for (const blueprint of blueprints) {
      map.set(
        blueprint.id,
        blueprint
      );
    }

    if (
      selectedBlueprint &&
      !map.has(
        selectedBlueprint.id
      )
    ) {
      map.set(
        selectedBlueprint.id,
        selectedBlueprint
      );
    }

    return map;
  }, [
    blueprints,
    selectedBlueprint,
  ]);

  const availableGeneralExamCategories = useMemo(
    () => {
      const normalizedExam =
        normalizeRpcExamType(
          autoExamType
        );

      return generalExamCategories.filter(
        (category) =>
          !category.exam_type ||
          normalizeRpcExamType(
            category.exam_type
          ) === normalizedExam
      );
    },
    [
      generalExamCategories,
      autoExamType,
    ]
  );

  const availableBranchExamCategories = useMemo(
    () => {
      const normalizedExam =
        normalizeRpcExamType(
          branchExamType
        );

      return branchExamCategories.filter(
        (category) =>
          !category.exam_type ||
          normalizeRpcExamType(
            category.exam_type
          ) === normalizedExam
      );
    },
    [
      branchExamCategories,
      branchExamType,
    ]
  );

  const availableBranchTestCategories = useMemo(
    () => {
      const normalizedExam =
        normalizeRpcExamType(
          branchTestExamType
        );

      return branchTestCategories.filter(
        (category) =>
          !category.exam_type ||
          normalizeRpcExamType(
            category.exam_type
          ) === normalizedExam
      );
    },
    [
      branchTestCategories,
      branchTestExamType,
    ]
  );

  const testCategoryMap = useMemo(() => {
    const map = new Map<string, TestCategoryRow>();

    for (const category of [
      ...generalExamCategories,
      ...branchExamCategories,
      ...branchTestCategories,
    ]) {
      map.set(category.id, category);
    }

    return map;
  }, [
    generalExamCategories,
    branchExamCategories,
    branchTestCategories,
  ]);

  // ==================================================
  // AKTİF BLUEPRINT GETİR
  // ==================================================

  const fetchSelectedBlueprint =
    useCallback(
      async (
        examTypeValue: string,
        silent = false
      ) => {
        const normalizedExamType =
          normalizeExamType(
            examTypeValue
          );

        if (!normalizedExamType) {
          setSelectedBlueprint(null);
          return;
        }

        if (!silent) {
          setBlueprintLoading(true);
        }

        try {
          const {
            data,
            error,
          } =
            await supabase
              .from(
                "exam_blueprints"
              )
              .select(
                "id, exam_type, year, name, total_questions, is_active"
              )
              .ilike(
                "exam_type",
                normalizedExamType
              )
              .eq(
                "is_active",
                true
              )
              .limit(1)
              .maybeSingle();

          if (error) {
            throw error;
          }

          if (!data) {
            setSelectedBlueprint(null);

            if (!silent) {
              setAutoError(
                normalizedExamType +
                  " için aktif blueprint bulunamadı."
              );
            }

            return;
          }

          const blueprint =
            data as BlueprintRow;

          setSelectedBlueprint(
            blueprint
          );

          setBlueprints(
            (previous) => {
              const exists =
                previous.some(
                  (item) =>
                    item.id ===
                    blueprint.id
                );

              if (exists) {
                return previous.map(
                  (item) =>
                    item.id ===
                    blueprint.id
                      ? blueprint
                      : item
                );
              }

              return [
                ...previous,
                blueprint,
              ];
            }
          );
        } catch (err: unknown) {
          console.error(
            "Aktif blueprint alınamadı:",
            err
          );

          setSelectedBlueprint(
            null
          );

          if (!silent) {
            setAutoError(
              "Blueprint kontrolü başarısız: " +
                getSupabaseErrorMessage(
                  err,
                  "Bilinmeyen hata."
                )
            );
          }
        } finally {
          if (!silent) {
            setBlueprintLoading(
              false
            );
          }
        }
      },
      []
    );

  // ==================================================
  // TÜM AKTİF BLUEPRINTLER
  // ==================================================

  const fetchBlueprints =
    useCallback(
      async () => {
        try {
          const {
            data,
            error,
          } =
            await supabase
              .from(
                "exam_blueprints"
              )
              .select(
                "id, exam_type, year, name, total_questions, is_active"
              )
              .eq(
                "is_active",
                true
              );

          if (error) {
            throw error;
          }

          setBlueprints(
            (data ||
              []) as BlueprintRow[]
          );
        } catch (err: unknown) {
          console.error(
            "Blueprintler yüklenemedi:",
            err
          );

          setAutoError(
            "Blueprintler yüklenemedi: " +
              getSupabaseErrorMessage(
                err,
                "Bilinmeyen hata."
              )
          );
        }
      },
      []
    );

  // ==================================================
  // TEST KATEGORİLERİNİ GETİR
  // ==================================================

  const fetchTestCategories =
    useCallback(
      async () => {
        try {
          const {
            data,
            error,
          } =
            await supabase
              .from(
                "test_categories"
              )
              .select(
                "id, name, slug, scope, exam_type, is_active, sort_order, selection_mode, difficulty, required_tags, easy_percentage, medium_percentage, hard_percentage"
              )
              .eq(
                "is_active",
                true
              )
              .order(
                "sort_order",
                {
                  ascending: true,
                }
              )
              .order(
                "name",
                {
                  ascending: true,
                }
              );

          if (error) {
            throw error;
          }

          const rows =
            (data ||
              []) as TestCategoryRow[];

          setGeneralExamCategories(
            rows.filter(
              (item) =>
                item.scope ===
                "general_exam"
            )
          );

          setBranchExamCategories(
            rows.filter(
              (item) =>
                item.scope ===
                "branch_exam"
            )
          );

          setBranchTestCategories(
            rows.filter(
              (item) =>
                item.scope ===
                "branch_test"
            )
          );
        } catch (err: unknown) {
          console.error(
            "Test kategorileri yüklenemedi:",
            err
          );

          setAutoError(
            "Test kategorileri yüklenemedi: " +
              getSupabaseErrorMessage(
                err,
                "Bilinmeyen hata."
              )
          );
        }
      },
      []
    );

  // ==================================================
  // MANUEL TEMPLATES
  // ==================================================

  const fetchTemplates =
    useCallback(
      async () => {
        setLoadingTemplates(
          true
        );

        try {
          const {
            data,
            error,
          } =
            await supabase
              .from(
                "exam_templates"
              )
              .select(
                "id, title, category, exam_type, description, total_questions, duration_minutes, credit_cost, is_active, created_at"
              )
              .order(
                "created_at",
                {
                  ascending:
                    false,
                }
              )
              .limit(50);

          if (error) {
            throw error;
          }

          setTemplates(
            (data ||
              []) as ExamTemplate[]
          );
        } catch (err) {
          console.error(
            "Denemeler yüklenemedi:",
            err
          );
        } finally {
          setLoadingTemplates(
            false
          );
        }
      },
      []
    );

  // ==================================================
  // GENEL DENEME / BRANŞ DENEMESİ / BRANŞ TESTİ LİSTELERİ
  // ==================================================

  const fetchExamTests =
    useCallback(
      async () => {
        setAutoLoading(true);

        try {
          const generalFrom =
            examTestPage * EXAM_TEST_PAGE_SIZE;
          const generalTo =
            generalFrom + EXAM_TEST_PAGE_SIZE - 1;

          const branchExamFrom =
            branchExamTestPage * EXAM_TEST_PAGE_SIZE;
          const branchExamTo =
            branchExamFrom + EXAM_TEST_PAGE_SIZE - 1;

          const branchTestFrom =
            branchTestPage * EXAM_TEST_PAGE_SIZE;
          const branchTestTo =
            branchTestFrom + EXAM_TEST_PAGE_SIZE - 1;

          const [
            generalResult,
            branchExamResult,
            branchTestResult,
          ] = await Promise.all([
            supabase
              .from("exam_tests")
              .select(
                "id, blueprint_id, test_no, title, is_active, is_free, credit_cost, test_type, exam_type, subject_id, category_id, created_at, updated_at",
                { count: "exact" }
              )
              .eq("test_type", "blueprint")
              .order("created_at", { ascending: false })
              .range(generalFrom, generalTo),

            supabase
              .from("exam_tests")
              .select(
                "id, blueprint_id, test_no, title, is_active, is_free, credit_cost, test_type, exam_type, subject_id, category_id, created_at, updated_at, test_categories!inner(scope)",
                { count: "exact" }
              )
              .eq("test_type", "branch")
              .eq("test_categories.scope", "branch_exam")
              .order("created_at", { ascending: false })
              .range(branchExamFrom, branchExamTo),

            supabase
              .from("exam_tests")
              .select(
                "id, blueprint_id, test_no, title, is_active, is_free, credit_cost, test_type, exam_type, subject_id, category_id, created_at, updated_at, test_categories!inner(scope)",
                { count: "exact" }
              )
              .eq("test_type", "branch")
              .eq("test_categories.scope", "branch_test")
              .order("created_at", { ascending: false })
              .range(branchTestFrom, branchTestTo),
          ]);

          if (generalResult.error) {
            throw generalResult.error;
          }

          if (branchExamResult.error) {
            throw branchExamResult.error;
          }

          if (branchTestResult.error) {
            throw branchTestResult.error;
          }

          setExamTests(
            (generalResult.data || []) as ExamTest[]
          );

          setBranchExamTests(
            (branchExamResult.data || []) as unknown as ExamTest[]
          );

          setBranchTests(
            (branchTestResult.data || []) as unknown as ExamTest[]
          );

          setExamTestTotal(generalResult.count ?? 0);
          setBranchExamTestTotal(branchExamResult.count ?? 0);
          setBranchTestTotal(branchTestResult.count ?? 0);
        } catch (err: unknown) {
          console.error(
            "Denemeler ve branş testleri yüklenemedi:",
            err
          );

          setAutoError(
            "Denemeler yüklenemedi: " +
              getSupabaseErrorMessage(
                err,
                "Bilinmeyen hata."
              )
          );
        } finally {
          setAutoLoading(false);
        }
      },
      [
        examTestPage,
        branchExamTestPage,
        branchTestPage,
      ]
    );

  // ==================================================
  // BRANŞLARI GETİR
  // ==================================================

  const fetchPoolSubjects =
    useCallback(
      async () => {
        try {
          const {
            data,
            error,
          } =
            await supabase
              .from(
                "subjects"
              )
              .select(
                "id, name, slug"
              )
              .eq(
                "is_active",
                true
              )
              .order(
                "name",
                {
                  ascending:
                    true,
                }
              );

          if (error) {
            throw error;
          }

          const rows =
            (data ||
              []) as SubjectRow[];

          setPoolSubjects(
            rows
          );
        } catch (err: unknown) {
          console.error(
            "Branşlar yüklenemedi:",
            err
          );

          setBranchError(
            "Branşlar yüklenemedi: " +
              getSupabaseErrorMessage(
                err,
                "Bilinmeyen hata."
              )
          );
        }
      },
      []
    );

  // ==================================================
  // BRANŞ SORU SAYILARINI GETİR (LAZY FETCH)
  // ==================================================

  const fetchBranchQuestionCounts =
    useCallback(
      async (
        examTypeValue: string
      ) => {
        if (
          poolSubjects.length ===
          0
        ) {
          return;
        }

        const normalizedExam =
          normalizeExamType(
            examTypeValue
          );

        if (!normalizedExam) {
          return;
        }

        setBranchCountsLoading(
          true
        );

        try {
          const entries =
            await Promise.all(
              poolSubjects.map(
                async (
                  subject
                ) => {
                  const {
                    count,
                    error,
                  } =
                    await supabase
                      .from(
                        "questions"
                      )
                      .select(
                        `
                          id,
                          question_exam_eligibility!inner (
                            exam_type
                          )
                        `,
                        {
                          count:
                            "exact",
                          head: true,
                        }
                      )
                      .eq(
                        "subject_id",
                        subject.id
                      )
                      .eq(
                        "is_active",
                        true
                      )
                      .ilike(
                        "question_exam_eligibility.exam_type",
                        normalizedExam
                      );

                  if (error) {
                    throw error;
                  }

                  return [
                    subject.id,
                    count ?? 0,
                  ] as const;
                }
              )
            );

          const nextCounts =
            Object.fromEntries(
              entries
            ) as Record<
              string,
              number
            >;

          setBranchQuestionCounts(
            nextCounts
          );

          setBranchSubjectId(
            (current) => {
              const currentCount =
                current
                  ? nextCounts[
                      current
                    ] ?? 0
                  : 0;

              if (
                current &&
                currentCount >
                  0
              ) {
                return current;
              }

              const firstAvailable =
                poolSubjects.find(
                  (subject) =>
                    (
                      nextCounts[
                        subject.id
                      ] ?? 0
                    ) > 0
                );

              if (
                firstAvailable
              ) {
                return firstAvailable.id;
              }

              return (
                current ||
                poolSubjects[0]
                  ?.id ||
                ""
              );
            }
          );
        } catch (err: unknown) {
          console.error(
            "Branş soru sayıları yüklenemedi:",
            err
          );

          setBranchError(
            "Branş soru sayıları yüklenemedi: " +
              getSupabaseErrorMessage(
                err,
                "Bilinmeyen hata."
              )
          );
        } finally {
          setBranchCountsLoading(
            false
          );
        }
      },
      [poolSubjects]
    );

  // ==================================================
  // BRANŞ TESTİ SORU SAYILARINI GETİR
  // ==================================================

  const fetchBranchTestQuestionCounts =
    useCallback(
      async (examTypeValue: string) => {
        if (poolSubjects.length === 0) {
          return;
        }

        const normalizedExam =
          normalizeExamType(examTypeValue);

        if (!normalizedExam) {
          return;
        }

        setBranchTestCountsLoading(true);

        try {
          const entries = await Promise.all(
            poolSubjects.map(async (subject) => {
              const { count, error } =
                await supabase
                  .from("questions")
                  .select(
                    `
                      id,
                      question_exam_eligibility!inner (
                        exam_type
                      )
                    `,
                    {
                      count: "exact",
                      head: true,
                    }
                  )
                  .eq("subject_id", subject.id)
                  .eq("is_active", true)
                  .ilike(
                    "question_exam_eligibility.exam_type",
                    normalizedExam
                  );

              if (error) {
                throw error;
              }

              return [subject.id, count ?? 0] as const;
            })
          );

          const nextCounts =
            Object.fromEntries(entries) as Record<
              string,
              number
            >;

          setBranchTestQuestionCounts(nextCounts);

          setBranchTestSubjectId((current) => {
            const currentCount = current
              ? nextCounts[current] ?? 0
              : 0;

            if (current && currentCount > 0) {
              return current;
            }

            const firstAvailable =
              poolSubjects.find(
                (subject) =>
                  (nextCounts[subject.id] ?? 0) > 0
              );

            return (
              firstAvailable?.id ||
              current ||
              poolSubjects[0]?.id ||
              ""
            );
          });
        } catch (err: unknown) {
          console.error(
            "Branş testi soru sayıları yüklenemedi:",
            err
          );

          setBranchTestError(
            "Branş testi soru sayıları yüklenemedi: " +
              getSupabaseErrorMessage(
                err,
                "Bilinmeyen hata."
              )
          );
        } finally {
          setBranchTestCountsLoading(false);
        }
      },
      [poolSubjects]
    );


  // ==================================================
  // BAĞIMSIZ SORU HAVUZU
  // ==================================================

  const searchStandalonePool =
    useCallback(
      async (
        page = 0,
        append = false,
        options?: {
          examType?: string;
          subjectId?: string;
          searchText?: string;
        }
      ) => {
        if (
          standalonePoolLoadingRef.current
        ) {
          return;
        }

        standalonePoolLoadingRef.current = true;
        setStandalonePoolLoading(
          true
        );

        try {
          const exam =
            options?.examType ??
            standalonePoolExamType;

          const subjectId =
            options?.subjectId ??
            standalonePoolSubject;

          const searchText =
            options?.searchText ??
            standalonePoolSearch;

          const normalizedExam =
            normalizeExamType(
              exam
            );

          if (!normalizedExam) {
            setStandalonePoolResults(
              []
            );
            setStandalonePoolHasMore(
              false
            );
            setPoolInitialized(
              true
            );
            return;
          }

          const from =
            page *
            STANDALONE_POOL_PAGE_SIZE;

          const to =
            from +
            STANDALONE_POOL_PAGE_SIZE -
            1;

          let query =
            supabase
              .from(
                "questions"
              )
              .select(
                `
                  id,
                  text,
                  subject,
                  subject_id,
                  category,
                  created_at,
                  question_exam_eligibility!inner (
                    exam_type
                  )
                `,
                {
                  count:
                    "exact",
                }
              )
              .ilike(
                "question_exam_eligibility.exam_type",
                normalizedExam
              )
              .eq(
                "is_active",
                true
              )
              .order(
                "created_at",
                {
                  ascending:
                    false,
                }
              )
              .range(
                from,
                to
              );

          if (subjectId) {
            query =
              query.eq(
                "subject_id",
                subjectId
              );
          }

          if (
            searchText.trim()
          ) {
            query =
              query.ilike(
                "text",
                "%" +
                  searchText.trim() +
                  "%"
              );
          }

          const {
            data,
            error,
            count,
          } =
            await query;

          if (error) {
            throw error;
          }

          const results =
            (data ||
              []) as unknown as QuestionRow[];

          setStandalonePoolResults(
            (previous) =>
              append
                ? [
                    ...previous,
                    ...results,
                  ]
                : results
          );

          const total =
            count ?? 0;

          setStandalonePoolHasMore(
            from +
              results.length <
              total
          );

          setStandalonePoolPage(
            page
          );

          setPoolInitialized(
            true
          );
        } catch (err: unknown) {
          console.error(
            "Soru havuzu yüklenemedi:",
            err
          );

          setAutoError(
            "Soru havuzu yüklenemedi: " +
              getSupabaseErrorMessage(
                err,
                "Bilinmeyen hata."
              )
          );
        } finally {
          standalonePoolLoadingRef.current = false;
          setStandalonePoolLoading(
            false
          );
        }
      },
      [
        standalonePoolExamType,
        standalonePoolSubject,
        standalonePoolSearch,
      ]
    );

  const searchStandalonePoolRef = useRef(searchStandalonePool);    useEffect(() => {     searchStandalonePoolRef.current = searchStandalonePool;   }, [searchStandalonePool]);

  // ==================================================
  // İLK VERİLER (GENEL)
  // ==================================================

  useEffect(() => {
    if (!user) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void fetchTemplates();
      void fetchBlueprints();
      void fetchPoolSubjects();
      void fetchTestCategories();
      void fetchSelectedBlueprint(
        autoExamType
      );
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    user,
    fetchTemplates,
    fetchBlueprints,
    fetchPoolSubjects,
    fetchTestCategories,
    fetchSelectedBlueprint,
    autoExamType,
  ]);

  // ==================================================
  // EXAM TESTS TETİKLEYİCİSİ (PAGE DEĞİŞTİKÇE ÇALIŞIR)
  // ==================================================

  useEffect(() => {
    if (!user) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void fetchExamTests();
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    user,
    fetchExamTests,
  ]);

  // ==================================================
  // SINAV DEĞİŞİNCE BLUEPRINT
  // ==================================================

  useEffect(() => {
    if (!user) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setAutoError(null);

      void fetchSelectedBlueprint(
        autoExamType
      );
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    user,
    autoExamType,
    fetchSelectedBlueprint,
  ]);

  // ==================================================
  // GENEL DENEME KATEGORİ SEÇİMİ
  // ==================================================

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (
        availableGeneralExamCategories.length ===
        0
      ) {
        setAutoCategoryId(
          ""
        );
        return;
      }

      const selectedStillValid =
        availableGeneralExamCategories.some(
          (category) =>
            category.id ===
            autoCategoryId
        );

      if (!selectedStillValid) {
        setAutoCategoryId(
          availableGeneralExamCategories[0].id
        );
      }
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    availableGeneralExamCategories,
    autoCategoryId,
  ]);


  // ==================================================
  // BRANŞ DENEMESİ KATEGORİ SEÇİMİ
  // ==================================================

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (
        availableBranchExamCategories.length ===
        0
      ) {
        setBranchExamCategoryId(
          ""
        );
        return;
      }

      const selectedStillValid =
        availableBranchExamCategories.some(
          (category) =>
            category.id ===
            branchExamCategoryId
        );

      if (!selectedStillValid) {
        setBranchExamCategoryId(
          availableBranchExamCategories[0].id
        );
      }
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    availableBranchExamCategories,
    branchExamCategoryId,
  ]);

  // ==================================================
  // BRANŞ TESTİ KATEGORİ SEÇİMİ
  // ==================================================

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (availableBranchTestCategories.length === 0) {
        setBranchTestCategoryId("");
        return;
      }

      const selectedStillValid =
        availableBranchTestCategories.some(
          (category) =>
            category.id === branchTestCategoryId
        );

      if (!selectedStillValid) {
        setBranchTestCategoryId(
          availableBranchTestCategories[0].id
        );
      }
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    availableBranchTestCategories,
    branchTestCategoryId,
  ]);

  // ==================================================
  // HAVUZ FİLTRELERİ
  // ==================================================

  useEffect(() => {
    if (
      !user ||
      !standalonePoolVisible
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setStandalonePoolPage(
        0
      );

      setPoolInitialized(
        false
      );

      void searchStandalonePoolRef.current(
        0,
        false
      );
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    user,
    standalonePoolVisible,
    standalonePoolExamType,
    standalonePoolSubject,
  ]);

  // ==================================================
  // ERİŞİM
  // ==================================================

  if (
    authLoading ||
    !user ||
    profile?.role !== "admin"
  ) {
    return (
      <div
        style={{
          display:
            "flex",
          alignItems:
            "center",
          justifyContent:
            "center",
          minHeight:
            "60vh",
        }}
      >
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  // ==================================================
  // HAVUZ AÇ / KAPA
  // ==================================================

  const toggleStandalonePool =
    async () => {
      const nextVisible =
        !standalonePoolVisible;

      setStandalonePoolVisible(
        nextVisible
      );

      if (
        nextVisible &&
        !poolInitialized
      ) {
        await searchStandalonePool(
          0,
          false
        );
      }
    };

  // ==================================================
  // HAVUZ ARAMA
  // ==================================================

  const handleStandalonePoolSearch =
    async () => {
      setStandalonePoolPage(
        0
      );

      setPoolInitialized(
        false
      );

      await searchStandalonePool(
        0,
        false,
        {
          examType:
            standalonePoolExamType,
          subjectId:
            standalonePoolSubject,
          searchText:
            standalonePoolSearch,
        }
      );
    };

  // ==================================================
  // DAHA FAZLA
  // ==================================================

  const loadMoreStandalonePool =
    async () => {
      if (
        standalonePoolLoading ||
        !standalonePoolHasMore
      ) {
        return;
      }

      await searchStandalonePool(
        standalonePoolPage +
          1,
        true,
        {
          examType:
            standalonePoolExamType,
          subjectId:
            standalonePoolSubject,
          searchText:
            standalonePoolSearch,
        }
      );
    };

  // ==================================================
  // BLUEPRINT YENİLE
  // ==================================================

  const handleRefreshBlueprint =
    async () => {
      setAutoError(null);

      await fetchSelectedBlueprint(
        autoExamType
      );
    };

  const currentAutoCapacityKey =
    `${selectedBlueprint?.id ?? ""}:${autoCategoryId}:${autoTestCount}`;
  const autoCapacityIsCurrent =
    autoCapacityKey === currentAutoCapacityKey && autoCapacity.length > 0;
  const autoCapacityHasShortage =
    autoCapacity.some((row) => row.missing > 0);

  const checkAutoCapacity = async () => {
    setAutoCapacityError(null);
    setAutoCapacityKey("");
    setAutoCapacity([]);
    if (!selectedBlueprint || !autoCategoryId || !Number.isInteger(autoTestCount) ||
        autoTestCount < 1 || autoTestCount > 100) {
      setAutoCapacityError("Önce sınav türü, kategori ve geçerli deneme sayısını seçin.");
      return;
    }
    const key = `${selectedBlueprint.id}:${autoCategoryId}:${autoTestCount}`;
    setAutoCapacityLoading(true);
    try {
      const { data, error } = await supabase.rpc("general_exam_question_capacity", {
        p_blueprint_id: selectedBlueprint.id,
        p_category_id: autoCategoryId,
        p_test_count: autoTestCount,
      });
      if (error) throw error;
      const rows = (data ?? []) as GeneralExamCapacityRow[];
      if (!rows.length) throw new Error("Ders ve konu dağılımı bulunamadı.");
      setAutoCapacity(rows);
      setAutoCapacityKey(key);
    } catch (error: unknown) {
      setAutoCapacityError(getSupabaseErrorMessage(error, "Soru havuzu kontrol edilemedi."));
    } finally {
      setAutoCapacityLoading(false);
    }
  };

  // ==================================================
  // TÜRKİYE GENELİ DENEME OLUŞTUR
  // ==================================================

  const handleGenerateAutoTests =
    async (
      e: React.FormEvent
    ) => {
      e.preventDefault();

      setAutoMessage(null);
      setAutoError(null);

      if (!autoCategoryId) {
        setAutoError(
          "Lütfen bir deneme kategorisi seç."
        );
        return;
      }

      if (!autoCapacityIsCurrent || autoCapacityHasShortage) {
        setAutoError("Ders ve konu bazlı soru yeterliliğini kontrol edin; eksik soru varsa deneme oluşturulamaz.");
        return;
      }

      if (
        autoTestCount < 1 ||
        autoTestCount > 100 ||
        !Number.isInteger(
          autoTestCount
        )
      ) {
        setAutoError(
          "Deneme sayısı 1 ile 100 arasında tam sayı olmalıdır."
        );
        return;
      }

      if (
        autoCreditCost < 0 ||
        !Number.isInteger(
          autoCreditCost
        )
      ) {
        setAutoError(
          "Kredi maliyeti 0 veya daha büyük bir tam sayı olmalıdır."
        );
        return;
      }

      setAutoCreating(
        true
      );

      try {
        const normalizedExamType =
          normalizeExamType(
            autoExamType
          );

        const {
          data: latestBlueprintData,
          error:
            latestBlueprintError,
        } =
          await supabase
            .from(
              "exam_blueprints"
            )
            .select(
              "id, exam_type, year, name, total_questions, is_active"
            )
            .ilike(
              "exam_type",
              normalizedExamType
            )
            .eq(
              "is_active",
              true
            )
            .limit(1)
            .maybeSingle();

        if (
          latestBlueprintError
        ) {
          throw latestBlueprintError;
        }

        if (
          !latestBlueprintData
        ) {
          throw new Error(
            normalizedExamType +
              " için aktif blueprint bulunamadı."
          );
        }

        const latestBlueprint =
          latestBlueprintData as BlueprintRow;

        setSelectedBlueprint(
          latestBlueprint
        );

        setBlueprints(
          (previous) => {
            const exists =
              previous.some(
                (item) =>
                  item.id ===
                  latestBlueprint.id
              );

            if (exists) {
              return previous.map(
                (item) =>
                  item.id ===
                  latestBlueprint.id
                    ? latestBlueprint
                    : item
              );
            }

            return [
              ...previous,
              latestBlueprint,
            ];
          }
        );

        const {
          data,
          error,
        } =
          await supabase.rpc(
            "generate_exam_tests",
            {
              p_blueprint_id:
                latestBlueprint.id,
              p_category_id:
                autoCategoryId,
              p_test_count:
                autoTestCount,
              p_is_free:
                autoIsFree,
              p_credit_cost:
                autoIsFree
                  ? 0
                  : autoCreditCost,
            }
          );

        if (error) {
          throw error;
        }

        const rows =
          (data ||
            []) as GenerateExamTestsRow[];

        if (
          rows.length ===
          0
        ) {
          throw new Error(
            "RPC çalıştı ancak hiçbir deneme oluşturuldu bilgisi dönmedi."
          );
        }

        setAutoMessage(
          rows.length +
            " otomatik deneme başarıyla oluşturuldu."
        );

        setAutoCapacityKey("");
        setAutoCapacity([]);
        setBranchCapacityKey("");
        setBranchCapacity([]);
        setBranchTestCapacityKey("");
        setBranchTestCapacity([]);

        setExamTestPage(0);
        await fetchExamTests();

        setAutoTestCount(
          1
        );

        setAutoIsFree(
          false
        );

        window.setTimeout(
          () => {
            setAutoMessage(
              null
            );
          },
          5000
        );
      } catch (err: unknown) {
        console.error(
          "Otomatik deneme oluşturma hatası:",
          err
        );

        setAutoError(
          "Deneme oluşturma hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      } finally {
        setAutoCreating(
          false
        );
      }
    };

  // ==================================================
  // BRANŞ DENEMESİ OLUŞTUR
  // ==================================================

  const branchCurrentKey =
    `${branchExamType}:${branchSubjectId}:${branchExamCategoryId}:${branchExamTestCount}`;
  const branchTestCurrentKey =
    `${branchTestExamType}:${branchTestSubjectId}:${branchTestCategoryId}:${branchTestCount}`;
  const branchCapacityReady =
    branchCapacityKey === branchCurrentKey && branchCapacity.length > 0 &&
    branchCapacity.every((row) => row.missing === 0);
  const branchTestCapacityReady =
    branchTestCapacityKey === branchTestCurrentKey && branchTestCapacity.length > 0 &&
    branchTestCapacity.every((row) => row.missing === 0);

  const checkBranchCapacity = async (scope: "branch_exam" | "branch_test") => {
    const isExam = scope === "branch_exam";
    const subjectId = isExam ? branchSubjectId : branchTestSubjectId;
    const categoryId = isExam ? branchExamCategoryId : branchTestCategoryId;
    const examTypeValue = isExam ? branchExamType : branchTestExamType;
    const testCount = isExam ? branchExamTestCount : branchTestCount;
    const setError = isExam ? setBranchError : setBranchTestError;
    const setLoading = isExam ? setBranchCapacityLoading : setBranchTestCapacityLoading;
    const setCapacity = isExam ? setBranchCapacity : setBranchTestCapacity;
    const setKey = isExam ? setBranchCapacityKey : setBranchTestCapacityKey;
    setError(null);
    setKey("");
    setCapacity([]);
    if (!subjectId || !categoryId || !Number.isInteger(testCount) || testCount < 1 || testCount > 100) {
      setError("Sınav türünü, branşı, kategoriyi ve geçerli test sayısını seçin.");
      return;
    }
    const key = `${examTypeValue}:${subjectId}:${categoryId}:${testCount}`;
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc("branch_question_capacity", {
        p_subject_id: subjectId,
        p_exam_type: normalizeRpcExamType(examTypeValue),
        p_category_id: categoryId,
        p_test_count: testCount,
      });
      if (error) throw error;
      const rows = (data ?? []) as BranchCapacityRow[];
      if (!rows.length) throw new Error("Kategori için soru dağılımı bulunamadı.");
      setCapacity(rows);
      setKey(key);
    } catch (error: unknown) {
      setError(getSupabaseErrorMessage(error, "Soru havuzu kontrol edilemedi."));
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateBranchTests =
    async (
      e: React.FormEvent
    ) => {
      e.preventDefault();

      setBranchMessage(null);
      setBranchError(null);

      if (!branchSubjectId) {
        setBranchError(
          "Lütfen bir branş seç."
        );
        return;
      }

      if (!branchExamCategoryId) {
        setBranchError(
          "Lütfen bir branş denemesi kategorisi seç."
        );
        return;
      }

      if (!branchCapacityReady) {
        setBranchError("Seçilen kategori ve deneme sayısı için soru havuzunu kontrol edin; eksik soru varsa deneme oluşturulamaz.");
        return;
      }

      const availableQuestions =
        branchQuestionCounts[
          branchSubjectId
        ] ?? 0;

      if (
        availableQuestions <
        BRANCH_QUESTION_COUNT
      ) {
        setBranchError(
          "Seçilen branşta " +
            branchExamType +
            " sınavı için toplam " +
            availableQuestions +
            " aktif soru var. Branş denemesi oluşturmak için en az " +
            BRANCH_QUESTION_COUNT +
            " soru gerekir."
        );
        return;
      }

      if (
        branchExamTestCount < 1 ||
        branchExamTestCount > 100 ||
        !Number.isInteger(
          branchExamTestCount
        )
      ) {
        setBranchError(
          "Deneme sayısı 1 ile 100 arasında tam sayı olmalıdır."
        );
        return;
      }

      if (
        branchExamCreditCost < 0 ||
        !Number.isInteger(
          branchExamCreditCost
        )
      ) {
        setBranchError(
          "Kredi maliyeti 0 veya daha büyük bir tam sayı olmalıdır."
        );
        return;
      }

      const selectedSubject =
        subjectMap.get(
          branchSubjectId
        );

      if (!selectedSubject) {
        setBranchError(
          "Seçilen branş bulunamadı."
        );
        return;
      }

      setBranchCreating(
        true
      );

      try {
        const {
          data,
          error,
        } =
          await supabase.rpc(
            "generate_branch_tests",
            {
              p_subject_id:
                branchSubjectId,
              p_exam_type:
                normalizeRpcExamType(
                  branchExamType
                ),
              p_category_id:
                branchExamCategoryId,
              p_test_count:
                branchExamTestCount,
              p_question_count:
                BRANCH_QUESTION_COUNT,
              p_title:
                selectedSubject.name,
              p_is_free:
                branchExamIsFree,
              p_credit_cost:
                branchExamIsFree
                  ? 0
                  : branchExamCreditCost,
            }
          );

        if (error) {
          throw error;
        }

        const rows =
          (data ||
            []) as GenerateBranchTestsRow[];

        if (
          rows.length ===
          0
        ) {
          throw new Error(
            "RPC çalıştı ancak hiçbir branş denemesi oluşturulmadı."
          );
        }

        if (
          rows.some(
            (row) =>
              row.question_count !==
              BRANCH_QUESTION_COUNT
          )
        ) {
          throw new Error(
            "Branş denemesi 25 soru kuralına uygun oluşturulmadı."
          );
        }

        setBranchMessage(
          rows.length +
            " branş denemesi başarıyla oluşturuldu. Her deneme 25 sorudur."
        );

        setBranchCapacityKey("");
        setBranchCapacity([]);
        setBranchTestCapacityKey("");
        setBranchTestCapacity([]);
        setAutoCapacityKey("");
        setAutoCapacity([]);

        setBranchExamTestPage(0);
        await fetchExamTests();

        setBranchExamTestCount(
          1
        );

        setBranchExamIsFree(
          false
        );

        window.setTimeout(
          () => {
            setBranchMessage(
              null
            );
          },
          5000
        );
      } catch (err: unknown) {
        console.error(
          "Branş denemesi oluşturma hatası:",
          err
        );

        setBranchError(
          "Branş denemesi oluşturma hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      } finally {
        setBranchCreating(
          false
        );
      }
    };

  // ==================================================
  // BRANŞ TESTİ OLUŞTUR
  // ==================================================

  const handleGenerateCatalogBranchTests =
    async (e: React.FormEvent) => {
      e.preventDefault();

      setBranchTestMessage(null);
      setBranchTestError(null);

      if (!branchTestSubjectId) {
        setBranchTestError(
          "Lütfen bir branş seç."
        );
        return;
      }

      if (!branchTestCategoryId) {
        setBranchTestError(
          "Lütfen bir branş testi kategorisi seç."
        );
        return;
      }

      if (!branchTestCapacityReady) {
        setBranchTestError("Seçilen kategori ve test sayısı için soru havuzunu kontrol edin; eksik soru varsa test oluşturulamaz.");
        return;
      }

      const availableQuestions =
        branchTestQuestionCounts[
          branchTestSubjectId
        ] ?? 0;

      if (
        availableQuestions <
        BRANCH_QUESTION_COUNT
      ) {
        setBranchTestError(
          "Seçilen branşta " +
            branchTestExamType +
            " sınavı için toplam " +
            availableQuestions +
            " aktif soru var. Branş testi oluşturmak için en az " +
            BRANCH_QUESTION_COUNT +
            " soru gerekir."
        );
        return;
      }

      if (
        branchTestCount < 1 ||
        branchTestCount > 100 ||
        !Number.isInteger(
          branchTestCount
        )
      ) {
        setBranchTestError(
          "Test sayısı 1 ile 100 arasında tam sayı olmalıdır."
        );
        return;
      }

      if (
        branchTestCreditCost < 0 ||
        !Number.isInteger(
          branchTestCreditCost
        )
      ) {
        setBranchTestError(
          "Kredi maliyeti 0 veya daha büyük bir tam sayı olmalıdır."
        );
        return;
      }

      const selectedSubject =
        subjectMap.get(
          branchTestSubjectId
        );

      if (!selectedSubject) {
        setBranchTestError(
          "Seçilen branş bulunamadı."
        );
        return;
      }

      setBranchTestCreating(true);

      try {
        const { data, error } =
          await supabase.rpc(
            "generate_branch_tests",
            {
              p_subject_id:
                branchTestSubjectId,
              p_exam_type:
                normalizeRpcExamType(
                  branchTestExamType
                ),
              p_category_id:
                branchTestCategoryId,
              p_test_count:
                branchTestCount,
              p_question_count:
                BRANCH_QUESTION_COUNT,
              p_title:
                selectedSubject.name,
              p_is_free:
                branchTestIsFree,
              p_credit_cost:
                branchTestIsFree
                  ? 0
                  : branchTestCreditCost,
            }
          );

        if (error) {
          throw error;
        }

        const rows =
          (data ||
            []) as GenerateBranchTestsRow[];

        if (rows.length === 0) {
          throw new Error(
            "RPC çalıştı ancak hiçbir branş testi oluşturulmadı."
          );
        }

        if (
          rows.some(
            (row) =>
              row.question_count !==
              BRANCH_QUESTION_COUNT
          )
        ) {
          throw new Error(
            "Branş testi 25 soru kuralına uygun oluşturulmadı."
          );
        }

        setBranchTestMessage(
          rows.length +
            " branş testi başarıyla oluşturuldu. Her test 25 sorudur."
        );

        setBranchCapacityKey("");
        setBranchCapacity([]);
        setBranchTestCapacityKey("");
        setBranchTestCapacity([]);
        setAutoCapacityKey("");
        setAutoCapacity([]);

        setBranchTestPage(0);
        await fetchExamTests();
        setBranchTestCount(1);
        setBranchTestIsFree(false);

        window.setTimeout(() => {
          setBranchTestMessage(null);
        }, 5000);
      } catch (err: unknown) {
        console.error(
          "Branş testi oluşturma hatası:",
          err
        );

        setBranchTestError(
          "Branş testi oluşturma hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      } finally {
        setBranchTestCreating(false);
      }
    };

  // ==================================================
  // TÜRKİYE GENELİ TEST AKTİF / PASİF
  // ==================================================

  const toggleAutoActive =
    async (
      test: ExamTest
    ) => {
      setAutoError(null);

      try {
        const {
          data: savedTest,
          error,
        } =
          await supabase
            .from(
              "exam_tests"
            )
            .update({
              is_active:
                !test.is_active,
            })
            .eq(
              "id",
              test.id
            )
            .select("id, is_active")
            .maybeSingle();

        if (error) {
          throw error;
        }
        if (!savedTest) {
          throw new Error("Yayın durumu veritabanında güncellenmedi.");
        }

        setExamTests(
          (prev) =>
            prev.map(
              (item) =>
                item.id ===
                test.id
                  ? {
                      ...item,
                      is_active:
                        savedTest.is_active,
                    }
                  : item
            )
        );
      } catch (err: unknown) {
        setAutoError(
          "Yayın durumu güncellenemedi: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      }
    };

  // ==================================================
  // BRANŞ DENEMESİ AKTİF / PASİF
  // ==================================================

  const toggleBranchActive =
    async (
      test: ExamTest
    ) => {
      setBranchError(null);

      try {
        const {
          data: savedTest,
          error,
        } =
          await supabase
            .from(
              "exam_tests"
            )
            .update({
              is_active:
                !test.is_active,
            })
            .eq(
              "id",
              test.id
            )
            .select("id, is_active")
            .maybeSingle();

        if (error) {
          throw error;
        }
        if (!savedTest) {
          throw new Error("Yayın durumu veritabanında güncellenmedi.");
        }

        setBranchExamTests(
          (prev) =>
            prev.map(
              (item) =>
                item.id ===
                test.id
                  ? {
                      ...item,
                      is_active:
                        savedTest.is_active,
                    }
                  : item
            )
        );
      } catch (err: unknown) {
        setBranchError(
          "Branş denemesi yayın durumu güncellenemedi: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      }
    };

  // ==================================================
  // BRANŞ TESTİ AKTİF / PASİF
  // ==================================================

  const toggleCatalogBranchTestActive =
    async (test: ExamTest) => {
      setBranchTestError(null);

      try {
        const { data: savedTest, error } =
          await supabase
            .from("exam_tests")
            .update({
              is_active: !test.is_active,
            })
            .eq("id", test.id)
            .select("id, is_active")
            .maybeSingle();

        if (error) {
          throw error;
        }
        if (!savedTest) {
          throw new Error("Yayın durumu veritabanında güncellenmedi.");
        }

        setBranchTests((prev) =>
          prev.map((item) =>
            item.id === test.id
              ? {
                  ...item,
                  is_active: savedTest.is_active,
                }
              : item
          )
        );
      } catch (err: unknown) {
        setBranchTestError(
          "Branş testi yayın durumu güncellenemedi: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      }
    };

  // ==================================================
  // TÜRKİYE GENELİ TEST SİL
  // ==================================================

  const deleteAutoTest =
    async (
      test: ExamTest
    ) => {
      const confirmed = await confirm({
        title: "Otomatik Denemeyi Sil",
        description:
          "Bu otomatik denemeyi ve içindeki tüm soru bağlantılarını silmek istediğine emin misin?",
        confirmLabel: "Sil",
        cancelLabel: "Vazgeç",
        tone: "danger",
      });
      if (!confirmed) {
        return;
      }

      setAutoError(null);
      setAutoMessage(null);

      try {
        const {
          error:
            questionsError,
        } =
          await supabase
            .from(
              "exam_test_questions"
            )
            .delete()
            .eq(
              "exam_test_id",
              test.id
            );

        if (questionsError) {
          throw questionsError;
        }

        const {
          error,
        } =
          await supabase
            .from(
              "exam_tests"
            )
            .delete()
            .eq(
              "id",
              test.id
            );

        if (error) {
          throw error;
        }

        setExamTests(
          (prev) =>
            prev.filter(
              (item) =>
                item.id !==
                test.id
            )
        );

        setExamTestTotal(
          (prev) =>
            Math.max(
              0,
              prev - 1
            )
        );

        setAutoQuestions(
          (prev) => {
            const next = {
              ...prev,
            };

            delete next[
              test.id
            ];

            return next;
          }
        );

        setAutoQuestionLoading(
          (prev) => {
            const next = {
              ...prev,
            };

            delete next[
              test.id
            ];

            return next;
          }
        );

        setAutoExpandedId(
          (current) =>
            current ===
            test.id
              ? null
              : current
        );
      } catch (err: unknown) {
        setAutoError(
          "Silme hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      }
    };

  // ==================================================
  // BRANŞ DENEMESİ SİL
  // ==================================================

  const deleteBranchTest =
    async (
      test: ExamTest
    ) => {
      const confirmed = await confirm({
        title: "Branş Denemesini Sil",
        description:
          "Bu branş denemesini ve içindeki tüm soru bağlantılarını silmek istediğine emin misin?",
        confirmLabel: "Sil",
        cancelLabel: "Vazgeç",
        tone: "danger",
      });
      if (!confirmed) {
        return;
      }

      setBranchError(null);
      setBranchMessage(null);

      try {
        const {
          error: questionsError,
        } =
          await supabase
            .from(
              "exam_test_questions"
            )
            .delete()
            .eq(
              "exam_test_id",
              test.id
            );

        if (questionsError) {
          throw questionsError;
        }

        const {
          data: deletedTests,
          error,
        } =
          await supabase
            .from(
              "exam_tests"
            )
            .delete()
            .eq(
              "id",
              test.id
            )
            .select("id");

        if (error) {
          throw error;
        }

        if (
          !deletedTests ||
          deletedTests.length ===
            0
        ) {
          throw new Error(
            "Deneme silme isteği çalıştı ancak veritabanında hiçbir deneme silinmedi."
          );
        }

        setBranchExamTests(
          (prev) =>
            prev.filter(
              (item) =>
                item.id !==
                test.id
            )
        );

        setBranchExamTestTotal(
          (prev) =>
            Math.max(
              0,
              prev - 1
            )
        );

        setBranchQuestions(
          (prev) => {
            const next = {
              ...prev,
            };

            delete next[
              test.id
            ];

            return next;
          }
        );

        setBranchQuestionLoading(
          (prev) => {
            const next = {
              ...prev,
            };

            delete next[
              test.id
            ];

            return next;
          }
        );

        setBranchExpandedId(
          (current) =>
            current ===
            test.id
              ? null
              : current
        );

        setBranchMessage(
          `"${test.title}" başarıyla silindi.`
        );

        window.setTimeout(
          () => {
            setBranchMessage(
              null
            );
          },
          4000
        );
      } catch (err: unknown) {
        console.error(
          "Branş denemesi silme hatası:",
          err
        );

        setBranchError(
          "Branş denemesi silme hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      }
    };

  // ==================================================
  // BRANŞ TESTİ SİL
  // ==================================================

  const deleteCatalogBranchTest =
    async (test: ExamTest) => {
      const confirmed = await confirm({
        title: "Branş Testini Sil",
        description:
          "Bu branş testini ve içindeki tüm soru bağlantılarını silmek istediğine emin misin?",
        confirmLabel: "Sil",
        cancelLabel: "Vazgeç",
        tone: "danger",
      });
      if (!confirmed) {
        return;
      }

      setBranchTestError(null);
      setBranchTestMessage(null);

      try {
        const { error: questionsError } =
          await supabase
            .from("exam_test_questions")
            .delete()
            .eq("exam_test_id", test.id);

        if (questionsError) {
          throw questionsError;
        }

        const { data: deletedTests, error } =
          await supabase
            .from("exam_tests")
            .delete()
            .eq("id", test.id)
            .select("id");

        if (error) {
          throw error;
        }

        if (!deletedTests || deletedTests.length === 0) {
          throw new Error(
            "Branş testi silme isteği çalıştı ancak veritabanında hiçbir kayıt silinmedi."
          );
        }

        setBranchTests((prev) =>
          prev.filter((item) => item.id !== test.id)
        );

        setBranchTestTotal((prev) =>
          Math.max(0, prev - 1)
        );

        setBranchTestQuestions((prev) => {
          const next = { ...prev };
          delete next[test.id];
          return next;
        });

        setBranchTestQuestionLoading((prev) => {
          const next = { ...prev };
          delete next[test.id];
          return next;
        });

        setBranchTestExpandedId((current) =>
          current === test.id ? null : current
        );

        setBranchTestMessage(
          `"${test.title}" başarıyla silindi.`
        );

        window.setTimeout(() => {
          setBranchTestMessage(null);
        }, 4000);
      } catch (err: unknown) {
        console.error(
          "Branş testi silme hatası:",
          err
        );

        setBranchTestError(
          "Branş testi silme hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      }
    };

  // ==================================================
  // TÜRKİYE GENELİ TEST SORULARI
  // ==================================================

  const fetchAutoTestQuestions =
    async (
      testId: string
    ) => {
      setAutoQuestionLoading(
        (prev) => ({
          ...prev,
          [testId]:
            true,
        })
      );

      try {
        const {
          data,
          error,
        } =
          await supabase
            .from(
              "exam_test_questions"
            )
            .select(
              "id, exam_test_id, question_id, order_no, questions(id, text, subject, subject_id, category)"
            )
            .eq(
              "exam_test_id",
              testId
            )
            .order(
              "order_no",
              {
                ascending:
                  true,
              }
            );

        if (error) {
          throw error;
        }

        setAutoQuestions(
          (prev) => ({
            ...prev,
            [testId]:
              (data ||
                []) as unknown as TestQuestionLink[],
          })
        );
      } catch (err: unknown) {
        setAutoError(
          "Deneme soruları yüklenemedi: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      } finally {
        setAutoQuestionLoading(
          (prev) => ({
            ...prev,
            [testId]:
              false,
          })
        );
      }
    };

  // ==================================================
  // BRANŞ DENEMESİ SORULARI
  // ==================================================

  const fetchBranchTestQuestions =
    async (
      testId: string
    ) => {
      setBranchQuestionLoading(
        (prev) => ({
          ...prev,
          [testId]:
            true,
        })
      );

      try {
        const {
          data,
          error,
        } =
          await supabase
            .from(
              "exam_test_questions"
            )
            .select(
              "id, exam_test_id, question_id, order_no, questions(id, text, subject, subject_id, category)"
            )
            .eq(
              "exam_test_id",
              testId
            )
            .order(
              "order_no",
              {
                ascending:
                  true,
              }
            );

        if (error) {
          throw error;
        }

        setBranchQuestions(
          (prev) => ({
            ...prev,
            [testId]:
              (data ||
                []) as unknown as TestQuestionLink[],
          })
        );
      } catch (err: unknown) {
        setBranchError(
          "Branş denemesi soruları yüklenemedi: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      } finally {
        setBranchQuestionLoading(
          (prev) => ({
            ...prev,
            [testId]:
              false,
          })
        );
      }
    };

  const toggleAutoExpand =
    async (
      test: ExamTest
    ) => {
      setAutoError(null);

      if (
        autoExpandedId ===
        test.id
      ) {
        setAutoExpandedId(
          null
        );
        return;
      }

      setAutoExpandedId(
        test.id
      );

      await fetchAutoTestQuestions(
        test.id
      );
    };

  const toggleBranchExpand =
    async (
      test: ExamTest
    ) => {
      setBranchError(null);

      if (
        branchExpandedId ===
        test.id
      ) {
        setBranchExpandedId(
          null
        );
        return;
      }

      setBranchExpandedId(
        test.id
      );

      await fetchBranchTestQuestions(
        test.id
      );
    };

  // ==================================================
  // BRANŞ TESTİ SORULARI
  // ==================================================

  const fetchCatalogBranchTestQuestions =
    async (testId: string) => {
      setBranchTestQuestionLoading((prev) => ({
        ...prev,
        [testId]: true,
      }));

      try {
        const { data, error } =
          await supabase
            .from("exam_test_questions")
            .select(
              "id, exam_test_id, question_id, order_no, questions(id, text, subject, subject_id, category)"
            )
            .eq("exam_test_id", testId)
            .order("order_no", { ascending: true });

        if (error) {
          throw error;
        }

        setBranchTestQuestions((prev) => ({
          ...prev,
          [testId]:
            (data || []) as unknown as TestQuestionLink[],
        }));
      } catch (err: unknown) {
        setBranchTestError(
          "Branş testi soruları yüklenemedi: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            )
        );
      } finally {
        setBranchTestQuestionLoading((prev) => ({
          ...prev,
          [testId]: false,
        }));
      }
    };

  const toggleCatalogBranchTestExpand =
    async (test: ExamTest) => {
      setBranchTestError(null);

      if (branchTestExpandedId === test.id) {
        setBranchTestExpandedId(null);
        return;
      }

      setBranchTestExpandedId(test.id);
      await fetchCatalogBranchTestQuestions(test.id);
    };

  // ==================================================
  // MANUEL DENEME OLUŞTUR
  // ==================================================

  const handleCreateTemplate =
    async (
      e: React.FormEvent
    ) => {
      e.preventDefault();

      const cleanTitle =
        title.trim();

      if (!cleanTitle) {
        toast({
          message: "Lütfen deneme başlığını girin.",
          variant: "warning",
        });
        return;
      }

      if (
        !Number.isInteger(
          durationMinutes
        ) ||
        durationMinutes <= 0
      ) {
        toast({
          message: "Süre 0'dan büyük bir tam sayı olmalıdır.",
          variant: "warning",
        });
        return;
      }

      if (
        !Number.isInteger(
          creditCost
        ) ||
        creditCost < 0
      ) {
        toast({
          message:
            "Kredi maliyeti 0 veya daha büyük bir tam sayı olmalıdır.",
          variant: "warning",
        });
        return;
      }

      setCreating(
        true
      );

      try {
        const {
          error,
        } =
          await supabase
            .from(
              "exam_templates"
            )
            .insert({
              title:
                cleanTitle,
              exam_type:
                examType,
              category:
                examType,
              description:
                description.trim() ||
                null,
              duration_minutes:
                durationMinutes,
              total_questions:
                0,
              credit_cost:
                creditCost,
              is_active:
                false,
            });

        if (error) {
          throw error;
        }

        setMessage(
          "Deneme oluşturuldu. Aşağıdan soru ekleyebilirsin."
        );

        setTitle("");
        setDescription("");

        await fetchTemplates();

        window.setTimeout(
          () => {
            setMessage(
              null
            );
          },
          4000
        );
      } catch (err: unknown) {
        toast({
          message:
            "Deneme oluşturma hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            ),
          variant: "error",
        });
      } finally {
        setCreating(
          false
        );
      }
    };

  // ==================================================
  // MANUEL DENEME SİL
  // ==================================================

  const handleDeleteTemplate =
    async (
      id: string
    ) => {
      const confirmed = await confirm({
        title: "Denemeyi Sil",
        description:
          "Bu denemeyi ve içindeki tüm soru bağlantılarını silmek istediğine emin misin?",
        confirmLabel: "Sil",
        cancelLabel: "Vazgeç",
        tone: "danger",
      });
      if (!confirmed) {
        return;
      }

      try {
        const {
          error,
        } =
          await supabase
            .from(
              "exam_templates"
            )
            .delete()
            .eq(
              "id",
              id
            );

        if (error) {
          throw error;
        }

        setTemplates(
          (prev) =>
            prev.filter(
              (t) =>
                t.id !==
                id
            )
        );

        setTemplateQuestions(
          (prev) => {
            const next = {
              ...prev,
            };

            delete next[
              id
            ];

            return next;
          }
        );

        if (
          expandedId ===
          id
        ) {
          setExpandedId(
            null
          );
        }
      } catch (err: unknown) {
        toast({
          message:
            "Silme hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            ),
          variant: "error",
        });
      }
    };

  // ==================================================
  // MANUEL DENEME AKTİF / PASİF
  // ==================================================

  const toggleActive =
    async (
      t: ExamTemplate
    ) => {
      try {
        const {
          error,
        } =
          await supabase
            .from(
              "exam_templates"
            )
            .update({
              is_active:
                !t.is_active,
            })
            .eq(
              "id",
              t.id
            );

        if (error) {
          throw error;
        }

        setTemplates(
          (prev) =>
            prev.map(
              (item) =>
                item.id ===
                t.id
                  ? {
                      ...item,
                      is_active:
                        !item.is_active,
                    }
                  : item
            )
        );
      } catch (err: unknown) {
        toast({
          message:
            "Güncelleme hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            ),
          variant: "error",
        });
      }
    };

  // ==================================================
  // MANUEL DENEME SORULARI
  // ==================================================

  const fetchTemplateQuestions =
    async (
      templateId: string
    ): Promise<
      TemplateQuestionLink[]
    > => {
      try {
        const {
          data,
          error,
        } =
          await supabase
            .from(
              "exam_template_questions"
            )
            .select(
              "id, template_id, question_id, order_no, questions(id, text, subject, subject_id, category)"
            )
            .eq(
              "template_id",
              templateId
            )
            .order(
              "order_no",
              {
                ascending:
                  true,
              }
            );

        if (error) {
          throw error;
        }

        const links =
          (data ||
            []) as unknown as TemplateQuestionLink[];

        setTemplateQuestions(
          (prev) => ({
            ...prev,
            [templateId]:
              links,
          })
        );

        return links;
      } catch (err) {
        console.error(
          "Deneme soruları yüklenemedi:",
          err
        );

        setTemplateQuestions(
          (prev) => ({
            ...prev,
            [templateId]:
              [],
          })
        );

        return [];
      }
    };

  const handleExpand =
    (
      t: ExamTemplate
    ) => {
      if (
        expandedId ===
        t.id
      ) {
        setExpandedId(
          null
        );
        return;
      }

      setExpandedId(
        t.id
      );

      void fetchTemplateQuestions(
        t.id
      );

      setPoolResults([]);
      setPoolSearch("");
    };

  // ==================================================
  // MANUEL HAVUZ ARAMA
  // ==================================================

  const searchPool =
    async () => {
      setPoolLoading(
        true
      );

      try {
        const activeTemplate =
          templates.find(
            (t) =>
              t.id ===
              expandedId
          );

        const normalizedExam =
          normalizeExamType(
            activeTemplate?.exam_type ||
              activeTemplate?.category ||
              ""
          );

        if (
          ![
            "DHBT",
            "MBSTS",
            "DKAB",
          ].includes(
            normalizedExam
          )
        ) {
          setPoolResults([]);
          return;
        }

        let query =
          supabase
            .from(
              "questions"
            )
            .select(
              `
                id,
                text,
                subject,
                subject_id,
                category,
                created_at,
                question_exam_eligibility!inner (
                  exam_type
                )
              `
            )
            .ilike(
              "question_exam_eligibility.exam_type",
              normalizedExam
            )
            .eq(
              "is_active",
              true
            )
            .order(
              "created_at",
              {
                ascending:
                  false,
              }
            )
            .limit(
              20
            );

        if (
          poolSearch.trim()
        ) {
          query =
            query.ilike(
              "text",
              "%" +
                poolSearch.trim() +
                "%"
            );
        }

        const {
          data,
          error,
        } =
          await query;

        if (error) {
          throw error;
        }

        setPoolResults(
          (data ||
            []) as unknown as QuestionRow[]
        );
      } catch (err: unknown) {
        console.error(
          "Havuz araması başarısız:",
          err
        );

        toast({
          message:
            "Havuz araması başarısız: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            ),
          variant: "error",
        });

        setPoolResults([]);
      } finally {
        setPoolLoading(
          false
        );
      }
    };

  // ==================================================
  // MANUEL DENEMEYE SORU EKLE
  // ==================================================

  const addQuestionToTemplate =
    async (
      templateId: string,
      questionId: string
    ) => {
      try {
        const existing =
          templateQuestions[
            templateId
          ] || [];

        const alreadyAdded =
          existing.some(
            (link) =>
              link.question_id ===
              questionId
          );

        if (
          alreadyAdded
        ) {
          return;
        }

        const nextOrder =
          existing.length;

        const {
          error,
        } =
          await supabase
            .from(
              "exam_template_questions"
            )
            .insert({
              template_id:
                templateId,
              question_id:
                questionId,
              order_no:
                nextOrder,
            });

        if (error) {
          throw error;
        }

        const updatedLinks =
          await fetchTemplateQuestions(
            templateId
          );

        const newCount =
          updatedLinks.length;

        const {
          error:
            updateError,
        } =
          await supabase
            .from(
              "exam_templates"
            )
            .update({
              total_questions:
                newCount,
            })
            .eq(
              "id",
              templateId
            );

        if (updateError) {
          throw updateError;
        }

        setTemplates(
          (prev) =>
            prev.map(
              (item) =>
                item.id ===
                templateId
                  ? {
                      ...item,
                      total_questions:
                        newCount,
                    }
                  : item
            )
        );
      } catch (err: unknown) {
        const errorMessage =
          getSupabaseErrorMessage(
            err,
            "Bilinmeyen hata."
          );

        if (
          errorMessage
            .toLowerCase()
            .includes(
              "duplicate"
            )
        ) {
          toast({
            message: "Bu soru zaten bu denemede var.",
            variant: "warning",
          });
        } else {
          toast({
            message: "Ekleme hatası: " + errorMessage,
            variant: "error",
          });
        }
      }
    };

  // ==================================================
  // MANUEL DENEMEDEN SORU KALDIR
  // ==================================================

  const removeQuestionFromTemplate =
    async (
      templateId: string,
      linkId: string
    ) => {
      try {
        const {
          error,
        } =
          await supabase
            .from(
              "exam_template_questions"
            )
            .delete()
            .eq(
              "id",
              linkId
            );

        if (error) {
          throw error;
        }

        const updatedLinks =
          await fetchTemplateQuestions(
            templateId
          );

        const newCount =
          updatedLinks.length;

        const {
          error:
            updateError,
        } =
          await supabase
            .from(
              "exam_templates"
            )
            .update({
              total_questions:
                newCount,
            })
            .eq(
              "id",
              templateId
            );

        if (updateError) {
          throw updateError;
        }

        setTemplates(
          (prev) =>
            prev.map(
              (item) =>
                item.id ===
                templateId
                  ? {
                      ...item,
                      total_questions:
                        newCount,
                    }
                  : item
            )
        );
      } catch (err: unknown) {
        toast({
          message:
            "Kaldırma hatası: " +
            getSupabaseErrorMessage(
              err,
              "Bilinmeyen hata."
            ),
          variant: "error",
        });
      }
    };

  // ==================================================
  // RENDER
  // ==================================================

  return (
    <div className="min-h-screen bg-[#070a0f] text-white p-4 sm:p-8">
      <main className="max-w-5xl mx-auto space-y-8">

        {/* BAŞLIK */}
        <div className="space-y-2">
          <h1 className="text-3xl font-black">
            Deneme Yönetim Merkezi
          </h1>

          <p className="text-xs sm:text-sm text-slate-400">
            Türkiye geneli denemeleri,
            branş denemelerini, branş testlerini ve manuel
            denemeleri tek merkezden yönet.
          </p>
        </div>

        {/* ==================================================
            TÜRKİYE GENELİ DENEMELERİ (GENEL DENEMELER)
        ================================================== */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold">
              Türkiye Geneli Denemeleri
            </h2>

            <p className="text-[11px] text-slate-500">
              Seçilen aktif blueprint
              üzerinden otomatik genel deneme
              oluşturur.
            </p>
          </div>

          {autoMessage && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
              {autoMessage}
            </div>
          )}

          {autoError && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold whitespace-pre-line">
              {autoError}
            </div>
          )}

          <form
            onSubmit={
              handleGenerateAutoTests
            }
            className="bg-slate-900/50 border border-slate-800 rounded-3xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">

              <div>
                <h3 className="text-sm font-bold text-slate-200">
                  Otomatik Deneme Oluştur
                </h3>

                <p className="text-[11px] text-slate-500 mt-1">
                  Sorular backend tarafındaki
                  aktif blueprint kurallarına göre
                  seçilir.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {blueprintLoading && (
                  <Loader2
                    size={13}
                    className="animate-spin text-slate-500"
                  />
                )}

                {activeBlueprint ? (
                  <span className="inline-flex items-center gap-1.5 w-fit text-[11px] font-bold px-3 py-1.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-lg">
                    <span>
                      {normalizeExamType(
                        activeBlueprint.exam_type
                      )}
                    </span>

                    <span className="text-slate-600">
                      ·
                    </span>

                    <span>
                      {
                        activeBlueprint.total_questions
                      }{" "}
                      soru
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-lg">
                    Aktif blueprint bulunamadı
                  </span>
                )}

                <button
                  type="button"
                  onClick={
                    handleRefreshBlueprint
                  }
                  disabled={
                    blueprintLoading
                  }
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-50"
                  aria-label="Blueprint yenile"
                  title="Aktif blueprint'i yenile"
                >
                  <RefreshCw
                    size={14}
                    className={
                      blueprintLoading
                        ? "animate-spin"
                        : ""
                    }
                  />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Sınav Türü
                </label>

                <select
                  value={
                    autoExamType
                  }
                  onChange={(e) => {
                    setAutoExamType(
                      e.target.value
                    );
                    setAutoCategoryId(
                      ""
                    );
                    setExamTestPage(0);
                    setAutoMessage(null);
                    setAutoError(null);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                >
                  {AUTO_EXAM_TYPES.map(
                    (exam) => (
                      <option
                        key={
                          exam.id
                        }
                        value={
                          exam.id
                        }
                      >
                        {
                          exam.label
                        }
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Kategori
                </label>

                <select
                  value={
                    autoCategoryId
                  }
                  onChange={(e) => {
                    setAutoCategoryId(
                      e.target.value
                    );
                    setAutoMessage(null);
                    setAutoError(null);
                  }}
                  disabled={
                    availableGeneralExamCategories.length ===
                    0
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35 disabled:opacity-50"
                >
                  {availableGeneralExamCategories.length ===
                  0 ? (
                    <option value="">
                      Aktif kategori bulunamadı
                    </option>
                  ) : (
                    availableGeneralExamCategories.map(
                      (category) => (
                        <option
                          key={
                            category.id
                          }
                          value={
                            category.id
                          }
                        >
                          {
                            category.name
                          }
                        </option>
                      )
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Deneme Sayısı
                </label>

                <input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={
                    autoTestCount
                  }
                  onChange={(e) =>
                    setAutoTestCount(
                      Number(
                        e.target.value
                      )
                    )
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Kredi Maliyeti
                </label>

                <input
                  type="number"
                  min={0}
                  step={1}
                  value={
                    autoCreditCost
                  }
                  onChange={(e) =>
                    setAutoCreditCost(
                      Number(
                        e.target.value
                      )
                    )
                  }
                  disabled={
                    autoIsFree
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35 disabled:opacity-50"
                />
              </div>

              <div className="flex items-center">
                <label className="flex items-center gap-3 cursor-pointer bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 w-full">
                  <input
                    type="checkbox"
                    checked={
                      autoIsFree
                    }
                    onChange={(e) =>
                      setAutoIsFree(
                        e.target.checked
                      )
                    }
                    className="h-4 w-4 accent-[#C1A15D]"
                  />

                  <span className="text-xs font-bold text-slate-200">
                    Ücretsiz deneme
                  </span>
                </label>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4 text-[11px] text-slate-400">
              {activeBlueprint ? (
                <>
                  <span className="text-slate-200 font-bold">
                    {
                      activeBlueprint.name
                    }
                  </span>

                  <span className="text-slate-600">
                    {" "}
                    ·{" "}
                  </span>

                  {
                    activeBlueprint.total_questions
                  }{" "}
                  soru.

                  <span className="block mt-1 text-slate-500">
                    Üretimde sınav için aktif
                    blueprint kullanılır.
                  </span>
                </>
              ) : (
                <span>
                  {blueprintLoading
                    ? "Blueprint kontrol ediliyor..."
                    : "Seçilen sınav için aktif blueprint bulunamadı."}
                </span>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-slate-200">Ders ve konu bazlı soru yeterliliği</h4>
                  <p className="mt-1 text-slate-400">Blueprint yüzdeleri korunur. İstenen denemelerin tamamı için kullanılmamış uygun sorular sayılır.</p>
                </div>
                <button type="button" onClick={() => void checkAutoCapacity()}
                  disabled={autoCapacityLoading || !selectedBlueprint || !autoCategoryId}
                  className="rounded-xl border border-[#C1A15D]/30 bg-[#C1A15D]/10 px-3 py-2 font-bold text-[#C1A15D] disabled:opacity-50">
                  {autoCapacityLoading ? "Kontrol ediliyor…" : "Soru havuzunu kontrol et"}
                </button>
              </div>
              {autoCapacityError && <p role="alert" className="mt-3 text-rose-400">{autoCapacityError}</p>}
              {autoCapacityIsCurrent && <>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left">
                    <thead className="text-slate-400"><tr className="border-b border-slate-800">
                      <th className="py-2 pr-3">Bölüm / konu</th><th className="py-2 pr-3">Pay</th>
                      <th className="py-2 pr-3">Deneme başı</th><th className="py-2 pr-3">Gerekli</th>
                      <th className="py-2 pr-3">Uygun</th><th className="py-2">Eksik</th>
                    </tr></thead>
                    <tbody>{autoCapacity.map((row) => <tr key={`${row.section_name}:${row.topic_name}`} className="border-b border-slate-800/70">
                      <td className="py-2 pr-3 text-slate-200">
                        <span className="font-semibold">{row.section_name} · {row.topic_name === "islam-inanc-esaslari" ? "İslam İnanç Esasları" : row.topic_name === "islam-ibadet-esaslari" ? "İslam İbadet Esasları" : row.topic_name.replaceAll("-", " ")}</span>
                        <span className="block text-[11px] text-slate-500">Ders: {row.mapped_subjects}</span>
                      </td>
                      <td className="py-2 pr-3">%{row.percentage}</td>
                      <td className="py-2 pr-3">{row.per_test}</td>
                      <td className="py-2 pr-3">{row.needed}</td>
                      <td className="py-2 pr-3">{row.available}</td>
                      <td className={`py-2 font-bold ${row.missing > 0 ? "text-rose-400" : "text-emerald-400"}`}>{row.missing}</td>
                    </tr>)}</tbody>
                  </table>
                </div>
                <p className={`mt-3 font-bold ${autoCapacityHasShortage ? "text-rose-400" : "text-emerald-400"}`}>
                  {autoCapacityHasShortage ? "Eksik konu soruları tamamlanmadan deneme oluşturulamaz." : "Konu sayıları yeterli. Ortak soru kullanımı üretim sırasında ayrıca kontrol edilir."}
                </p>
              </>}
              {!autoCapacityIsCurrent && !autoCapacityError && <p className="mt-3 text-slate-500">Deneme oluşturmadan önce havuzu kontrol edin.</p>}
            </div>

            <button
              type="submit"
              disabled={
                autoCreating ||
                blueprintLoading ||
                !autoCategoryId ||
                !autoCapacityIsCurrent ||
                autoCapacityHasShortage
              }
              className="py-3 px-6 bg-[#C1A15D] hover:bg-[#b0914d] text-slate-950 font-black text-xs rounded-2xl flex items-center gap-2 disabled:opacity-50"
            >
              {autoCreating ? (
                <Loader2
                  size={16}
                  className="animate-spin"
                />
              ) : (
                <PlusCircle
                  size={16}
                />
              )}

              {autoCreating
                ? "Denemeler oluşturuluyor..."
                : "Denemeleri Oluştur"}
            </button>
          </form>

          {/* OLUŞTURULAN TÜRKİYE GENELİ DENEMELER */}
          <details className="group rounded-2xl border border-slate-800 bg-slate-900/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-slate-200 [&::-webkit-details-marker]:hidden">
              <span className="text-sm font-bold">
                Oluşturulan Türkiye Geneli
                Denemeleri (
                {
                  examTestTotal
                }
                )
              </span>
              <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="space-y-3 border-t border-slate-800 p-3">

            {!autoLoading &&
              examTests.length ===
                0 && (
                <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 text-[11px] text-slate-500">
                  Henüz otomatik genel deneme
                  oluşturulmadı.
                </div>
              )}

            {examTests.map(
              (test) => {
                const blueprint =
                  test.blueprint_id
                    ? blueprintMap.get(
                        test.blueprint_id
                      )
                    : undefined;

                const examLabel =
                  blueprint
                    ? normalizeExamType(
                        blueprint.exam_type
                      )
                    : normalizeExamType(
                        test.exam_type
                      ) || "SINAV";

                return (
                  <div
                    key={
                      test.id
                    }
                    className="bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden"
                  >
                    <div className="p-4 flex items-center justify-between gap-3">

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">

                          <span className="text-sm font-bold text-white">
                            {
                              test.title
                            }
                          </span>

                          <span className="text-[11px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md uppercase">
                            {
                              examLabel
                            }
                          </span>

                          <span className="text-[11px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md">
                            {test.is_free
                              ? "Ücretsiz"
                              : test.credit_cost +
                                " kredi"}
                          </span>

                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                              test.is_active
                                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                : "bg-slate-800 text-slate-400 border-slate-700"
                            }`}
                          >
                            {test.is_active
                              ? "Yayında"
                              : "Taslak"}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-400 mt-1">
                          Test #
                          {
                            test.test_no
                          }{" "}
                          ·{" "}
                          {blueprint?.total_questions ||
                            0}{" "}
                          soru
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">

                        <button
                          type="button"
                          onClick={() =>
                            toggleAutoActive(
                              test
                            )
                          }
                          className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                        >
                          {test.is_active
                            ? "Yayından Kaldır"
                            : "Yayınla"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            toggleAutoExpand(
                              test
                            )
                          }
                          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                        >
                          {autoExpandedId ===
                          test.id ? (
                            <ChevronUp
                              size={15}
                            />
                          ) : (
                            <ChevronDown
                              size={15}
                            />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            deleteAutoTest(
                              test
                            )
                          }
                          className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                        >
                          <Trash2
                            size={15}
                          />
                        </button>
                      </div>
                    </div>

                    {autoExpandedId ===
                      test.id && (
                      <div className="border-t border-slate-800 p-4 space-y-4 bg-slate-950/40">

                        <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                          <ListChecks
                            size={14}
                          />

                          Bu Denemedeki
                          Sorular (
                          {
                            (
                              autoQuestions[
                                test.id
                              ] ||
                              []
                            ).length
                          }
                          )
                        </h4>

                        {autoQuestionLoading[
                          test.id
                        ] ? (
                          <Loader2
                            className="animate-spin text-slate-500"
                            size={16}
                          />
                        ) : (
                          <div className="space-y-2">

                            {(
                              autoQuestions[
                                test.id
                              ] ||
                              []
                            ).map(
                              (
                                link,
                                index
                              ) => (
                                <div
                                  key={
                                    link.id
                                  }
                                  className="flex items-center gap-2 bg-slate-900/60 border border-slate-800 rounded-xl px-3 py-2"
                                >
                                  <span className="text-[11px] text-slate-500 shrink-0">
                                    {
                                      index +
                                      1
                                    }.
                                  </span>

                                  <span className="text-[11px] text-slate-300 truncate">
                                    {link
                                      .questions
                                      ?.text ||
                                      "(soru bulunamadı)"}
                                  </span>
                                </div>
                              )
                            )}

                            {(
                              autoQuestions[
                                test.id
                              ] ||
                              []
                            ).length ===
                              0 && (
                              <p className="text-[11px] text-slate-500">
                                Bu denemede
                                soru bulunmuyor.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              }
            )}

            {/* GENEL DENEMELER SAYFALAMA KONTROLLERİ */}
            {examTestTotal > EXAM_TEST_PAGE_SIZE && (
              <div className="mt-4 flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3">
                <button
                  type="button"
                  onClick={() =>
                    setExamTestPage((page) =>
                      Math.max(0, page - 1)
                    )
                  }
                  disabled={examTestPage === 0 || autoLoading}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  Önceki
                </button>

                <div className="text-xs font-bold text-slate-400">
                  Sayfa {examTestPage + 1} /{" "}
                  {Math.max(
                    1,
                    Math.ceil(
                      examTestTotal /
                        EXAM_TEST_PAGE_SIZE
                    )
                  )}
                  <span className="ml-2 text-slate-500 font-normal">
                    (Toplam {examTestTotal} kayıt)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setExamTestPage((page) => page + 1)
                  }
                  disabled={
                    (examTestPage + 1) *
                      EXAM_TEST_PAGE_SIZE >=
                      examTestTotal ||
                    autoLoading
                  }
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  Sonraki
                </button>
              </div>
            )}
            </div>
          </details>
        </section>

        {/* ==================================================
            BRANŞ DENEMELERİ (test_type: "branch")
        ================================================== */}

        <section className="space-y-4">

          <div className="space-y-1">
            <h2 className="text-lg font-bold">
              Branş Denemeleri
            </h2>

            <p className="text-[11px] text-slate-500">
              Seçtiğin sınav ve branştaki
              gerçek soru havuzundan otomatik
              branş denemesi oluştur.
            </p>
          </div>

          {branchMessage && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
              {branchMessage}
            </div>
          )}

          {branchError && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold whitespace-pre-line">
              {branchError}
            </div>
          )}

          <form
            onSubmit={
              handleGenerateBranchTests
            }
            className="bg-slate-900/50 border border-slate-800 rounded-3xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">

              <div>
                <h3 className="text-sm font-bold text-slate-200">
                  Branş Denemesi Oluştur
                </h3>

                <p className="text-[11px] text-slate-500 mt-1">
                  Her branş için yalnızca
                  seçilen sınava uygun aktif
                  sorular kullanılır.
                </p>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500">
                {branchCountsLoading && (
                  <>
                    <Loader2
                      size={13}
                      className="animate-spin"
                    />
                    Soru sayıları
                    hesaplanıyor...
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

              {/* SINAV */}
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Sınav Türü
                </label>

                <select
                  value={
                    branchExamType
                  }
                  onChange={(e) => {
                    const newExam = e.target.value;
                    setBranchExamType(
                      newExam
                    );
                    setBranchMessage(null);
                    setBranchError(null);
                    void fetchBranchQuestionCounts(
                      newExam
                    );
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                >
                  {AUTO_EXAM_TYPES.map(
                    (exam) => (
                      <option
                        key={
                          exam.id
                        }
                        value={
                          exam.id
                        }
                      >
                        {
                          exam.label
                        }
                      </option>
                    )
                  )}
                </select>
              </div>

              {/* BRANŞ */}
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Branş
                </label>

                <select
                  value={
                    branchSubjectId
                  }
                  onFocus={() => {
                    if (
                      Object.keys(
                        branchQuestionCounts
                      ).length === 0 &&
                      !branchCountsLoading
                    ) {
                      void fetchBranchQuestionCounts(
                        branchExamType
                      );
                    }
                  }}
                  onChange={(e) => {
                    const nextId =
                      e.target.value;

                    setBranchSubjectId(
                      nextId
                    );

                    setBranchMessage(null);
                    setBranchError(null);

                  }}
                  disabled={
                    poolSubjects.length ===
                      0 ||
                    branchCountsLoading
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35 disabled:opacity-50"
                >
                  <option value="">
                    Branş seç...
                  </option>

                  {poolSubjects.map(
                    (
                      subject
                    ) => {
                      const count =
                        branchQuestionCounts[
                          subject.id
                        ] ?? 0;

                      return (
                        <option
                          key={
                            subject.id
                          }
                          value={
                            subject.id
                          }
                          disabled={
                            count ===
                            0
                          }
                        >
                          {subject.name}{" "}
                          —{" "}
                          {count}{" "}
                          soru
                        </option>
                      );
                    }
                  )}
                </select>
              </div>

              {/* KATEGORİ */}
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Kategori
                </label>

                <select
                  value={
                    branchExamCategoryId
                  }
                  onChange={(e) => {
                    setBranchExamCategoryId(
                      e.target.value
                    );
                    setBranchMessage(null);
                    setBranchError(null);
                  }}
                  disabled={
                    availableBranchExamCategories.length ===
                    0
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35 disabled:opacity-50"
                >
                  {availableBranchExamCategories.length ===
                  0 ? (
                    <option value="">
                      Uygun kategori bulunamadı
                    </option>
                  ) : (
                    availableBranchExamCategories.map(
                      (category) => (
                        <option
                          key={
                            category.id
                          }
                          value={
                            category.id
                          }
                        >
                          {
                            category.name
                          }
                        </option>
                      )
                    )
                  )}
                </select>
              </div>

              {/* SORU SAYISI — TEOSFER SABİT KURALI */}
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Soru Sayısı
                </label>

                <div className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-black text-white">
                  {BRANCH_QUESTION_COUNT} soru
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-600">
                    {selectedBranchQuestionCount > 0
                      ? "Branşta toplam " +
                        selectedBranchQuestionCount +
                        " aktif soru (kategori bağımsız)"
                      : "Bu branşta uygun soru yok."}
                  </span>

                </div>
              </div>

              {/* TEST SAYISI */}
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Deneme Sayısı
                </label>

                <input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={
                    branchExamTestCount
                  }
                  onChange={(e) =>
                    setBranchExamTestCount(
                      Number(
                        e.target.value
                      )
                    )
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                />
              </div>

              {/* KREDİ */}
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Kredi Maliyeti
                </label>

                <input
                  type="number"
                  min={0}
                  step={1}
                  value={
                    branchExamCreditCost
                  }
                  onChange={(e) =>
                    setBranchExamCreditCost(
                      Number(
                        e.target.value
                      )
                    )
                  }
                  disabled={
                    branchExamIsFree
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35 disabled:opacity-50"
                />
              </div>

              {/* ÜCRETSİZ */}
              <div className="flex items-center">
                <label className="flex items-center gap-3 cursor-pointer bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 w-full">
                  <input
                    type="checkbox"
                    checked={
                      branchExamIsFree
                    }
                    onChange={(e) =>
                      setBranchExamIsFree(
                        e.target.checked
                      )
                    }
                    className="h-4 w-4 accent-[#C1A15D]"
                  />

                  <span className="text-xs font-bold text-slate-200">
                    Ücretsiz denemeler
                  </span>
                </label>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-xs">
              <button type="button" onClick={() => void checkBranchCapacity("branch_exam")}
                disabled={branchCapacityLoading || !branchSubjectId || !branchExamCategoryId}
                className="rounded-xl border border-[#C1A15D]/40 px-4 py-2 font-bold text-[#C1A15D] disabled:opacity-50">
                {branchCapacityLoading ? "Kontrol ediliyor…" : "Soru havuzunu kontrol et"}
              </button>
              {branchCapacityKey === branchCurrentKey && branchCapacity.length > 0 && (
                <div className="mt-3 space-y-1">
                  {branchCapacity.map((row) => (
                    <p key={row.difficulty} className={row.missing ? "text-rose-400" : "text-slate-300"}>
                      {row.difficulty}: gereken {row.needed}, kullanılabilir {row.available}, eksik {row.missing}
                    </p>
                  ))}
                </div>
              )}
              {!branchCapacityReady && (
                <p className="mt-2 text-slate-400">Oluşturmadan önce seçilen kategori ve deneme sayısı için havuzu kontrol edin. Aktif testlerdeki sorular sayılmaz.</p>
              )}
            </div>

            {/* ÖZET */}
            {branchSubjectId && (
              <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">

                  <span className="text-slate-200 font-bold">
                    {
                      subjectMap.get(
                        branchSubjectId
                      )?.name
                    }
                  </span>

                  <span className="text-slate-600">
                    ·
                  </span>

                  <span className="text-[#C1A15D] font-bold">
                    {
                      branchExamType
                    }
                  </span>

                  <span className="text-slate-600">
                    ·
                  </span>

                  <span className="text-slate-300">
                    {
                      selectedBranchQuestionCount
                    }{" "}
                    toplam aktif soru
                  </span>
                </div>

                <p className="text-[11px] text-slate-500 mt-2">
                  Deneme başına sabit{" "}
                  <span className="text-slate-300 font-bold">
                    {BRANCH_QUESTION_COUNT} soru
                  </span>{" "}
                  kullanılacak.
                </p>
              </div>
            )}

            {/* OLUŞTUR */}
            <button
              type="submit"
              disabled={
                branchCreating ||
                !branchExamCategoryId ||
                !branchSubjectId ||
                !branchCapacityReady
              }
              className="py-3 px-6 bg-[#C1A15D] hover:bg-[#b0914d] text-slate-950 font-black text-xs rounded-2xl flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {branchCreating ? (
                <Loader2
                  size={16}
                  className="animate-spin"
                />
              ) : (
                <PlusCircle
                  size={16}
                />
              )}

              {branchCreating
                ? "Branş denemeleri oluşturuluyor..."
                : "Branş Denemelerini Oluştur"}
            </button>
          </form>

          {/* OLUŞTURULAN BRANŞ DENEMELERİ */}

          <details className="group rounded-2xl border border-slate-800 bg-slate-900/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-slate-200 [&::-webkit-details-marker]:hidden">
              <span className="text-sm font-bold">
                Oluşturulan Branş Denemeleri (
                {
                  branchExamTestTotal
                }
                )
              </span>
              <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="space-y-3 border-t border-slate-800 p-3">

            {branchExamTests.length ===
              0 && (
              <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 text-[11px] text-slate-500">
                Henüz branş denemesi
                oluşturulmadı.
              </div>
            )}

            {branchExamTests.map(
              (test) => {
                const subject =
                  test.subject_id
                    ? subjectMap.get(
                        test.subject_id
                      )
                    : null;

                const examLabel =
                  normalizeExamType(
                    test.exam_type
                  ) || "SINAV";

                return (
                  <div
                    key={
                      test.id
                    }
                    className="bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden"
                  >
                    <div className="p-4 flex items-center justify-between gap-3">

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">

                          <span className="text-sm font-bold text-white">
                            {
                              test.title
                            }
                          </span>

                          {subject && (
                            <span className="text-[11px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md">
                              {
                                subject.name
                              }
                            </span>
                          )}

                          <span className="text-[11px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md uppercase">
                            {
                              examLabel
                            }
                          </span>

                          <span className="text-[11px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md">
                            {test.is_free
                              ? "Ücretsiz"
                              : test.credit_cost +
                                " kredi"}
                          </span>

                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                              test.is_active
                                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                : "bg-slate-800 text-slate-400 border-slate-700"
                            }`}
                          >
                            {test.is_active
                              ? "Yayında"
                              : "Taslak"}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-400 mt-1">
                          Test #
                          {
                            test.test_no
                          }{" "}
                          · Branş denemesi
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">

                        <button
                          type="button"
                          onClick={() =>
                            toggleBranchActive(
                              test
                            )
                          }
                          className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                        >
                          {test.is_active
                            ? "Yayından Kaldır"
                            : "Yayınla"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            toggleBranchExpand(
                              test
                            )
                          }
                          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                        >
                          {branchExpandedId ===
                          test.id ? (
                            <ChevronUp
                              size={15}
                            />
                          ) : (
                            <ChevronDown
                              size={15}
                            />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            deleteBranchTest(
                              test
                            )
                          }
                          className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                        >
                          <Trash2
                            size={15}
                          />
                        </button>
                      </div>
                    </div>

                    {branchExpandedId ===
                      test.id && (
                      <div className="border-t border-slate-800 p-4 space-y-4 bg-slate-950/40">

                        <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                          <ListChecks
                            size={14}
                          />

                          Bu Branş Denemesindeki
                          Sorular (
                          {
                            (
                              branchQuestions[
                                test.id
                              ] ||
                              []
                            ).length
                          }
                          )
                        </h4>

                        {branchQuestionLoading[
                          test.id
                        ] ? (
                          <Loader2
                            className="animate-spin text-slate-500"
                            size={16}
                          />
                        ) : (
                          <div className="space-y-2">

                            {(
                              branchQuestions[
                                test.id
                              ] ||
                              []
                            ).map(
                              (
                                link,
                                index
                              ) => (
                                <div
                                  key={
                                    link.id
                                  }
                                  className="flex items-center gap-2 bg-slate-900/60 border border-slate-800 rounded-xl px-3 py-2"
                                >
                                  <span className="text-[11px] text-slate-500 shrink-0">
                                    {
                                      index +
                                      1
                                    }.
                                  </span>

                                  <span className="text-[11px] text-slate-300 truncate">
                                    {link
                                      .questions
                                      ?.text ||
                                      "(soru bulunamadı)"}
                                  </span>
                                </div>
                              )
                            )}

                            {(
                              branchQuestions[
                                test.id
                              ] ||
                              []
                            ).length ===
                              0 && (
                              <p className="text-[11px] text-slate-500">
                                Bu denemede
                                soru bulunmuyor.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              }
            )}

            {/* BRANŞ DENEMELERİ SAYFALAMA KONTROLLERİ */}
            {branchExamTestTotal > EXAM_TEST_PAGE_SIZE && (
              <div className="mt-4 flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3">
                <button
                  type="button"
                  onClick={() =>
                    setBranchExamTestPage((page) =>
                      Math.max(0, page - 1)
                    )
                  }
                  disabled={
                    branchExamTestPage === 0 ||
                    autoLoading
                  }
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  Önceki
                </button>

                <div className="text-xs font-bold text-slate-400">
                  Sayfa {branchExamTestPage + 1} /{" "}
                  {Math.max(
                    1,
                    Math.ceil(
                      branchExamTestTotal /
                        EXAM_TEST_PAGE_SIZE
                    )
                  )}
                  <span className="ml-2 text-slate-500 font-normal">
                    (Toplam {branchExamTestTotal} kayıt)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setBranchExamTestPage((page) => page + 1)
                  }
                  disabled={
                    (branchExamTestPage + 1) *
                      EXAM_TEST_PAGE_SIZE >=
                      branchExamTestTotal ||
                    autoLoading
                  }
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  Sonraki
                </button>
              </div>
            )}
            </div>
          </details>
        </section>

        {/* ==================================================
            BRANŞ TESTLERİ (test_type: "branch" + scope: "branch_test")
        ================================================== */}

        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold">
              Branş Testleri
            </h2>

            <p className="text-[11px] text-slate-500">
              Öğrencinin çözeceği yayınlanmış branş testlerini merkezi soru havuzundan otomatik oluştur.
            </p>
          </div>

          {branchTestMessage && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
              {branchTestMessage}
            </div>
          )}

          {branchTestError && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold whitespace-pre-line">
              {branchTestError}
            </div>
          )}

          <form
            onSubmit={handleGenerateCatalogBranchTests}
            className="bg-slate-900/50 border border-slate-800 rounded-3xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-200">
                  Branş Testi Oluştur
                </h3>
                <p className="text-[11px] text-slate-500 mt-1">
                  Kolay, Orta, Zor, ÖSYM Tarzı, Karma ve admin tarafından eklenen aktif branş testi kategorileri kullanılabilir.
                </p>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500">
                {branchTestCountsLoading && (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    Soru sayıları hesaplanıyor...
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Sınav Türü
                </label>
                <select
                  value={branchTestExamType}
                  onChange={(e) => {
                    const newExam = e.target.value;
                    setBranchTestExamType(newExam);
                    setBranchTestPage(0);
                    setBranchTestMessage(null);
                    setBranchTestError(null);
                    void fetchBranchTestQuestionCounts(newExam);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                >
                  {AUTO_EXAM_TYPES.map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {exam.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Branş
                </label>
                <select
                  value={branchTestSubjectId}
                  onFocus={() => {
                    if (
                      Object.keys(branchTestQuestionCounts).length === 0 &&
                      !branchTestCountsLoading
                    ) {
                      void fetchBranchTestQuestionCounts(branchTestExamType);
                    }
                  }}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setBranchTestSubjectId(nextId);
                    setBranchTestMessage(null);
                    setBranchTestError(null);

                  }}
                  disabled={
                    poolSubjects.length === 0 ||
                    branchTestCountsLoading
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35 disabled:opacity-50"
                >
                  <option value="">Branş seç...</option>
                  {poolSubjects.map((subject) => {
                    const count =
                      branchTestQuestionCounts[subject.id] ?? 0;
                    return (
                      <option
                        key={subject.id}
                        value={subject.id}
                        disabled={count === 0}
                      >
                        {subject.name} — {count} soru
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Kategori
                </label>
                <select
                  value={branchTestCategoryId}
                  onChange={(e) => {
                    setBranchTestCategoryId(e.target.value);
                    setBranchTestMessage(null);
                    setBranchTestError(null);
                  }}
                  disabled={availableBranchTestCategories.length === 0}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35 disabled:opacity-50"
                >
                  {availableBranchTestCategories.length === 0 ? (
                    <option value="">Aktif kategori yok</option>
                  ) : (
                    availableBranchTestCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Soru Sayısı
                </label>

                <div className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-black text-white">
                  {BRANCH_QUESTION_COUNT} soru
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-600">
                    {selectedBranchTestQuestionCount > 0
                      ? "Branşta toplam " +
                        selectedBranchTestQuestionCount +
                        " aktif soru (kategori bağımsız)"
                      : "Bu branşta uygun soru yok."}
                  </span>

                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Test Sayısı
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={branchTestCount}
                  onChange={(e) =>
                    setBranchTestCount(Number(e.target.value))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">
                  Kredi Maliyeti
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={branchTestCreditCost}
                  onChange={(e) =>
                    setBranchTestCreditCost(Number(e.target.value))
                  }
                  disabled={branchTestIsFree}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35 disabled:opacity-50"
                />
              </div>

              <div className="flex items-center">
                <label className="flex items-center gap-3 cursor-pointer bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 w-full">
                  <input
                    type="checkbox"
                    checked={branchTestIsFree}
                    onChange={(e) =>
                      setBranchTestIsFree(e.target.checked)
                    }
                    className="h-4 w-4 accent-[#C1A15D]"
                  />
                  <span className="text-xs font-bold text-slate-200">
                    Ücretsiz testler
                  </span>
                </label>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-xs">
              <button type="button" onClick={() => void checkBranchCapacity("branch_test")}
                disabled={branchTestCapacityLoading || !branchTestSubjectId || !branchTestCategoryId}
                className="rounded-xl border border-[#C1A15D]/40 px-4 py-2 font-bold text-[#C1A15D] disabled:opacity-50">
                {branchTestCapacityLoading ? "Kontrol ediliyor…" : "Soru havuzunu kontrol et"}
              </button>
              {branchTestCapacityKey === branchTestCurrentKey && branchTestCapacity.length > 0 && (
                <div className="mt-3 space-y-1">
                  {branchTestCapacity.map((row) => (
                    <p key={row.difficulty} className={row.missing ? "text-rose-400" : "text-slate-300"}>
                      {row.difficulty}: gereken {row.needed}, kullanılabilir {row.available}, eksik {row.missing}
                    </p>
                  ))}
                </div>
              )}
              {!branchTestCapacityReady && (
                <p className="mt-2 text-slate-400">Oluşturmadan önce seçilen kategori ve test sayısı için havuzu kontrol edin. Aktif testlerdeki sorular sayılmaz.</p>
              )}
            </div>

            {branchTestSubjectId && (
              <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-slate-200 font-bold">
                    {subjectMap.get(branchTestSubjectId)?.name}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-[#C1A15D] font-bold">
                    {branchTestExamType}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300 font-bold">
                    {testCategoryMap.get(branchTestCategoryId)?.name || "Kategori"}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300">
                    {selectedBranchTestQuestionCount} toplam aktif soru
                  </span>
                </div>

                {testCategoryMap.get(branchTestCategoryId)?.selection_mode ===
                  "mixed" && (
                  <p className="text-[11px] text-slate-500 mt-2">
                    Karma dağılım: %{testCategoryMap.get(branchTestCategoryId)?.easy_percentage ?? 0} kolay · %{testCategoryMap.get(branchTestCategoryId)?.medium_percentage ?? 0} orta · %{testCategoryMap.get(branchTestCategoryId)?.hard_percentage ?? 0} zor
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={
                branchTestCreating ||
                !branchTestCategoryId ||
                !branchTestSubjectId ||
                !branchTestCapacityReady
              }
              className="py-3 px-6 bg-[#C1A15D] hover:bg-[#b0914d] text-slate-950 font-black text-xs rounded-2xl flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {branchTestCreating ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <PlusCircle size={16} />
              )}
              {branchTestCreating
                ? "Branş testleri oluşturuluyor..."
                : "Branş Testlerini Oluştur"}
            </button>
          </form>

          <details className="group rounded-2xl border border-slate-800 bg-slate-900/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-slate-200 [&::-webkit-details-marker]:hidden">
              <span className="text-sm font-bold">
                Oluşturulan Branş Testleri ({branchTestTotal})
              </span>
              <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="space-y-3 border-t border-slate-800 p-3">

            {!autoLoading && branchTests.length === 0 && (
              <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 text-[11px] text-slate-500">
                Henüz branş testi oluşturulmadı.
              </div>
            )}

            {branchTests.map((test) => {
              const category = test.category_id
                ? testCategoryMap.get(test.category_id)
                : undefined;
              const subject = test.subject_id
                ? subjectMap.get(test.subject_id)
                : undefined;

              return (
                <div
                  key={test.id}
                  className="bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden"
                >
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white">
                          {test.title}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md uppercase">
                          {normalizeExamType(test.exam_type) || "SINAV"}
                        </span>
                        {subject && (
                          <span className="text-[11px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md">
                            {subject.name}
                          </span>
                        )}
                        {category && (
                          <span className="text-[11px] font-bold px-2 py-0.5 bg-fuchsia-500/10 text-fuchsia-400 border border-fuchsia-500/20 rounded-md">
                            {category.name}
                          </span>
                        )}
                        <span className="text-[11px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md">
                          {test.is_free
                            ? "Ücretsiz"
                            : test.credit_cost + " kredi"}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                            test.is_active
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                              : "bg-slate-800 text-slate-400 border-slate-700"
                          }`}
                        >
                          {test.is_active ? "Yayında" : "Taslak"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Test #{test.test_no}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          toggleCatalogBranchTestActive(test)
                        }
                        className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                      >
                        {test.is_active ? "Yayından Kaldır" : "Yayınla"}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          toggleCatalogBranchTestExpand(test)
                        }
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                      >
                        {branchTestExpandedId === test.id ? (
                          <ChevronUp size={15} />
                        ) : (
                          <ChevronDown size={15} />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteCatalogBranchTest(test)}
                        className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {branchTestExpandedId === test.id && (
                    <div className="border-t border-slate-800 p-4 space-y-4 bg-slate-950/40">
                      <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                        <ListChecks size={14} />
                        Bu Testteki Sorular ({(branchTestQuestions[test.id] || []).length})
                      </h4>

                      {branchTestQuestionLoading[test.id] ? (
                        <Loader2 className="animate-spin text-slate-500" size={16} />
                      ) : (
                        <div className="space-y-2">
                          {(branchTestQuestions[test.id] || []).map(
                            (link, index) => (
                              <div
                                key={link.id}
                                className="flex items-center gap-2 bg-slate-900/60 border border-slate-800 rounded-xl px-3 py-2"
                              >
                                <span className="text-[11px] text-slate-500 shrink-0">
                                  {index + 1}.
                                </span>
                                <span className="text-[11px] text-slate-300 truncate">
                                  {link.questions?.text || "(soru bulunamadı)"}
                                </span>
                              </div>
                            )
                          )}

                          {(branchTestQuestions[test.id] || []).length === 0 && (
                            <p className="text-[11px] text-slate-500">
                              Bu testte soru bulunmuyor.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {branchTestTotal > EXAM_TEST_PAGE_SIZE && (
              <div className="mt-4 flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3">
                <button
                  type="button"
                  onClick={() =>
                    setBranchTestPage((page) => Math.max(0, page - 1))
                  }
                  disabled={branchTestPage === 0 || autoLoading}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  Önceki
                </button>

                <div className="text-xs font-bold text-slate-400">
                  Sayfa {branchTestPage + 1} /{" "}
                  {Math.max(
                    1,
                    Math.ceil(branchTestTotal / EXAM_TEST_PAGE_SIZE)
                  )}
                  <span className="ml-2 text-slate-500 font-normal">
                    (Toplam {branchTestTotal} kayıt)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setBranchTestPage((page) => page + 1)}
                  disabled={
                    (branchTestPage + 1) * EXAM_TEST_PAGE_SIZE >=
                      branchTestTotal ||
                    autoLoading
                  }
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  Sonraki
                </button>
              </div>
            )}
            </div>
          </details>
        </section>

        {/* ==================================================
            SORU HAVUZU
        ================================================== */}

        <section className="space-y-4">

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold">
                Soru Havuzu
              </h2>

              <p className="text-[11px] text-slate-500">
                Büyük soru havuzunu yalnızca
                gerektiğinde aç.
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                void toggleStandalonePool()
              }
              className="inline-flex items-center gap-2 shrink-0 px-4 py-2.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs font-bold rounded-xl text-slate-200 transition-colors"
            >
              {standalonePoolVisible ? (
                <>
                  <ChevronUp
                    size={14}
                  />
                  Soru Havuzunu Gizle
                </>
              ) : (
                <>
                  <ChevronDown
                    size={14}
                  />
                  Soru Havuzunu Göster
                </>
              )}
            </button>
          </div>

          {!standalonePoolVisible && (
            <div className="bg-slate-900/30 border border-dashed border-slate-800 rounded-2xl px-5 py-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-slate-800">
                <Database
                  size={16}
                  className="text-slate-400"
                />
              </div>

              <div>
                <p className="text-xs font-bold text-slate-300">
                  Soru havuzu kapalı
                </p>

                <p className="text-[11px] text-slate-500 mt-0.5">
                  Deneme yönetimini sade tutmak
                  için havuz gizlendi.
                </p>
              </div>
            </div>
          )}

          {standalonePoolVisible && (
            <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-6 space-y-4">

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

                <div>
                  <label className="text-xs font-bold text-slate-300 mb-2 block">
                    Sınav Türü
                  </label>

                  <select
                    value={
                      standalonePoolExamType
                    }
                    onChange={(e) =>
                      setStandalonePoolExamType(
                        e.target.value
                      )
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                  >
                    {AUTO_EXAM_TYPES.map(
                      (exam) => (
                        <option
                          key={
                            exam.id
                          }
                          value={
                            exam.id
                          }
                        >
                          {
                            exam.label
                          }
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 mb-2 block">
                    Branş
                  </label>

                  <select
                    value={
                      standalonePoolSubject
                    }
                    onChange={(e) =>
                      setStandalonePoolSubject(
                        e.target.value
                      )
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                  >
                    <option value="">
                      Tüm Branşlar
                    </option>

                    {poolSubjects.map(
                      (
                        subject
                      ) => (
                        <option
                          key={
                            subject.id
                          }
                          value={
                            subject.id
                          }
                        >
                          {
                            subject.name
                          }
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 mb-2 block">
                    Soru Ara
                  </label>

                  <div className="relative">
                    <Search
                      size={13}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                    />

                    <input
                      type="text"
                      value={
                        standalonePoolSearch
                      }
                      onChange={(e) =>
                        setStandalonePoolSearch(
                          e.target.value
                        )
                      }
                      onKeyDown={(e) => {
                        if (
                          e.key ===
                          "Enter"
                        ) {
                          e.preventDefault();

                          void handleStandalonePoolSearch();
                        }
                      }}
                      placeholder="Soru metninde ara..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">

                <div className="text-[11px] text-slate-500">
                  {poolInitialized
                    ? standalonePoolResults.length +
                      " soru gösteriliyor"
                    : "Soru havuzu hazırlanıyor..."}
                </div>

                <button
                  type="button"
                  onClick={
                    handleStandalonePoolSearch
                  }
                  disabled={
                    standalonePoolLoading
                  }
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#C1A15D] hover:bg-[#b0914d] text-slate-950 text-xs font-black rounded-xl flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {standalonePoolLoading ? (
                    <Loader2
                      size={14}
                      className="animate-spin"
                    />
                  ) : (
                    <Search
                      size={14}
                    />
                  )}

                  Ara
                </button>
              </div>

              <div className="space-y-2">

                {standalonePoolLoading &&
                standalonePoolResults.length ===
                  0 ? (
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 py-5">
                    <Loader2
                      size={14}
                      className="animate-spin"
                    />
                    Sorular yükleniyor...
                  </div>
                ) : (
                  <>
                    {standalonePoolResults.map(
                      (
                        q,
                        index
                      ) => (
                        <div
                          key={
                            q.id
                          }
                          className="flex items-start gap-3 bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3"
                        >
                          <span className="text-[11px] font-bold text-[#C1A15D] shrink-0 pt-0.5">
                            {
                              index +
                              1
                            }.
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap mb-1.5">

                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20">
                                {
                                  q.category
                                }
                              </span>

                              {q.subject && (
                                <span className="text-[11px] text-slate-500">
                                  {
                                    q.subject
                                  }
                                </span>
                              )}
                            </div>

                            <p className="text-[11px] leading-5 text-slate-300">
                              {
                                q.text
                              }
                            </p>
                          </div>
                        </div>
                      )
                    )}

                    {!standalonePoolLoading &&
                      poolInitialized &&
                      standalonePoolResults.length ===
                        0 && (
                        <div className="bg-slate-950/50 border border-dashed border-slate-800 rounded-2xl p-6 text-center">
                          <Search
                            size={20}
                            className="mx-auto text-slate-600"
                          />

                          <p className="mt-2 text-[11px] font-bold text-slate-400">
                            Bu filtrelere uygun
                            aktif soru bulunamadı.
                          </p>
                        </div>
                      )}

                    {standalonePoolResults.length >
                      0 &&
                      standalonePoolHasMore && (
                        <button
                          type="button"
                          onClick={
                            loadMoreStandalonePool
                          }
                          disabled={
                            standalonePoolLoading
                          }
                          className="w-full mt-3 py-3 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs font-bold rounded-xl text-slate-300 flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {standalonePoolLoading ? (
                            <Loader2
                              size={14}
                              className="animate-spin"
                            />
                          ) : (
                            <ChevronDown
                              size={14}
                            />
                          )}

                          Daha Fazla Göster
                        </button>
                      )}
                  </>
                )}
              </div>
            </div>
          )}
        </section>

        {/* MESAJ */}
        {message && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
            {message}
          </div>
        )}

        {/* ==================================================
            YENİ MANUEL DENEME
        ================================================== */}
        <form
          onSubmit={
            handleCreateTemplate
          }
          className="bg-slate-900/50 border border-slate-800 rounded-3xl p-6 space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-200">
            Yeni Deneme Oluştur
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            <div>
              <label className="text-xs font-bold text-slate-300 mb-2 block">
                Başlık
              </label>

              <input
                type="text"
                value={
                  title
                }
                onChange={(e) =>
                  setTitle(
                    e.target.value
                  )
                }
                placeholder="Örn: DHBT Genel Deneme #1"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 mb-2 block">
                Sınav Türü
              </label>

              <select
                value={
                  examType
                }
                onChange={(e) =>
                  setExamType(
                    e.target.value
                  )
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
              >
                {EXAM_TYPES.map(
                  (exam) => (
                    <option
                      key={
                        exam.id
                      }
                      value={
                        exam.id
                      }
                    >
                      {
                        exam.label
                      }
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 mb-2 block">
                Süre (dakika)
              </label>

              <input
                type="number"
                min={1}
                step={1}
                value={
                  durationMinutes
                }
                onChange={(e) =>
                  setDurationMinutes(
                    Number(
                      e.target.value
                    )
                  )
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 mb-2 block">
                Kredi Maliyeti
              </label>

              <input
                type="number"
                min={0}
                step={1}
                value={
                  creditCost
                }
                onChange={(e) =>
                  setCreditCost(
                    Number(
                      e.target.value
                    )
                  )
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-300 mb-2 block">
              Açıklama (opsiyonel)
            </label>

            <textarea
              rows={2}
              value={
                description
              }
              onChange={(e) =>
                setDescription(
                  e.target.value
                )
              }
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
            />
          </div>

          <button
            type="submit"
            disabled={
              creating
            }
            className="py-3 px-6 bg-[#C1A15D] hover:bg-[#b0914d] text-slate-950 font-black text-xs rounded-2xl flex items-center gap-2 disabled:opacity-50"
          >
            {creating ? (
              <Loader2
                size={16}
                className="animate-spin"
              />
            ) : (
              <PlusCircle
                size={16}
              />
            )}

            {creating
              ? "Oluşturuluyor..."
              : "Denemeyi Oluştur"}
          </button>
        </form>

        {/* ==================================================
            MANUEL DENEMELER
        ================================================== */}

        <details className="group rounded-2xl border border-slate-800 bg-slate-900/40">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-slate-200 [&::-webkit-details-marker]:hidden">
            <span className="text-sm font-bold">
            Mevcut Denemeler (
            {
              templates.length
            }
            )
            </span>
            <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="space-y-3 border-t border-slate-800 p-3">

          {loadingTemplates && (
            <Loader2 className="animate-spin text-slate-500" />
          )}

          {templates.map(
            (t) => (
              <div
                key={
                  t.id
                }
                className="bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden"
              >
                <div className="p-4 flex items-center justify-between gap-3">

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">

                      <span className="text-sm font-bold text-white">
                        {
                          t.title
                        }
                      </span>

                      <span className="text-[11px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md uppercase">
                        {
                          normalizeExamType(
                            t.exam_type ||
                              t.category
                          )
                        }
                      </span>

                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                          t.is_active
                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                            : "bg-slate-800 text-slate-400 border-slate-700"
                        }`}
                      >
                        {t.is_active
                          ? "Yayında"
                          : "Taslak"}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-400 mt-1">
                      {
                        t.total_questions ||
                        0
                      }{" "}
                      soru ·{" "}
                      {
                        t.duration_minutes ||
                        0
                      }{" "}
                      dk ·{" "}
                      {
                        t.credit_cost ||
                        0
                      }{" "}
                      kredi
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">

                    <button
                      type="button"
                      onClick={() =>
                        toggleActive(
                          t
                        )
                      }
                      className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                    >
                      {t.is_active
                        ? "Yayından Kaldır"
                        : "Yayınla"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleExpand(
                          t
                        )
                      }
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                    >
                      {expandedId ===
                      t.id ? (
                        <ChevronUp
                          size={15}
                        />
                      ) : (
                        <ChevronDown
                          size={15}
                        />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleDeleteTemplate(
                          t.id
                        )
                      }
                      className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                    >
                      <Trash2
                        size={15}
                      />
                    </button>
                  </div>
                </div>

                {expandedId ===
                  t.id && (
                  <div className="border-t border-slate-800 p-4 space-y-4 bg-slate-950/40">

                    <div>
                      <h3 className="text-xs font-bold text-slate-300 mb-2 flex items-center gap-1.5">
                        <ListChecks
                          size={
                            14
                          }
                        />

                        Bu Denemedeki
                        Sorular (
                        {
                          (
                            templateQuestions[
                              t.id
                            ] || []
                          ).length
                        }
                        )
                      </h3>

                      <div className="space-y-2">
                        {(
                          templateQuestions[
                            t.id
                          ] || []
                        ).map(
                          (
                            link,
                            idx
                          ) => (
                            <div
                              key={
                                link.id
                              }
                              className="flex items-center justify-between gap-2 bg-slate-900/60 border border-slate-800 rounded-xl px-3 py-2"
                            >
                              <span className="text-[11px] text-slate-300 truncate">
                                <strong className="text-[#C1A15D] mr-1">
                                  {
                                    idx +
                                    1
                                  }.
                                </strong>

                                {link
                                  .questions
                                  ?.text ||
                                  "(soru bulunamadı)"}
                              </span>

                              <button
                                type="button"
                                onClick={() =>
                                  removeQuestionFromTemplate(
                                    t.id,
                                    link.id
                                  )
                                }
                                className="text-slate-500 hover:text-rose-400 shrink-0"
                                aria-label="Soruyu çıkar"
                              >
                                <Trash2
                                  size={
                                    13
                                  }
                                />
                              </button>
                            </div>
                          )
                        )}

                        {(
                          templateQuestions[
                            t.id
                          ] || []
                        ).length ===
                          0 && (
                          <p className="text-[11px] text-slate-500">
                            Henüz soru
                            eklenmedi.
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-bold text-slate-300 mb-2">
                        Havuzdan Soru
                        Ekle
                      </h3>

                      <div className="flex flex-col sm:flex-row gap-2 mb-2">

                        <div className="relative flex-1">
                          <Search
                            size={
                              13
                            }
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                          />

                          <input
                            type="text"
                            value={
                              poolSearch
                            }
                            onChange={(
                              e
                            ) =>
                              setPoolSearch(
                                e
                                  .target
                                  .value
                              )
                            }
                            onKeyDown={(
                              e
                            ) => {
                              if (
                                e.key ===
                                "Enter"
                              ) {
                                e.preventDefault();
                                void searchPool();
                              }
                            }}
                            placeholder="Soru metninde ara..."
                            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={
                            searchPool
                          }
                          disabled={
                            poolLoading
                          }
                          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold rounded-xl flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {poolLoading ? (
                            <Loader2
                              size={
                                14
                              }
                              className="animate-spin"
                            />
                          ) : (
                            <Search
                              size={
                                14
                              }
                            />
                          )}

                          Ara
                        </button>
                      </div>

                      <div className="space-y-2 max-h-64 overflow-y-auto">

                        {poolResults.map(
                          (q) => {
                            const alreadyAdded =
                              (
                                templateQuestions[
                                  t.id
                                ] ||
                                []
                              ).some(
                                (
                                  link
                                ) =>
                                  link.question_id ===
                                  q.id
                              );

                            return (
                              <div
                                key={
                                  q.id
                                }
                                className="flex items-center justify-between gap-2 bg-slate-900/60 border border-slate-800 rounded-xl px-3 py-2"
                              >
                                <span className="text-[11px] text-slate-300 truncate">
                                  <span className="text-slate-500 mr-1">
                                    [
                                    {
                                      q.category
                                    }
                                    ]
                                  </span>

                                  {
                                    q.text
                                  }
                                </span>

                                <button
                                  type="button"
                                  onClick={() =>
                                    addQuestionToTemplate(
                                      t.id,
                                      q.id
                                    )
                                  }
                                  disabled={
                                    alreadyAdded
                                  }
                                  className={`shrink-0 p-1.5 rounded-lg ${
                                    alreadyAdded
                                      ? "bg-emerald-500/10 text-emerald-400"
                                      : "bg-[#C1A15D]/10 text-[#C1A15D] hover:bg-[#b0914d]/20"
                                  }`}
                                >
                                  {alreadyAdded ? (
                                    <Check
                                      size={
                                        13
                                      }
                                    />
                                  ) : (
                                    <PlusCircle
                                      size={
                                        13
                                      }
                                    />
                                  )}
                                </button>
                              </div>
                            );
                          }
                        )}

                        {poolResults.length ===
                          0 &&
                          !poolLoading && (
                            <p className="text-[11px] text-slate-500">
                              Arama sonucu
                              burada
                              görünecek.
                            </p>
                          )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          )}
          </div>
        </details>
      </main>
    </div>
  );
}
