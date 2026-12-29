/**
 * Devis, factures et avenants écrits par l'assistante (F-458, ADR 0620). Le modèle dit quelles
 * lignes ajouter, changer ou retirer ; tout le reste se passe ici : métrés calculés, prix posés
 * seulement s'ils ont été dits par l'artisan ou viennent d'un ouvrage de ses bibliothèques, TVA,
 * remise et totaux aux mêmes règles que l'éditeur. Une ligne sans prix reste « à chiffrer » et
 * retient l'envoi. Montants en centimes, quantités en millièmes.
 */
import {
  allowedVatRates,
  changeQuoteVat,
  DEFAULT_UNIT,
  formatQuantity,
  isQuantityFormula,
  lineTotalHtCents,
  parsePercentBp,
  parseQuantity,
  QUOTE_LIMITS,
  QUOTE_LINE_TYPES,
  QUOTE_OWN_NOTE_MAX_LENGTH,
  QUOTE_SECTION_MAX_LENGTH,
  QUOTE_UNITS,
  type QuoteLineType,
  type QuoteTotals,
  quoteTotals,
  type QuoteUnit,
  quoteVatBp,
  sameUnit,
  VAT_EXEMPT_BP,
} from "./quote";
import { isBlockingDraftLine, type LineOrigin, normalizeDesignation } from "./quote-draft";
import { type AgentHeard, wasHeard } from "./agent-heard";
import { refuse } from "./space-agent-values";

/** Au-delà, le devis se reprend dans son éditeur. */
export const AGENT_QUOTE_MAX_LINES = 200;
/** Lignes montrées sur la carte. */
const TABLE_MAX = 60;

const CENTS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
/** Montant en euros, sans centimes inutiles : « 1 200 € », « 1 234,50 € ». */
export const agentEuros = (cents: number) => CENTS.format(cents / 100).replace(/,00(?=\D*$)/, "");
/** « 20 % », « 5,5 % ». */
export const agentRate = (bp: number) => `${String(bp / 100).replace(".", ",")} %`;

export type AgentQuoteLine = {
  type: QuoteLineType;
  designation: string;
  description: string;
  quantityMilli: number;
  unit: QuoteUnit;
  unitLabel: string | null;
  unitPriceHtCents: number;
  vatRateBp: number;
  section: string | null;
  isOption: boolean;
  /** Coût privé et origine : jamais montrés au client. */
  unitCostCents: number | null;
  workId: string | null;
  origin: LineOrigin | null;
};

export type AgentQuoteDraft = {
  /** Brouillon enregistré ; `null` : aucun devis en cours. */
  id: string | null;
  updatedAt: string | null;
  lines: AgentQuoteLine[];
  discountPercentBp: number | null;
  discountAmountCents: number | null;
  note: string | null;
};
export const emptyAgentQuote = (): AgentQuoteDraft => ({
  id: null,
  updatedAt: null,
  lines: [],
  discountPercentBp: null,
  discountAmountCents: null,
  note: null,
});

/** Ouvrage cité par son code : son prix vient de la bibliothèque, jamais du modèle. */
export type AgentQuoteWork = {
  designation: string;
  description: string | null;
  unit: string | null;
  type: QuoteLineType | null;
  unitPriceCents: number | null;
  unitCostCents: number | null;
  workId: string | null;
  origin: "bibliotheque" | "devis" | "menao" | "reglages";
};
/** Code du prix de l'heure réglé par l'entreprise. */
export const HOUR_CODE = "heure";

export type AgentQuoteFacts = {
  /** Ouvrages cités dans l'appel, par code. */
  works: ReadonlyMap<string, AgentQuoteWork>;
  /** Assujetti à la TVA, et taux proposé par ses réglages. */
  vat: { liable: boolean; proposedBp: number | null };
  /** Ce que l'artisan a dit et ce que ses documents portent : rien d'autre ne devient un prix. */
  heard: AgentHeard;
  /** Ses tarifs : une estimation en heures et en fournitures devient un prix avec eux, jamais sans. */
  rates?: AgentRates;
};
export type AgentRates = {
  hourPriceCents: number | null;
  hourCostCents: number | null;
  /** Coefficient sur les fournitures, en points de base. */
  supplyCoefBp: number;
};

type Raw = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Lecture d'une ligne
// ---------------------------------------------------------------------------

/** Une mesure dite en centimètres ou en millimètres s'écrit en mètres. */
const wasMeasured = (value: number, said: ReadonlySet<number>) =>
  value === 1 ||
  [1, 10, 100, 1000].some((scale) =>
    [...said].some((known) => Math.abs(known / scale - value) < 0.0006),
  );

const list = (value: unknown): Raw[] =>
  Array.isArray(value)
    ? value.filter((v): v is Raw => Boolean(v) && typeof v === "object" && !Array.isArray(v))
    : [];
const clean = (value: unknown, max: number, key: string): string | null => {
  if (typeof value !== "string") return null;
  const text = value.replace(/[ \t]+/g, " ").trim();
  return text.length > max ? refuse(`${key} : ${max} caractères au plus`) : text || null;
};
const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) ? value : null;

function vatOf(value: unknown, liable: boolean): number | null {
  if (value === undefined || value === null) return null;
  const bp = typeof value === "number" ? Math.round(value * 100) : NaN;
  if (!liable) {
    return bp === VAT_EXEMPT_BP
      ? VAT_EXEMPT_BP
      : refuse("tva : l'entreprise est en franchise de TVA, ses devis sont sans TVA");
  }
  return allowedVatRates(true).includes(bp) ? bp : refuse("tva : 5,5, 10 ou 20");
}

/** Quantité écrite ou calculée (« 20 x 0,8 x 0,4 »), et si chaque mesure a bien été dite. */
function quantityOf(
  value: unknown,
  said: ReadonlySet<number>,
): { milli: number; estimated: boolean; formula: string | null } {
  const input = (typeof value === "number" ? String(value) : String(value ?? "")).trim();
  const milli = parseQuantity(input.replace(/[×*]/g, "x"));
  if (milli === null || milli > QUOTE_LIMITS.maxQuantityMilli) {
    return refuse(`quantite : « ${input} » illisible ; un nombre, ou un calcul « 4,2 x 2,5 »`);
  }
  const figures = (input.match(/\d+(?:[.,]\d+)?/g) ?? []).map((f) => Number(f.replace(",", ".")));
  return {
    milli,
    estimated: figures.some((f) => !wasMeasured(f, said)),
    formula: isQuantityFormula(input) ? input.replace(/\s*[x*×]\s*/gi, " × ") : null,
  };
}

const PRICED_AS = ["unitaire_ht", "unitaire_ttc", "total_ht", "total_ttc"] as const;

const UNPRICED: LineOrigin = {
  source: "a_chiffrer",
  group: null,
  estimated: false,
  extract: null,
  quantityNote: null,
  priceRef: null,
  verified: false,
};

/** Prix estimé, sans fausse précision : à 5 €, à 50 centimes ou à 10 centimes près. */
const roundEstimate = (cents: number) => {
  const step = cents >= 10_000 ? 500 : cents >= 1_000 ? 50 : 10;
  return Math.max(step, Math.round(cents / step) * step);
};
const COUNT = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

/** Temps et achats estimés pour toute une ligne : ce que le modèle sait dire, sans jamais de prix. */
type Estimate = { said: string; priceCents: number | null; costCents: number | null };
function estimateOf(value: unknown, milli: number, rates: AgentRates | undefined): Estimate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const read = (key: "heures" | "fournitures", max: number) => {
    const n = (value as Raw)[key];
    if (n === undefined || n === null) return 0;
    return typeof n === "number" && n >= 0 && n <= max
      ? n
      : refuse(`estime : ${key} de 0 à ${COUNT.format(max)}`);
  };
  const hours = read("heures", 5_000);
  const supplies = read("fournitures", 500_000);
  if (hours + supplies === 0) return null;
  const per = (cents: number) => Math.round((cents * 1000) / milli);
  const at = (hourCents: number | null | undefined, coefBp: number) =>
    hours > 0 && (hourCents === null || hourCents === undefined)
      ? null
      : hours * (hourCents ?? 0) + (supplies * 100 * coefBp) / 10_000;
  const sale = at(rates?.hourPriceCents, rates?.supplyCoefBp ?? 10_000);
  const cost = at(rates?.hourCostCents, 10_000);
  return {
    said: [
      hours > 0 ? `${COUNT.format(hours)} h` : null,
      supplies > 0 ? `${agentEuros(Math.round(supplies * 100))} de fournitures` : null,
    ]
      .filter(Boolean)
      .join(" et "),
    priceCents: sale === null ? null : roundEstimate(per(sale)),
    costCents: cost === null ? null : per(cost),
  };
}

type Read = { line: AgentQuoteLine; remark: string | null };

/** Ligne nouvelle (`before` absent) ou ligne du devis changée. */
function readLine(
  raw: Raw,
  facts: AgentQuoteFacts,
  vatRateBp: number,
  before: AgentQuoteLine | null,
): Read {
  const { heard, works, vat } = facts;
  const code = clean(raw.code, 60, "code")?.toLowerCase() ?? null;
  const work = code ? works.get(code) : undefined;
  if (code && !work) refuse(`code : « ${code} » inconnu, reprends celui de trouver_prix`);
  const designation =
    clean(raw.designation, QUOTE_LIMITS.designationMaxLength, "designation") ??
    before?.designation ??
    work?.designation.slice(0, QUOTE_LIMITS.designationMaxLength) ??
    refuse("designation : le nom de la ligne");
  const type =
    QUOTE_LINE_TYPES.find((t) => t === raw.type) ??
    before?.type ??
    work?.type ??
    (code === HOUR_CODE ? "main_oeuvre" : "autre");
  const askedUnit = QUOTE_UNITS.find((u) => u === raw.unite) ?? null;
  const workUnit = QUOTE_UNITS.find((u) => u === work?.unit) ?? null;
  let unit = askedUnit ?? workUnit ?? before?.unit ?? DEFAULT_UNIT[type];
  const counted = raw.quantite !== undefined && raw.quantite !== null && raw.quantite !== "";
  const quantity = counted
    ? quantityOf(raw.quantite, heard.measures)
    : before
      ? { milli: before.quantityMilli, estimated: null, formula: null }
      : { milli: 1000, estimated: unit !== "forfait" && unit !== "u", formula: null };
  let { milli } = quantity;
  const line: AgentQuoteLine = {
    type,
    designation,
    description:
      clean(raw.description, QUOTE_LIMITS.descriptionMaxLength, "description") ??
      before?.description ??
      work?.description?.slice(0, QUOTE_LIMITS.descriptionMaxLength) ??
      "",
    quantityMilli: milli,
    unit,
    unitLabel: askedUnit || workUnit ? null : (before?.unitLabel ?? null),
    unitPriceHtCents: before?.unitPriceHtCents ?? 0,
    vatRateBp: vatOf(raw.tva, vat.liable) ?? before?.vatRateBp ?? vatRateBp,
    section:
      clean(raw.partie, QUOTE_SECTION_MAX_LENGTH, "partie") ??
      (raw.partie === "" ? null : (before?.section ?? null)),
    isOption: typeof raw.option === "boolean" ? raw.option : (before?.isOption ?? false),
    unitCostCents: before?.unitCostCents ?? null,
    workId: before?.workId ?? null,
    origin: before?.origin ?? null,
  };
  let remark: string | null = null;
  // Quantité supposée, et pas encore confirmée par l'artisan.
  const doubtful =
    quantity.estimated ?? Boolean(before?.origin?.estimated && !before.origin.verified);
  const given = typeof raw.prix === "number" && raw.prix > 0 ? raw.prix : null;
  const dictated = given !== null && wasHeard(given, heard.prices);
  // Prix d'un de ses devis ou d'une de ses factures : repris, et montré comme à vérifier.
  const owned =
    given !== null &&
    !dictated &&
    (wasHeard(given, heard.owned) || (heard.files === true && raw.prix_lu === true));
  const price = dictated || owned ? given : null;
  // Ni prix dit, ni ouvrage trouvé : le temps et les achats que l'assistante estime.
  const guess =
    price === null && raw.offert !== true && !work?.unitPriceCents
      ? estimateOf(raw.estime, milli, facts.rates)
      : null;
  const settledPrice =
    !!before && before.unitPriceHtCents > 0 && (!before.origin || before.origin.verified);
  const refused = given !== null && price === null && raw.offert !== true && !guess;
  if (refused) {
    const said = `le prix ${agentEuros(Math.round(given * 100))} n'a pas été dit par l'artisan`;
    const kept =
      before && before.unitPriceHtCents > 0
        ? `la ligne garde son prix de ${agentEuros(before.unitPriceHtCents)}`
        : "la ligne reste à chiffrer (un prix de trouver_prix se cite par son code)";
    // Un ouvrage cité garde son propre prix.
    if (!work?.unitPriceCents) remark = `${said} : ${kept}`;
    else if (Math.abs(work.unitPriceCents - given * 100) > 1) {
      remark = `${said} : le prix de l'ouvrage est repris, ${agentEuros(work.unitPriceCents)}`;
    }
  }

  if (raw.offert === true) {
    line.unitPriceHtCents = 0;
    line.origin = null;
  } else if (price !== null) {
    const as = PRICED_AS.find((p) => p === raw.prix_est) ?? "unitaire_ht";
    const cents = Math.round(price * 100);
    const net = as.endsWith("_ttc")
      ? Math.round((cents * 10_000) / (10_000 + line.vatRateBp))
      : cents;
    if (as.startsWith("total_")) {
      const each = Math.round((net * 1000) / milli);
      if (lineTotalHtCents(milli, each) === net) line.unitPriceHtCents = each;
      else {
        // 1 000 € pour 3 pièces : le montant dit reste exact, la quantité passe dans le détail.
        const count = `Quantité : ${agentQuantity(line)}`;
        line.description = [count, line.description].filter(Boolean).join(". ");
        line.unitPriceHtCents = net;
        line.unit = unit = "forfait";
        line.unitLabel = null;
        line.quantityMilli = milli = 1000;
      }
    } else line.unitPriceHtCents = net;
    if (owned) line.origin = { ...UNPRICED, source: "devis" };
    else if (doubtful) {
      // Le prix est le sien ; la quantité, elle, reste à vérifier.
      const { group = null, extract = null, quantityNote = null } = before?.origin ?? {};
      line.origin = { ...UNPRICED, group, extract, quantityNote };
    } else line.origin = before?.origin ? { ...before.origin, verified: true } : null;
    if (work) Object.assign(line, { unitCostCents: work.unitCostCents, workId: work.workId });
  } else if (guess) {
    if (settledPrice) {
      remark = `prix déjà donné par l'artisan, ${agentEuros(line.unitPriceHtCents)} : gardé`;
    } else {
      line.unitPriceHtCents = guess.priceCents ?? 0;
      line.unitCostCents = guess.costCents;
      line.workId = null;
      line.origin = {
        ...UNPRICED,
        source: guess.priceCents === null ? "a_chiffrer" : "estime",
        priceRef: guess.said,
      };
      if (guess.priceCents === null) {
        remark = `estimé à ${guess.said}, sans prix : il manque son prix de l'heure`;
      }
    }
  } else if (work && !(refused && !work.unitPriceCents)) {
    if (askedUnit && !sameUnit(work.unit ?? undefined, askedUnit)) {
      refuse(
        `code : « ${work.designation} » se compte en ${unitName(work.unit)}, pas en ${unitName(askedUnit)}`,
      );
    }
    line.unitCostCents = work.unitCostCents;
    line.workId = work.workId;
    if (work.unitPriceCents) {
      line.unitPriceHtCents = work.unitPriceCents;
      line.origin = {
        ...UNPRICED,
        source: work.origin,
        priceRef: work.designation.slice(0, 200),
      };
    } else {
      if (line.unitPriceHtCents === 0) line.origin = UNPRICED;
      remark ??= `« ${work.designation} » n'a pas de prix de vente`;
    }
  } else if (!before) line.origin = UNPRICED;
  // Une quantité supposée se voit toujours, même sur une ligne dont le prix était bon.
  if (quantity.estimated && !line.origin && line.unitPriceHtCents > 0) line.origin = UNPRICED;
  // Le calcul d'un métré se garde, même quand tout a été dit : la note technique le montre (F-470).
  if (quantity.formula && !line.origin && line.unitPriceHtCents > 0) line.origin = UNPRICED;
  // Ligne qu'il n'a pas dite : elle le reste, jusqu'à ce qu'il la relise.
  const added = raw.deduite === true ? !before && !dictated : before?.origin?.added === true;
  if (added && raw.offert !== true) line.origin ??= UNPRICED;
  const supposed = clean(raw.hypothese, 200, "hypothese");
  if (line.origin) {
    const settled = line.origin.source === "a_chiffrer" && line.unitPriceHtCents > 0 && !doubtful;
    line.origin = {
      ...line.origin,
      estimated: doubtful || (quantity.estimated ?? line.origin.estimated),
      quantityNote:
        [quantity.formula, supposed].filter(Boolean).join(", ").slice(0, 300) ||
        line.origin.quantityNote,
      verified: (settled && !added) || (line.origin.verified === true && !quantity.estimated),
      ...(added ? { added: true } : {}),
    };
  }
  if (line.unitPriceHtCents > QUOTE_LIMITS.maxUnitPriceCents) refuse("prix : trop élevé");
  if (lineTotalHtCents(milli, line.unitPriceHtCents) > QUOTE_LIMITS.maxLineTotalCents) {
    refuse(`« ${designation} » : montant trop élevé`);
  }
  if (quantity.estimated) {
    const doubt = `quantité ${agentQuantity(line)} pas dite par l'artisan : à lui faire vérifier`;
    remark = remark ? `${remark} ; ${doubt}` : doubt;
  }
  return { line, remark: remark ? `« ${designation} » : ${remark}` : null };
}

// ---------------------------------------------------------------------------
// Devis
// ---------------------------------------------------------------------------

export type AgentQuoteWritten = {
  draft: AgentQuoteDraft;
  /** « 3 lignes ajoutées », « remise de 5 % ». */
  changes: string[];
  /** À dire à l'artisan : prix refusé, quantité supposée. */
  remarks: string[];
};

const plural = (n: number, word: string) =>
  `${n} ${word
    .split(" ")
    .map((w) => (n > 1 ? `${w}s` : w))
    .join(" ")}`;

/** Remise qui amène le total à la somme voulue (« fais-lui à 5 000 tout rond »). */
function discountTo(
  lines: readonly AgentQuoteLine[],
  target: number,
  read: (totals: QuoteTotals) => number,
): number {
  const total = (amountCents: number) => read(quoteTotals(lines, { amountCents }));
  const plain = quoteTotals(lines);
  if (target >= read(plain)) {
    refuse(
      `remise : le total est déjà à ${agentEuros(read(plain))}, une remise ne peut que le baisser ; pour monter, change un prix`,
    );
  }
  let low = 0;
  let high = plain.grossHtCents;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (total(middle) <= target) high = middle;
    else low = middle + 1;
  }
  const before = low > 0 ? Math.abs(total(low - 1) - target) : Infinity;
  return before < Math.abs(total(low) - target) ? low - 1 : low;
}

/** Écrit dans le devis ce que l'artisan demande ; `AgentRefusal` quand une valeur ne va pas. */
export function writeAgentQuote(
  input: Raw,
  start: AgentQuoteDraft,
  facts: AgentQuoteFacts,
): AgentQuoteWritten {
  const { vat, heard } = facts;
  const rates = allowedVatRates(vat.liable);
  const changes: string[] = [];
  const remarks: string[] = [];
  const keep = (read: Read) => {
    if (read.remark) remarks.push(read.remark);
    return read.line;
  };

  type Item = { from: number | null; after: number | null; line: AgentQuoteLine };
  let items: Item[] =
    input.recommencer === true
      ? []
      : start.lines.map((line, at) => ({ from: at + 1, after: null, line }));
  if (input.recommencer === true && start.lines.length > 0) changes.push("lignes d'avant retirées");
  const itemOf = (value: unknown, key: string): Item =>
    items.find((i) => i.from !== null && i.from === whole(value)) ??
    refuse(
      `${key} : pas de ligne ${String(value)} ; le devis en compte ${input.recommencer === true ? 0 : start.lines.length}`,
    );

  // TVA de tout le devis : les lignes à un autre taux choisi exprès gardent le leur.
  let vatRateBp = quoteVatBp(
    items.map((i) => i.line),
    rates,
    vat.proposedBp,
  );
  const wanted = vatOf(input.tva, vat.liable);
  if (wanted !== null) {
    const { lines } = changeQuoteVat(
      items.map((i) => i.line),
      vatRateBp,
      wanted,
    );
    items = items.map((item, at) => ({ ...item, line: lines[at] ?? item.line }));
    if (wanted !== vatRateBp || items.length === 0) changes.push(`TVA à ${agentRate(wanted)}`);
    vatRateBp = wanted;
  }

  /** Une ligne rangée dans une partie va à la fin de celle-ci, sous le nom déjà écrit. */
  function place(item: Item): void {
    const name = item.line.section && normalizeDesignation(item.line.section);
    const beside = (other: Item) =>
      item.after
        ? other.from === item.after || other.after === item.after
        : !!name && !!other.line.section && normalizeDesignation(other.line.section) === name;
    const at = items.reduce((last, other, index) => (beside(other) ? index : last), -1);
    const near = items[at];
    if (near && item.after && !item.line.section) item.line.section = near.line.section;
    if (near && !item.after) item.line.section = near.line.section;
    items.splice(at < 0 ? items.length : at + 1, 0, item);
  }

  /** Lignes neuves ou chiffrées dans cet appel : une hausse générale vise les autres. */
  const fresh = new Set<Item>();
  const edits = list(input.modifier);
  let changed = 0;
  for (const raw of edits) {
    const item = itemOf(raw.ligne, "modifier");
    const { section } = item.line;
    const before = JSON.stringify(item.line);
    item.line = keep(readLine(raw, facts, vatRateBp, item.line));
    if (item.line.section && item.line.section !== section) {
      items = items.filter((i) => i !== item);
      place(item);
    }
    if (typeof raw.prix === "number" || raw.code) fresh.add(item);
    if (JSON.stringify(item.line) !== before) changed++;
  }
  if (changed) changes.push(plural(changed, "ligne changée"));

  const gone = new Set(
    (Array.isArray(input.retirer) ? input.retirer : []).map((n) => itemOf(n, "retirer")),
  );
  items = items.filter((i) => !gone.has(i));
  if (gone.size) changes.push(plural(gone.size, "ligne retirée"));

  const added = list(input.ajouter);
  for (const raw of added) {
    const after =
      raw.apres_ligne === undefined ? null : itemOf(raw.apres_ligne, "apres_ligne").from;
    const item: Item = { from: null, after, line: keep(readLine(raw, facts, vatRateBp, null)) };
    fresh.add(item);
    place(item);
  }
  if (added.length) changes.push(plural(added.length, "ligne ajoutée"));

  const raise = (input.ajuster_prix ?? null) as Raw | null;
  if (raise) {
    const read = (key: "pourcent" | "euros", low: number, high: number): number | null => {
      const value = raise[key];
      if (value === undefined || value === null || value === 0) return null;
      if (typeof value !== "number" || value < low || value > high) {
        return refuse(`ajuster_prix : ${key} entre ${low} et ${high}`);
      }
      return wasHeard(Math.abs(value), heard.numbers)
        ? value
        : refuse(`ajuster_prix : ${Math.abs(value)} n'a pas été dit`);
    };
    const percent = read("pourcent", -90, 300);
    const amount = percent === null ? read("euros", -100_000, 100_000) : null;
    const by = percent ?? amount ?? refuse("ajuster_prix : pourcent ou euros");
    const only = Array.isArray(raise.lignes) ? new Set(raise.lignes) : null;
    const rest = start.lines.length > 0 && input.recommencer !== true;
    let count = 0;
    for (const item of items) {
      const { unitPriceHtCents } = item.line;
      if (unitPriceHtCents === 0 || (only ? !only.has(item.from) : rest && fresh.has(item))) {
        continue;
      }
      const cents = Math.round(
        percent === null ? unitPriceHtCents + by * 100 : unitPriceHtCents * (1 + by / 100),
      );
      if (cents < 1) refuse(`ajuster_prix : « ${item.line.designation} » passerait sous zéro`);
      item.line = {
        ...item.line,
        unitPriceHtCents: Math.min(cents, QUOTE_LIMITS.maxUnitPriceCents),
      };
      count++;
    }
    if (count === 0) refuse("ajuster_prix : aucune ligne chiffrée à changer");
    const size =
      percent === null ? `${agentEuros(Math.abs(by) * 100)} HT` : agentRate(Math.abs(by) * 100);
    changes.push(`prix ${by > 0 ? "augmentés" : "baissés"} de ${size}`);
  }

  const lines = items.map((i) => i.line);
  if (lines.length === 0 && start.lines.length > 0 && !added.length) {
    refuse(
      "le devis n'aurait plus aucune ligne : garde-en une, ou mets les nouvelles dans ajouter",
    );
  }
  if (lines.length > AGENT_QUOTE_MAX_LINES) {
    refuse(`${AGENT_QUOTE_MAX_LINES} lignes au plus : la suite se fait dans l'éditeur du devis`);
  }
  if (lines.length > 0 && lines.every((l) => l.isOption)) {
    refuse("option : il faut au moins une ligne qui ne soit pas en option");
  }

  const draft: AgentQuoteDraft = { ...start, lines };
  const cut = (input.remise ?? null) as Raw | null;
  if (cut) {
    const given = (key: string) => {
      const value = cut[key];
      if (value === undefined || value === null) return null;
      const n =
        typeof value === "number" && value >= 0 ? value : refuse(`remise : ${key} invalide`);
      return n === 0 || wasHeard(n, heard.numbers)
        ? n
        : refuse(`remise : ${String(n)} n'a pas été dit`);
    };
    const percent = given("pourcent");
    const amount = given("euros_ht");
    const off = given("euros_ttc");
    const gross = given("total_ttc");
    const net = given("total_ht");
    draft.discountPercentBp = null;
    draft.discountAmountCents = null;
    if (percent) {
      draft.discountPercentBp =
        parsePercentBp(String(percent)) ?? refuse("remise : pourcent de 0 à 100");
    } else if (amount) draft.discountAmountCents = Math.round(amount * 100);
    else if (off) {
      const total = quoteTotals(lines).totalTtcCents - Math.round(off * 100);
      if (total < 0) refuse(`remise : ${agentEuros(off * 100)} dépasse le total du devis`);
      draft.discountAmountCents = discountTo(lines, total, (t) => t.totalTtcCents);
    } else if (gross) {
      draft.discountAmountCents = discountTo(
        lines,
        Math.round(gross * 100),
        (t) => t.totalTtcCents,
      );
    } else if (net) {
      draft.discountAmountCents = discountTo(lines, Math.round(net * 100), (t) => t.totalHtCents);
    } else if (percent === null && amount === null && off === null) {
      refuse("remise : pourcent, euros_ht, euros_ttc ou total_ttc");
    }
    const { discountHtCents } = quoteTotals(lines, agentDiscount(draft));
    changes.push(
      discountHtCents === 0
        ? "remise retirée"
        : `remise de ${draft.discountPercentBp ? agentRate(draft.discountPercentBp) : `${agentEuros(discountHtCents)} HT`}`,
    );
  }
  if (typeof input.note === "string") {
    draft.note = clean(input.note, QUOTE_OWN_NOTE_MAX_LENGTH, "note");
    changes.push(draft.note ? "note ajoutée" : "note retirée");
  }
  if (changes.length === 0) {
    refuse(
      remarks.length
        ? `rien n'a changé. ${remarks.join(" ; ")}`
        : edits.length
          ? "rien n'a changé : ces lignes sont déjà ainsi"
          : "rien à écrire : donne des lignes à ajouter, modifier ou retirer",
    );
  }
  return { draft, changes, remarks };
}

export const agentDiscount = (draft: AgentQuoteDraft) => ({
  percentBp: draft.discountPercentBp,
  amountCents: draft.discountAmountCents,
});
export const agentQuoteTotals = (draft: AgentQuoteDraft): QuoteTotals =>
  quoteTotals(draft.lines, agentDiscount(draft));

/** Numéros des lignes sans prix, qui retiennent l'envoi. */
export const agentUnpriced = (lines: readonly AgentQuoteLine[]): number[] =>
  lines.flatMap((l, at) => (isBlockingDraftLine(l) ? [at + 1] : []));

// ---------------------------------------------------------------------------
// Facture et avenant : mêmes lignes
// ---------------------------------------------------------------------------

/** Lignes d'une facture : toutes chiffrées, le document est définitif. */
export function agentInvoiceLines(
  value: unknown,
  facts: AgentQuoteFacts,
): { lines: AgentQuoteLine[]; remarks: string[] } {
  const raw = list(value);
  if (raw.length === 0 || raw.length > 100) refuse("lignes : de 1 à 100");
  const vatRateBp = quoteVatBp([], allowedVatRates(facts.vat.liable), facts.vat.proposedBp);
  const read = raw.map((r) => readLine(r, facts, vatRateBp, null));
  const missing = read.filter((r) => isBlockingDraftLine(r.line));
  if (missing.length) {
    refuse(
      `il manque un prix pour : ${missing.map((r) => r.line.designation).join(", ")}. Une facture ne part pas sans prix : demande-le.`,
    );
  }
  if (quoteTotals(read.map((r) => r.line)).totalTtcCents <= 0) refuse("lignes : total à zéro");
  return {
    lines: read.map((r) => ({ ...r.line, isOption: false })),
    remarks: read.flatMap((r) => r.remark ?? []),
  };
}

export type AgentAmendmentLine = AgentQuoteLine & {
  direction: "plus" | "moins";
  quoteLineId: string | null;
};
/**
 * Avenant en préparation (`start`, vide la première fois), complété : travaux en plus dictés, lignes
 * du devis signé retirées ou réduites. Rien de ce qui y était déjà ne disparaît sans être demandé.
 */
export function agentAmendmentLines(
  input: Raw,
  signed: readonly (AgentQuoteLine & { id: string })[],
  facts: AgentQuoteFacts,
  start: readonly AgentAmendmentLine[] = [],
): { lines: AgentAmendmentLine[]; changes: string[]; remarks: string[] } {
  const vatRateBp = quoteVatBp(signed, allowedVatRates(facts.vat.liable), facts.vat.proposedBp);
  const changes: string[] = [];
  const remarks: string[] = [];
  const again = input.recommencer === true;
  let lines = again ? [] : [...start];
  if (again && start.length) changes.push("lignes d'avant retirées");
  const numbered = [...lines];
  const lineAt = (value: unknown, key: string): AgentAmendmentLine =>
    numbered[(whole(value) ?? 0) - 1] ??
    refuse(
      `${key} : pas de ligne ${String(value)} dans l'avenant, qui en compte ${numbered.length}`,
    );
  const swap = (line: AgentAmendmentLine, next: AgentAmendmentLine) => {
    lines = lines.map((l) => (l === line ? next : l));
    const at = numbered.indexOf(line);
    if (at >= 0) numbered[at] = next;
    return JSON.stringify(next) !== JSON.stringify(line);
  };
  const lessOf = (raw: Raw, line: AgentQuoteLine): number => {
    const quantity =
      raw.quantite === undefined || raw.quantite === null || raw.quantite === ""
        ? line.quantityMilli
        : quantityOf(raw.quantite, facts.heard.measures).milli;
    return quantity > line.quantityMilli
      ? refuse(`en_moins : « ${line.designation} » compte ${agentQuantity(line)} au plus`)
      : quantity;
  };

  let changed = 0;
  for (const raw of list(input.modifier)) {
    const line = lineAt(raw.ligne, "modifier");
    if (line.direction === "moins") {
      const whence = signed.find((l) => l.id === line.quoteLineId) ?? line;
      if (swap(line, { ...line, quantityMilli: lessOf(raw, whence) })) changed++;
      continue;
    }
    const read = readLine(raw, facts, vatRateBp, line);
    if (read.remark) remarks.push(read.remark);
    if (swap(line, { ...line, ...read.line, isOption: false, section: null })) changed++;
  }

  const gone = new Set(
    (Array.isArray(input.retirer) ? input.retirer : []).map((n) => lineAt(n, "retirer")),
  );
  lines = lines.filter((l) => !gone.has(l));

  const more = list(input.en_plus).map((raw): AgentAmendmentLine => {
    const read = readLine(raw, facts, vatRateBp, null);
    if (read.remark) remarks.push(read.remark);
    return { ...read.line, isOption: false, section: null, direction: "plus", quoteLineId: null };
  });
  let less = 0;
  for (const raw of list(input.en_moins)) {
    const line = signed[(whole(raw.ligne) ?? 0) - 1];
    if (!line) return refuse(`en_moins : pas de ligne ${String(raw.ligne)} au devis signé`);
    const { id, ...rest } = line;
    const next: AgentAmendmentLine = {
      ...rest,
      quantityMilli: lessOf(raw, line),
      isOption: false,
      section: null,
      direction: "moins",
      quoteLineId: id,
    };
    // Déjà réduite par cet avenant : la nouvelle quantité remplace l'ancienne.
    const already = lines.find((l) => l.direction === "moins" && l.quoteLineId === id);
    if (already) {
      if (swap(already, next)) changed++;
    } else {
      lines.push(next);
      less++;
    }
  }
  if (changed) changes.push(plural(changed, "ligne changée"));
  if (gone.size) changes.push(plural(gone.size, "ligne retirée"));
  if (more.length) changes.push(`${plural(more.length, "ligne")} en plus`);
  if (less) changes.push(`${plural(less, "ligne")} en moins`);
  lines = [
    ...lines.filter((l) => l.direction === "plus"),
    ...more,
    ...lines.filter((l) => l.direction === "moins"),
  ];
  if (lines.length > 50) refuse("50 lignes au plus");
  return { lines, changes, remarks };
}

// ---------------------------------------------------------------------------
// Ce que l'artisan et le modèle lisent
// ---------------------------------------------------------------------------

const UNIT_NAMES: Record<string, string> = {
  u: "",
  h: "h",
  jour: "jour",
  m: "m",
  ml: "ml",
  m2: "m²",
  m3: "m³",
  kg: "kg",
  l: "L",
  forfait: "forfait",
};
const unitName = (unit: string | null | undefined) =>
  unit ? (UNIT_NAMES[unit] ?? unit) || "unité" : "unité";

/** « 6,4 m³ », « 3 jours », « 2 ». */
export function agentQuantity(
  line: Pick<AgentQuoteLine, "quantityMilli" | "unit" | "unitLabel">,
): string {
  const label = line.unitLabel ?? UNIT_NAMES[line.unit] ?? "";
  const many = line.unit === "jour" && !line.unitLabel && line.quantityMilli >= 2000 ? "s" : "";
  return `${formatQuantity(line.quantityMilli)}${label ? ` ${label}${many}` : ""}`;
}

const ORIGIN_SAID: Partial<Record<LineOrigin["source"], string>> = {
  bibliotheque: "votre bibliothèque",
  devis: "votre dernier devis",
  menao: "bibliothèque MENAO",
  reglages: "votre prix de l'heure",
  estime: "prix estimé",
};

/** Tableau montré sur la carte, prêt à afficher. */
export type AgentTable = {
  lignes: {
    nom: string;
    quantite: string;
    /** Prix unitaire et total HT ; absents : à chiffrer. */
    prix?: string;
    total?: string;
    partie?: string;
    option?: true;
    /** Quantité supposée : à vérifier par l'artisan. */
    a_verifier?: true;
    /** D'où vient un prix qu'il n'a pas dit. */
    source?: string;
    moins?: true;
  }[];
  /** Lignes qui ne tiennent pas sur la carte. */
  reste: number;
  totaux: { nom: string; valeur: string; fort?: true }[];
  /** Lignes sans prix : l'envoi attend. */
  a_chiffrer: number;
};

const rowOf = (l: AgentQuoteLine): AgentTable["lignes"][number] => {
  const missing = isBlockingDraftLine(l);
  const open = l.origin && !l.origin.verified ? l.origin : null;
  const source = [open?.added ? "ligne proposée" : null, open && ORIGIN_SAID[open.source]]
    .filter(Boolean)
    .join(", ");
  return {
    nom: l.designation,
    quantite: agentQuantity(l),
    ...(missing
      ? {}
      : {
          prix: agentEuros(l.unitPriceHtCents),
          total:
            l.unitPriceHtCents === 0
              ? "offert"
              : agentEuros(lineTotalHtCents(l.quantityMilli, l.unitPriceHtCents)),
        }),
    ...(l.section ? { partie: l.section } : {}),
    ...(l.isOption ? { option: true } : {}),
    ...(l.origin?.estimated && !l.origin.verified ? { a_verifier: true } : {}),
    ...(source ? { source } : {}),
  };
};

const totalRows = (t: QuoteTotals): AgentTable["totaux"] => [
  ...(t.discountHtCents
    ? [{ nom: "Remise HT", valeur: `- ${agentEuros(t.discountHtCents)}` }]
    : []),
  { nom: "Total HT", valeur: agentEuros(t.totalHtCents) },
  ...t.vat
    .filter((v) => v.rateBp > 0)
    .map((v) => ({ nom: `TVA ${agentRate(v.rateBp)}`, valeur: agentEuros(v.tvaCents) })),
  {
    nom: t.vat.some((v) => v.rateBp > 0) ? "Total TTC" : "Total net (TVA non applicable)",
    valeur: agentEuros(t.totalTtcCents),
    fort: true,
  },
];

export function agentTable(
  lines: readonly AgentQuoteLine[],
  discount?: { percentBp: number | null; amountCents: number | null },
): AgentTable {
  const missing = agentUnpriced(lines).length;
  return {
    lignes: lines.slice(0, TABLE_MAX).map(rowOf),
    reste: Math.max(0, lines.length - TABLE_MAX),
    // Rien de chiffré encore : un total à zéro n'apprendrait rien.
    totaux: missing > 0 && missing === lines.length ? [] : totalRows(quoteTotals(lines, discount)),
    a_chiffrer: missing,
  };
}

/** Avenant : ce qui s'ajoute, ce qui se retire, et ce que cela change au total. */
export function agentAmendmentTable(lines: readonly AgentAmendmentLine[]): AgentTable {
  const more = quoteTotals(lines.filter((l) => l.direction === "plus"));
  const less = quoteTotals(lines.filter((l) => l.direction === "moins"));
  const net = more.totalTtcCents - less.totalTtcCents;
  const ht = more.totalHtCents - less.totalHtCents;
  const signed = (cents: number) => `${cents < 0 ? "- " : "+ "}${agentEuros(Math.abs(cents))}`;
  return {
    lignes: lines
      .slice(0, TABLE_MAX)
      .map((l) => ({ ...rowOf(l), ...(l.direction === "moins" ? { moins: true as const } : {}) })),
    reste: 0,
    totaux: [
      { nom: "Avenant HT", valeur: signed(ht) },
      { nom: "Avenant TTC", valeur: signed(net), fort: true },
    ],
    a_chiffrer: agentUnpriced(lines).length,
  };
}

/** Avenant entier, tel que le modèle le relit : numéros, prix, total. */
export function agentAmendmentText(lines: readonly AgentAmendmentLine[]): string {
  const missing = agentUnpriced(lines);
  return [
    ...lines.map((l, at) => {
      const row = rowOf(l);
      return `${at + 1}. ${l.direction === "moins" ? "EN MOINS " : ""}${l.designation} | ${row.quantite || "1"} | ${row.prix ? `${row.prix} HT, total ${row.total}` : "À CHIFFRER"} | TVA ${agentRate(l.vatRateBp)}${row.a_verifier ? " | quantité supposée" : ""}`;
    }),
    agentAmendmentTable(lines)
      .totaux.map((t) => `${t.nom} : ${t.valeur}`)
      .join(" ; "),
    ...(missing.length ? [`Sans prix, l'envoi attend : lignes ${missing.join(", ")}.`] : []),
  ].join("\n");
}

/** Résumé d'une ligne ou deux, lisible aussi par une application pas encore à jour. */
export function agentTableDetails(table: AgentTable, count: number): string[] {
  const total = table.totaux.at(-1);
  return [
    `${plural(count, "ligne")}${total ? `, ${total.valeur}${total.nom.startsWith("Total net") ? "" : " TTC"}` : ""}`,
    ...(table.a_chiffrer ? [`${plural(table.a_chiffrer, "ligne")} à chiffrer`] : []),
  ];
}

const DETAIL_MAX = 160;
/** Devis entier, ligne par ligne, tel que le modèle le relit : numéros, prix, totaux. */
export function agentQuoteText(draft: AgentQuoteDraft): string {
  const table = agentTable(draft.lines, agentDiscount(draft));
  const missing = agentUnpriced(draft.lines);
  let section: string | null = null;
  const rows = draft.lines.flatMap((l, at) => {
    const row = rowOf(l);
    const title = l.section !== section && l.section ? [`${l.section} :`] : [];
    section = l.section;
    return [
      ...title,
      `${at + 1}. ${l.designation} | ${row.quantite || "1"} | ${
        row.prix
          ? `${row.prix} HT, total ${row.total}${l.unitPriceHtCents ? " HT" : ""}`
          : "À CHIFFRER"
      } | TVA ${agentRate(l.vatRateBp)}${row.option ? " | option" : ""}${row.source ? ` | ${row.source}${l.origin?.priceRef && (l.origin.source === "estime" || !row.prix) ? ` (${l.origin.priceRef})` : ""}` : ""}${row.a_verifier ? " | quantité supposée" : ""}${l.description ? ` | détail : ${l.description.replace(/\s+/g, " ").slice(0, DETAIL_MAX)}${l.description.length > DETAIL_MAX ? "…" : ""}` : ""}`,
    ];
  });
  return [
    ...rows,
    ...(table.totaux.length ? [table.totaux.map((t) => `${t.nom} : ${t.valeur}`).join(" ; ")] : []),
    ...(draft.note ? [`Note : ${draft.note}`] : []),
    ...(missing.length ? [`Sans prix, l'envoi attend : lignes ${missing.join(", ")}.`] : []),
  ].join("\n");
}

/** Lignes attendues par `artisan_save_quote_draft`, et leurs coûts par `artisan_save_quote_costs`. */
export function agentQuoteRows(lines: readonly AgentQuoteLine[]) {
  return {
    lignes: lines.map((l) => ({
      type: l.type,
      designation: l.designation,
      description: l.description,
      quantityMilli: l.quantityMilli,
      unit: l.unit,
      unitPriceHtCents: l.unitPriceHtCents,
      vatRateBp: l.vatRateBp,
      ...(l.section ? { section: l.section } : {}),
      ...(l.isOption ? { isOption: true } : {}),
      ...(l.unitLabel ? { unitLabel: l.unitLabel } : {}),
    })),
    couts: lines.flatMap((l, at) =>
      l.unitCostCents !== null || l.workId || l.origin
        ? [
            {
              position: at + 1,
              unitCostCents: l.unitCostCents,
              workId: l.workId,
              origin: l.origin,
            },
          ]
        : [],
    ),
  };
}
