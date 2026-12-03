"use client";

import {
  ANNUAL_FREE_MONTHS,
  ENGAGEMENT_MONTHS,
  type LaunchOffer,
  type PlanCardPoint,
  annualPriceCents,
  launchSaving,
  monthlyEquivalentCents,
  strikePriceCents,
} from "@menao/core";
import { CircleCheck, Inbox, Info, Minus, ShieldCheck, Sparkles, Tag } from "lucide-react";
import { useState } from "react";
import { ButtonLink, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.pro.landing;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const price = (cents: number) => euros.format(cents / 100);
const count = new Intl.NumberFormat("fr-FR");

export type PricingPlan = {
  code: string;
  nom: string;
  accroche: string | null;
  monthlyCents: number;
  /** Prix de référence barré pendant l'offre de lancement (`plans.prix_reference_ht_centimes`). */
  referenceCents?: number | null;
  avantages: string[];
  /** Points de la carte (`plans.points`, F-233) : ce que la formule ajoute, et ce qu'elle n'a pas. */
  points?: PlanCardPoint[];
  /** Métiers (null : illimités) et comptes de la formule, sous les demandes. */
  scope?: { trades: number | null; accounts: number } | null;
  ouverte: boolean;
  /** Formule mise en avant (`plans.recommandee`). */
  recommandee: boolean;
  /** Assistants IA inclus, en une ligne (droits `plans.limites.agents`, ADR 0265). */
  agents?: string | null;
  /** Demandes de chantier par mois (plafond), en tête de la carte : la première raison de venir. */
  requests?: number | "illimite" | null;
};

/** Bandeau de l'offre de lancement (F-233, ADR 0431) : places de l'offre et places restantes. */
export function LaunchOfferBanner({ offer }: { offer: LaunchOffer }) {
  return (
    <div className="flex flex-col gap-4 rounded-[1.375rem] bg-[linear-gradient(120deg,#0b1438_0%,#16236e_60%,#2a3fb8_100%)] px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/12">
          <Tag aria-hidden="true" className="size-5" />
        </span>
        <p className="flex flex-col gap-0.5">
          <span className="font-display text-lg font-bold">{t.offer.title}</span>
          <span className="text-sm text-white/80">{t.offer.text(count.format(offer.places))}</span>
        </p>
      </div>
      <div className="flex min-w-48 flex-col gap-1.5">
        <p className="flex items-baseline gap-1.5">
          <span className="font-display text-2xl leading-none font-bold">
            {count.format(offer.remaining)}
          </span>
          <span className="text-sm text-white/80">
            {t.offer.remaining(String(offer.remaining))}
          </span>
        </p>
        <div
          role="img"
          aria-label={t.offer.gauge(count.format(offer.taken), count.format(offer.places))}
          className="h-1.5 overflow-hidden rounded-pill bg-white/20"
        >
          <div
            className="h-full rounded-pill bg-[#7ee2b0]"
            style={{ width: `${Math.max(2, Math.round((offer.remaining / offer.places) * 100))}%` }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Cartes des formules (F-15, ADR 0200) : paiement au mois, ou à l'année payé d'avance avec 2 mois
 * offerts (prix ramené au mois), puis le fonctionnement de l'abonnement d'un an (ADR 0383).
 * Offre de lancement (F-233, ADR 0431, maquette du lot 93) : prix de référence barré et remise,
 * et des formules tranchées : chaque carte dit ce qu'elle ajoute à la précédente.
 */
export function PricingPlans({
  plans,
  offer = null,
  compact = false,
}: {
  plans: PricingPlan[];
  /** Offre de lancement en cours ; sans elle, aucun prix n'est barré. */
  offer?: LaunchOffer | null;
  /** Aperçu de la page /pro (ADR 0265) : pas de choix mois/année, 3 points par formule, pas d'étapes. */
  compact?: boolean;
}) {
  const [yearly, setYearly] = useState(false);
  return (
    <div className="flex flex-col gap-10">
      {offer && <LaunchOfferBanner offer={offer} />}
      {!compact && (
        <div
          role="group"
          aria-label={t.billing.label}
          className="mx-auto inline-flex rounded-pill border border-border bg-background p-1 text-sm font-medium"
        >
          {[false, true].map((isYearly) => (
            <button
              key={String(isYearly)}
              type="button"
              aria-pressed={yearly === isYearly}
              onClick={() => setYearly(isYearly)}
              className="inline-flex min-h-10 items-center gap-2 rounded-pill px-4 text-muted-foreground transition-colors aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {isYearly ? t.billing.yearly : t.billing.monthly}
              {isYearly && (
                <span className="rounded-pill bg-success-soft px-2 py-0.5 text-xs text-success">
                  {t.billing.yearlyBadge(ANNUAL_FREE_MONTHS)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <ul className="grid items-stretch gap-5 pt-3 lg:grid-cols-3">
        {plans.map((plan, index) => {
          const annual = annualPriceCents(plan.monthlyCents);
          const shown = yearly ? monthlyEquivalentCents(annual) : plan.monthlyCents;
          const strike = strikePriceCents(shown, plan.referenceCents, offer);
          const saving = strike ? launchSaving(shown, strike) : null;
          const points = plan.points ?? [];
          const muted = plan.recommandee ? "text-white/75" : "text-muted-foreground";
          const previous = plans[index - 1];
          return (
            <li
              key={plan.code}
              className={`relative flex flex-col gap-5 rounded-hero border p-6 sm:p-7 ${
                // Refonte du lot 19 (ADR 0265) : la formule recommandée en bleu nuit, en relief.
                plan.recommandee
                  ? "border-foreground bg-foreground text-white shadow-raised lg:-translate-y-3"
                  : "border-border bg-surface"
              }`}
            >
              {plan.recommandee && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-pill bg-primary px-3 py-1 text-xs font-bold tracking-wide whitespace-nowrap text-primary-foreground uppercase">
                  {t.recommended}
                </span>
              )}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-2xl font-bold">{plan.nom}</h3>
                  {!plan.ouverte && <StatusBadge tone="neutral">{t.soon}</StatusBadge>}
                </div>
                {plan.accroche && <p className={`text-sm ${muted}`}>{plan.accroche}</p>}
              </div>
              <div className="flex flex-col gap-1.5">
                {/* À l'année : le prix ramené au mois, le montant facturé par an en dessous. */}
                <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  {strike && (
                    <span className={`font-display text-xl font-bold ${muted}`}>
                      <span className="sr-only">{t.offer.insteadOf(price(strike))}. </span>
                      <s aria-hidden="true" className="decoration-2">
                        {price(strike)}
                      </s>
                    </span>
                  )}
                  <span className="font-display text-[2.875rem] leading-none font-bold tracking-tight">
                    {price(shown)}
                  </span>
                  <span className={`text-sm ${muted}`}>{t.perMonth}</span>
                </p>
                {saving && (
                  <p
                    className={`self-start rounded-pill px-2.5 py-1 text-[0.8125rem] font-bold ${
                      plan.recommandee
                        ? "bg-[#7ee2b0]/15 text-[#7ee2b0]"
                        : "bg-success-soft text-success"
                    }`}
                  >
                    {compact
                      ? t.offer.savingShort(saving.percent)
                      : t.offer.saving(saving.percent, price(saving.savingCents))}
                  </p>
                )}
                <p className={`text-sm ${muted}`}>
                  {yearly
                    ? t.billing.yearlyHint(price(annual), ANNUAL_FREE_MONTHS)
                    : t.billing.monthlyHint}
                </p>
                {yearly && (
                  <p
                    className={`text-xs ${plan.recommandee ? "text-white/70" : "text-muted-foreground"}`}
                  >
                    {t.billing.yearlyEngagement(ENGAGEMENT_MONTHS)}
                  </p>
                )}
              </div>
              {/* Les demandes de chantier d'abord (retour de l'utilisateur du 20/11/2026). */}
              {plan.requests != null && (
                <div
                  className={`flex flex-col gap-0.5 rounded-xl px-3.5 py-3 ${
                    plan.recommandee ? "bg-white/12 text-white" : "bg-success-soft text-foreground"
                  }`}
                >
                  <p className="flex items-center gap-2.5 font-display text-[1.0625rem] leading-snug font-bold">
                    <Inbox
                      aria-hidden="true"
                      className={`size-5 shrink-0 ${plan.recommandee ? "text-[#7ee2b0]" : "text-success"}`}
                    />
                    {plan.requests === "illimite"
                      ? t.requests.unlimited
                      : t.requests.limited(plan.requests)}
                  </p>
                  {plan.scope && (
                    <p
                      className={`pl-[1.875rem] text-sm ${plan.recommandee ? "text-white/75" : "text-label"}`}
                    >
                      {t.scope.trades(plan.scope.trades)} · {t.scope.accounts(plan.scope.accounts)}
                    </p>
                  )}
                </div>
              )}
              {points.length === 0 && plan.agents && (
                <p
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-[0.8125rem] font-semibold ${
                    plan.recommandee
                      ? "bg-white/10 text-white"
                      : "bg-primary-soft text-primary-strong"
                  }`}
                >
                  <Sparkles aria-hidden="true" className="size-4 shrink-0" />
                  {plan.agents}
                </p>
              )}
              <div
                className={`flex flex-col gap-3 border-t pt-5 ${plan.recommandee ? "border-white/15" : "border-border"}`}
              >
                {points.length > 0 && (
                  <p
                    className={`text-xs font-bold tracking-[0.06em] uppercase ${plan.recommandee ? "text-white/70" : "text-label"}`}
                  >
                    {previous ? t.allOf(previous.nom) : t.essentials}
                  </p>
                )}
                <ul className="flex flex-col gap-2.5">
                  {points.length > 0
                    ? (compact ? points.filter((point) => !point.absent).slice(0, 3) : points).map(
                        (point) => (
                          <li
                            key={`${point.strong ?? ""}${point.text ?? ""}`}
                            className={`flex items-start gap-2.5 text-sm ${point.absent ? "text-subtle-foreground" : ""}`}
                          >
                            {point.absent ? (
                              <Minus aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                            ) : (
                              <CircleCheck
                                aria-hidden="true"
                                className={`mt-0.5 size-4 shrink-0 ${
                                  plan.recommandee ? "text-[#7ee2b0]" : "text-success"
                                }`}
                              />
                            )}
                            <span className={point.absent ? "line-through" : ""}>
                              {point.absent && <span className="sr-only">{t.notIncluded} </span>}
                              {point.strong && <b className="font-bold">{point.strong}</b>}
                              {point.strong && point.text && !point.text.startsWith(",") ? " " : ""}
                              {point.text}
                            </span>
                          </li>
                        ),
                      )
                    : (compact ? plan.avantages.slice(0, 3) : plan.avantages).map((avantage) => (
                        <li key={avantage} className="flex items-start gap-2.5 text-sm">
                          <CircleCheck
                            aria-hidden="true"
                            className={`mt-0.5 size-4 shrink-0 ${
                              plan.recommandee
                                ? "text-[#7ee2b0]"
                                : plan.ouverte
                                  ? "text-success"
                                  : "text-subtle-foreground"
                            }`}
                          />
                          {avantage}
                        </li>
                      ))}
                </ul>
              </div>
              {plan.ouverte && (
                <div className="mt-auto flex flex-col gap-2">
                  <ButtonLink
                    href="/pro/inscription"
                    size="lg"
                    variant={plan.recommandee ? "primary" : "dark"}
                    block
                  >
                    {t.tryPlan(plan.nom)}
                  </ButtonLink>
                  <p className={`text-center text-[0.8125rem] ${muted}`}>
                    {yearly
                      ? t.thenPriceYearly(price(annual))
                      : t.thenPrice(price(plan.monthlyCents))}
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="-mt-3 text-center text-sm text-muted-foreground">
        {t.requests.note}
        {offer && !compact ? ` ${t.offer.note}` : ""}
      </p>

      {!compact && (
        <section aria-labelledby="abonnement-titre" className="flex flex-col gap-4">
          <h3 id="abonnement-titre" className="font-display text-xl font-bold tracking-tight">
            {t.engagement.title}
          </h3>
          <ol className="grid gap-5 rounded-[1.375rem] border border-border bg-surface p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
            {t.engagement.steps.map((step, i) => (
              <li key={step.title} className="flex flex-col gap-2">
                <span
                  aria-hidden="true"
                  className={`flex size-8 items-center justify-center rounded-full text-sm font-bold ${
                    i === 1 ? "bg-success-soft text-success" : "bg-primary-soft text-primary-strong"
                  }`}
                >
                  {i + 1}
                </span>
                <p className="font-display text-[1.0625rem] font-bold">{step.title}</p>
                <p className="text-sm text-label">{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex gap-3 rounded-[1.375rem] bg-success-soft p-5">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
              <div className="flex flex-col gap-1">
                <p className="font-bold">{t.engagement.stop.title}</p>
                <p className="text-sm text-label">{t.engagement.stop.text}</p>
              </div>
            </div>
            <div className="flex gap-3 rounded-[1.375rem] border border-border bg-surface p-5">
              <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
              <div className="flex flex-col gap-1">
                <p className="font-bold">{t.engagement.year.title}</p>
                <p className="text-sm text-label">{t.engagement.year.text}</p>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
