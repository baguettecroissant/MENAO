// Brouillon de devis préparé dès l'acceptation (F-235, ADR 0433, maquette du lot 94). Le modèle
// propose les lignes et, pour chacune, la référence de prix qui lui ressemble ; le prix est posé
// ici, jamais par le modèle : la bibliothèque de l'artisan, puis ses anciens devis, puis la
// bibliothèque MENAO chiffrée avec ses réglages. Sans référence chiffrée : « À chiffrer », à 0 €.
// Montants en centimes, quantités en millièmes. Autonome (aucun import) : fichier lu tel quel par
// la fonction Deno quote-draft.

const LINE_TYPES = ["materiel", "main_oeuvre", "autre"] as const;
type LineType = (typeof LINE_TYPES)[number];
const UNITS = ["u", "h", "jour", "m", "ml", "m2", "m3", "kg", "l", "forfait"] as const;
type Unit = (typeof UNITS)[number];
const DEFAULT_UNITS: Record<LineType, Unit> = { materiel: "u", main_oeuvre: "h", autre: "forfait" };
const ALLOWED_VAT = [550, 1000, 2000] as const;
const MAX_QUANTITY_MILLI = 100_000_000;
const MAX_UNIT_PRICE_CENTS = 100_000_000;

/** Lignes proposées par le modèle au plus ; les lignes de l'artisan s'y ajoutent. */
export const DRAFT_MAX_LINES = 40;
/** Lignes ajoutées à chaque brouillon (réglages de l'artisan) au plus. */
export const DRAFT_MAX_STANDARD_LINES = 10;
/** Points à vérifier pendant la visite au plus. */
export const DRAFT_MAX_CHECKS = 6;
/** Photos de la demande montrées au modèle au plus. */
export const DRAFT_MAX_PHOTOS = 4;
/** Demande trop courte pour en tirer des lignes (sans photo). */
export const DRAFT_MIN_DESCRIPTION = 15;

/**
 * D'où vient le prix d'une ligne, dans l'ordre de préférence. `estime` : temps et fournitures
 * estimés par l'assistante, au prix de l'heure de l'artisan (F-460).
 */
export const DRAFT_SOURCES = [
  "bibliotheque",
  "devis",
  "menao",
  "reglages",
  "estime",
  "a_chiffrer",
] as const;
export type DraftSource = (typeof DRAFT_SOURCES)[number];

/**
 * Origine d'une ligne de devis, privée (gardée avec son coût, jamais lue par le client) : sert au
 * panneau « D'où vient la ligne » et à la règle d'envoi.
 */
export type LineOrigin = {
  source: DraftSource;
  /** Partie du brouillon (« Dépose », « Plomberie ») : regroupe les lignes à l'affichage. */
  group: string | null;
  /** Quantité estimée d'après la demande, à mesurer pendant la visite. */
  estimated: boolean;
  /** Mots de la demande à l'origine de la ligne. */
  extract: string | null;
  /** Comment la quantité a été estimée. */
  quantityNote: string | null;
  /** Désignation de la référence de prix (ouvrage, ligne d'un ancien devis, ouvrage MENAO). */
  priceRef: string | null;
  /** Relue par l'artisan (« Valider la ligne », ou ligne modifiée). */
  verified: boolean;
  /** Ligne que l'artisan n'a pas dite, ajoutée parce que les travaux la demandent (F-460). */
  added?: true;
};

/** Référence de prix proposée au modèle : B (bibliothèque), D (anciens devis), M (MENAO). */
export type DraftReference = {
  id: string;
  source: "bibliotheque" | "devis" | "menao";
  designation: string;
  description: string | null;
  unit: Unit;
  type: LineType;
  /** Prix de vente unitaire HT ; null : pas de prix (ouvrage MENAO sans réglages suffisants). */
  unitPriceHtCents: number | null;
  /** Coût unitaire privé ; null s'il est inconnu. */
  unitCostCents: number | null;
  vatRateBp: number | null;
  /** Ouvrage de la bibliothèque de l'entreprise (lien gardé avec le coût). */
  workId: string | null;
};

/** Ligne telle que décrite par quoteDraftJsonSchema. */
export type RawDraftLine = {
  groupe: string;
  ref: string | null;
  type: string;
  designation: string;
  description: string | null;
  quantite: number;
  unite: string;
  quantite_estimee: boolean;
  calcul_quantite: string | null;
  extrait: string | null;
};

/** Ligne ajoutée à chaque brouillon, réglée par l'artisan (« Ajouté à chaque brouillon »). */
export type StandardLine = {
  designation: string;
  type: LineType;
  unit: Unit;
  quantityMilli: number;
  unitPriceHtCents: number;
  unitCostCents: number | null;
};

export type DraftLine = {
  type: LineType;
  designation: string;
  description: string;
  quantityMilli: number;
  unit: Unit;
  unitPriceHtCents: number;
  vatRateBp: number;
  unitCostCents: number | null;
  workId: string | null;
  origin: LineOrigin;
};

const clean = (value: unknown, max: number): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
const orNull = (value: string) => (value ? value : null);

/** Désignation comparable : minuscules, sans accents ni ponctuation. */
export function normalizeDesignation(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });

/** Schéma JSON de la sortie structurée du modèle. */
export function quoteDraftJsonSchema() {
  const properties = {
    groupe: { type: "string" },
    ref: nullable({ type: "string" }),
    type: { type: "string", enum: [...LINE_TYPES] },
    designation: { type: "string" },
    description: nullable({ type: "string" }),
    quantite: { type: "number" },
    unite: { type: "string", enum: [...UNITS] },
    quantite_estimee: { type: "boolean" },
    calcul_quantite: nullable({ type: "string" }),
    extrait: nullable({ type: "string" }),
  };
  return {
    type: "object" as const,
    properties: {
      lignes: {
        type: "array" as const,
        items: {
          type: "object" as const,
          properties,
          required: Object.keys(properties),
          additionalProperties: false,
        },
      },
      a_verifier: { type: "array" as const, items: { type: "string" } },
    },
    required: ["lignes", "a_verifier"],
    additionalProperties: false,
  };
}

/** Références lues par le modèle, une par ligne, sans aucun prix : il choisit, le code chiffre. */
export function referenceCatalogue(refs: readonly DraftReference[]): string {
  const types: Record<LineType, string> = {
    materiel: "fourniture",
    main_oeuvre: "main d'œuvre",
    autre: "autre",
  };
  return refs
    .map(
      (r) =>
        `${r.id} · ${r.designation.replace(/\s+/g, " ")} (${r.unit}, ${types[r.type]})${
          r.description ? ` : ${r.description.replace(/\s+/g, " ").slice(0, 120)}` : ""
        }`,
    )
    .join("\n");
}

/**
 * Lignes des anciens devis, de la plus récente à la plus ancienne : une seule par désignation et
 * unité (le dernier prix donné), et seulement avec un prix.
 */
export function latestPreviousLines<
  T extends { designation: string; unit: string; unitPriceHtCents: number },
>(rows: readonly T[], max: number): T[] {
  const seen = new Set<string>();
  const kept: T[] = [];
  for (const row of rows) {
    if (row.unitPriceHtCents <= 0) continue;
    const key = `${normalizeDesignation(row.designation)}|${row.unit}`;
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(row);
    if (kept.length >= max) break;
  }
  return kept;
}

/**
 * Chantier à plusieurs métiers (ADR 0167) : le brouillon d'un lot se limite au métier du lot
 * (F-265, P2-20). Les autres métiers du chantier sont demandés à part, parfois au même artisan :
 * leurs ouvrages MENAO ne sont pas proposés, et le modèle est prévenu de ne pas les chiffrer.
 * `lotTrades` : métiers choisis sur le projet lu ; `parentTrades` : métier et métiers choisis du
 * chantier principal quand le projet lu en est un lot.
 */
export function draftLotScope(input: {
  tradeCode: string | null;
  lotTrades: readonly string[];
  parentTrades: readonly string[];
  ownTrades: readonly string[];
}): { trades: string[]; otherLots: string[] } {
  const own = input.tradeCode;
  const otherLots = [...new Set([...input.lotTrades, ...input.parentTrades])].filter(
    (t) => Boolean(t) && t !== own,
  );
  const trades = [...new Set([own, ...input.ownTrades])].filter(
    (t): t is string => Boolean(t) && !otherLots.includes(t as string),
  );
  return { trades, otherLots };
}

/** Demande trop courte pour en tirer un brouillon (et sans photo) : pas d'appel au modèle. */
export function draftTooShort(description: string, photos: number): boolean {
  return photos === 0 && description.replace(/\s+/g, " ").trim().length < DRAFT_MIN_DESCRIPTION;
}

/** Taux le plus fréquent parmi les lignes chiffrées, sinon le taux normal. */
function dominantVat(lines: readonly { vatRateBp: number; unitPriceHtCents: number }[]): number {
  const counts = new Map<number, number>();
  for (const l of lines) {
    if (l.unitPriceHtCents > 0) counts.set(l.vatRateBp, (counts.get(l.vatRateBp) ?? 0) + 1);
  }
  let best = 2000;
  let bestCount = 0;
  for (const [rate, n] of counts) {
    if (n > bestCount) {
      best = rate;
      bestCount = n;
    }
  }
  return best;
}

const allowedVat = (rate: number | null): rate is number =>
  rate !== null && (ALLOWED_VAT as readonly number[]).includes(rate);

/**
 * Lignes du brouillon, prêtes pour l'éditeur : prix et coût de la référence choisie par le modèle
 * (jamais un prix du modèle), quantités contrôlées, parties regroupées dans l'ordre d'apparition,
 * puis les lignes ajoutées à chaque brouillon (sauf si le modèle les a déjà posées).
 */
export function resolveDraftLines(
  raw: readonly RawDraftLine[],
  refs: readonly DraftReference[],
  options: {
    assujettiTva: boolean;
    standard?: readonly StandardLine[];
    /** « TVA proposée » des réglages (F-236) : le taux de tout le brouillon quand il est choisi. */
    defaultVatBp?: number | null;
  },
): DraftLine[] {
  const byId = new Map(refs.map((r) => [r.id.toUpperCase(), r]));
  const lines: (DraftLine & { vatFromRef: boolean })[] = [];
  for (const r of raw) {
    if (lines.length >= DRAFT_MAX_LINES) break;
    const ref = r.ref ? byId.get(r.ref.trim().toUpperCase()) : undefined;
    const priced = ref && ref.unitPriceHtCents !== null && ref.unitPriceHtCents > 0 ? ref : null;
    const modelType = (LINE_TYPES as readonly string[]).includes(r.type)
      ? (r.type as LineType)
      : null;
    const type = priced?.type ?? modelType;
    const designation =
      clean(priced?.designation ?? r.designation, 200) || clean(r.designation, 200);
    if (!type || !designation) continue;
    const unit: Unit =
      priced?.unit ??
      ((UNITS as readonly string[]).includes(r.unite) ? (r.unite as Unit) : DEFAULT_UNITS[type]);
    let quantityMilli = Math.round((Number.isFinite(r.quantite) ? r.quantite : 0) * 1000);
    let estimated = r.quantite_estimee === true;
    if (quantityMilli <= 0 || quantityMilli > MAX_QUANTITY_MILLI) {
      quantityMilli = 1000;
      estimated = true;
    }
    const price = priced ? Math.min(priced.unitPriceHtCents ?? 0, MAX_UNIT_PRICE_CENTS) : 0;
    const description = clean(
      priced ? (priced.description ?? r.description ?? "") : (r.description ?? ""),
      1000,
    );
    lines.push({
      type,
      designation,
      description,
      quantityMilli,
      unit,
      unitPriceHtCents: price,
      vatRateBp: priced && allowedVat(priced.vatRateBp) ? priced.vatRateBp : 0,
      vatFromRef: Boolean(priced && allowedVat(priced.vatRateBp)),
      unitCostCents: priced ? priced.unitCostCents : null,
      workId: priced?.source === "bibliotheque" ? priced.workId : null,
      origin: {
        source: priced ? priced.source : "a_chiffrer",
        group: orNull(clean(r.groupe, 60)),
        estimated,
        extract: orNull(clean(r.extrait, 300)),
        quantityNote: orNull(clean(r.calcul_quantite, 300)),
        priceRef: priced ? clean(priced.designation, 200) : null,
        verified: false,
      },
    });
  }

  // Parties dans l'ordre de leur première apparition, lignes dans leur ordre à l'intérieur.
  const order: (string | null)[] = [];
  for (const l of lines) if (!order.includes(l.origin.group)) order.push(l.origin.group);
  const grouped = order.flatMap((g) => lines.filter((l) => l.origin.group === g));

  const taken = new Set(grouped.map((l) => normalizeDesignation(l.designation)));
  const standard = (options.standard ?? [])
    .slice(0, DRAFT_MAX_STANDARD_LINES)
    .filter((s) => clean(s.designation, 200) && !taken.has(normalizeDesignation(s.designation)))
    .map((s): DraftLine & { vatFromRef: boolean } => ({
      type: s.type,
      designation: clean(s.designation, 200),
      description: "",
      quantityMilli: Math.min(Math.max(s.quantityMilli, 1), MAX_QUANTITY_MILLI),
      unit: s.unit,
      unitPriceHtCents: Math.min(Math.max(s.unitPriceHtCents, 0), MAX_UNIT_PRICE_CENTS),
      vatRateBp: 0,
      vatFromRef: false,
      unitCostCents: s.unitCostCents,
      workId: null,
      origin: {
        source: "reglages",
        group: "Divers",
        estimated: false,
        extract: null,
        quantityNote: null,
        priceRef: clean(s.designation, 200),
        verified: false,
      },
    }));

  const all = [...grouped, ...standard];
  const fallbackVat = options.assujettiTva ? dominantVat(all.filter((l) => l.vatFromRef)) : 0;
  // Le taux tient au chantier (logement, énergie), pas à l'ouvrage : celui des réglages l'emporte.
  const proposed = allowedVat(options.defaultVatBp ?? null) ? options.defaultVatBp : null;
  return all.map(({ vatFromRef, ...l }) => ({
    ...l,
    vatRateBp: !options.assujettiTva
      ? 0
      : proposed != null
        ? proposed
        : vatFromRef
          ? l.vatRateBp
          : fallbackVat,
  }));
}

/** Points à vérifier pendant la visite, nettoyés et dédoublonnés. */
export function draftChecks(raw: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const item of raw) {
    const text = clean(item, 200);
    const key = normalizeDesignation(text);
    if (!text || seen.has(key)) continue;
    seen.add(key);
    kept.push(text);
    if (kept.length >= DRAFT_MAX_CHECKS) break;
  }
  return kept;
}

export type DraftSummary = {
  lines: number;
  priced: number;
  toPrice: number;
  estimated: number;
  /** Parties du brouillon, dans l'ordre. */
  groups: string[];
  /** Désignations des lignes à chiffrer (trois au plus). */
  toPriceNames: string[];
  totalHtCents: number;
  /** Lignes de l'artisan (bibliothèque, anciens devis, réglages) et lignes chiffrées par MENAO. */
  bySource: Record<DraftSource, number>;
};

const lineTotal = (quantityMilli: number, unitPriceHtCents: number) =>
  Math.round((quantityMilli * unitPriceHtCents) / 1000);

/** Résumé de la carte « Votre devis est prêt à relire ». */
export function draftSummary(
  lines: readonly {
    designation: string;
    quantityMilli: number;
    unitPriceHtCents: number;
    origin: LineOrigin | null;
  }[],
): DraftSummary {
  const bySource = Object.fromEntries(DRAFT_SOURCES.map((s) => [s, 0])) as Record<
    DraftSource,
    number
  >;
  const groups: string[] = [];
  const toPriceNames: string[] = [];
  let priced = 0;
  let estimated = 0;
  let totalHtCents = 0;
  for (const l of lines) {
    const source = l.origin?.source ?? "a_chiffrer";
    bySource[source]++;
    if (l.unitPriceHtCents > 0) priced++;
    else if (toPriceNames.length < 3) toPriceNames.push(l.designation);
    if (l.origin?.estimated) estimated++;
    const g = l.origin?.group;
    if (g && !groups.includes(g)) groups.push(g);
    totalHtCents += lineTotal(l.quantityMilli, l.unitPriceHtCents);
  }
  return {
    lines: lines.length,
    priced,
    toPrice: lines.length - priced,
    estimated,
    groups,
    toPriceNames,
    totalHtCents,
    bySource,
  };
}

/** Ligne « À chiffrer » encore à 0 € et pas relue : l'envoi du devis attend (maquette, écran 2). */
export function isBlockingDraftLine(line: {
  unitPriceHtCents: number;
  origin?: LineOrigin | null;
}): boolean {
  return (
    line.unitPriceHtCents === 0 &&
    line.origin?.source === "a_chiffrer" &&
    line.origin.verified !== true
  );
}

/** Nombre de lignes qui bloquent l'envoi. */
export function blockingDraftLines(
  lines: readonly { unitPriceHtCents: number; origin?: LineOrigin | null }[],
): number {
  return lines.filter(isBlockingDraftLine).length;
}

/** Ligne relue par l'artisan : plus « À vérifier », ni bloquante. */
export function verifiedOrigin(origin: LineOrigin | null | undefined): LineOrigin | null {
  return origin ? { ...origin, verified: true } : null;
}

/** Ligne proposée sans prix : « À chiffrer », comme dans un brouillon de MENAO (F-377). */
/** Y a-t-il quelque chose à dire de l'origine d'une ligne ? Un prix donné par l'artisan : non. */
export function lineOriginSays(line: { unitPriceHtCents: number }, origin: LineOrigin): boolean {
  return (
    Boolean(origin.extract) ||
    origin.estimated ||
    origin.added === true ||
    line.unitPriceHtCents === 0 ||
    origin.source !== "a_chiffrer"
  );
}

const UNPRICED_ORIGIN: LineOrigin = {
  source: "a_chiffrer",
  group: null,
  estimated: false,
  extract: null,
  quantityNote: null,
  priceRef: null,
  verified: false,
};

/**
 * Ligne de la dictée ou de Manon (F-377). Relue avant « Appliquer », elle n'est plus « À
 * vérifier ». Sans prix, elle est « À chiffrer » et retient l'envoi : un devis ne part jamais avec
 * un oubli à 0 €. Elle garde la pièce et l'extrait de la demande d'où elle vient.
 */
export function proposedLine<T extends { unitPriceHtCents: number; origin?: LineOrigin | null }>(
  line: T,
  reviewed: boolean,
): T & { generated: boolean; origin: LineOrigin | null } {
  if (line.unitPriceHtCents === 0) {
    const { group = null, extract = null, quantityNote = null } = line.origin ?? {};
    return {
      ...line,
      generated: false,
      origin: { ...UNPRICED_ORIGIN, group, extract, quantityNote },
    };
  }
  return {
    ...line,
    generated: !reviewed,
    origin: reviewed ? verifiedOrigin(line.origin) : (line.origin ?? null),
  };
}

/** Origine lue en base ou reçue d'un écran, contrôlée champ par champ (null si inutilisable). */
export function parseLineOrigin(value: unknown): LineOrigin | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const source = DRAFT_SOURCES.find((s) => s === v.source);
  if (!source) return null;
  const text = (x: unknown, max: number) => orNull(clean(x, max));
  return {
    source,
    group: text(v.group, 60),
    estimated: v.estimated === true,
    extract: text(v.extract, 300),
    quantityNote: text(v.quantityNote, 300),
    priceRef: text(v.priceRef, 200),
    verified: v.verified === true,
    ...(v.added === true ? { added: true } : {}),
  };
}

/** Lignes d'un brouillon lues en base (quote_auto_drafts.lines), contrôlées une à une. */
export function parseDraftLines(value: unknown): DraftLine[] {
  if (!Array.isArray(value)) return [];
  const lines: DraftLine[] = [];
  for (const item of value.slice(0, DRAFT_MAX_LINES + DRAFT_MAX_STANDARD_LINES)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const type = LINE_TYPES.find((t) => t === r.type);
    const unit = UNITS.find((u) => u === r.unit);
    const designation = clean(r.designation, 200);
    const int = (x: unknown) => (typeof x === "number" && Number.isInteger(x) ? x : null);
    const quantityMilli = int(r.quantityMilli);
    const unitPriceHtCents = int(r.unitPriceHtCents);
    const vatRateBp = int(r.vatRateBp);
    const origin = parseLineOrigin(r.origin);
    if (
      !type ||
      !unit ||
      !designation ||
      quantityMilli === null ||
      quantityMilli <= 0 ||
      quantityMilli > MAX_QUANTITY_MILLI ||
      unitPriceHtCents === null ||
      unitPriceHtCents < 0 ||
      unitPriceHtCents > MAX_UNIT_PRICE_CENTS ||
      vatRateBp === null ||
      !origin
    ) {
      continue;
    }
    const cost = int(r.unitCostCents);
    lines.push({
      type,
      designation,
      description: clean(r.description, 1000),
      quantityMilli,
      unit,
      unitPriceHtCents,
      vatRateBp,
      unitCostCents: cost !== null && cost >= 0 ? cost : null,
      workId: typeof r.workId === "string" && /^[0-9a-f-]{36}$/.test(r.workId) ? r.workId : null,
      origin,
    });
  }
  return lines;
}
