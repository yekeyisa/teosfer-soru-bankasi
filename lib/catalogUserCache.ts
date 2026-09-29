import { supabase } from "@/lib/supabaseClient";

export type SharedBranchTestIdRow = {
  exam_test_id: string;
};

type SharedBranchResult = {
  data: SharedBranchTestIdRow[] | null;
  error: unknown | null;
};

type SharedBranchCacheEntry = {
  expiresAt: number;
  value: SharedBranchResult;
};

const SHARED_BRANCH_CACHE_TTL_MS = 30_000;

const sharedBranchCache =
  new Map<string, SharedBranchCacheEntry>();

const sharedBranchPending =
  new Map<
    string,
    Promise<SharedBranchResult>
  >();

async function fetchSharedBranchTestIds(
  examType: string
): Promise<SharedBranchResult> {
  const {
    data,
    error,
  } = await supabase.rpc(
    "shared_branch_test_ids",
    {
      p_exam_type: examType,
    }
  );

  return {
    data:
      error
        ? null
        : (
            data ?? []
          ).map(
            (
              row: {
                exam_test_id: string;
              }
            ) => ({
              exam_test_id:
                String(
                  row.exam_test_id
                ),
            })
          ),
    error,
  };
}

export async function getSharedBranchTestIds(
  userId: string | null | undefined,
  examType: string
): Promise<SharedBranchResult> {
  /*
   * Never share an anonymous cache entry.
   * Authentication/authorization remains inside
   * the server-authoritative RPC.
   */
  if (!userId) {
    return fetchSharedBranchTestIds(
      examType
    );
  }

  const normalizedExam =
    String(examType)
      .trim()
      .toUpperCase();

  const key =
    `${userId}:${normalizedExam}`;

  const now =
    Date.now();

  const cached =
    sharedBranchCache.get(key);

  if (
    cached &&
    cached.expiresAt > now
  ) {
    return cached.value;
  }

  const pending =
    sharedBranchPending.get(key);

  if (pending) {
    return pending;
  }

  const request =
    fetchSharedBranchTestIds(
      examType
    );

  sharedBranchPending.set(
    key,
    request
  );

  try {
    const result =
      await request;

    /*
     * Failed RPC responses are never cached.
     */
    if (!result.error) {
      sharedBranchCache.set(
        key,
        {
          expiresAt:
            Date.now() +
            SHARED_BRANCH_CACHE_TTL_MS,
          value: result,
        }
      );
    }

    return result;
  } finally {
    sharedBranchPending.delete(
      key
    );
  }
}
