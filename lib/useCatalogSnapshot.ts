"use client";

import { useQuery } from "@tanstack/react-query";

import {
  type CatalogScope,
  catalogSnapshotQueryKey,
  fetchCatalogSnapshot,
} from "@/lib/catalogSnapshotQuery";

type UseCatalogSnapshotOptions = {
  userId: string | undefined;
  scope: CatalogScope;
  examType: string;
  subjectSlug?: string | null;
  accessRevision: number;
  enabled?: boolean;
};

export function useCatalogSnapshot({
  userId,
  scope,
  examType,
  subjectSlug = null,
  accessRevision,
  enabled = true,
}: UseCatalogSnapshotOptions) {
  return useQuery({
    queryKey: catalogSnapshotQueryKey(
      userId ?? "",
      scope,
      examType,
      subjectSlug,
      accessRevision
    ),

    queryFn: () =>
      fetchCatalogSnapshot(
        scope,
        examType,
        subjectSlug
      ),

    enabled:
      enabled &&
      Boolean(userId) &&
      Boolean(examType),
  });
}
