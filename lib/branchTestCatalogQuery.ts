import { supabase } from "@/lib/supabaseClient";

export type BranchTestCatalogSubject = {
  id: string;
  name: string;
  slug: string;
};

export type BranchTestCatalogCategory = {
  id: string;
  name: string;
  slug: string;
  scope: "branch_test";
  exam_type: string | null;
  subject_id: string | null;
  parent_category_id: string | null;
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
};

export type BranchTestCatalogExamTest = {
  id: string;
  test_no: number;
  title: string;
  is_active: boolean;
  is_free: boolean;
  credit_cost: number;
  test_type: "branch";
  exam_type: string | null;
  subject_id: string;
  category_id: string | null;
  is_unlocked: boolean;
};

export type BranchTestCatalogSnapshot = {
  subject: BranchTestCatalogSubject;
  categories: BranchTestCatalogCategory[];
  tests: BranchTestCatalogExamTest[];
};

export function branchTestCatalogQueryKey(
  userId: string,
  subjectSlug: string,
  examType: string,
  accessRevision: number
) {
  return [
    "branch-test-catalog",
    userId,
    subjectSlug,
    examType,
    accessRevision,
  ] as const;
}

export async function fetchBranchTestCatalogSnapshot(
  subjectSlug: string,
  examType: string
): Promise<BranchTestCatalogSnapshot> {
  const {
    data,
    error,
  } = await supabase.rpc(
    "branch_test_catalog_snapshot",
    {
      p_subject_slug: subjectSlug,
      p_exam_type: examType,
    }
  );

  if (error) {
    throw error;
  }

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error(
      "Branş testi kataloğu geçersiz yanıt döndürdü."
    );
  }

  const snapshot =
    data as unknown as BranchTestCatalogSnapshot;

  if (
    !snapshot.subject ||
    !Array.isArray(snapshot.categories) ||
    !Array.isArray(snapshot.tests)
  ) {
    throw new Error(
      "Branş testi kataloğu eksik veri döndürdü."
    );
  }

  return snapshot;
}