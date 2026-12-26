import type { LineRoom, PlanTrace, SavedMark } from "@menao/core";
import type { PlanFileLink, PlanPageNames } from "@/components/pro/plan-viewer";

/** De quoi mesurer un poste : les plans du relevé, leurs contours et leurs pièces (F-404). */
export type LineBoard = {
  files: PlanFileLink[];
  names: PlanPageNames;
  traces: PlanTrace[];
  saved: SavedMark[];
  rooms: (LineRoom & {
    level: string | null;
    heightMm: number | null;
    file: number | null;
    page: number | null;
  })[];
};

async function fetchLineBoard(planTenderId: string): Promise<LineBoard> {
  const response = await fetch(`/pro/demandes/appels-offres/${planTenderId}/plan`, {
    cache: "no-store",
  });
  if (!response.ok || response.redirected) throw new Error("Lecture impossible");
  return (await response.json()) as LineBoard;
}

/** Gardés vingt minutes d'un poste à l'autre : les liens des plans durent une heure. */
export const lineBoardQuery = (planTenderId: string) => ({
  queryKey: ["plan-board", planTenderId] as const,
  queryFn: () => fetchLineBoard(planTenderId),
  staleTime: 20 * 60_000,
  gcTime: 30 * 60_000,
  refetchOnWindowFocus: false,
});
