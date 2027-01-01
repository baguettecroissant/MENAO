"use client";

import {
  ANNUAL_FREE_MONTHS,
  annualPriceCents,
  launchSaving,
  monthlyEquivalentCents,
  type PlanGains,
} from "@menao/core";
import { ArrowDown, ArrowRight, Check, Inbox, PhoneCall } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useActionState, useState } from "react";
import { openSignupHelp } from "@/components/pro/help/signup-help";
import { BillingSwitch } from "@/components/pro-landing/plans/billing-switch";
import { KITS, KitPhoto } from "@/components/pro-landing/plans/kit-photo";
import type { PricingPlan } from "@/components/pro-landing/pricing-plans";
import { Rolling } from "@/components/pro-landing/rolling";
import { Alert, Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { savePlanChoice } from "@/lib/artisan/actions";
import type { FormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import "@/components/pro-landing/landing.css";
import "@/components/site-decors/enamel.css";
import { frenchSpacing } from "@/lib/site/typography";
import { PlanDetails } from "./plan-details";
import "./plan-reveal.css";

const l = fr.pro.landing;
const t = l.reveal;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const price = (cents: number) => euros.format(cents / 100);

/** Une formule avec ses prix (`loadRates`) : jamais sur le site public (F-503, ADR 0662). */
export type RatePlan = PricingPlan & {
  monthlyCents: number;
  /** Prix barré pendant l'offre de lancement ; null sans offre, ou pour Base. */
  strikeCents: number | null;
  /** Dès la deuxième année payante. */
  secondYearCents: number;
  /** Tout ce qu'elle comprend, lu dans le comparatif (F-507). */
  contents: PlanGains;
};

/**
 * « Les formules » (F-503, F-507) : premier écran après la création du compte, avant tout document.
 * Les trois prix, tout ce que chaque formule comprend, et ce que l'artisan paiera, quand, deuxième
 * année comprise. Rien ne se paie ici : la formule retenue est gardée pour « Votre abonnement ».
 */
export function PlanReveal({
  plans,
  chosen,
  yearlyChosen = false,
  laterHref,
}: {
  plans: readonly RatePlan[];
  /** Formule déjà retenue ; sinon celle qui est mise en avant. */
  chosen: string | null;
  yearlyChosen?: boolean;
  laterHref: Route;
}) {
  const [state, action, pending] = useActionState(reachAction<FormState>(savePlanChoice), {});
  const [code, setCode] = useState(
    () =>
      (
        plans.find((plan) => plan.code === chosen) ??
        plans.find((plan) => plan.recommandee) ??
        plans[0]
      )?.code ?? "",
  );
  const [yearly, setYearly] = useState(yearlyChosen);
  const plan = plans.find((p) => p.code === code) ?? plans[0];
  if (!plan) return null;
  const amount = (p: RatePlan) =>
    yearly ? monthlyEquivalentCents(annualPriceCents(p.monthlyCents)) : p.monthlyCents;
  const due = (cents: number) =>
    yearly ? t.perYear(price(annualPriceCents(cents))) : t.perMonth(price(cents));

  return (
    <form action={action} data-signup-demo="plan" className="pr-form">
      <input type="hidden" name="periodicite" value={yearly ? "annuel" : "mensuel"} />
      <div className="pr-switch">
        <BillingSwitch yearly={yearly} onChange={setYearly} />
      </div>
      <fieldset>
        <legend className="sr-only">{t.legend}</legend>
        <div className="pr-plans">
          {plans.map((p, i) => {
            const strike = yearly ? null : p.strikeCents;
            const saving = strike ? launchSaving(p.monthlyCents, strike) : null;
            return (
              <label
                key={p.code}
                className="pr-plan"
                data-featured={p.recommandee || undefined}
                data-on={p.code === code || undefined}
              >
                <input
                  type="radio"
                  name="plan"
                  value={p.code}
                  checked={p.code === code}
                  onChange={() => setCode(p.code)}
                />
                <span className="pr-photo">
                  <KitPhoto kit={KITS[Math.min(i, KITS.length - 1)] ?? "base"} wait={i * 180} />
                </span>
                <span aria-hidden="true" className="pr-dot">
                  <Check strokeWidth={3.4} />
                </span>
                <span className="enamel pr-name">{p.nom}</span>
                {p.recommandee && <span className="pr-label">{l.recommended}</span>}
                <span className="pr-price">
                  <span className="pr-amount">
                    <Rolling value={price(amount(p))} proportional className="pr-now" />
                    <span>{l.perMonth}</span>
                  </span>
                  {strike && saving && (
                    <span className="pr-was">
                      <span className="sr-only">{l.offer.insteadOf(price(strike))} </span>
                      <s aria-hidden="true">{price(strike)}</s>
                      <b>{l.offer.savingShort(saving.percent)}</b>
                    </span>
                  )}
                  {yearly && (
                    <span className="pr-was">
                      {l.billing.yearlyHint(
                        price(annualPriceCents(p.monthlyCents)),
                        ANNUAL_FREE_MONTHS,
                      )}
                    </span>
                  )}
                </span>
                <span className="pr-more">
                  <span>
                    <span className="pr-requests">
                      <Inbox aria-hidden="true" />
                      <span>
                        <b>
                          {p.requests === "illimite"
                            ? l.requests.unlimited
                            : l.requests.limited(p.requests ?? 0)}
                        </b>
                        {p.scope && (
                          <span>
                            {l.scope.trades(p.scope.trades)} · {l.scope.accounts(p.scope.accounts)}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="pr-points">
                      <b>{i > 0 ? l.allOf(plans[i - 1]?.nom ?? "") : l.essentials}</b>
                      {/* La phrase entière (F-507) : le début en gras ne dit rien à un débutant. */}
                      {(p.points ?? [])
                        .filter((point) => !point.absent)
                        .slice(0, 4)
                        .map((point) => (
                          <span key={`${point.strong ?? ""}${point.text ?? ""}`}>
                            <Check aria-hidden="true" strokeWidth={3} />
                            <span>
                              {point.strong && <strong>{point.strong}</strong>}
                              {frenchSpacing(
                                `${point.strong && point.text && !point.text.startsWith(",") ? " " : ""}${point.text ?? ""}`,
                              )}
                            </span>
                          </span>
                        ))}
                    </span>
                    <a href="#detail-formule" className="pr-see" onClick={() => setCode(p.code)}>
                      {t.details.see(p.nom)}
                      <ArrowDown aria-hidden="true" />
                    </a>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <section aria-labelledby="detail-formule" className="pr-detail">
        <header>
          <h2 id="detail-formule">{t.details.title(plan.nom)}</h2>
          <div role="group" aria-label={t.details.tabs} className="pr-tabs">
            {plans.map((p) => (
              <button
                key={p.code}
                type="button"
                aria-pressed={p.code === code}
                onClick={() => setCode(p.code)}
              >
                {p.nom}
              </button>
            ))}
          </div>
        </header>
        <PlanDetails
          key={plan.code}
          plan={plan.nom}
          previous={plans[plans.indexOf(plan) - 1]?.nom ?? null}
          contents={plan.contents}
        />
      </section>

      <section aria-labelledby="quand" className="pr-when">
        <h2 id="quand">{t.when}</h2>
        <ol>
          {[
            { label: t.today, value: t.zero, text: t.todayText },
            { label: t.trial, value: t.zero, text: t.trialText },
            {
              label: t.year,
              value: due(plan.monthlyCents),
              text: yearly ? t.yearAhead : t.yearText,
            },
            {
              label: t.after,
              value: due(plan.secondYearCents),
              text: plan.secondYearCents === plan.monthlyCents ? t.afterSame : t.afterText,
            },
          ].map((step, i) => (
            <li key={step.label} data-free={i < 2 || undefined}>
              <span className="pr-when-label">{step.label}</span>
              <b>{step.value}</b>
              <span className="pr-when-text">{step.text}</span>
            </li>
          ))}
        </ol>
        <p>{l.requests.note}</p>
      </section>

      {state.error && <Alert tone="error">{state.error}</Alert>}

      <div data-guide-bar className="pr-bar">
        <div>
          <p>
            <button type="button" onClick={openSignupHelp} className={`pr-advisor ${focusRing}`}>
              <PhoneCall aria-hidden="true" />
              {t.advisor}
            </button>
            <span>{t.change}</span>
          </p>
          <Link href={laterHref} prefetch={false} className={`pr-later ${focusRing}`}>
            {t.later}
          </Link>
          <Button type="submit" size="lg" block={false} disabled={pending} className="rounded-full">
            {t.cta(plan.nom)}
            <ArrowRight aria-hidden="true" className="size-5" />
          </Button>
        </div>
      </div>
    </form>
  );
}
