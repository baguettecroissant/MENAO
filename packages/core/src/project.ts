/** Projet de travaux d'un particulier (F-05 à F-07). */

export const LIEU_TYPES = ["appartement", "maison", "jardin", "entreprise"] as const;
export type LieuType = (typeof LIEU_TYPES)[number];

/** Tranches de surface de la spec : < 10, 10–20, 20–50, > 50 m². */
export const SURFACE_TRANCHES = ["moins_10", "10_20", "20_50", "plus_50"] as const;
export type SurfaceTranche = (typeof SURFACE_TRANCHES)[number];

/** Surface écrite en m² (« 15 m2 », « 12,5 m² », « 30 mètres carrés »). */
const WRITTEN_SURFACE_M2 = /(\d+(?:[.,]\d+)?)\s*(?:m²|m2\b|mètres? carrés)/i;

/**
 * Tranche de surface lue dans la description (point 5 du test de A à Z, F-266) : « 15 m2 » écrit
 * par le particulier n'est plus redemandé quand l'analyse ne l'a pas repris.
 */
export function surfaceFromText(text: string): SurfaceTranche | null {
  const match = WRITTEN_SURFACE_M2.exec(text);
  const value = match?.[1] ? Number(match[1].replace(",", ".")) : NaN;
  if (!Number.isFinite(value) || value <= 0) return null;
  if (value < 10) return "moins_10";
  if (value <= 20) return "10_20";
  if (value <= 50) return "20_50";
  return "plus_50";
}

/**
 * Budget approximatif (lot 7 du plan V1.1, ADR 0163), en euros TTC : facultatif, donné par le
 * particulier ou repris de sa description ; jamais estimé par l'IA.
 */
export const BUDGET_TRANCHES = [
  "moins_1000",
  "1000_5000",
  "5000_15000",
  "15000_50000",
  "plus_50000",
] as const;
export type BudgetTranche = (typeof BUDGET_TRANCHES)[number];

/**
 * Budget minimum réglé par l'artisan (ADR 0164) : à partir de 1 000, 5 000, 15 000 ou 50 000 €.
 * Une demande ne lui est pas proposée si son budget annoncé est inférieur ; une demande sans budget
 * reste proposée à tous. Même règle dans `match_artisans`.
 */
export const BUDGET_MINIMUM_OPTIONS = [
  "1000_5000",
  "5000_15000",
  "15000_50000",
  "plus_50000",
] as const satisfies readonly BudgetTranche[];
export type BudgetMinimum = (typeof BUDGET_MINIMUM_OPTIONS)[number];

export function budgetMeetsMinimum(
  budget: BudgetTranche | null,
  minimum: BudgetMinimum | null,
): boolean {
  if (!budget || !minimum) return true;
  return BUDGET_TRANCHES.indexOf(budget) >= BUDGET_TRANCHES.indexOf(minimum);
}

export const DATE_SOUHAIT_MODES = ["des_que_possible", "date", "inconnue"] as const;
export type DateSouhaitMode = (typeof DATE_SOUHAIT_MODES)[number];

/** Date du jour à Paris, au format AAAA-MM-JJ (dates de début de chantier). */
export function parisToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(now);
}

export const PROJECT_TEXT_MAX_LENGTH = 5000;
export const MAX_PROJECT_PHOTOS = 10;
/** Durée maximale d'une dictée (F-05 côté particulier ; F-19 : 2 min côté artisan). */
export const MAX_DICTATION_SECONDS = 120;

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// Numéros français (0X XX XX XX XX, +33…, 0033…) et internationaux (+CC suivi de 6 à 14 chiffres).
const PHONE = /(?:\+|00)\d{1,3}[\s.-]?\d(?:[\s.-]?\d{2}){3,6}|\b0[1-9](?:[\s.-]?\d{2}){4}\b/g;

/**
 * Retire e-mails et numéros de téléphone d'un texte avant de l'envoyer à l'IA ou de le
 * journaliser (spec F-06, CLAUDE.md règle 11).
 */
export function scrubPersonalData(text: string): string {
  return text.replace(EMAIL, "[e-mail]").replace(PHONE, "[téléphone]");
}

/** Niveau de détail de la description, pour l'aide contextuelle sous le champ (F-05). */
export function needHelpLevel(text: string): "vide" | "insuffisant" | "suffisant" {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return "vide";
  return words < 12 ? "insuffisant" : "suffisant";
}

/**
 * Photos conseillées (ADR 0163) : sans photo, quand la description reste vague (peu détaillée,
 * travaux non identifiés ou analyse peu sûre). Un conseil, jamais une obligation.
 */
export function photosAdvised(p: {
  description: string;
  photoCount: number;
  workTypeCount: number;
  /** Confiance de l'analyse IA, null sans analyse. */
  confidence: number | null;
}): boolean {
  if (p.photoCount > 0) return false;
  return (
    needHelpLevel(p.description) !== "suffisant" ||
    p.workTypeCount === 0 ||
    (p.confidence !== null && p.confidence < AI_CONFIDENCE_THRESHOLD)
  );
}

/** F-07 : la recherche d'artisans exige au moins un métier et une ville. */
export function canSearchArtisans(p: {
  tradeCode: string | null;
  villeCodeInsee: string | null;
}): boolean {
  return Boolean(p.tradeCode && p.villeCodeInsee);
}

// ---------------------------------------------------------------------------
// Analyse IA du besoin (F-06)
// ---------------------------------------------------------------------------

/** En dessous de ce seuil (ou sans métier identifié), on interroge le modèle de secours. */
export const AI_CONFIDENCE_THRESHOLD = 0.7;
/** Demande reformulée pour l'artisan : 800 caractères au plus (colonne `artisan_brief`). */
export const ARTISAN_BRIEF_MAX_LENGTH = 800;
const MAX_DATE_YEARS_AHEAD = 2;

/** Réponse du modèle, telle que décrite par needAnalysisJsonSchema (spec F-06). */
export type RawNeedAnalysis = {
  metier: string | null;
  lieu_type: string | null;
  pieces: string[];
  travaux: string[];
  surface_tranche: string | null;
  ville: string | null;
  code_postal: string | null;
  adresse: string | null;
  date_souhaitee: string | null;
  urgence: boolean;
  resume: string | null;
  budget_tranche: string | null;
  brief_artisan: string | null;
  metiers_complementaires: { metier: string; travaux: string[] }[];
  confiance: number;
  /**
   * Taille de chantier (F-334, ADR 0517) : prestations du barème reconnues, avec la quantité dite
   * (jamais un prix), taille du chantier et confiance. Le serveur calcule la fourchette.
   */
  prestations?: { code: string; quantite: number | null }[];
  taille?: string | null;
  taille_confiance?: string | null;
};

/** Classes de taille et confiances (mêmes valeurs que job-size.ts, ce fichier reste autonome). */
export const NEED_SIZE_CLASSES = [
  "depannage",
  "petits_travaux",
  "renovation",
  "gros_chantier",
] as const;
export const NEED_SIZE_CONFIDENCES = ["haute", "moyenne", "faible"] as const;
/** Prestations reconnues dans une description : 12 au plus. */
const MAX_NEED_PRESTATIONS = 12;

export type NeedReferentials = {
  trades: string[];
  workTypes: { code: string; trade: string }[];
  rooms: string[];
  /** Codes du barème des prestations (job-size-catalog.ts) ; absent : aucune prestation. */
  prestationCodes?: string[];
};

export type NeedCriteria = {
  tradeCode: string | null;
  lieuType: LieuType | null;
  roomCodes: string[];
  workTypeCodes: string[];
  surface: SurfaceTranche | null;
  ville: string | null;
  codePostal: string | null;
  adresse: string | null;
  dateMode: DateSouhaitMode;
  dateSouhaitee: string | null;
  urgence: boolean;
  summary: string | null;
  budget: BudgetTranche | null;
  /** Demande reformulée pour l'artisan (ADR 0163), quelques phrases neutres. */
  artisanBrief: string | null;
  /** Autres métiers du chantier (ADR 0167), proposés en lots au particulier. */
  extraTrades: ExtraTrade[];
  confiance: number;
  /** Taille de chantier (ADR 0517) : prestations du barème, taille et confiance de l'IA. */
  prestations?: { code: string; quantite: number | null }[];
  sizeClass?: (typeof NEED_SIZE_CLASSES)[number] | null;
  sizeConfidence?: (typeof NEED_SIZE_CONFIDENCES)[number] | null;
};

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });

/**
 * Schéma JSON envoyé au modèle (sorties structurées) : listes fermées construites à partir des
 * référentiels, sans contraintes numériques ni de longueur (non prises en charge).
 */
export function needAnalysisJsonSchema(ref: NeedReferentials) {
  const properties = {
    metier: nullable({ type: "string", enum: ref.trades }),
    lieu_type: nullable({ type: "string", enum: [...LIEU_TYPES] }),
    pieces: { type: "array", items: { type: "string", enum: ref.rooms } },
    travaux: { type: "array", items: { type: "string", enum: ref.workTypes.map((w) => w.code) } },
    surface_tranche: nullable({ type: "string", enum: [...SURFACE_TRANCHES] }),
    ville: nullable({ type: "string" }),
    code_postal: nullable({ type: "string" }),
    adresse: nullable({ type: "string" }),
    date_souhaitee: nullable({ type: "string", format: "date" }),
    urgence: { type: "boolean" },
    resume: nullable({ type: "string" }),
    budget_tranche: nullable({ type: "string", enum: [...BUDGET_TRANCHES] }),
    brief_artisan: nullable({ type: "string" }),
    metiers_complementaires: {
      type: "array",
      items: {
        type: "object",
        properties: {
          metier: { type: "string", enum: ref.trades },
          travaux: {
            type: "array",
            items: { type: "string", enum: ref.workTypes.map((w) => w.code) },
          },
        },
        required: ["metier", "travaux"],
        additionalProperties: false,
      },
    },
    confiance: { type: "number" },
    prestations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          code: ref.prestationCodes?.length
            ? { type: "string", enum: ref.prestationCodes }
            : { type: "string" },
          quantite: nullable({ type: "number" }),
        },
        required: ["code", "quantite"],
        additionalProperties: false,
      },
    },
    taille: nullable({ type: "string", enum: [...NEED_SIZE_CLASSES] }),
    taille_confiance: { type: "string", enum: [...NEED_SIZE_CONFIDENCES] },
  };
  return {
    type: "object" as const,
    properties,
    required: Object.keys(properties) as (keyof typeof properties)[],
    additionalProperties: false as const,
  };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const v = value.replace(/\s+/g, " ").trim();
  return v === "" ? null : v.slice(0, max);
}

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

function addYears(isoDay: string, years: number): string {
  return `${Number(isoDay.slice(0, 4)) + years}${isoDay.slice(4)}`;
}

/**
 * Ramène la réponse du modèle aux référentiels MENAO : codes inconnus écartés, travaux limités au
 * métier retenu, dates passées refusées (today au format AAAA-MM-JJ, fuseau Europe/Paris).
 */
export function normalizeNeedAnalysis(
  raw: RawNeedAnalysis,
  ref: NeedReferentials,
  today: string,
): NeedCriteria {
  const tradeCode = pick(raw.metier, ref.trades);
  const works = new Set(ref.workTypes.filter((w) => w.trade === tradeCode).map((w) => w.code));
  const rooms = new Set(ref.rooms);
  const unique = (codes: unknown[], allowed: Set<string>) =>
    [...new Set(codes.filter((c): c is string => typeof c === "string" && allowed.has(c)))].slice(
      0,
      20,
    );

  const date =
    typeof raw.date_souhaitee === "string" &&
    ISO_DATE.test(raw.date_souhaitee) &&
    raw.date_souhaitee >= today &&
    raw.date_souhaitee <= addYears(today, MAX_DATE_YEARS_AHEAD)
      ? raw.date_souhaitee
      : null;
  const urgence = raw.urgence === true;
  const postcode = typeof raw.code_postal === "string" ? raw.code_postal.trim() : "";

  return {
    tradeCode,
    lieuType: pick(raw.lieu_type, LIEU_TYPES),
    roomCodes: unique(Array.isArray(raw.pieces) ? raw.pieces : [], rooms),
    workTypeCodes: unique(Array.isArray(raw.travaux) ? raw.travaux : [], works),
    surface: pick(raw.surface_tranche, SURFACE_TRANCHES),
    ville: cleanText(raw.ville, 100),
    codePostal: /^\d{5}$/.test(postcode) ? postcode : null,
    adresse: cleanText(raw.adresse, 200),
    dateMode: date ? "date" : urgence ? "des_que_possible" : "inconnue",
    dateSouhaitee: date,
    urgence,
    summary: cleanText(raw.resume, 300),
    budget: pick(raw.budget_tranche, BUDGET_TRANCHES),
    artisanBrief: cleanText(raw.brief_artisan, ARTISAN_BRIEF_MAX_LENGTH),
    extraTrades: normalizeExtraTrades(raw.metiers_complementaires, tradeCode, ref),
    confiance: Number.isFinite(raw.confiance) ? Math.min(1, Math.max(0, raw.confiance)) : 0,
    prestations: normalizePrestations(raw.prestations, ref),
    sizeClass: pick(raw.taille, NEED_SIZE_CLASSES),
    sizeConfidence: pick(raw.taille_confiance, NEED_SIZE_CONFIDENCES),
  };
}

/** Prestations du barème : codes connus, sans doublon, quantité positive et vraisemblable. */
function normalizePrestations(
  value: unknown,
  ref: NeedReferentials,
): { code: string; quantite: number | null }[] {
  if (!Array.isArray(value) || !ref.prestationCodes?.length) return [];
  const known = new Set(ref.prestationCodes);
  const seen = new Set<string>();
  const result: { code: string; quantite: number | null }[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const code = (item as { code?: unknown }).code;
    if (typeof code !== "string" || !known.has(code) || seen.has(code)) continue;
    seen.add(code);
    const q = (item as { quantite?: unknown }).quantite;
    const quantite = typeof q === "number" && Number.isFinite(q) && q > 0 && q <= 10000 ? q : null;
    result.push({ code, quantite });
  }
  return result.slice(0, MAX_NEED_PRESTATIONS);
}

// ---------------------------------------------------------------------------
// Chantier à plusieurs métiers (ADR 0167)
// ---------------------------------------------------------------------------

/** Lots d'un chantier : 4 métiers au plus en plus du métier principal. */
export const MAX_PROJECT_LOTS = 4;

/** Métier d'un lot et ses travaux (codes du référentiel, limités à ce métier). */
export type ExtraTrade = { tradeCode: string; workTypeCodes: string[] };

/** Métiers complémentaires de l'IA : métiers connus, autres que le principal, sans doublon. */
function normalizeExtraTrades(
  value: unknown,
  mainTrade: string | null,
  ref: NeedReferentials,
): ExtraTrade[] {
  if (!mainTrade || !Array.isArray(value)) return [];
  const seen = new Set<string>([mainTrade]);
  const result: ExtraTrade[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const trade = pick((item as { metier?: unknown }).metier, ref.trades);
    if (!trade || seen.has(trade)) continue;
    seen.add(trade);
    const allowed = new Set(ref.workTypes.filter((w) => w.trade === trade).map((w) => w.code));
    const travaux = (item as { travaux?: unknown }).travaux;
    const works = Array.isArray(travaux)
      ? [...new Set(travaux.filter((c): c is string => typeof c === "string" && allowed.has(c)))]
      : [];
    result.push({ tradeCode: trade, workTypeCodes: works.slice(0, 20) });
  }
  return result.slice(0, MAX_PROJECT_LOTS);
}

/**
 * Intention de rénover ou de créer (et non de réparer ou de refaire un détail) : condition des
 * chantiers composés.
 */
const RENOVATION_INTENT =
  /\b(r[ée]nov\w*|r[ée]fection|transform\w*|cr[ée]ation|cr[ée]er|constru\w*|am[ée]nag\w*|moderni\w*|remise\s+[àa]\s+neuf|refaire\s+(enti[eè]rement|compl[eè]tement|totalement|int[ée]gralement|tout|toute|[àa]\s+neuf)|tout\s+(changer|refaire|reprendre))/i;
/** Logement entier : seulement une rénovation complète, pas un seul ouvrage. */
const WHOLE_HOME =
  /\b(compl[eè]te?(ment)?|total(e|ement)?|enti[eè]re(ment)?|int[ée]gral(e|ement)?|de\s+a\s+[àa]\s+z)\b/i;

/**
 * Chantiers qui font appel à plusieurs métiers : vérification fiable de l'IA. Quand la
 * description en relève un, avec une intention de rénover ou de créer, ses métiers habituels sont
 * proposés en lots ; le particulier choisit. Une simple réparation n'en relève jamais.
 */
export const COMPOSITE_PROJECTS: readonly {
  code: string;
  subject: RegExp;
  /** Condition supplémentaire (logement entier). */
  scope?: RegExp;
  trades: readonly string[];
}[] = [
  {
    code: "salle-de-bain",
    subject: /salles?\s+(de|d['’])\s*(bains?|eau)\b/i,
    trades: ["plombier", "carreleur", "electricien", "plaquiste", "peintre"],
  },
  {
    code: "cuisine",
    subject: /\bcuisines?\b/i,
    trades: ["plombier", "electricien", "menuisier", "carreleur", "peintre"],
  },
  {
    code: "logement",
    subject: /\b(appartement|maison|logement|studio|pavillon)\b/i,
    scope: WHOLE_HOME,
    trades: ["electricien", "plombier", "plaquiste", "peintre", "menuisier"],
  },
  {
    code: "combles",
    subject: /\bcombles\b/i,
    trades: ["plaquiste", "electricien", "menuisier", "couvreur"],
  },
  {
    code: "extension",
    subject: /\b(extension|agrandissement|v[ée]randa|sur[ée]l[ée]vation)\b/i,
    trades: ["macon", "couvreur", "menuisier", "electricien"],
  },
];

/** Métiers habituels des chantiers composés relevés dans la description (référentiel actif). */
export function compositeTrades(description: string, available: readonly string[]): string[] {
  if (!RENOVATION_INTENT.test(description)) return [];
  const known = new Set(available);
  const trades: string[] = [];
  for (const project of COMPOSITE_PROJECTS) {
    if (!project.subject.test(description)) continue;
    if (project.scope && !project.scope.test(description)) continue;
    for (const trade of project.trades) {
      if (known.has(trade) && !trades.includes(trade)) trades.push(trade);
    }
  }
  return trades;
}

/**
 * Lots proposés au particulier : ceux de l'IA d'abord (avec leurs travaux), puis les métiers
 * habituels du chantier composé, sans le métier principal, 4 au plus.
 */
export function suggestedLots(
  mainTrade: string | null,
  aiExtras: readonly ExtraTrade[],
  composite: readonly string[],
): ExtraTrade[] {
  if (!mainTrade) return [];
  const lots: ExtraTrade[] = [];
  for (const lot of aiExtras) {
    if (lot.tradeCode !== mainTrade && !lots.some((l) => l.tradeCode === lot.tradeCode)) {
      lots.push(lot);
    }
  }
  for (const trade of composite) {
    if (trade !== mainTrade && !lots.some((l) => l.tradeCode === trade)) {
      lots.push({ tradeCode: trade, workTypeCodes: [] });
    }
  }
  return lots.slice(0, MAX_PROJECT_LOTS);
}

/**
 * Ordre habituel des travaux d'un chantier (ADR 0168) : terrassement et gros œuvre, toiture et
 * façade, réseaux (plomberie, chauffage, électricité), cloisons et menuiseries, revêtements,
 * peinture, extérieurs. Indicatif : chaque artisan fixe ses dates avec le client.
 */
export const TRADE_ORDER = [
  "terrassier",
  "macon",
  "couvreur",
  "etancheur",
  "facadier",
  "plombier",
  "climaticien",
  "electricien",
  "plaquiste",
  "menuisier",
  "carreleur",
  "peintre",
  "serrurier",
  "paysagiste",
] as const;

/** Éléments rangés dans l'ordre habituel des travaux ; métiers inconnus à la fin, ordre gardé. */
export function inWorkOrder<T>(items: readonly T[], tradeOf: (item: T) => string | null): T[] {
  const rank = (item: T) => {
    const i = (TRADE_ORDER as readonly string[]).indexOf(tradeOf(item) ?? "");
    return i === -1 ? TRADE_ORDER.length : i;
  };
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index)
    .map(({ item }) => item);
}

/** Lots proposés enregistrés (`projects.suggested_lots`) : métiers, lignes inattendues ignorées. */
export function storedLotTrades(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const trades: string[] = [];
  for (const item of value) {
    const code =
      item && typeof item === "object" ? (item as { trade_code?: unknown }).trade_code : null;
    if (typeof code === "string" && /^[a-z0-9-]{1,60}$/.test(code) && !trades.includes(code)) {
      trades.push(code);
    }
  }
  return trades.slice(0, MAX_PROJECT_LOTS);
}

/**
 * Date de début propre à un lot (ADR 0169), lue dans `projects.lot_dates` du chantier ; null quand
 * le lot reprend la date du chantier (ou valeur inattendue).
 */
export function lotStart(
  lotDates: unknown,
  tradeCode: string,
): { dateMode: DateSouhaitMode; dateSouhaitee: string | null } | null {
  if (!lotDates || typeof lotDates !== "object" || Array.isArray(lotDates)) return null;
  const entry = (lotDates as Record<string, unknown>)[tradeCode];
  if (!entry || typeof entry !== "object") return null;
  const { date_mode: mode, date_souhaitee: date } = entry as Record<string, unknown>;
  if (!(DATE_SOUHAIT_MODES as readonly unknown[]).includes(mode)) return null;
  const day = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  if (mode === "date" && !day) return null;
  return { dateMode: mode as DateSouhaitMode, dateSouhaitee: mode === "date" ? day : null };
}

export function analysisNeedsFallback(c: NeedCriteria): boolean {
  return c.tradeCode === null || c.confiance < AI_CONFIDENCE_THRESHOLD;
}

// ---------------------------------------------------------------------------
// Description modifiée à l'étape des critères (F-07)
// ---------------------------------------------------------------------------

/** Critères enregistrés d'un projet, que la nouvelle analyse peut compléter. */
export type ProjectCriteriaState = {
  tradeCode: string | null;
  lieuType: LieuType | null;
  roomCodes: string[];
  workTypeCodes: string[];
  surface: SurfaceTranche | null;
  villeCodeInsee: string | null;
  adresse: string | null;
  dateMode: DateSouhaitMode;
  dateSouhaitee: string | null;
};

/** Cartes de la vérification des critères (F-07) complétées par la nouvelle analyse. */
export type CompletedSection = "trade" | "site" | "address" | "date";

export type CriteriaCompletion = Omit<ProjectCriteriaState, "villeCodeInsee" | "adresse"> & {
  /** Reprendre la ville analysée : aucune ville n'était choisie. */
  takeVille: boolean;
  /** Reprendre l'adresse analysée : aucune adresse n'était choisie, et elle est dans la ville. */
  takeAdresse: boolean;
  completed: CompletedSection[];
};

/**
 * Le particulier modifie sa description à l'étape des critères (ADR 0044) : la nouvelle analyse
 * complète les critères encore vides et ne remplace jamais un choix déjà fait. Les travaux ne
 * sont repris que s'ils relèvent du métier retenu. `place` : ville analysée (code INSEE) et
 * adresse analysée, une fois géocodées dans cette ville ; null si introuvables.
 */
export function completeCriteria(
  current: ProjectCriteriaState,
  analysed: NeedCriteria,
  place: { villeCode: string | null; adresse: string | null },
): CriteriaCompletion {
  const tradeCode = current.tradeCode ?? analysed.tradeCode;
  const lieuType = current.lieuType ?? analysed.lieuType;
  const roomCodes = current.roomCodes.length ? current.roomCodes : analysed.roomCodes;
  const workTypeCodes = current.workTypeCodes.length
    ? current.workTypeCodes
    : analysed.tradeCode === tradeCode
      ? analysed.workTypeCodes
      : [];
  const surface = current.surface ?? analysed.surface;
  const takeVille = current.villeCodeInsee === null && place.villeCode !== null;
  const villeCode = takeVille ? place.villeCode : current.villeCodeInsee;
  const takeAdresse =
    current.adresse === null &&
    place.adresse !== null &&
    place.villeCode !== null &&
    place.villeCode === villeCode;
  const takeDate = current.dateMode === "inconnue" && analysed.dateMode !== "inconnue";

  const completed: CompletedSection[] = [];
  if (current.tradeCode === null && tradeCode !== null) completed.push("trade");
  if (
    (current.lieuType === null && lieuType !== null) ||
    (!current.roomCodes.length && roomCodes.length > 0) ||
    (!current.workTypeCodes.length && workTypeCodes.length > 0) ||
    (current.surface === null && surface !== null)
  ) {
    completed.push("site");
  }
  if (takeVille || takeAdresse) completed.push("address");
  if (takeDate) completed.push("date");

  return {
    tradeCode,
    lieuType,
    roomCodes,
    workTypeCodes,
    surface,
    dateMode: takeDate ? analysed.dateMode : current.dateMode,
    dateSouhaitee: takeDate ? analysed.dateSouhaitee : current.dateSouhaitee,
    takeVille,
    takeAdresse,
    completed,
  };
}
