export type DuelLeagueName =
  | "Bronz"
  | "Gümüş"
  | "Altın"
  | "Platin"
  | "Elmas"
  | "Usta";

export interface DuelLeague {
  name: DuelLeagueName;
  minRating: number;
  nextLeague: DuelLeagueName | null;
  nextRating: number | null;
  ratingToNext: number;
  progress: number;
}

export function getDuelLeague(
  ratingValue: number | null | undefined
): DuelLeague {
  const rating = Math.max(
    0,
    Number(ratingValue ?? 1000)
  );

  const leagues = [
    {
      name: "Bronz" as const,
      min: 0,
      next: 1100,
      nextName: "Gümüş" as const,
    },
    {
      name: "Gümüş" as const,
      min: 1100,
      next: 1250,
      nextName: "Altın" as const,
    },
    {
      name: "Altın" as const,
      min: 1250,
      next: 1400,
      nextName: "Platin" as const,
    },
    {
      name: "Platin" as const,
      min: 1400,
      next: 1600,
      nextName: "Elmas" as const,
    },
    {
      name: "Elmas" as const,
      min: 1600,
      next: 1800,
      nextName: "Usta" as const,
    },
    {
      name: "Usta" as const,
      min: 1800,
      next: null,
      nextName: null,
    },
  ];

  const current =
    [...leagues]
      .reverse()
      .find(
        (league) =>
          rating >= league.min
      ) ?? leagues[0];

  if (
    current.next === null ||
    current.nextName === null
  ) {
    return {
      name: current.name,
      minRating: current.min,
      nextLeague: null,
      nextRating: null,
      ratingToNext: 0,
      progress: 100,
    };
  }

  const range =
    current.next -
    current.min;

  const earned =
    Math.max(
      0,
      Math.min(
        rating - current.min,
        range
      )
    );

  return {
    name: current.name,
    minRating: current.min,
    nextLeague:
      current.nextName,
    nextRating:
      current.next,
    ratingToNext:
      Math.max(
        0,
        current.next - rating
      ),
    progress:
      range > 0
        ? Math.round(
            (earned / range) * 100
          )
        : 0,
  };
}
