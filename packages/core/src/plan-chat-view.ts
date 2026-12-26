/**
 * Image d'un plan à regarder dans « Demander à MENAO » (F-388, ADR 0557) : la page entière, ou la
 * partie agrandie la plus proche du coin demandé. Autonome (aucun import) : lu tel quel par Deno.
 */
export type PlanViewFile = {
  path: string;
  kind: string;
  pages: readonly { path: string; page: number }[];
  /** Zones agrandies d'une photo, rangées en grille. */
  tiles: readonly { path: string; col: number; row: number; cols: number; rows: number }[];
  /** Zones agrandies d'une image, en pixels de cette image. */
  symbolZones: readonly {
    path: string;
    page: number;
    x: number;
    y: number;
    w: number;
    h: number;
  }[];
};

export type PlanView = {
  path: string;
  kind: "image" | "pdf";
  /** Partie montrée : la page entière, ou une zone agrandie. */
  part: "page" | "zone";
};

/** Point visé par chaque zone, en part de la page. */
const TARGETS: Readonly<Record<string, readonly [number, number]>> = {
  haut_gauche: [0, 0],
  haut_droite: [1, 0],
  bas_gauche: [0, 1],
  bas_droite: [1, 1],
  centre: [0.5, 0.5],
};

/** Image à montrer ; null quand la page n'existe pas. */
export function planView(file: PlanViewFile, page: number, zone: string): PlanView | null {
  const target = TARGETS[zone];
  if (target) {
    const zones = file.symbolZones.filter((z) => z.page === page);
    const width = Math.max(...zones.map((z) => z.x + z.w));
    const height = Math.max(...zones.map((z) => z.y + z.h));
    const parts = [
      ...(file.kind === "pdf" || page !== 1 ? [] : file.tiles).map((t) => ({
        path: t.path,
        at: [(t.col - 0.5) / t.cols, (t.row - 0.5) / t.rows] as const,
      })),
      ...zones.map((z) => ({
        path: z.path,
        at: [(z.x + z.w / 2) / width, (z.y + z.h / 2) / height] as const,
      })),
    ];
    const away = (at: readonly [number, number]) =>
      Math.hypot(at[0] - target[0], at[1] - target[1]);
    const nearest = [...parts].sort((a, b) => away(a.at) - away(b.at))[0];
    if (nearest) return { path: nearest.path, kind: "image", part: "zone" };
  }
  const rendered = file.pages.find((p) => p.page === page);
  if (rendered) return { path: rendered.path, kind: "image", part: "page" };
  // Un PDF sans page rendue se montre entier ; une photo n'a qu'une page.
  if (file.kind === "pdf") return { path: file.path, kind: "pdf", part: "page" };
  return page === 1 ? { path: file.path, kind: "image", part: "page" } : null;
}
