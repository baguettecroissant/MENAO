/**
 * « Relancer » un devis envoyé, d'un toucher (F-454, ADR 0616). Même règle que la base
 * (artisan_remind_quote) : pas le jour de l'envoi, puis au plus une relance tous les 3 jours,
 * automatique ou à la main.
 */
import { canRemindNow } from "./money-overview";

/** Un jour entre l'envoi et la première relance : le client doit pouvoir le lire. */
export const QUOTE_REMINDER_DELAY_HOURS = 24;

export type QuoteReminderState = "possible" | "trop_tot" | "deja_relance";

export function quoteReminderState(
  quote: { sentAt: string | null; remindedAt: string | null },
  now: Date = new Date(),
): QuoteReminderState {
  if (!canRemindNow(quote.remindedAt, now)) return "deja_relance";
  const sent = Date.parse(quote.sentAt ?? "");
  return Number.isNaN(sent) || now.getTime() - sent < QUOTE_REMINDER_DELAY_HOURS * 3_600_000
    ? "trop_tot"
    : "possible";
}

/** Chantiers où un devis n'attend plus rien, même s'il est resté « envoyé » ou « brouillon ». */
const CLOSED_CHANTIERS = new Set(["annule", "devis_refuse", "cloture"]);
const FOLLOWED = ["revision_demandee", "envoye", "brouillon"];

/** Chantiers dont le client a demandé la modification du devis, tant que rien n'est renvoyé. */
function chantiersToRevise(quotes: readonly { status: string; chantierId: string }[]): Set<string> {
  return new Set(quotes.filter((q) => q.status === "revision_demandee").map((q) => q.chantierId));
}

/**
 * Devis à faire avancer pour que l'argent rentre : d'abord ceux que le client veut faire modifier,
 * puis ceux qui attendent sa réponse, le plus ancien d'abord, enfin les brouillons à terminer. La
 * nouvelle version préparée quand le client demande une modification ne compte pas deux fois.
 */
export function quotesToFollow<
  T extends {
    status: string;
    chantierId: string;
    sentAt: string | null;
    chantierStatus: string | null;
  },
>(quotes: readonly T[]): T[] {
  const time = (q: T) => Date.parse(q.sentAt ?? "") || 0;
  const revising = chantiersToRevise(quotes);
  return quotes
    .filter((q) => FOLLOWED.includes(q.status) && !CLOSED_CHANTIERS.has(q.chantierStatus ?? ""))
    .filter((q) => q.status !== "brouillon" || !revising.has(q.chantierId))
    .sort((a, b) => FOLLOWED.indexOf(a.status) - FOLLOWED.indexOf(b.status) || time(a) - time(b));
}

/**
 * Liste des devis (F-454, ADR 0616) : `toSend` (ce que le client veut faire modifier d'abord, sa
 * nouvelle version si elle est commencée, puis les autres brouillons ; `revising` dit lesquels),
 * `waiting` (le client n'a pas répondu,
 * le plus ancien d'abord), `signed`, puis `past` (refusés, remplacés).
 */
export function quoteGroups<
  T extends { status: string; chantierId: string; sentAt: string | null },
>(
  quotes: readonly T[],
): { toSend: T[]; waiting: T[]; signed: T[]; past: T[]; revising: ReadonlySet<string> } {
  const revising = chantiersToRevise(quotes);
  const drafted = new Set(quotes.filter((q) => q.status === "brouillon").map((q) => q.chantierId));
  const toRevise = quotes.filter(
    (q) => q.status === "revision_demandee" && !drafted.has(q.chantierId),
  );
  const drafts = quotes.filter((q) => q.status === "brouillon");
  const toSend = [
    ...toRevise,
    ...drafts.filter((q) => revising.has(q.chantierId)),
    ...drafts.filter((q) => !revising.has(q.chantierId)),
  ];
  const time = (q: T) => Date.parse(q.sentAt ?? "") || 0;
  const waiting = quotes.filter((q) => q.status === "envoye").sort((a, b) => time(a) - time(b));
  const signed = quotes.filter((q) => q.status === "signe");
  const placed = new Set([...toSend, ...waiting, ...signed]);
  return { toSend, waiting, signed, past: quotes.filter((q) => !placed.has(q)), revising };
}
