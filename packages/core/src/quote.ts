/**
 * Devis (F-19) : lignes et totaux en centimes entiers (CLAUDE.md règle 5), quantités en
 * millièmes (2,5 h = 2500) pour ne jamais calculer avec des nombres à virgule. La base applique
 * les mêmes règles (artisan_save_quote_draft).
 *
 * Arrondi : total HT de chaque ligne au centime le plus proche (moitié vers le haut), puis TVA
 * calculée par taux sur la somme hors taxe des lignes de ce taux.
 * TODO(legal) : règle d'arrondi et ventilation de la TVA à faire valider par l'expert-comptable.
 */

export const QUOTE_LINE_TYPES = ["materiel", "main_oeuvre", "autre"] as const;
export type QuoteLineType = (typeof QUOTE_LINE_TYPES)[number];

export const QUOTE_UNITS = ["u", "h", "jour", "m", "ml", "m2", "m3", "kg", "l", "forfait"] as const;
export type QuoteUnit = (typeof QUOTE_UNITS)[number];

/** Unité proposée selon le type de ligne (maquettes). */
export const DEFAULT_UNIT: Record<QuoteLineType, QuoteUnit> = {
  materiel: "u",
  main_oeuvre: "h",
  autre: "forfait",
};

/** Taux de TVA en points de base : 5,5 %, 10 %, 20 % ; 0 % pour la franchise en base. */
export const VAT_RATES_BP = [550, 1000, 2000] as const;
export const VAT_EXEMPT_BP = 0;

/** Taux possibles : franchise en base (art. 293 B du CGI) pour un artisan non assujetti. */
export function allowedVatRates(assujettiTva: boolean): readonly number[] {
  return assujettiTva ? VAT_RATES_BP : [VAT_EXEMPT_BP];
}

/** Bornes (mêmes contrôles en base). */
export const QUOTE_LIMITS = {
  maxLines: 500,
  maxQuantityMilli: 100_000_000, // 100 000 unités
  maxUnitPriceCents: 100_000_000, // 1 000 000 €
  maxLineTotalCents: 1_000_000_000, // 10 000 000 € par ligne
  designationMaxLength: 200,
  descriptionMaxLength: 1000,
} as const;

/** Durée de validité proposée pour un devis, en jours (maquette : « Devis valable 1 mois »). */
export const QUOTE_VALIDITY_DAYS = 30;

/**
 * Présentation du devis (F-236, ADR 0434) : validités proposées dans « Mes réglages de devis »
 * (mêmes valeurs en base) ; à l'envoi, une autre date reste possible, dans les 6 mois.
 */
export const QUOTE_VALIDITY_CHOICES = [15, 30, 60, 90] as const;
export const QUOTE_VALIDITY_MAX_DAYS = 180;
/** Note en bas des devis (réglage de l'entreprise). */
export const QUOTE_NOTE_MAX_LENGTH = 500;
/** Taux proposés pour un devis, dans l'ordre des réglages : rénovation, énergie, taux normal. */
export const QUOTE_PRESENTATION_VAT_BP = [1000, 550, 2000] as const;

// ---------------------------------------------------------------------------
// Envoi du devis (F-20, F-21) : échéancier, date de début et durée estimée. Mêmes règles en base
// (artisan_send_quote).
// ---------------------------------------------------------------------------

/** Moments de paiement : signature (acompte), démarrage des travaux (facultatif), réception (solde). */
export const PAYMENT_TRIGGERS = ["signature", "demarrage", "reception"] as const;
export type PaymentTrigger = (typeof PAYMENT_TRIGGERS)[number];
export type PaymentTranche = { percent: number; trigger: PaymentTrigger; amountCents: number };

/** Motifs de refus d'un devis par le client (enum public.quote_refusal_reason). */
export const QUOTE_REFUSAL_REASONS = [
  "trop_cher",
  "autre_artisan",
  "projet_reporte",
  "autre",
] as const;
export type QuoteRefusalReason = (typeof QUOTE_REFUSAL_REASONS)[number];
export const QUOTE_REVISION_MESSAGE_LIMITS = { min: 10, max: 1000 } as const;

/** « Mon échéancier par défaut » proposé (maquette : 30 % à la signature, 70 % à la réception). */
export const DEFAULT_DEPOSIT_PERCENT = 30;
/** Part payée au démarrage des travaux par défaut : aucune (F-146). */
export const DEFAULT_START_PERCENT = 0;
export const QUOTE_START_MAX_DAYS = 365;
export const QUOTE_DURATION_MAX_DAYS = 365;

/** Part d'une tranche (acompte ou démarrage) : entier de 0 à 99 % ; 0 % = pas de tranche (F-146). */
export const isValidDepositPercent = (value: number) =>
  Number.isInteger(value) && value >= 0 && value <= 99;
export const isValidStartPercent = isValidDepositPercent;

/**
 * Échéancier choisi par l'artisan : acompte et démarrage entre 0 et 99 %, au moins 1 % pour le
 * solde à la réception. Mêmes règles en base (app.check_payment_schedule).
 */
export function paymentScheduleError(
  depositPercent: number,
  startPercent: number,
): "acompte" | "demarrage" | "solde" | null {
  if (!isValidDepositPercent(depositPercent)) return "acompte";
  if (!isValidStartPercent(startPercent)) return "demarrage";
  if (depositPercent + startPercent > 99) return "solde";
  return null;
}

export const isValidDurationDays = (value: number) =>
  Number.isInteger(value) && value >= 1 && value <= QUOTE_DURATION_MAX_DAYS;

/**
 * Acompte à la signature et paiement au démarrage (chacun arrondi au centime inférieur, absents à
 * 0 %), solde à la réception = TTC − tranches précédentes : le solde est toujours calculé
 * (CLAUDE.md règle 5). Mêmes tranches en base (app.build_payment_schedule).
 */
export function paymentSchedule(
  totalTtcCents: number,
  depositPercent: number,
  startPercent = 0,
): PaymentTranche[] {
  const deposit = Math.floor((totalTtcCents * depositPercent) / 100);
  const start = Math.floor((totalTtcCents * startPercent) / 100);
  const tranches: PaymentTranche[] = [];
  if (depositPercent > 0) {
    tranches.push({ percent: depositPercent, trigger: "signature", amountCents: deposit });
  }
  if (startPercent > 0) {
    tranches.push({ percent: startPercent, trigger: "demarrage", amountCents: start });
  }
  tranches.push({
    percent: 100 - depositPercent - startPercent,
    trigger: "reception",
    amountCents: totalTtcCents - deposit - start,
  });
  return tranches;
}

/** Montant d'une tranche de l'échéancier (0 si elle n'existe pas : sans acompte, par exemple). */
export function trancheAmount(
  schedule: readonly { trigger: string; amountCents?: number; amount_cents?: number }[],
  trigger: PaymentTrigger,
): number {
  const tranche = schedule.find((t) => t.trigger === trigger);
  return tranche ? (tranche.amountCents ?? tranche.amount_cents ?? 0) : 0;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Numéro du jour (UTC) d'une date AAAA-MM-JJ réelle, sinon null (31 février…). */
function dayNumber(date: string): number | null {
  const m = ISO_DATE.exec(date);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const value = new Date(Date.UTC(year, month - 1, day));
  if (value.getUTCMonth() !== month - 1 || value.getUTCDate() !== day) return null;
  return value.getTime() / 86_400_000;
}

/** Date AAAA-MM-JJ d'un numéro de jour (UTC). */
function isoDay(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

/** Fin de validité d'un devis envoyé aujourd'hui (AAAA-MM-JJ, heure de Paris) pour une durée en jours. */
export function quoteValidUntil(today: string, days: number): string {
  const now = dayNumber(today);
  if (now === null) throw new Error(`Date invalide : ${today}`);
  return isoDay(now + days);
}

/** Nombre de jours entre aujourd'hui et la fin de validité (null si une date est invalide). */
export function quoteValidityDays(validUntil: string, today: string): number | null {
  const end = dayNumber(validUntil);
  const now = dayNumber(today);
  return end === null || now === null ? null : end - now;
}

/**
 * Devis expiré (F-236) : envoyé, non signé, et sa fin de validité est passée (le dernier jour
 * compte encore) ; le client ne peut plus le signer.
 */
export function quoteExpired(
  quote: { status: string; valid_until: string | null },
  today: string,
): boolean {
  return quote.status === "envoye" && quote.valid_until !== null && quote.valid_until < today;
}

/** Fin de validité choisie à l'envoi : après aujourd'hui, dans les 6 mois (mêmes règles en base). */
export function quoteValidityError(
  date: string,
  today: string,
): "invalide" | "passee" | "trop_loin" | null {
  const days = quoteValidityDays(date, today);
  if (days === null) return "invalide";
  if (days <= 0) return "passee";
  if (days > QUOTE_VALIDITY_MAX_DAYS) return "trop_loin";
  return null;
}

/**
 * « TVA du devis » (F-236) : le taux le plus fréquent parmi les lignes, sinon le taux proposé
 * (réglages), sinon le taux normal, comme la dictée et le brouillon préparé en base : un taux réduit
 * se choisit, il ne s'applique jamais tout seul. En cas d'égalité, le taux de la première ligne.
 */
export function quoteVatBp(
  lines: readonly { vatRateBp: number }[],
  rates: readonly number[],
  proposed: number | null,
): number {
  const counts = new Map<number, number>();
  for (const l of lines) {
    if (rates.includes(l.vatRateBp)) counts.set(l.vatRateBp, (counts.get(l.vatRateBp) ?? 0) + 1);
  }
  let best: number | null = null;
  let bestCount = 0;
  for (const [rate, n] of counts) {
    if (n > bestCount) {
      best = rate;
      bestCount = n;
    }
  }
  if (best !== null) return best;
  if (proposed !== null && rates.includes(proposed)) return proposed;
  return rates.length > 0 ? Math.max(...rates) : VAT_EXEMPT_BP;
}

/**
 * Change la TVA du devis : les lignes au taux du devis passent au nouveau taux, les autres
 * (changées à la main : fourniture sans pose, partie énergétique…) gardent le leur.
 */
export function changeQuoteVat<T extends { vatRateBp: number }>(
  lines: readonly T[],
  from: number,
  to: number,
): { lines: T[]; changed: number; kept: number } {
  let changed = 0;
  let kept = 0;
  const next = lines.map((l) => {
    if (l.vatRateBp === from) {
      if (from !== to) changed += 1;
      return from === to ? l : { ...l, vatRateBp: to };
    }
    kept += 1;
    return l;
  });
  return { lines: next, changed, kept };
}

/** Date de début prévisionnelle : après aujourd'hui (AAAA-MM-JJ, heure de Paris), dans l'année. */
export function quoteStartDateError(
  date: string,
  today: string,
): "invalide" | "passee" | "trop_loin" | null {
  const start = dayNumber(date);
  const now = dayNumber(today);
  if (start === null || now === null) return "invalide";
  if (start <= now) return "passee";
  if (start > now + QUOTE_START_MAX_DAYS) return "trop_loin";
  return null;
}

export type QuoteLineAmounts = {
  quantityMilli: number;
  unitPriceHtCents: number;
  vatRateBp: number;
  /** Ligne en option (lot 111) : montrée au client, hors du total. */
  isOption?: boolean;
};

/** Remise du devis (lot 111) : en pourcentage (centièmes de point, 500 = 5 %) ou en euros HT. */
export type QuoteDiscount = {
  percentBp?: number | null;
  amountCents?: number | null;
};

/** Division entière arrondie au plus proche (moitié vers le haut), pour des valeurs positives. */
function roundDiv(numerator: bigint, denominator: bigint): number {
  return Number((numerator * 2n + denominator) / (denominator * 2n));
}

/** Total HT d'une ligne : quantité × prix unitaire, au centime le plus proche. */
export function lineTotalHtCents(quantityMilli: number, unitPriceHtCents: number): number {
  return roundDiv(BigInt(quantityMilli) * BigInt(unitPriceHtCents), 1000n);
}

/** TVA d'un montant HT, au centime le plus proche. */
export function vatCents(baseHtCents: number, rateBp: number): number {
  return roundDiv(BigInt(baseHtCents) * BigInt(rateBp), 10_000n);
}

/** TTC affiché sur la carte d'une ligne (maquettes) ; les totaux du devis font foi. */
export function lineTtcCents(line: QuoteLineAmounts): number {
  const ht = lineTotalHtCents(line.quantityMilli, line.unitPriceHtCents);
  return ht + vatCents(ht, line.vatRateBp);
}

export type QuoteTotals = {
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  vat: { rateBp: number; baseHtCents: number; tvaCents: number }[];
  /** Total HT des lignes avant la remise (options exclues). */
  grossHtCents: number;
  /** Remise appliquée, en centimes HT (0 sans remise). */
  discountHtCents: number;
};

/** Bornes de la remise (mêmes contrôles en base). */
export const QUOTE_DISCOUNT_LIMITS = {
  maxPercentBp: 10_000,
  maxAmountCents: 1_000_000_000,
} as const;

/** Remise appliquée à un total HT : pourcentage arrondi au plus proche, ou montant, plafonnée au total. */
export function discountHtCents(grossHtCents: number, discount?: QuoteDiscount | null): number {
  if (!discount || grossHtCents <= 0) return 0;
  let amount = 0;
  if (discount.percentBp)
    amount = roundDiv(BigInt(grossHtCents) * BigInt(discount.percentBp), 10_000n);
  else if (discount.amountCents) amount = discount.amountCents;
  return Math.max(0, Math.min(grossHtCents, amount));
}

/**
 * Totaux du devis (mêmes règles en base, app.refresh_quote_totals) :
 * 1. total HT de chaque ligne hors options, sommé par taux de TVA ;
 * 2. remise (pourcentage arrondi ou montant), plafonnée au total ;
 * 3. remise répartie au prorata des bases : chaque taux sauf le plus gros reçoit sa part arrondie,
 *    le plus gros (à égalité, le taux le plus bas) prend le reste ;
 * 4. TVA par taux sur la base remisée.
 * TODO(legal) : répartition de la remise entre les taux à faire valider par l'expert-comptable.
 */
export function quoteTotals(
  lines: readonly QuoteLineAmounts[],
  discount?: QuoteDiscount | null,
): QuoteTotals {
  const bases = new Map<number, number>();
  for (const line of lines) {
    if (line.isOption) continue;
    const ht = lineTotalHtCents(line.quantityMilli, line.unitPriceHtCents);
    bases.set(line.vatRateBp, (bases.get(line.vatRateBp) ?? 0) + ht);
  }
  const grossHtCents = [...bases.values()].reduce((sum, b) => sum + b, 0);
  const discountCents = discountHtCents(grossHtCents, discount);
  const ranked = [...bases.entries()].sort(([ra, ba], [rb, bb]) => bb - ba || ra - rb);
  const cuts = new Map<number, number>();
  if (discountCents > 0) {
    let others = 0;
    for (const [rateBp, base] of ranked.slice(1)) {
      const share = roundDiv(BigInt(discountCents) * BigInt(base), BigInt(grossHtCents));
      cuts.set(rateBp, share);
      others += share;
    }
    const first = ranked[0];
    if (first) cuts.set(first[0], discountCents - others);
  }
  const vat = [...bases.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rateBp, gross]) => {
      const baseHtCents = gross - (cuts.get(rateBp) ?? 0);
      return { rateBp, baseHtCents, tvaCents: vatCents(baseHtCents, rateBp) };
    });
  const totalHtCents = vat.reduce((sum, v) => sum + v.baseHtCents, 0);
  const totalTvaCents = vat.reduce((sum, v) => sum + v.tvaCents, 0);
  return {
    totalHtCents,
    totalTvaCents,
    totalTtcCents: totalHtCents + totalTvaCents,
    vat,
    grossHtCents,
    discountHtCents: discountCents,
  };
}

/** Partie du devis (lot 111) : lignes qui se suivent avec le même nom de partie. */
export type QuoteSection = {
  /** Nom de la partie, null pour les lignes sans partie. */
  title: string | null;
  /** Indices des lignes de la partie, dans l'ordre du devis. */
  indexes: number[];
  /** Sous-total HT, options exclues. */
  subtotalHtCents: number;
};

/** Parties du devis dans l'ordre des lignes ; une partie qui revient plus loin est une autre partie. */
export function quoteSections(
  lines: readonly (QuoteLineAmounts & { section?: string | null })[],
): QuoteSection[] {
  const sections: QuoteSection[] = [];
  lines.forEach((line, index) => {
    const title = line.section?.trim() || null;
    let current = sections[sections.length - 1];
    if (!current || current.title !== title) {
      current = { title, indexes: [], subtotalHtCents: 0 };
      sections.push(current);
    }
    current.indexes.push(index);
    if (!line.isOption) {
      current.subtotalHtCents += lineTotalHtCents(line.quantityMilli, line.unitPriceHtCents);
    }
  });
  return sections;
}

/** Longueurs maximales (mêmes contrôles en base). */
export const QUOTE_SECTION_MAX_LENGTH = 80;
export const QUOTE_UNIT_LABEL_MAX_LENGTH = 20;
export const QUOTE_OWN_NOTE_MAX_LENGTH = 1000;
export const QUOTE_TEMPLATE_NAME_MAX_LENGTH = 80;
export const QUOTE_TEMPLATES_MAX = 50;

/** « 5 », « 5,5 » ou « 12.25 » % → 500, 550, 1225 centièmes de point ; null si invalide. */
export function parsePercentBp(input: string): number | null {
  const s = input.replace(/\s/g, "").replace("%", "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const bp = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return bp >= 1 && bp <= QUOTE_DISCOUNT_LIMITS.maxPercentBp ? bp : null;
}

/** 550 → « 5,5 ». */
export function formatPercentBp(bp: number): string {
  const whole = Math.floor(bp / 100);
  const frac = String(bp % 100)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return frac ? `${whole},${frac}` : String(whole);
}

/**
 * Déplace la ligne `from` à la place `to` (glisser-déposer) ; les autres tableaux alignés sur les
 * lignes (coûts, origines) doivent être déplacés de la même façon. Renvoie un nouveau tableau.
 */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const out = [...items];
  if (from < 0 || from >= out.length || to < 0 || to >= out.length || from === to) return out;
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item as T);
  return out;
}

// Espaces de milliers acceptés : espace, insécable, fine insécable (toutes couvertes par \s).
const SPACES = /\s/g;

/**
 * Nombres d'un champ sans leurs espaces (F-377) : « 1 234,5 » → « 1234.5 ». Une espace ne sépare que
 * des milliers : « 12 50 » et « 2 2,5 » sont deux nombres, et rendent null plutôt que 1 250 ou 22,5.
 */
function joinNumbers(input: string): string | null {
  const joined = input.replace(/(^|[^\d.,])(\d{1,3}(?:\s\d{3})+)(?!\d)/g, (found) =>
    found.replace(SPACES, ""),
  );
  return /\d\s+\d/.test(joined) ? null : joined.replace(SPACES, "").replace(/,/g, ".");
}

/** « 22,50 », « 22.5 » ou « 22,50 € » → 2250 centimes ; null si invalide (2 décimales au plus). */
export function parseEuros(input: string): number | null {
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?€?$/.exec(joinNumbers(input) ?? "");
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

/** 2250 centimes → « 22,50 », texte d'un champ de montant (lu par parseEuros). */
export function formatEurosInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** Fraction exacte (F-377) : un calcul de métré ne passe jamais par un nombre à virgule. */
type Fraction = { n: number; d: number };

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const reduce = (n: number, d: number): Fraction => {
  const g = gcd(Math.abs(n), d) || 1;
  return { n: n / g, d: d / g };
};

/** « 4,2 x 2,5 », « (4,2 + 3) x 2,5 » → fraction ; null si le calcul ne se lit pas. */
function evaluateFormula(input: string): Fraction | null {
  // Des nombres illisibles donnent un texte vide, refusé dès le premier facteur.
  const text = joinNumbers(input) ?? "";
  let at = 0;

  function factor(): Fraction | null {
    if (text[at] === "(") {
      at += 1;
      const inside = sum();
      if (!inside || text[at] !== ")") return null;
      at += 1;
      return inside;
    }
    const m = /^(\d{1,6})(?:\.(\d{1,3}))?/.exec(text.slice(at));
    if (!m) return null;
    at += m[0].length;
    return reduce(Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0")), 1000);
  }

  function product(): Fraction | null {
    let left = factor();
    while (left && at < text.length && /[x×*/÷:]/i.test(text[at] ?? "")) {
      const divide = /[/÷:]/.test(text[at] ?? "");
      at += 1;
      const right = factor();
      if (!right || (divide && right.n === 0)) return null;
      left = divide
        ? reduce(left.n * right.d, left.d * right.n)
        : reduce(left.n * right.n, left.d * right.d);
    }
    return left;
  }

  function sum(): Fraction | null {
    let left = product();
    while (left && (text[at] === "+" || text[at] === "-" || text[at] === "−")) {
      const sign = text[at] === "+" ? 1 : -1;
      at += 1;
      const right = product();
      if (!right) return null;
      left = reduce(left.n * right.d + sign * right.n * left.d, left.d * right.d);
    }
    return left;
  }

  const value = sum();
  return value && at === text.length ? value : null;
}

/** Quantité tapée comme un calcul lisible (« 4,2 x 2,5 »), et pas un simple nombre. */
export function isQuantityFormula(input: string): boolean {
  return /[x×*/÷:+−-]/i.test(input) && parseQuantity(input) !== null;
}

/**
 * « 2,5 » → 2500 millièmes ; null si invalide, nulle ou à plus de 3 décimales. Un métré se tape
 * aussi comme un calcul (F-377) : « 4,2 x 2,5 » → 10 500, arrondi au millième ; « 1 1/2 » → 1 500.
 */
export function parseQuantity(input: string): number | null {
  const m = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(joinNumbers(input) ?? "");
  if (m) {
    const milli = Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0"));
    return milli > 0 ? milli : null;
  }
  const formula = evaluateFormula(input.replace(/^\s*(\d+)\s+(\d\s*\/\s*\d)\s*$/, "$1+$2"));
  if (!formula) return null;
  const milli = Math.round((formula.n * 1000) / formula.d);
  return milli > 0 && Number.isSafeInteger(milli) ? milli : null;
}

const quantityFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });

/** 2500 → « 2,5 ». */
export function formatQuantity(quantityMilli: number): string {
  return quantityFormat.format(quantityMilli / 1000);
}

// ---------------------------------------------------------------------------
// Dictée intelligente (F-19) : lignes proposées par l'IA (Edge Function quote-from-voice).
// Ce fichier n'importe rien : la fonction Deno l'importe directement.
// ---------------------------------------------------------------------------

export const VOICE_MAX_LINES = 50;

/**
 * Langues proposées pour la dictée du devis (F-292, ADR 0485) : celles que le modèle de
 * transcription reconnaît bien. null en base = reconnaissance automatique. Le devis reste en
 * français quelle que soit la langue dictée.
 */
export const DICTATION_LANGUAGES = ["fr", "pt", "es", "it", "en", "de", "nl"] as const;
export type DictationLanguage = (typeof DICTATION_LANGUAGES)[number];

export function isDictationLanguage(value: unknown): value is DictationLanguage {
  return typeof value === "string" && (DICTATION_LANGUAGES as readonly string[]).includes(value);
}

/** Code de langue rendu par le modèle (« PT », « pt-BR ») → « pt » ; null s'il est illisible. */
export function normalizeDictationLanguage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^([a-z]{2})(?:[-_][a-z0-9]+)?$/.exec(value.trim().toLowerCase());
  return m ? (m[1] ?? null) : null;
}

/**
 * Référence de prix que la dictée peut reprendre : bibliothèque et anciens devis de l'entreprise,
 * puis ouvrage MENAO chiffré avec ses réglages (F-378).
 */
export type VoiceReference = {
  id: string;
  source: "bibliotheque" | "devis" | "menao";
  unitPriceHtCents: number | null;
  unitCostCents: number | null;
  vatRateBp: number | null;
  workId: string | null;
  /** Unité du prix : rien n'est repris quand la dictée compte autrement. */
  unit?: string;
  /** Ouvrage MENAO : son nom est montré avec le prix, sa description dit ce qu'il comprend. */
  designation?: string;
  description?: string | null;
};

/** Prix repris d'une ligne dictée, montré à l'artisan avant d'appliquer (absent : prix dicté ou à compléter). */
export type VoicePriceSource = VoiceReference["source"];

/** Ligne telle que décrite par quoteFromVoiceJsonSchema (prix en euros, TVA en %). */
export type RawVoiceLine = {
  type: string;
  designation: string;
  description: string | null;
  quantite: number;
  unite: string;
  prix_unitaire_ht: number | null;
  tva: number | null;
  /** Numéro (à partir de 1) de la ligne du devis que la dictée modifie ; null : nouvelle ligne. */
  remplace?: number | null;
  /** Référence de prix de l'entreprise (F-292) quand le prix n'est pas dicté ; null sinon. */
  ref?: string | null;
};

export type VoiceLine = {
  type: QuoteLineType;
  designation: string;
  description: string;
  quantityMilli: number;
  unit: QuoteUnit;
  unitPriceHtCents: number;
  vatRateBp: number;
  /**
   * Ligne du devis modifiée par la dictée (index à partir de 0 dans les lignes envoyées), au lieu
   * d'une nouvelle ligne (F-265, point 34). Absent : ligne ajoutée.
   */
  replaces?: number;
  /** Ligne modifiée sans prix dicté : son prix reste. */
  keepPrice?: true;
  /** Ligne modifiée sans taux dicté : son taux reste. */
  keepVat?: true;
  /** Prix repris (F-292) d'une référence ; absent : dicté ou à compléter. */
  priceSource?: VoicePriceSource;
  /** Nom de l'ouvrage MENAO dont vient le prix, montré avant d'appliquer. */
  priceFrom?: string;
  /** Coût privé et ouvrage de la bibliothèque repris avec le prix. */
  unitCostCents?: number | null;
  workId?: string | null;
};

/** Ligne dictée prête pour le devis, sans les champs qui ne servent qu'à la vérifier. */
export type AppliedVoiceLine = Omit<
  VoiceLine,
  "replaces" | "keepPrice" | "keepVat" | "priceSource" | "priceFrom"
>;

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });

/** Schéma JSON de la sortie structurée du modèle. */
export function quoteFromVoiceJsonSchema() {
  const properties = {
    type: { type: "string", enum: [...QUOTE_LINE_TYPES] },
    designation: { type: "string" },
    description: nullable({ type: "string" }),
    quantite: { type: "number" },
    unite: { type: "string", enum: [...QUOTE_UNITS] },
    prix_unitaire_ht: nullable({ type: "number" }),
    tva: nullable({ type: "number" }),
    remplace: nullable({ type: "integer" }),
    ref: nullable({ type: "string" }),
  };
  return {
    type: "object" as const,
    properties: {
      langue: { type: "string" },
      traduction: nullable({ type: "string" }),
      retirer: { type: "array" as const, items: { type: "integer" } },
      lignes: {
        type: "array" as const,
        items: {
          type: "object" as const,
          properties,
          required: Object.keys(properties),
          additionalProperties: false,
        },
      },
    },
    required: ["langue", "traduction", "retirer", "lignes"],
    additionalProperties: false,
  };
}

const VAT_FROM_PERCENT: Record<string, number> = { "5.5": 550, "10": 1000, "20": 2000 };

const UNIT_FAMILIES: Record<string, string> = { m: "ml", forfait: "u" };

/** Même façon de compter : mètre et mètre linéaire se valent, unité et forfait aussi. */
export const sameUnit = (reference: string | undefined, unit: string) =>
  reference === undefined ||
  (UNIT_FAMILIES[reference] ?? reference) === (UNIT_FAMILIES[unit] ?? unit);

/**
 * Lignes prêtes pour l'éditeur : quantités et prix en entiers, unité et taux contrôlés.
 * Un prix non dicté devient 0 € (à compléter) ; les lignes inutilisables sont écartées.
 * L'artisan vérifie toujours les lignes avant d'enregistrer.
 */
export function normalizeVoiceLines(
  raw: readonly RawVoiceLine[],
  options: {
    assujettiTva: boolean;
    defaultVatBp: number;
    /** Lignes déjà au devis, envoyées avec la dictée : une ligne peut en modifier une. */
    existingCount?: number;
    /** Prix de l'entreprise (F-292) : repris pour une nouvelle ligne sans prix dicté. */
    references?: readonly VoiceReference[];
  },
): VoiceLine[] {
  const refs = new Map((options.references ?? []).map((r) => [r.id, r]));
  const lines: VoiceLine[] = [];
  const replaced = new Set<number>();
  for (const r of raw) {
    if (lines.length >= VOICE_MAX_LINES) break;
    const type = (QUOTE_LINE_TYPES as readonly string[]).includes(r.type)
      ? (r.type as QuoteLineType)
      : null;
    const designation = r.designation.trim().slice(0, QUOTE_LIMITS.designationMaxLength);
    if (!type || !designation) continue;
    const quantityMilli = Math.round(r.quantite * 1000);
    const unitPriceHtCents = Math.round((r.prix_unitaire_ht ?? 0) * 100);
    if (
      !Number.isFinite(quantityMilli) ||
      quantityMilli <= 0 ||
      quantityMilli > QUOTE_LIMITS.maxQuantityMilli ||
      !Number.isFinite(unitPriceHtCents) ||
      unitPriceHtCents < 0 ||
      unitPriceHtCents > QUOTE_LIMITS.maxUnitPriceCents ||
      lineTotalHtCents(quantityMilli, unitPriceHtCents) > QUOTE_LIMITS.maxLineTotalCents
    ) {
      continue;
    }
    const unit = (QUOTE_UNITS as readonly string[]).includes(r.unite)
      ? (r.unite as QuoteUnit)
      : DEFAULT_UNIT[type];
    const dictatedVat = options.assujettiTva ? VAT_FROM_PERCENT[String(r.tva)] : undefined;
    const line: VoiceLine = {
      type,
      designation,
      description: (r.description ?? "").trim().slice(0, QUOTE_LIMITS.descriptionMaxLength),
      quantityMilli,
      unit,
      unitPriceHtCents,
      vatRateBp: options.assujettiTva ? (dictatedVat ?? options.defaultVatBp) : VAT_EXEMPT_BP,
    };
    // Ligne du devis modifiée (une seule fois) : son prix et son taux restent s'ils ne sont pas dictés.
    const target = typeof r.remplace === "number" ? r.remplace - 1 : -1;
    if (
      Number.isInteger(target) &&
      target >= 0 &&
      target < (options.existingCount ?? 0) &&
      !replaced.has(target)
    ) {
      replaced.add(target);
      line.replaces = target;
      if (r.prix_unitaire_ht === null) line.keepPrice = true;
      if (dictatedVat === undefined && options.assujettiTva) line.keepVat = true;
    }
    if (
      (r.prix_unitaire_ht === null || r.prix_unitaire_ht === undefined) &&
      line.replaces === undefined
    ) {
      // Jamais de prix inventé : celui d'une référence, dans la même unité, ou rien.
      const ref = typeof r.ref === "string" ? refs.get(r.ref.trim()) : undefined;
      const price = ref?.unitPriceHtCents ?? 0;
      if (
        ref &&
        sameUnit(ref.unit, unit) &&
        price > 0 &&
        price <= QUOTE_LIMITS.maxUnitPriceCents &&
        lineTotalHtCents(quantityMilli, price) <= QUOTE_LIMITS.maxLineTotalCents
      ) {
        line.unitPriceHtCents = price;
        line.priceSource = ref.source;
        line.unitCostCents = ref.unitCostCents;
        line.workId = ref.workId;
        if (ref.source === "menao") {
          // Le client lit ce que ce prix comprend ; l'ouvrage prend le taux du devis (F-265).
          if (ref.designation) line.priceFrom = ref.designation;
          if (!line.description && ref.description) {
            line.description = ref.description.slice(0, QUOTE_LIMITS.descriptionMaxLength);
          }
        } else if (
          options.assujettiTva &&
          dictatedVat === undefined &&
          (VAT_RATES_BP as readonly number[]).includes(ref.vatRateBp ?? -1)
        ) {
          line.vatRateBp = ref.vatRateBp as number;
        }
      }
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Lignes du devis à retirer (F-292, « on ne fait plus la corniche ») : numéros à partir de 1
 * rendus par le modèle → index à partir de 0, valides, une seule fois, sans les lignes que la
 * même dictée modifie.
 */
export function normalizeVoiceRemovals(
  value: unknown,
  existingCount: number,
  replaced: ReadonlySet<number> = new Set(),
): number[] {
  if (!Array.isArray(value)) return [];
  const out = new Set<number>();
  for (const n of value) {
    if (typeof n !== "number" || !Number.isInteger(n)) continue;
    const index = n - 1;
    if (index >= 0 && index < existingCount && !replaced.has(index)) out.add(index);
  }
  return [...out].sort((a, b) => a - b);
}

/** Champs d'une ligne du devis repris par la dictée. */
type VoiceTarget = {
  type: QuoteLineType;
  designation: string;
  description: string;
  quantityMilli: number;
  unit: QuoteUnit;
  unitPriceHtCents: number;
  vatRateBp: number;
};

/**
 * Applique la dictée au devis (F-265, points 34 et 35) : une ligne qui en modifie une autre la
 * remplace à sa place (« Passer à 11,4 m² » change la quantité, sans doublon à 0 €), en gardant
 * son prix, son taux et sa description quand la dictée ne les donne pas ; les autres s'ajoutent.
 * Les autres champs de la ligne d'origine (coût, origine…) sont conservés.
 */
export function applyVoiceLines<T extends VoiceTarget>(
  existing: readonly T[],
  voice: readonly VoiceLine[],
  removes: readonly number[] = [],
): {
  updates: { index: number; line: T }[];
  added: AppliedVoiceLine[];
  /** Lignes du devis retirées (F-292), index à partir de 0, jamais une ligne modifiée. */
  removed: number[];
} {
  const updates: { index: number; line: T }[] = [];
  const added: AppliedVoiceLine[] = [];
  for (const v of voice) {
    const current = v.replaces === undefined ? undefined : existing[v.replaces];
    if (!current || v.replaces === undefined) {
      const {
        replaces: _r,
        keepPrice: _p,
        keepVat: _v,
        priceSource: _s,
        priceFrom: _f,
        ...line
      } = v;
      added.push(line);
      continue;
    }
    updates.push({
      index: v.replaces,
      line: {
        ...current,
        type: v.type,
        designation: v.designation,
        description: v.description || current.description,
        quantityMilli: v.quantityMilli,
        unit: v.unit,
        unitPriceHtCents: v.keepPrice ? current.unitPriceHtCents : v.unitPriceHtCents,
        vatRateBp: v.keepVat ? current.vatRateBp : v.vatRateBp,
      },
    });
  }
  const changed = new Set(updates.map((u) => u.index));
  const removed = [...new Set(removes)]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < existing.length && !changed.has(i))
    .sort((a, b) => a - b);
  return { updates, added, removed };
}

/** Lignes du devis telles qu'envoyées avec la dictée (50 au plus), pour que l'IA les modifie. */
export type VoiceExistingLine = {
  designation: string;
  quantityMilli: number;
  unit: QuoteUnit;
  unitPriceHtCents: number;
};

/** « 3. Ragréage — 10,5 m2 × 25,00 € HT » : liste numérotée des lignes du devis pour le modèle. */
export function voiceExistingCatalogue(lines: readonly VoiceExistingLine[]): string {
  return lines
    .slice(0, VOICE_MAX_LINES)
    .map(
      (l, i) =>
        `${i + 1}. ${l.designation.replace(/\s+/g, " ").trim().slice(0, QUOTE_LIMITS.designationMaxLength)} — ${formatQuantity(l.quantityMilli)} ${l.unit} × ${
          l.unitPriceHtCents > 0
            ? `${(l.unitPriceHtCents / 100).toFixed(2).replace(".", ",")} € HT`
            : "prix à compléter"
        }`,
    )
    .join("\n");
}

/** Lignes du devis envoyées avec la dictée, lues avec prudence (corps de la requête). */
export function voiceExistingFrom(value: unknown): VoiceExistingLine[] {
  if (!Array.isArray(value)) return [];
  const lines: VoiceExistingLine[] = [];
  for (const item of value.slice(0, VOICE_MAX_LINES)) {
    const r = (item ?? {}) as Record<string, unknown>;
    if (typeof r.designation !== "string" || !r.designation.trim()) return [];
    const quantityMilli = Number(r.quantityMilli);
    const unitPriceHtCents = Number(r.unitPriceHtCents);
    if (!Number.isInteger(quantityMilli) || !Number.isInteger(unitPriceHtCents)) return [];
    lines.push({
      designation: r.designation,
      quantityMilli,
      unit: (QUOTE_UNITS as readonly string[]).includes(String(r.unit))
        ? (r.unit as QuoteUnit)
        : "u",
      unitPriceHtCents,
    });
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Devis en conversation avec Manon (F-85, ADR 0234) : lignes envoyées par l'outil
// devis_proposer, lues avec indulgence (nombres en texte, unités en toutes lettres) puis
// contrôlées par normalizeVoiceLines comme celles de la dictée.
// ---------------------------------------------------------------------------

const UNIT_ALIASES: Record<string, QuoteUnit> = {
  "m²": "m2",
  "m³": "m3",
  metre: "m",
  mètre: "m",
  "metre lineaire": "ml",
  "mètre linéaire": "ml",
  "metre carre": "m2",
  "mètre carré": "m2",
  "metre cube": "m3",
  "mètre cube": "m3",
  heure: "h",
  heures: "h",
  jours: "jour",
  piece: "u",
  pièce: "u",
  unite: "u",
  unité: "u",
  litre: "l",
  kilo: "kg",
};

const voiceNumber = (value: unknown): number | null => {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.replace(/\s/g, "").replace(",", "."))
        : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

function voiceLineType(value: unknown): string {
  const type = typeof value === "string" ? value.trim().toLowerCase() : "";
  if ((QUOTE_LINE_TYPES as readonly string[]).includes(type)) return type;
  if (/main|pose|travail/.test(type)) return "main_oeuvre";
  if (/mat|fourn/.test(type)) return "materiel";
  return "autre";
}

/** Lignes de l'outil devis_proposer : forme attendue par normalizeVoiceLines, sans rien inventer. */
export function rawVoiceLinesFrom(value: unknown): RawVoiceLine[] {
  if (!Array.isArray(value)) return [];
  const lines: RawVoiceLine[] = [];
  for (const item of value.slice(0, VOICE_MAX_LINES)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    if (typeof r.designation !== "string") continue;
    const unit = typeof r.unite === "string" ? r.unite.trim().toLowerCase() : "";
    lines.push({
      type: voiceLineType(r.type),
      designation: r.designation,
      description: typeof r.description === "string" && r.description.trim() ? r.description : null,
      quantite: voiceNumber(r.quantite) ?? 1,
      unite: UNIT_ALIASES[unit] ?? unit,
      prix_unitaire_ht: voiceNumber(r.prix_unitaire_ht),
      tva: voiceNumber(r.tva),
    });
  }
  return lines;
}

// ---------------------------------------------------------------------------
// « Rappel du chantier » de l'envoi du devis (F-265, points 48 et P2-25) : le titre du chantier
// reprend souvent le résumé de la demande ; le résumé n'est alors pas répété dessous.
// ---------------------------------------------------------------------------

const recapText = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** Résumé à montrer sous le titre du chantier, ou null s'il le répète. */
export function chantierRecapSummary(title: string, summary: string | null): string | null {
  const s = summary?.trim() ?? "";
  if (!s) return null;
  const a = recapText(title);
  const b = recapText(s);
  // Titre tiré du résumé (300 caractères au plus en base) : identique, ou son début.
  if (a === b || (a.length >= 3 && a.length >= 290 && b.startsWith(a))) return null;
  return s;
}
