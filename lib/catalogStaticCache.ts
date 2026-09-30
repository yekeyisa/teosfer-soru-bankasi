import { supabase } from "@/lib/supabaseClient";

export type CatalogCategoryScope =
  | "general_exam"
  | "branch_exam"
  | "branch_test";

export type CatalogCategoryRow = {
  id: string;
  name: string | null;
  slug: string | null;
  scope: string | null;
  exam_type: string | null;
  subject_id: string | null;
  parent_category_id: string | null;
  is_active: boolean | null;
  sort_order: number | null;
  selection_mode: string | null;
  difficulty: string | null;
  required_tags: string[] | null;
  easy_percentage: number | null;
  medium_percentage: number | null;
  hard_percentage: number | null;
};

type CatalogCategoryResult = {
  data: CatalogCategoryRow[] | null;
  error: unknown | null;
};

type CacheEntry = {
  expiresAt: number;
  value: CatalogCategoryResult;
};

const CATEGORY_CACHE_TTL_MS = 60_000;

const categoryCache =
  new Map<string, CacheEntry>();

const categoryPending =
  new Map<
    string,
    Promise<CatalogCategoryResult>
  >();

export async function getActiveCatalogCategories(
  scope: CatalogCategoryScope,
  subjectId?: string
): Promise<CatalogCategoryResult> {
  if (
    scope === "branch_test" &&
    !subjectId
  ) {
    return {
      data: null,
      error: new Error(
        "Branş Testi kategorileri için subjectId zorunludur."
      ),
    };
  }

  const key =
    `active-categories:${scope}:${subjectId ?? "all"}`;

  const now =
    Date.now();

  const cached =
    categoryCache.get(key);

  if (
    cached &&
    cached.expiresAt > now
  ) {
    return cached.value;
  }

  const pending =
    categoryPending.get(key);

  if (pending) {
    return pending;
  }

  const request =
    (async (): Promise<CatalogCategoryResult> => {
      const baseQuery = supabase
        .from("test_categories")
        .select(
          "id, name, slug, scope, exam_type, subject_id, parent_category_id, is_active, sort_order, selection_mode, difficulty, required_tags, easy_percentage, medium_percentage, hard_percentage"
        )
        .eq(
          "scope",
          scope
        )
        .eq(
          "is_active",
          true
        );

      const scopedQuery =
        scope === "branch_test"
          ? baseQuery.eq(
              "subject_id",
              subjectId as string
            )
          : baseQuery;

      const {
        data,
        error,
      } = await scopedQuery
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

      const result: CatalogCategoryResult = {
        data:
          (data ??
            []) as CatalogCategoryRow[],
        error,
      };

      /*
       * Failed responses are never cached.
       */
      if (!error) {
        categoryCache.set(
          key,
          {
            expiresAt:
              Date.now() +
              CATEGORY_CACHE_TTL_MS,
            value: result,
          }
        );
      }

      return result;
    })();

  categoryPending.set(
    key,
    request
  );

  try {
    return await request;
  } finally {
    categoryPending.delete(key);
  }
}


export type CatalogSubjectRow = {
  id: string;
  name: string | null;
  slug: string | null;
};

type CatalogSubjectResult = {
  data: CatalogSubjectRow | null;
  error: unknown | null;
};

type SubjectCacheEntry = {
  expiresAt: number;
  value: CatalogSubjectResult;
};

const SUBJECT_CACHE_TTL_MS = 60_000;

const subjectCache =
  new Map<string, SubjectCacheEntry>();

const subjectPending =
  new Map<
    string,
    Promise<CatalogSubjectResult>
  >();

export async function getActiveSubjectBySlug(
  slug: string
): Promise<CatalogSubjectResult> {
  const key =
    `active-subject:${slug}`;

  const now =
    Date.now();

  const cached =
    subjectCache.get(key);

  if (
    cached &&
    cached.expiresAt > now
  ) {
    return cached.value;
  }

  const pending =
    subjectPending.get(key);

  if (pending) {
    return pending;
  }

  const request =
    (async (): Promise<CatalogSubjectResult> => {
      const {
        data,
        error,
      } = await supabase
        .from("subjects")
        .select(
          "id, name, slug"
        )
        .eq(
          "slug",
          slug
        )
        .eq(
          "is_active",
          true
        )
        .maybeSingle();

      const result: CatalogSubjectResult = {
        data:
          data
            ? {
                id: String(data.id),
                name: data.name ?? null,
                slug: data.slug ?? null,
              }
            : null,
        error,
      };

      /*
       * Failed responses are never cached.
       */
      if (!error) {
        subjectCache.set(
          key,
          {
            expiresAt:
              Date.now() +
              SUBJECT_CACHE_TTL_MS,
            value: result,
          }
        );
      }

      return result;
    })();

  subjectPending.set(
    key,
    request
  );

  try {
    return await request;
  } finally {
    subjectPending.delete(key);
  }
}
