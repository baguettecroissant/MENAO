import {
  availableStep,
  type BalancePayout,
  type ConnectBalance,
  payoutHeadline,
  shortClient,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { formatCentsSigned, formatDayNear } from "@/lib/format";

const t = fr.proLive.balance;

/** Montant qui ne se coupe jamais en bout de ligne. */
export const euros = (cents: number) => formatCentsSigned(cents).replace(/\s/g, "\u00a0");
/** « lundi 4 janvier », jour de Paris rendu par Stripe (AAAA-MM-JJ). */
export const dayOf = (iso: string) => formatDayNear(`${iso}T12:00:00Z`);
export const weekday = (anchor: string | null) =>
  fr.pro.onboarding.connect.overview.weekdays[anchor ?? "monday"] ?? "lundi";

export function pendingHint(b: ConnectBalance): string {
  if (b.pendingCents < 0) return t.paidBack;
  if (b.pendingCents === 0) return t.paidNone;
  return b.pendingOn ? t.paidOn(dayOf(b.pendingOn), b.pendingMore) : t.paidSoon;
}

export function availableHint(b: ConnectBalance): string {
  const step = availableStep(b);
  if (step === "weekly") return t.leaves(weekday(b.schedule?.weeklyAnchor ?? null));
  if (step === "monthly") {
    return t.leaves(t.on.monthly(b.schedule?.monthlyAnchor ?? 1).toLowerCase());
  }
  return t.availableStep[step]!;
}

/** Titre et sous-titre d'un virement : le client et son chantier, ou les noms. */
export function payoutTitle(payout: BalancePayout): { title: string; detail: string | null } {
  const head = payoutHeadline(payout);
  if (!head) {
    return payout.automatic
      ? { title: t.transfer, detail: null }
      : { title: t.asked, detail: t.askedDetail };
  }
  if (head.count === 1) return { title: head.clients[0] ?? t.line.paiement!, detail: head.title };
  return {
    title: t.payments(head.count),
    detail: head.clients.length ? head.clients.map(shortClient).join(", ") : head.title,
  };
}
