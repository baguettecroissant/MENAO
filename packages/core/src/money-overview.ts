/**
 * Suivi de l'argent de l'artisan (F-87, ADR 0237), agent comptable avancé : lecture défensive de
 * `my_money_overview` (chiffres du mois en cours et du précédent, tranches à encaisser, paiements
 * reçus sans facture), ancienneté d'une tranche due et palier de relance. Montants en centimes
 * (CLAUDE.md règle 5).
 */

import type { PaymentKind } from "./payment";
import { parseMoneyRetentions, type MoneyRetentionItem } from "./retention";

export type MoneyMonth = {
  /** « 2026-11 ». */
  month: string;
  signedQuotes: number;
  signedCents: number;
  collectedCents: number;
  expensesCents: number;
  invoices: number;
};

export type MoneyOpenItem = {
  chantierId: string;
  chantier: string;
  kind: PaymentKind;
  amountCents: number;
  /** Échéance : signature du devis (acompte), démarrage des travaux ou réception (solde). */
  since: string | null;
  /** Le dernier paiement de cette tranche a échoué. */
  failed: boolean;
  /** Dernière relance envoyée au client (ADR 0238), et leur nombre. */
  lastReminder: string | null;
  reminders: number;
  /** Acompte d'un avenant (lot 112 F2) : son avenant et son numéro ; null sinon. */
  amendmentId?: string | null;
  amendmentNumber?: number | null;
};

/**
 * Facture à régler sans relance : facture libre (lot 111 C2a, ADR 0482), sans chantier, ou
 * situation (C2b, ADR 0483), rattachée à son chantier.
 */
export type MoneyOpenInvoice = {
  kind: "libre" | "situation";
  invoiceId: string;
  /** Situation : son chantier et son numéro d'ordre. */
  chantierId: string | null;
  situation: number | null;
  numero: string;
  /** Objet de la facture. */
  title: string;
  client: string;
  /** Reste dû après les avoirs. */
  amountCents: number;
  /** Émission, et date limite de règlement (AAAA-MM-JJ). */
  since: string | null;
  dueOn: string | null;
};

/**
 * Trop-perçu à rembourser au client (lot 112 F2) : avoir émis à la signature d'un avenant, pas
 * encore remboursé. Hors de « à encaisser ».
 */
export type MoneyRefundItem = {
  invoiceId: string;
  /** Numéro de l'avoir (AV-…). */
  numero: string;
  chantierId: string;
  chantier: string;
  amendmentId: string;
  amendmentNumber: number | null;
  client: string;
  amountCents: number;
  since: string | null;
  /** Un paiement par carte via MENAO existe : « Rembourser par carte » possible. */
  canRefundByCard: boolean;
};

/**
 * Virement annoncé par le client (« J'ai fait le virement », lot 113, ADR 0491) : à vérifier par
 * l'artisan, jamais compté comme payé. `dueKey` : la somme due annoncée (`acompte`, `demarrage`,
 * `solde`, `avenant:<id>` ou `situation:<id de la facture>`).
 */
export type MoneyTransferNotice = {
  id: string;
  chantierId: string;
  chantier: string;
  client: string;
  kind: PaymentKind | "situation";
  dueKey: string;
  amendmentNumber: number | null;
  situationNumber: number | null;
  invoiceNumero: string | null;
  amountCents: number;
  announcedAt: string | null;
};

export type MoneyPaidItem = {
  chantierId: string;
  chantier: string;
  kind: PaymentKind;
  amountCents: number;
  paidAt: string | null;
};

export type MoneyOverview = {
  /** La formule comprend l'agent comptable avancé (Premium et Ultimate). */
  included: boolean;
  /** Relances automatiques à J+7, J+15 et J+30 (désactivées par défaut, ADR 0238). */
  autoReminders: boolean;
  current: MoneyMonth;
  previous: MoneyMonth;
  open: MoneyOpenItem[];
  openInvoices: MoneyOpenInvoice[];
  /** Trop-perçus à rembourser (lot 112 F2). */
  refunds: MoneyRefundItem[];
  /** Virements annoncés par les clients, à vérifier (lot 113). */
  transfers: MoneyTransferNotice[];
  /** Retenues de garantie pas encore payées (lot 114), à part de ce qui est à encaisser. */
  retentions: MoneyRetentionItem[];
  withoutInvoice: MoneyPaidItem[];
};

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const cents = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
const str = (value: unknown) => (typeof value === "string" ? value : "");
const kindOf = (value: unknown): PaymentKind =>
  value === "solde" || value === "demarrage" || value === "acompte_avenant" || value === "retenue"
    ? value
    : "acompte";

function month(raw: unknown): MoneyMonth {
  const m = record(raw);
  return {
    month: str(m.mois),
    signedQuotes: cents(m.devis_signes),
    signedCents: cents(m.devis_signes_cents),
    collectedCents: cents(m.encaisse_cents),
    expensesCents: cents(m.depenses_cents),
    invoices: cents(m.factures),
  };
}

export function parseMoneyOverview(raw: unknown): MoneyOverview | null {
  const r = record(raw);
  if (!("mois" in r)) return null;
  const list = (value: unknown) => (Array.isArray(value) ? value.map(record) : []);
  return {
    included: r.inclus === true,
    autoReminders: r.relances_auto === true,
    current: month(r.mois),
    previous: month(r.mois_precedent),
    open: list(r.a_encaisser)
      .filter((item) => str(item.chantier_id))
      .map((item) => ({
        chantierId: str(item.chantier_id),
        chantier: str(item.chantier),
        kind: kindOf(item.tranche),
        amountCents: cents(item.montant_cents),
        since: str(item.depuis) || null,
        failed: item.echec === true,
        lastReminder: str(item.derniere_relance) || null,
        reminders: cents(item.relances),
        amendmentId: str(item.amendment_id) || null,
        amendmentNumber: cents(item.avenant) || null,
      })),
    openInvoices: list(r.a_encaisser)
      .filter(
        (item) =>
          (item.tranche === "libre" || item.tranche === "situation") && str(item.invoice_id),
      )
      .map((item) => ({
        kind: item.tranche === "situation" ? ("situation" as const) : ("libre" as const),
        invoiceId: str(item.invoice_id),
        chantierId: str(item.situation_chantier_id) || null,
        situation: cents(item.situation) || null,
        numero: str(item.numero),
        title: str(item.chantier),
        client: str(item.client),
        amountCents: cents(item.montant_cents),
        since: str(item.depuis) || null,
        dueOn: str(item.echeance) || null,
      })),
    refunds: list(r.a_rembourser)
      .filter((item) => str(item.invoice_id) && str(item.chantier_id))
      .map((item) => ({
        invoiceId: str(item.invoice_id),
        numero: str(item.numero),
        chantierId: str(item.chantier_id),
        chantier: str(item.chantier),
        amendmentId: str(item.amendment_id),
        amendmentNumber: cents(item.avenant) || null,
        client: str(item.client),
        amountCents: cents(item.montant_cents),
        since: str(item.depuis) || null,
        canRefundByCard: item.can_refund_by_card === true,
      })),
    transfers: list(r.virements_annonces)
      .filter((item) => str(item.id) && str(item.chantier_id) && str(item.due_key))
      .map((item) => ({
        id: str(item.id),
        chantierId: str(item.chantier_id),
        chantier: str(item.chantier),
        client: str(item.client),
        kind: item.tranche === "situation" ? ("situation" as const) : kindOf(item.tranche),
        dueKey: str(item.due_key),
        amendmentNumber: cents(item.avenant) || null,
        situationNumber: cents(item.situation) || null,
        invoiceNumero: str(item.numero) || null,
        amountCents: cents(item.montant_cents),
        announcedAt: str(item.le) || null,
      })),
    retentions: parseMoneyRetentions(r.retenues),
    withoutInvoice: list(r.sans_facture)
      .filter((item) => str(item.chantier_id))
      .map((item) => ({
        chantierId: str(item.chantier_id),
        chantier: str(item.chantier),
        kind: kindOf(item.tranche),
        amountCents: cents(item.montant_cents),
        paidAt: str(item.le) || null,
      })),
  };
}

/** Clé de la somme due d'une ligne « à encaisser » (même clé que les virements annoncés). */
export function openItemDueKey(
  item: { kind: PaymentKind; amendmentId?: string | null } | { invoiceId: string },
): string {
  if ("invoiceId" in item) return `situation:${item.invoiceId}`;
  return item.kind === "acompte_avenant" ? `avenant:${item.amendmentId ?? ""}` : item.kind;
}

/** Virement annoncé pour cette ligne « à encaisser » (même chantier, même somme due), s'il y en a un. */
export function transferFor(
  transfers: readonly MoneyTransferNotice[],
  chantierId: string | null,
  dueKey: string,
): MoneyTransferNotice | null {
  return transfers.find((t) => t.chantierId === chantierId && t.dueKey === dueKey) ?? null;
}

/** Total à encaisser, en centimes. */
export function openTotalCents(items: readonly { amountCents: number }[]): number {
  return items.reduce((sum, item) => sum + item.amountCents, 0);
}

/** Tout ce qui est à recevoir : acomptes, soldes, factures libres et situations. */
export function openDues(overview: Pick<MoneyOverview, "open" | "openInvoices">): {
  count: number;
  cents: number;
} {
  const items = [...overview.open, ...overview.openInvoices];
  return { count: items.length, cents: openTotalCents(items) };
}

/** Jours pleins écoulés depuis l'échéance (0 le jour même) ; null si inconnue. */
export function daysSince(since: string | null, now: Date): number | null {
  if (!since) return null;
  const at = Date.parse(since);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.floor((now.getTime() - at) / 86_400_000));
}

/** Paliers des relances (ADR 0237) : J+7, J+15 et J+30 après l'échéance. */
export const MONEY_REMINDER_DAYS = [7, 15, 30] as const;

/** « recent » avant J+7, « a_relancer » ensuite, « en_retard » à partir de J+30. */
export function openItemLevel(days: number | null): "recent" | "a_relancer" | "en_retard" {
  if (days === null || days < MONEY_REMINDER_DAYS[0]) return "recent";
  return days >= MONEY_REMINDER_DAYS[2] ? "en_retard" : "a_relancer";
}

/** « 2026-11 » → « novembre » (ou « novembre 2026 » avec l'année). */
export function moneyMonthLabel(code: string, withYear = false): string {
  const match = /^(\d{4})-(\d{2})$/.exec(code);
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15));
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(date);
}

/** Délai minimal entre deux relances d'un même paiement (mêmes règles en base). */
export const MONEY_REMINDER_GAP_DAYS = 3;

/** Le client peut être relancé maintenant : aucune relance de ce paiement depuis 3 jours. */
export function canRemindNow(lastReminder: string | null, now: Date): boolean {
  if (!lastReminder) return true;
  const at = Date.parse(lastReminder);
  return Number.isNaN(at) || now.getTime() - at >= MONEY_REMINDER_GAP_DAYS * 86_400_000;
}

/** Écarts du mois en cours sur le précédent (maquette du lot 37), en centimes, signés. */
export function moneyMonthDeltas(overview: Pick<MoneyOverview, "current" | "previous">): {
  collectedCents: number;
  signedCents: number;
  expensesCents: number;
} {
  return {
    collectedCents: overview.current.collectedCents - overview.previous.collectedCents,
    signedCents: overview.current.signedCents - overview.previous.signedCents,
    expensesCents: overview.current.expensesCents - overview.previous.expensesCents,
  };
}

/** Paiements en retard (à partir de J+30). */
export function lateOpenCount(items: readonly MoneyOpenItem[], now: Date): number {
  return items.filter((item) => openItemLevel(daysSince(item.since, now)) === "en_retard").length;
}

/**
 * Date du prochain rappel automatique (J+7, J+15 ou J+30 après l'échéance), au format
 * AAAA-MM-JJ ; null sans échéance ou après le dernier palier.
 */
export function nextAutoReminder(since: string | null, now: Date): string | null {
  const days = daysSince(since, now);
  if (days === null || !since) return null;
  const step = MONEY_REMINDER_DAYS.find((d) => d > days);
  if (step === undefined) return null;
  return new Date(Date.parse(since) + step * 86_400_000).toISOString().slice(0, 10);
}
