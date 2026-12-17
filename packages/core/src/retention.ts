/**
 * Retenue de garantie (lot 114, F-299, ADR 0492). Option du devis, éteinte par défaut : de 1 à 5 %
 * (proposée à 5 %), prise sur les factures de situation et de solde, jamais sur les acomptes ; ou
 * remplacée par une caution bancaire (simple mention, rien n'est retenu). Mêmes calculs en base
 * (`app.invoice_retention`, `app.balance_retention_cents`), qui font foi ; ici pour les écrans et
 * les tests. Montants en centimes entiers (CLAUDE.md règle 5).
 *
 * Règle : retenue cumulée = taux × travaux TTC facturés à date (avenants signés compris, avoirs
 * déduits) ; chaque situation retient la différence avec les précédentes ; le solde complète pour
 * atteindre exactement taux × total TTC du chantier. La facture garde son montant total : seul le
 * net à payer est demandé. Échéance : réception + 1 an.
 * TODO(legal) : retenue avec un particulier (loi n° 71-584 du 16 juillet 1971), mention au devis,
 * plafond de 5 % et caution de substitution, forme et délai de la réserve, délai de paiement à la
 * libération : à faire valider (avocate, expert-comptable).
 */
import { daysBetween } from "./agenda";
import { situationAmounts, type SituationInput } from "./situation";

export const RETENTION_MODES = ["retenue", "caution"] as const;
export type RetentionMode = (typeof RETENTION_MODES)[number];

/** Taux possibles (loi de 1971 : 5 % au plus), proposé à 5 %. */
export const RETENTION_MIN_PERCENT = 1;
export const RETENTION_MAX_PERCENT = 5;
export const RETENTION_DEFAULT_PERCENT = 5;
/** Alerte à l'artisan avant l'échéance, en jours (puis le jour J). */
export const RETENTION_ALERT_DAYS = 30;

/** Option du devis : null (éteinte), retenue (taux) ou caution bancaire. */
export type QuoteRetention = { mode: "retenue"; percent: number } | { mode: "caution" } | null;

/** Taux valable : entier de 1 à 5. */
export function retentionPercentValid(percent: number): boolean {
  return (
    Number.isInteger(percent) &&
    percent >= RETENTION_MIN_PERCENT &&
    percent <= RETENTION_MAX_PERCENT
  );
}

/**
 * Option lue dans la base (devis, ou réglage par défaut de l'entreprise, F-308) : null sans option
 * ou valeur invalide ; une caution n'a pas de taux.
 */
export function quoteRetentionFrom(mode: unknown, percent: unknown): QuoteRetention {
  if (mode === "caution") return { mode: "caution" };
  if (mode === "retenue" && typeof percent === "number" && retentionPercentValid(percent)) {
    return { mode: "retenue", percent };
  }
  return null;
}

/** Taux × montant, arrondi au centime le plus proche (la moitié vers le haut, comme round() en base). */
export function retentionOf(baseCents: number, percent: number): number {
  if (baseCents <= 0 || !retentionPercentValid(percent)) return 0;
  const n = BigInt(Math.trunc(baseCents)) * BigInt(percent);
  return Number((n * 2n + 100n) / 200n);
}

/**
 * Travaux TTC facturés à date pour un avancement : le calcul des situations sans les acomptes
 * (ni ceux du devis ni ceux des avenants) ni les situations précédentes.
 */
export function retentionWorkTtcCents(
  input: Omit<SituationInput, "depositsTtcCents" | "previous">,
): number {
  return situationAmounts({
    ...input,
    depositsTtcCents: 0,
    previous: [],
    amendments: (input.amendments ?? []).map((a) => ({ ...a, depositsTtcCents: 0 })),
  }).totalTtcCents;
}

/**
 * Retenue d'une facture de situation : taux × (travaux TTC à date − avoirs) − retenues déjà prises,
 * jamais négative ni plus grande que la facture.
 */
export function situationRetentionCents(input: {
  percent: number;
  workTtcCents: number;
  creditsCents: number;
  previousCents: number;
  invoiceTtcCents: number;
}): { cents: number; cumulativeCents: number } {
  const cumul = retentionOf(Math.max(0, input.workTtcCents - input.creditsCents), input.percent);
  const cents = Math.min(
    Math.max(0, cumul - input.previousCents),
    Math.max(0, input.invoiceTtcCents),
  );
  return { cents, cumulativeCents: input.previousCents + cents };
}

/**
 * Retenue de la facture de solde : taux × total du chantier (devis + avenants signés − avoirs)
 * − retenues des situations ; le total retenu tombe juste, sauf si le solde est trop petit.
 */
export function balanceRetentionCents(input: {
  percent: number;
  contractTtcCents: number;
  previousCents: number;
  balanceTtcCents: number;
}): { cents: number; cumulativeCents: number; targetCents: number } {
  const targetCents = retentionOf(Math.max(0, input.contractTtcCents), input.percent);
  const cents = Math.min(
    Math.max(0, targetCents - input.previousCents),
    Math.max(0, input.balanceTtcCents),
  );
  return { cents, cumulativeCents: input.previousCents + cents, targetCents };
}

/** Net à payer d'une facture avec retenue. */
export function netToPayCents(totalTtcCents: number, retentionCents: number): number {
  return totalTtcCents - retentionCents;
}

/** Libération : date de réception (AAAA-MM-JJ) + 1 an ; un 29 février donne le 28 février. */
export function retentionReleaseOn(receivedOn: string | null): string | null {
  const m = receivedOn ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(receivedOn) : null;
  if (!m) return null;
  const year = Number(m[1]) + 1;
  const month = Number(m[2]);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(Number(m[3]), lastDay);
  return `${year}-${m[2]}-${String(day).padStart(2, "0")}`;
}

/**
 * Alerte due à l'artisan ce jour-là : « jour » à l'échéance, « j30 » dans les 30 jours avant ;
 * une seule fois chacune, rien si la retenue est payée ou bloquée par une réserve.
 */
export function retentionAlertDue(input: {
  today: string;
  releaseOn: string | null;
  j30Sent: boolean;
  daySent: boolean;
  paid: boolean;
  blocked: boolean;
}): "j30" | "jour" | null {
  if (!input.releaseOn || input.paid || input.blocked || input.daySent) return null;
  const left = daysBetween(input.today, input.releaseOn);
  if (left <= 0) return "jour";
  if (left <= RETENTION_ALERT_DAYS && !input.j30Sent) return "j30";
  return null;
}

export const RETENTION_STATES = [
  "en_cours",
  "a_venir",
  "liberable",
  "reclamee",
  "bloquee",
  "payee",
] as const;
export type RetentionState = (typeof RETENTION_STATES)[number];

/** État d'une retenue (même règle que `app.chantier_retention_of`). */
export function retentionState(input: {
  today: string;
  releaseOn: string | null;
  claimed: boolean;
  blocked: boolean;
  paid: boolean;
}): RetentionState {
  if (input.paid) return "payee";
  if (input.blocked) return "bloquee";
  if (input.claimed) return "reclamee";
  if (input.releaseOn && input.releaseOn <= input.today) return "liberable";
  return input.releaseOn ? "a_venir" : "en_cours";
}

/** Retenue d'un chantier, lue dans `chantier_money_summary`, le lien ou Argent. */
export type RetentionSummary = {
  mode: "retenue";
  percent: number;
  /** Retenu sur les factures émises. */
  retainedCents: number;
  /** Retenue que prendra la facture de solde (0 une fois émise). */
  balanceRetentionCents: number;
  /** Retenu + à retenir au solde. */
  totalCents: number;
  receivedOn: string | null;
  releaseOn: string | null;
  claimedAt: string | null;
  reserve: { text: string; at: string; liftedAt: string | null } | null;
  paidAt: string | null;
  inProgress: boolean;
  /** Pas encore dû (ni payé ni réclamé, ou bloqué). */
  heldCents: number;
  state: RetentionState;
};

export type RetentionView = RetentionSummary | { mode: "caution" } | null;

const rec = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const txt = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const int = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0;

/** Lecture prudente de `app.chantier_retention_of` ; null sans option ou réponse invalide. */
export function parseRetention(value: unknown): RetentionView {
  const r = rec(value);
  if (r.mode === "caution") return { mode: "caution" };
  if (r.mode !== "retenue") return null;
  const state = RETENTION_STATES.find((s) => s === r.state) ?? "en_cours";
  const reserve = rec(r.reserve);
  const reserveText = txt(reserve.text);
  const reserveAt = txt(reserve.at);
  return {
    mode: "retenue",
    percent: int(r.percent),
    retainedCents: int(r.retained_cents),
    balanceRetentionCents: int(r.balance_retention_cents),
    totalCents: int(r.total_cents),
    receivedOn: txt(r.received_on),
    releaseOn: txt(r.release_on),
    claimedAt: txt(r.claimed_at),
    reserve:
      reserveText && reserveAt
        ? { text: reserveText, at: reserveAt, liftedAt: txt(reserve.lifted_at) }
        : null,
    paidAt: txt(r.paid_at),
    inProgress: r.in_progress === true,
    heldCents: int(r.held_cents),
    state,
  };
}

/** Retenue d'un chantier dans Argent (« Retenues de garantie »). */
export type MoneyRetentionItem = RetentionSummary & {
  chantierId: string;
  chantier: string;
  client: string;
};

export function parseMoneyRetentions(value: unknown): MoneyRetentionItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const r = rec(item);
    const retention = parseRetention(r);
    const chantierId = txt(r.chantier_id);
    if (!retention || retention.mode !== "retenue" || !chantierId) return [];
    return [
      { ...retention, chantierId, chantier: txt(r.chantier) ?? "", client: txt(r.client) ?? "" },
    ];
  });
}

/** Total des retenues listées (encore à payer). */
export function retentionsTotalCents(items: readonly { totalCents: number }[]): number {
  return items.reduce((sum, item) => sum + item.totalCents, 0);
}

/**
 * Lignes de l'échéancier annoncé au client sur le devis : la tranche de la réception est nette de
 * la retenue, suivie de la ligne « Retenue de garantie · un an après la réception ».
 */
export function scheduleWithRetention<
  T extends { trigger: string; amountCents: number; percent: number },
>(
  schedule: readonly T[],
  retentionCents: number,
): (T | { trigger: "retenue"; amountCents: number; percent: null })[] {
  if (retentionCents <= 0) return [...schedule];
  return [
    ...schedule.map((tranche) =>
      tranche.trigger === "reception"
        ? { ...tranche, amountCents: Math.max(0, tranche.amountCents - retentionCents) }
        : tranche,
    ),
    { trigger: "retenue" as const, amountCents: retentionCents, percent: null },
  ];
}
