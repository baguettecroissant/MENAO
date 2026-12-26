// Mesures tracées à la main, relues (F-399, ADR 0568) : où elles sont sur le plan, ce qu'elles valent
// aujourd'hui dans le relevé, et l'échelle qu'elles donnent quand on revient mesurer.

import { nameKey } from "./plan-covered";
import {
  markPoints,
  polygonPerimeterPx,
  polylineLengthPx,
  type PlanMarkKind,
  type PlanMarkMeasure,
  type PlanPoint,
} from "./plan-measure";

/** Mesure enregistrée (tenders.plan_marks), dans l'ordre où elle a été prise. */
export type StoredMark = {
  kind: PlanMarkKind;
  name: string;
  file: number;
  page: number;
  points: string;
};
export type MarkedRoom = {
  id: string;
  name: string;
  areaCm2: number | null;
  perimeterMm: number | null;
  source: string;
};
export type MarkedWork = {
  name: string;
  kind: string;
  quantityMilli: number | null;
  source: string;
  tradeCode: string | null;
  file: number | null;
  page: number | null;
};

export type SavedMark = {
  key: string;
  kind: PlanMarkKind;
  name: string;
  file: number;
  page: number;
  points: PlanPoint[];
  /** Pièce dont le contour se corrige ; null pour un ouvrage, ou deux pièces du même nom. */
  roomId: string | null;
  tradeCode: string | null;
  /** Valeur du relevé ; null quand rien ne dit laquelle des mesures du même nom elle suit. */
  measure: PlanMarkMeasure | null;
  /** Valeur encore égale au tracé : elle donne l'échelle de la page. */
  traced: boolean;
};

const WORK_KIND: Partial<Record<PlanMarkKind, string>> = {
  longueur: "lineaire",
  comptage: "nombre",
};
const LEAST_POINTS: Record<PlanMarkKind, number> = { surface: 3, longueur: 2, comptage: 1 };

/**
 * Mesures à la main encore dans le relevé. Un contour corrigé remplace le précédent ; une pièce ou un
 * ouvrage retiré du relevé retire aussi son tracé.
 */
export function savedMarks({
  marks,
  rooms,
  works,
}: {
  marks: readonly StoredMark[];
  rooms: readonly MarkedRoom[];
  works: readonly MarkedWork[];
}): SavedMark[] {
  return marks.flatMap((mark, index): SavedMark[] => {
    const points = markPoints(mark.points);
    if (points.length < LEAST_POINTS[mark.kind]) return [];
    const base = {
      key: `trace-${index}`,
      kind: mark.kind,
      name: mark.name,
      file: mark.file,
      page: mark.page,
      points,
    };
    const alike = marks
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => m.kind === mark.kind && nameKey(m.name) === nameKey(mark.name));

    if (mark.kind === "surface") {
      const named = rooms.filter((r) => nameKey(r.name) === nameKey(mark.name));
      const [room] = named;
      // Les derniers tracés seulement : un par pièce de ce nom.
      const rank = alike.findIndex(({ i }) => i === index);
      if (!room || rank < alike.length - named.length) return [];
      const known =
        named.length === 1 && room.areaCm2 !== null && room.perimeterMm !== null
          ? { kind: mark.kind, areaCm2: room.areaCm2, perimeterMm: room.perimeterMm }
          : null;
      return [
        {
          ...base,
          name: room.name,
          roomId: named.length === 1 ? room.id : null,
          tradeCode: null,
          measure: known,
          traced: known !== null && room.source === "trace",
        },
      ];
    }

    const here = (x: { file: number | null; page: number | null }) =>
      x.file === mark.file && (x.page ?? 1) === mark.page;
    const own = works.filter(
      (w) => w.kind === WORK_KIND[mark.kind] && nameKey(w.name) === nameKey(mark.name) && here(w),
    );
    if (!own.length) return [];
    const same = alike.filter(({ m }) => here(m));
    // Autant d'ouvrages que de tracés : ils se suivent dans le même ordre.
    const work =
      own.length === same.length ? own[same.findIndex(({ i }) => i === index)] : undefined;
    const quantity = work?.quantityMilli ?? null;
    return [
      {
        ...base,
        roomId: null,
        tradeCode: work?.tradeCode ?? null,
        measure:
          quantity === null
            ? null
            : mark.kind === "longueur"
              ? { kind: "longueur", lengthMm: quantity }
              : { kind: "comptage", count: Math.round(quantity / 1000) },
        traced: work?.source === "trace",
      },
    ];
  });
}

/** Échelle d'une page déjà mesurée, en mm par pixel : celle du plus long tracé resté inchangé. */
export function scaleFromMarks(
  marks: readonly SavedMark[],
  file: number,
  page: number,
): number | null {
  let best: { px: number; mm: number } | null = null;
  for (const mark of marks) {
    if (!mark.traced || !mark.measure || mark.file !== file || mark.page !== page) continue;
    if (mark.measure.kind === "comptage") continue;
    const px =
      mark.measure.kind === "surface"
        ? polygonPerimeterPx(mark.points)
        : polylineLengthPx(mark.points);
    const mm = mark.measure.kind === "surface" ? mark.measure.perimeterMm : mark.measure.lengthMm;
    if (px > 0 && mm > 0 && (!best || px > best.px)) best = { px, mm };
  }
  return best ? best.mm / best.px : null;
}
