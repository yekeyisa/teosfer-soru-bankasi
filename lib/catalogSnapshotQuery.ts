import { supabase } from "@/lib/supabaseClient";

export type CatalogScope =
  | "branch_test"
  | "branch_exam"
  | "general_exam";

export type CatalogSubject = {
  id: string;
  name: string;
  slug: string;
};

export type CatalogCategory = {
  id: string;
  name: string;
  slug: string;
  scope: CatalogScope;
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

export type CatalogTest = {
  id: string;
  test_no: number;
  title: string;
  is_active: boolean;
  is_free: boolean;
  credit_cost: number;
  test_type: "branch" | "blueprint";
  exam_type: string | null;
  subject_id: string | null;
  category_id: string | null;
  is_unlocked: boolean;
  is_completed: boolean;
};

export type CatalogSnapshot = {
  scope: CatalogScope;
  exam_type: string;
  subject: CatalogSubject | null;
  subjects: CatalogSubject[];
  categories: CatalogCategory[];
  tests: CatalogTest[];
};

export function catalogSnapshotQueryKey(
  userId: string,
  scope: CatalogScope,
  examType: string,
  subjectSlug: string | null,
  accessRevision: number
) {
  return [
    "catalog-snapshot",
    userId,
    scope,
    examType,
    subjectSlug ?? "",
    accessRevision,
  ] as const;
}

export async function fetchCatalogSnapshot(
  scope: CatalogScope,
  examType: string,
  subjectSlug?: string | null
): Promise<CatalogSnapshot> {
  const { data, error } = await supabase.rpc(
    "catalog_snapshot",
    {
      p_scope: scope,
      p_exam_type: examType,
      p_subject_slug: subjectSlug ?? null,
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
      "Katalog geçersiz yanıt döndürdü."
    );
  }

  const snapshot =
    data as unknown as CatalogSnapshot;

  if (
    !Array.isArray(snapshot.subjects) ||
    !Array.isArray(snapshot.categories) ||
    !Array.isArray(snapshot.tests)
  ) {
    throw new Error(
      "Katalog eksik veri döndürdü."
    );
  }

  return snapshot;
}
