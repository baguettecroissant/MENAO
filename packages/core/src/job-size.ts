/**
 * Taille de chantiers (F-334, ADR 0517).
 *
 * - L'artisan règle les chantiers qu'il veut recevoir avec un curseur à deux poignées, sur des
 *   paliers fixes (`JOB_SIZE_STEPS_CENTS`) : de 0 à « sans limite » par défaut.
 * - Chaque demande reçoit une fourchette estimée, interne (jamais montrée au particulier), à
 *   partir de trois sources par ordre de priorité : le budget du particulier, puis le barème MENAO
 *   des prestations reconnues par l'IA, puis la taille donnée par l'IA (qui ne donne jamais de
 *   prix). À défaut : les fourchettes des types de travaux, puis du métier, sinon [0, sans limite].
 * - Une demande n'est proposée qu'aux artisans dont la plage chevauche sa fourchette
 *   (`jobRangesOverlap`, même règle que `app.job_ranges_overlap` en base). Plus l'estimation est
 *   incertaine, plus la fourchette est large : on préfère montrer une demande de trop que d'en
 *   priver un artisan.
 *
 * Montants en centimes TTC. Fichier autonome pour Deno (Edge Function analyze-need) : il n'importe
 * que le barème, résolu par la carte d'imports de la fonction.
 */
import { PRESTATIONS, TRADE_RANGES, WORK_TYPE_RANGES, type Prestation } from "./job-size-catalog";

// ---------------------------------------------------------------------------
// Curseur de l'artisan
// ---------------------------------------------------------------------------

/**
 * Paliers du curseur, en centimes : 0, 300, 1 000, 3 000, 5 000, 10 000, 20 000, 50 000 et
 * 100 000 €. Le maximum peut aussi être `null` : « sans limite ». Mêmes valeurs en base
 * (contraintes de `artisans.job_min_cents` et `job_max_cents`).
 */
export const JOB_SIZE_STEPS_CENTS = [
  0, 30000, 100000, 300000, 500000, 1000000, 2000000, 5000000, 10000000,
] as const;
export type JobSizeStep = (typeof JOB_SIZE_STEPS_CENTS)[number];

export function isJobSizeStep(cents: unknown): cents is JobSizeStep {
  return typeof cents === "number" && (JOB_SIZE_STEPS_CENTS as readonly number[]).includes(cents);
}

/** Plage valide : paliers, minimum strictement inférieur au maximum (null : sans limite). */
export function isValidJobRange(minCents: unknown, maxCents: unknown): boolean {
  if (!isJobSizeStep(minCents)) return false;
  if (maxCents === null) return true;
  return isJobSizeStep(maxCents) && minCents < maxCents;
}

/** Plage par défaut : tous les chantiers. */
export const DEFAULT_JOB_RANGE = { minCents: 0, maxCents: null } as const;

/**
 * Reprise de l'ancien budget minimum (ADR 0164) : « à partir de 1 000 € » devient un minimum de
 * 1 000 €, sans maximum. Même correspondance dans la migration `taille_chantiers`.
 */
export function artisanJobRangeFromBudgetMinimum(tranche: string | null | undefined): {
  minCents: number;
  maxCents: number | null;
} {
  const min =
    tranche === "1000_5000"
      ? 100000
      : tranche === "5000_15000"
        ? 500000
        : tranche === "15000_50000"
          ? 1000000
          : tranche === "plus_50000"
            ? 5000000
            : 0;
  return { minCents: min, maxCents: null };
}

/**
 * Chevauchement de deux fourchettes [min, max), null : sans limite. Deux fourchettes qui se
 * touchent seulement ne se chevauchent pas : une demande de 1 000 à 5 000 € ne va pas à un artisan
 * « à partir de 5 000 € ». Une fourchette réduite à un point est traitée comme [min, min + 1).
 * Même règle que `app.job_ranges_overlap`.
 */
export function jobRangesOverlap(
  aMin: number,
  aMax: number | null,
  bMin: number,
  bMax: number | null,
): boolean {
  const aEnd = aMax === null ? Infinity : Math.max(aMax, aMin + 1);
  const bEnd = bMax === null ? Infinity : Math.max(bMax, bMin + 1);
  return aMin < bEnd && bMin < aEnd;
}

// ---------------------------------------------------------------------------
// Classes de taille
// ---------------------------------------------------------------------------

export const JOB_SIZE_CLASSES = [
  "depannage",
  "petits_travaux",
  "renovation",
  "gros_chantier",
] as const;
export type JobSizeClass = (typeof JOB_SIZE_CLASSES)[number];

/**
 * Seuils de classement d'un montant : dépannage sous 1 000 €, petits travaux sous 5 000 €,
 * rénovation sous 30 000 €, gros chantier au-delà. Mêmes seuils dans `app.job_size_class_of`.
 */
export const JOB_SIZE_CLASS_THRESHOLDS_CENTS = [100000, 500000, 3000000] as const;

/**
 * Fourchette large de chaque classe, quand seule la taille donnée par l'IA est connue. Les classes
 * voisines se recouvrent, pour ne pas écarter une demande à la frontière.
 */
export const JOB_SIZE_CLASS_RANGES: Readonly<
  Record<JobSizeClass, { minCents: number; maxCents: number | null }>
> = {
  depannage: { minCents: 0, maxCents: 100000 },
  petits_travaux: { minCents: 50000, maxCents: 600000 },
  renovation: { minCents: 300000, maxCents: 4000000 },
  gros_chantier: { minCents: 2000000, maxCents: null },
};

export function isJobSizeClass(value: unknown): value is JobSizeClass {
  return typeof value === "string" && (JOB_SIZE_CLASSES as readonly string[]).includes(value);
}

/** Classe d'un montant (le total TTC d'un devis, par exemple). */
export function jobSizeClassOfValue(cents: number): JobSizeClass {
  const [a, b, c] = JOB_SIZE_CLASS_THRESHOLDS_CENTS;
  if (cents < a) return "depannage";
  if (cents < b) return "petits_travaux";
  if (cents < c) return "renovation";
  return "gros_chantier";
}

/**
 * Classe d'une fourchette : celle de sa moyenne géométrique (le bas est relevé au dixième du haut,
 * pour qu'une fourchette partant de 0 ne tombe pas toujours en dépannage). Sans maximum : celle de
 * 1,5 fois le minimum ; [0, sans limite] n'a pas de classe.
 */
export function jobSizeClassOf(minCents: number, maxCents: number | null): JobSizeClass | null {
  if (maxCents === null) return minCents > 0 ? jobSizeClassOfValue(minCents * 1.5) : null;
  const high = Math.max(maxCents, minCents);
  const low = Math.max(minCents, high / 10, 1);
  return jobSizeClassOfValue(Math.sqrt(low * high));
}

/** Écart entre deux classes (0 : même classe ; 2 ou plus : erreur grave). */
export function jobSizeClassDistance(a: JobSizeClass, b: JobSizeClass): number {
  return Math.abs(JOB_SIZE_CLASSES.indexOf(a) - JOB_SIZE_CLASSES.indexOf(b));
}

// ---------------------------------------------------------------------------
// Estimation d'une demande
// ---------------------------------------------------------------------------

export type JobSizeConfidence = "haute" | "moyenne" | "faible";
export const JOB_SIZE_CONFIDENCES = ["haute", "moyenne", "faible"] as const;
export type JobSizeBasis = "budget" | "bareme" | "ia" | "type_travaux" | "inconnu";
export const JOB_SIZE_BASES = ["budget", "bareme", "ia", "type_travaux", "inconnu"] as const;

export function isJobSizeConfidence(value: unknown): value is JobSizeConfidence {
  return typeof value === "string" && (JOB_SIZE_CONFIDENCES as readonly string[]).includes(value);
}

export interface JobSizeEstimate {
  minCents: number;
  /** null : sans plafond. */
  maxCents: number | null;
  sizeClass: JobSizeClass | null;
  confidence: JobSizeConfidence;
  basis: JobSizeBasis;
  /** Prestations du barème retenues, avec la quantité donnée (null : quantité courante). */
  prestations: { code: string; qty: number | null }[];
}

/** Prestation reconnue par l'IA dans la description. */
export interface RecognizedPrestation {
  code: string;
  /** Quantité dite par le particulier (m², mètres, unités), sinon null. */
  quantite?: number | null;
}

export interface JobSizeInput {
  /** Tranche de budget donnée par le particulier (projects.budget). */
  budget?: string | null;
  prestations?: readonly RecognizedPrestation[];
  /** Taille donnée par l'IA, et sa confiance. */
  aiClass?: string | null;
  aiConfidence?: string | null;
  /** Tranche de surface (projects.surface). */
  surface?: string | null;
  /** Nombre de pièces concernées. */
  roomCount?: number | null;
  workTypeCodes?: readonly string[];
  tradeCode?: string | null;
}

/** Bornes des tranches de budget (projects.budget), en centimes. Mêmes bornes en base. */
export const BUDGET_RANGES_CENTS: Readonly<
  Record<string, { minCents: number; maxCents: number | null }>
> = {
  moins_1000: { minCents: 0, maxCents: 100000 },
  "1000_5000": { minCents: 100000, maxCents: 500000 },
  "5000_15000": { minCents: 500000, maxCents: 1500000 },
  "15000_50000": { minCents: 1500000, maxCents: 5000000 },
  plus_50000: { minCents: 5000000, maxCents: null },
};

/** Surface en m² de chaque tranche (projects.surface) ; « plus de 50 » plafonné à 150 m². */
export const SURFACE_RANGES_M2: Readonly<Record<string, { low: number; high: number }>> = {
  moins_10: { low: 2, high: 10 },
  "10_20": { low: 10, high: 20 },
  "20_50": { low: 20, high: 50 },
  plus_50: { low: 50, high: 150 },
};

/** Élargissement de la fourchette du barème selon la confiance (bas, haut). */
export const JOB_SIZE_WIDENING: Readonly<Record<JobSizeConfidence, { low: number; high: number }>> =
  {
    haute: { low: 0.8, high: 1.25 },
    moyenne: { low: 0.6, high: 1.6 },
    faible: { low: 0.4, high: 2.5 },
  };

/** Quantité au-delà de laquelle une quantité dite est ignorée (erreur de lecture). */
const MAX_QTY = 10000;
/** Nombre de forfaits identiques au plus (« trois robinets »). */
const MAX_FORFAITS = 50;
/** Pièces prises en compte au plus pour élargir une quantité courante. */
const MAX_ROOMS = 4;

function lower(confidence: JobSizeConfidence): JobSizeConfidence {
  return confidence === "haute" ? "moyenne" : "faible";
}

/** Arrondi à deux chiffres significatifs (pas de 10 € au moins), vers le bas ou vers le haut. */
function roundNice(cents: number, direction: "down" | "up"): number {
  if (cents <= 0) return 0;
  const digits = Math.floor(Math.log10(cents));
  const step = Math.max(1000, 10 ** (digits - 1));
  return (direction === "down" ? Math.floor(cents / step) : Math.ceil(cents / step)) * step;
}

function finish(
  minCents: number,
  maxCents: number | null,
  confidence: JobSizeConfidence,
  basis: JobSizeBasis,
  prestations: JobSizeEstimate["prestations"],
): JobSizeEstimate {
  const min = roundNice(Math.max(0, minCents), "down");
  let max = maxCents === null ? null : roundNice(maxCents, "up");
  if (max !== null && max <= min) max = roundNice(min + 1000, "up");
  return {
    minCents: min,
    maxCents: max,
    sizeClass: jobSizeClassOf(min, max),
    confidence,
    basis,
    prestations,
  };
}

function union(
  a: { minCents: number; maxCents: number | null },
  b: { minCents: number; maxCents: number | null },
) {
  return {
    minCents: Math.min(a.minCents, b.minCents),
    maxCents: a.maxCents === null || b.maxCents === null ? null : Math.max(a.maxCents, b.maxCents),
  };
}

/** Quantités basse et haute d'une prestation. */
function quantities(
  p: Prestation,
  given: number | null,
  surface: string | null | undefined,
  roomCount: number | null | undefined,
): { low: number; high: number } {
  if (p.unit === "forfait") {
    const n = given !== null ? Math.min(Math.max(1, Math.round(given)), MAX_FORFAITS) : 1;
    return { low: n, high: n };
  }
  if (given !== null) return { low: given, high: given };
  const area = p.unit === "m2" && surface ? SURFACE_RANGES_M2[surface] : undefined;
  if (area) return area;
  const typical = p.typicalQty ?? { low: 1, high: 1 };
  // Plusieurs pièces sans surface ni quantité : seul le haut est élargi (plus prudent).
  const rooms = p.unit === "m2" && roomCount && roomCount > 1 ? Math.min(roomCount, MAX_ROOMS) : 1;
  return { low: typical.low, high: typical.high * rooms };
}

function cleanQty(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= MAX_QTY
    ? value
    : null;
}

/**
 * Fourchette estimée d'une demande. Règles (ADR 0517) :
 * 1. budget du particulier : bornes de sa tranche, confiance haute ;
 * 2. sinon prestations du barème reconnues : somme des prix bas et hauts multipliés par la
 *    quantité (dite, sinon déduite de la surface, sinon quantité courante), élargie selon la
 *    confiance de l'IA ; recoupée avec la taille donnée par l'IA : si les deux ne se chevauchent
 *    pas, union des deux et confiance abaissée ;
 * 3. sinon taille donnée par l'IA (élargie aux classes voisines si sa confiance est faible) ;
 * 4. sinon union des fourchettes des types de travaux ;
 * 5. sinon fourchette du métier ;
 * 6. sinon [0, sans limite], « inconnu ».
 */
/** Fourchettes de repli (types de travaux, métiers), en centimes. */
export interface JobSizeFallbackRanges {
  workTypes: Readonly<Record<string, { lowCents: number; highCents: number }>>;
  trades: Readonly<Record<string, { lowCents: number; highCents: number }>>;
}
const CATALOG_RANGES: JobSizeFallbackRanges = { workTypes: WORK_TYPE_RANGES, trades: TRADE_RANGES };

export function estimateJobSize(
  input: JobSizeInput,
  catalog: readonly Prestation[] = PRESTATIONS,
  ranges: JobSizeFallbackRanges = CATALOG_RANGES,
): JobSizeEstimate {
  const byCode = new Map(catalog.map((p) => [p.code, p]));
  const seen = new Set<string>();
  const recognized: { p: Prestation; qty: number | null }[] = [];
  for (const item of input.prestations ?? []) {
    const p = item && byCode.get(item.code);
    if (!p || seen.has(p.code)) continue;
    seen.add(p.code);
    recognized.push({ p, qty: cleanQty(item.quantite) });
  }
  const prestations = recognized.map((r) => ({ code: r.p.code, qty: r.qty }));
  const aiClass = isJobSizeClass(input.aiClass) ? input.aiClass : null;
  const aiConfidence: JobSizeConfidence = isJobSizeConfidence(input.aiConfidence)
    ? input.aiConfidence
    : "moyenne";

  // 1. Budget du particulier.
  const budget = input.budget ? BUDGET_RANGES_CENTS[input.budget] : undefined;
  if (budget) return finish(budget.minCents, budget.maxCents, "haute", "budget", prestations);

  // 2. Barème.
  if (recognized.length) {
    let low = 0;
    let high = 0;
    for (const { p, qty } of recognized) {
      const q = quantities(p, qty, input.surface, input.roomCount);
      low += p.lowCents * q.low;
      high += p.highCents * q.high;
    }
    let confidence = aiConfidence;
    const widen = JOB_SIZE_WIDENING[confidence];
    let range: { minCents: number; maxCents: number | null } = {
      minCents: low * widen.low,
      maxCents: high * widen.high,
    };
    if (aiClass) {
      const cls = JOB_SIZE_CLASS_RANGES[aiClass];
      // Incohérents : aucun montant commun, bornes comprises (se toucher reste cohérent).
      const apart =
        (range.maxCents !== null && range.maxCents < cls.minCents) ||
        (cls.maxCents !== null && cls.maxCents < range.minCents);
      if (apart) {
        range = union(range, cls);
        confidence = lower(confidence);
      }
    }
    return finish(range.minCents, range.maxCents, confidence, "bareme", prestations);
  }

  // 3. Taille donnée par l'IA.
  if (aiClass) {
    let range = JOB_SIZE_CLASS_RANGES[aiClass];
    if (aiConfidence === "faible") {
      const i = JOB_SIZE_CLASSES.indexOf(aiClass);
      const below = JOB_SIZE_CLASSES[i - 1];
      const above = JOB_SIZE_CLASSES[i + 1];
      if (below) range = union(range, JOB_SIZE_CLASS_RANGES[below]);
      if (above) range = union(range, JOB_SIZE_CLASS_RANGES[above]);
    }
    return finish(range.minCents, range.maxCents, aiConfidence, "ia", prestations);
  }

  // 4. Types de travaux.
  const works = (input.workTypeCodes ?? [])
    .map((code) => ranges.workTypes[code])
    .filter((r): r is { lowCents: number; highCents: number } => r !== undefined);
  if (works.length) {
    const range = works
      .map((r) => ({ minCents: r.lowCents, maxCents: r.highCents as number | null }))
      .reduce(union);
    return finish(range.minCents, range.maxCents, "faible", "type_travaux", prestations);
  }

  // 5. Métier.
  const trade = input.tradeCode ? ranges.trades[input.tradeCode] : undefined;
  if (trade) return finish(trade.lowCents, trade.highCents, "faible", "type_travaux", prestations);

  // 6. Rien de connu : toutes les tailles.
  return finish(0, null, "faible", "inconnu", prestations);
}

// ---------------------------------------------------------------------------
// Estimations enregistrées sur le projet
// ---------------------------------------------------------------------------

/** Clés des variantes par surface : « aucune » quand la surface n'est pas donnée. */
export const JOB_SIZE_SURFACE_KEYS = ["aucune", "moins_10", "10_20", "20_50", "plus_50"] as const;
export type JobSizeSurfaceKey = (typeof JOB_SIZE_SURFACE_KEYS)[number];

/** Estimation enregistrée en base (clés de la colonne `projects.size_variants`). */
export interface StoredJobSize {
  min_cents: number;
  max_cents: number | null;
  size_class: JobSizeClass | null;
  confidence: JobSizeConfidence;
  basis: JobSizeBasis;
  prestations: { code: string; qty: number | null }[];
}

/**
 * Variantes enregistrées par l'Edge Function analyze-need dans `projects.size_variants`, pour
 * que l'estimation reste juste quand le particulier change ensuite ses critères sans nouvel appel
 * à l'IA : une estimation par métier (le métier principal, avec la taille donnée par l'IA, et
 * chaque lot proposé, avec les seules prestations de son métier) et par tranche de surface. La
 * base choisit la variante du métier et de la surface du projet (déclencheur
 * `projects_apply_size`) ; le budget, lui, est appliqué en base à chaque recherche.
 */
export interface JobSizeVariants {
  version: 1;
  main: string | null;
  estimated_at: string;
  by_trade: Record<string, Record<JobSizeSurfaceKey, StoredJobSize>>;
}

/** Clé du métier principal quand aucun métier n'est connu. */
export const JOB_SIZE_NO_TRADE = "_";

function stored(e: JobSizeEstimate): StoredJobSize {
  return {
    min_cents: e.minCents,
    max_cents: e.maxCents,
    size_class: e.sizeClass,
    confidence: e.confidence,
    basis: e.basis,
    prestations: e.prestations,
  };
}

/**
 * Variantes d'une demande, sans le budget (appliqué en base, prioritaire même s'il est donné plus
 * tard). Un lot ne compte que les prestations de son métier, sans la taille donnée par l'IA (qui
 * décrit le chantier entier) ; il reste plafonné par l'estimation du chantier entier.
 */
export function jobSizeVariants(
  input: Omit<JobSizeInput, "budget" | "surface">,
  lots: readonly { tradeCode: string; workTypeCodes: readonly string[] }[],
  estimatedAt: string,
  catalog: readonly Prestation[] = PRESTATIONS,
  ranges: JobSizeFallbackRanges = CATALOG_RANGES,
): JobSizeVariants {
  const main = input.tradeCode ?? null;
  const tradeOf = new Map(catalog.map((p) => [p.code, p.trade]));
  const bySurface = (one: (key: JobSizeSurfaceKey) => JobSizeEstimate) =>
    Object.fromEntries(JOB_SIZE_SURFACE_KEYS.map((key) => [key, stored(one(key))])) as Record<
      JobSizeSurfaceKey,
      StoredJobSize
    >;
  const surfaceOf = (key: JobSizeSurfaceKey) => (key === "aucune" ? null : key);

  const whole = bySurface((key) =>
    estimateJobSize({ ...input, budget: null, surface: surfaceOf(key) }, catalog, ranges),
  );
  const byTrade: JobSizeVariants["by_trade"] = { [main ?? JOB_SIZE_NO_TRADE]: whole };
  for (const lot of lots) {
    if (lot.tradeCode === main || byTrade[lot.tradeCode]) continue;
    const own = (input.prestations ?? []).filter((p) => tradeOf.get(p.code) === lot.tradeCode);
    byTrade[lot.tradeCode] = bySurface((key) => {
      const e = estimateJobSize(
        {
          prestations: own,
          aiClass: null,
          aiConfidence: input.aiConfidence ?? null,
          surface: surfaceOf(key),
          roomCount: input.roomCount ?? null,
          workTypeCodes: lot.workTypeCodes,
          tradeCode: lot.tradeCode,
        },
        catalog,
        ranges,
      );
      return capLot(e, whole[key]);
    });
  }
  return { version: 1, main, estimated_at: estimatedAt, by_trade: byTrade };
}

/** Un lot ne dépasse pas le chantier entier ; sans estimation propre : [0, plafond du chantier]. */
function capLot(lot: JobSizeEstimate, whole: StoredJobSize): JobSizeEstimate {
  if (lot.basis === "inconnu") {
    return {
      ...lot,
      maxCents: whole.max_cents,
      sizeClass: jobSizeClassOf(0, whole.max_cents),
    };
  }
  if (whole.max_cents === null) return lot;
  const max = lot.maxCents === null ? whole.max_cents : Math.min(lot.maxCents, whole.max_cents);
  const min = Math.min(lot.minCents, Math.max(0, max - 1000));
  return { ...lot, minCents: min, maxCents: max, sizeClass: jobSizeClassOf(min, max) };
}
