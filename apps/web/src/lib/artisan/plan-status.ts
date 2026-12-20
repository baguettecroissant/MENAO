import { parisDay, subscriptionTermSummary } from "@menao/core";
import { fr } from "@/i18n/fr";

const t = fr.pro.onboarding.plans;
const day = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });
/** Jour civil (AAAA-MM-JJ) écrit en toutes lettres. */
export const civilDay = (d: string) => day.format(new Date(`${d}T12:00:00Z`));

export type SubscriptionRow = {
  status: string;
  trial_end: string | null;
  current_period_end: string | null;
  engagement_version: string | null;
  essai_demarre_le: string | null;
  arret_effet_le: string | null;
};

/**
 * État de l'abonnement en une phrase (« Essai jusqu'au… », « Active, renouvelée le… ») et ses
 * dates d'engagement (ADR 0383), calculées dans le cœur. Partagé entre « Ma formule »
 * (/pro/entreprise/formule, F-332) et « Mon entreprise » (lot 104, ADR 0447).
 */
export function subscriptionStatus(subscription: SubscriptionRow, today = new Date()) {
  const status = subscription.status as keyof typeof t.status;
  const term = subscriptionTermSummary({
    engaged: Boolean(subscription.engagement_version),
    status: subscription.status,
    trialEnd: subscription.trial_end,
    goLiveAt: subscription.essai_demarre_le,
    stopLastDay: subscription.arret_effet_le,
    today: parisDay(today),
  });
  const label =
    term.phase === "awaitingGoLive"
      ? t.term.awaitingStatus
      : term.phase === "trial"
        ? t.term.trialStatus(civilDay(term.trialLastDay))
        : status === "trialing"
          ? t.status.trialing(
              subscription.trial_end ? day.format(new Date(subscription.trial_end)) : "—",
            )
          : status === "active"
            ? t.status.active(
                subscription.current_period_end
                  ? day.format(new Date(subscription.current_period_end))
                  : "—",
              )
            : t.status[status];
  const short: string = t.statusShort[status] ?? t.statusShort.other ?? "";
  return { status, term, label, short };
}
