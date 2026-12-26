// Quantité d'un poste mesurée sur les plans (F-404, ADR 0573) : surfaces, longueurs ou éléments
// tracés par l'artisan, additionnés dans l'unité du poste, avec le calcul écrit à côté.

import { searchText } from "./catalogue-search";
import {
  MAX_MARK_POINTS,
  markPoints,
  PLAN_MARK_KINDS,
  polygonAreaPx,
  polygonPerimeterPx,
  polylineLengthPx,
  type PlanMarkKind,
} from "./plan-measure";
import { formatPlanMeasure } from "./plan-works";

/** `paroi` : longueur × hauteur ; `volume` : surface × épaisseur ; `pente` : toit vu de dessus. */
export const LINE_WAYS = ["surface", "paroi", "longueur", "volume", "nombre", "pente"] as const;
export type LineWay = (typeof LINE_WAYS)[number];
export const MAX_LINE_MARKS = 100;

export type LineMark = {
  /** `piece` : une pièce du relevé, sans tracé ; sa mesure est celle du relevé. */
  kind: PlanMarkKind | "piece";
  /** Pièce, ou nom donné au tracé ; vide sinon. */
  name: string;
  roomId: string | null;
  file: number;
  page: number;
  points: string;
  /** En cm² (surface, volume), en mm (paroi, longueur) ou en nombre d'éléments. */
  amount: number;
  /** À déduire : baie, trémie. */
  minus: boolean;
};
export type LineMeasure = {
  way: LineWay;
  /** Hauteur d'une paroi, épaisseur d'un volume. */
  heightMm: number | null;
  /** Pente d'un toit, en centièmes de pour cent (F-407). */
  slopeBp?: number | null;
  /** Portes et fenêtres d'une paroi, à retirer (F-407). */
  openingsCm2?: number | null;
  marks: LineMark[];
};

const FLAT = /\b(?:sols?|plafonds?|chapes?|dalles?|toitures?|couvertures?|parquets?)\b/;
const UPRIGHT =
  /\b(?:cloisons?|doublages?|contre cloisons?|murs?|mural(?:e|es)?|muraux|faiences?|facades?|bardages?|parois?|voiles?|credences?|refends?)\b/;

/** Ouvrages posés sur la pente du toit ; à plat sur un plan, ils y paraissent plus petits. */
const SLOPED =
  /\b(?:toitures?|couvertures?|tuiles?|ardoises?|rampants?|voligeages?|liteaunages?|bacs? aciers?)\b/;
const LEVEL = /\b(?:terrasses?|sols?|dalles?|perdus?|plafonds?|bardages?|facades?)\b/;

/** Façons de mesurer un poste d'après son unité, la plus probable d'abord ; vide : pas sur un plan. */
export function lineWays(unit: string | null, designation: string): LineWay[] {
  switch (unit) {
    case "m2": {
      const text = searchText(designation);
      if (SLOPED.test(text) && !LEVEL.test(text)) return ["pente", "surface"];
      return UPRIGHT.test(text) && !FLAT.test(text) ? ["paroi", "surface"] : ["surface", "paroi"];
    }
    case "m":
    case "ml":
      return ["longueur"];
    case "m3":
      return ["volume"];
    case "u":
      return ["nombre"];
    default:
      return [];
  }
}

/** Mesurée par une surface du plan ; sinon par une longueur ou un nombre. */
const inArea = (way: LineWay) => way === "surface" || way === "volume" || way === "pente";

/** Outil qui sert cette façon de mesurer. */
export const lineTool = (way: LineWay): PlanMarkKind =>
  way === "nombre" ? "comptage" : inArea(way) ? "surface" : "longueur";

/** Cette façon demande une hauteur ou une épaisseur. */
export const lineNeedsHeight = (way: LineWay) => way === "paroi" || way === "volume";

const UNIT_TEXT: Record<LineWay, string> = {
  surface: " m²",
  paroi: " m²",
  longueur: " ml",
  volume: " m³",
  nombre: "",
  pente: " m²",
};

/** Pente écrite « 30 », « 32,5 % » ou « 17° », en centièmes de pour cent ; null si elle manque. */
export function parseSlope(text: string): number | null {
  const found = /^(\d+(?:[.,]\d+)?)\s*([%°]?)$/.exec(text.trim());
  if (!found?.[1]) return null;
  const value = Number(found[1].replace(",", "."));
  if (found[2] === "°" && value >= 85) return null;
  const percent = found[2] === "°" ? Math.tan((value * Math.PI) / 180) * 100 : value;
  const bp = Math.round(percent * 100);
  return bp > 0 && bp <= MAX_SLOPE_BP ? bp : null;
}
/** Au-delà de 1 000 %, c'est un mur. */
const MAX_SLOPE_BP = 100_000;
/** Longueur du pan de toit pour un mètre à plat. */
const slopeFactor = (bp: number) => Math.sqrt(1 + (bp / 10_000) ** 2);
const decimal = (value: number, digits: number) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: digits, useGrouping: false });

/** Une mesure, dans l'unité où elle se lit : m², mètres ou nombre d'éléments. */
export const lineAmount = (way: LineWay, amount: number) =>
  way === "nombre"
    ? String(amount)
    : formatPlanMeasure(inArea(way) ? Math.round(amount / 10) : amount);

/** Quantité du poste et son calcul ; null tant qu'il manque une mesure ou une hauteur. */
export function lineMeasured({
  way,
  heightMm,
  slopeBp,
  openingsCm2,
  marks,
}: LineMeasure): { quantityMilli: number; detail: string } | null {
  const total = marks.reduce((sum, m) => sum + (m.minus ? -m.amount : m.amount), 0);
  const height = lineNeedsHeight(way) ? heightMm : 1;
  if (total <= 0 || !height || height <= 0 || (way === "pente" && !slopeBp)) return null;
  const slope = way === "pente" && slopeBp ? slopeFactor(slopeBp) : 1;
  const openings = way === "paroi" ? (openingsCm2 ?? 0) : 0;
  const quantityMilli = Math.round(
    way === "nombre"
      ? total * 1000
      : way === "longueur"
        ? total
        : way === "surface" || way === "pente"
          ? (total / 10) * slope
          : way === "paroi"
            ? (total * height) / 1000 - openings / 10
            : (total * height) / 10_000,
  );
  if (quantityMilli <= 0) return null;

  const factor =
    way === "paroi"
      ? ` × ${formatPlanMeasure(height)} m de haut${openings ? ` − ${formatPlanMeasure(Math.round(openings / 10))} m² d'ouvertures` : ""}`
      : way === "volume"
        ? ` × ${formatPlanMeasure(height)} m d'épaisseur`
        : way === "pente" && slopeBp
          ? ` × ${decimal(slope, 3)} (pente de ${decimal(slopeBp / 100, 1)} %)`
          : "";
  const result = `${way === "nombre" ? quantityMilli / 1000 : formatPlanMeasure(quantityMilli)}${UNIT_TEXT[way]}`;
  const terms = marks.map((m) =>
    [m.name.trim(), lineAmount(way, m.amount)].filter(Boolean).join(" "),
  );
  if (marks.length === 1 && !factor) {
    return { quantityMilli, detail: `${terms[0] ?? ""}${UNIT_TEXT[way]}` };
  }
  const joined = marks
    .map((m, i) => `${i === 0 ? (m.minus ? "− " : "") : m.minus ? " − " : " + "}${terms[i] ?? ""}`)
    .join("");
  const end = `${factor} = ${result}`;
  // La base garde 1 000 caractères : au-delà, le début du calcul et le nombre de mesures.
  const room = 960 - end.length;
  const shown =
    joined.length > room ? `${joined.slice(0, room - 24)}… (${marks.length} mesures)` : joined;
  return {
    quantityMilli,
    detail: `${factor && marks.length > 1 ? `(${shown})` : shown}${end}`,
  };
}

/** Pièce du relevé, dans ce qu'elle apporte à un poste. */
export type LineRoom = {
  id: string;
  name: string;
  areaCm2: number | null;
  perimeterMm: number | null;
};

/** Ce qu'une pièce ajoute à un poste : sa surface, ou le tour de ses murs ; null si elle manque. */
export function roomAmount(
  way: LineWay,
  room: Pick<LineRoom, "areaCm2" | "perimeterMm">,
): number | null {
  if (way === "nombre") return null;
  return (inArea(way) ? room.areaCm2 : room.perimeterMm) || null;
}

/**
 * Mesure remise à jour sur le relevé : une pièce corrigée ou renommée change le poste qui la reprend.
 * Une pièce retirée du relevé garde sa dernière valeur, l'artisan l'ayant choisie.
 */
export function followRooms(measure: LineMeasure, rooms: readonly LineRoom[]): LineMeasure {
  const known = new Map(rooms.map((r) => [r.id, r]));
  return {
    ...measure,
    marks: measure.marks.map((m) => {
      const room = m.kind === "piece" && m.roomId ? known.get(m.roomId) : undefined;
      if (!room) return m;
      return { ...m, name: room.name, amount: roomAmount(measure.way, room) ?? m.amount };
    }),
  };
}

/**
 * Échelle d'une page déjà mesurée pour un poste, en mm par pixel : celle du plus long tracé. Calée une
 * fois sur une cote, elle sert à tous les postes de la page (F-407).
 */
export function scaleFromLines(
  measures: readonly LineMeasure[],
  file: number,
  page: number,
): number | null {
  let best: { px: number; scale: number } | null = null;
  for (const { way, marks } of measures) {
    for (const m of marks) {
      if (m.file !== file || m.page !== page || m.kind === "piece" || m.kind === "comptage") {
        continue;
      }
      const points = markPoints(m.points);
      const px = m.kind === "surface" ? polygonPerimeterPx(points) : polylineLengthPx(points);
      const area = m.kind === "surface" && inArea(way) ? polygonAreaPx(points) : null;
      // `amount` : des cm² pour une surface, sinon la longueur ou le tour en mm.
      const scale = area === null ? m.amount / px : Math.sqrt((m.amount * 100) / area);
      if (px > 0 && Number.isFinite(scale) && scale > 0 && (!best || px > best.px)) {
        best = { px, scale };
      }
    }
  }
  return best?.scale ?? null;
}

const MARK_KINDS = [...PLAN_MARK_KINDS, "piece"] as const;
const LEAST_POINTS: Record<LineMark["kind"], number> = {
  surface: 3,
  longueur: 2,
  comptage: 1,
  piece: 0,
};
const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const whole = (value: unknown, least: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= least;

function parseMark(value: unknown): LineMark | null {
  const m = record(value);
  const kind = MARK_KINDS.find((k) => k === m?.kind);
  if (!m || !kind || typeof m.points !== "string") return null;
  const count = m.points ? markPoints(m.points).length : 0;
  if (count < LEAST_POINTS[kind] || count > MAX_MARK_POINTS) return null;
  if (!whole(m.file, 1) || !whole(m.page, 1) || !whole(m.amount, 1)) return null;
  return {
    kind,
    name: typeof m.name === "string" ? m.name : "",
    roomId: typeof m.roomId === "string" ? m.roomId : null,
    file: m.file,
    page: m.page,
    points: m.points,
    amount: m.amount,
    minus: m.minus === true,
  };
}

/** Mesure enregistrée avec un poste, pour la rouvrir ; null si elle est abîmée ou absente. */
export function parseLineMeasure(value: unknown): LineMeasure | null {
  const v = record(value);
  const way = LINE_WAYS.find((w) => w === v?.way);
  if (!v || !way || !Array.isArray(v.marks) || !v.marks.length || v.marks.length > MAX_LINE_MARKS) {
    return null;
  }
  const marks = v.marks.map(parseMark);
  if (marks.some((m) => m === null)) return null;
  return {
    way,
    heightMm: whole(v.heightMm, 1) ? v.heightMm : null,
    ...(whole(v.slopeBp, 1) && v.slopeBp <= MAX_SLOPE_BP ? { slopeBp: v.slopeBp } : {}),
    ...(whole(v.openingsCm2, 1) ? { openingsCm2: v.openingsCm2 } : {}),
    marks: marks.filter((m) => m !== null),
  };
}
