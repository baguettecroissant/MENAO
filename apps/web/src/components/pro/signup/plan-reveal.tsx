"use client";

import {
  ANNUAL_FREE_MONTHS,
  annualPriceCents,
  launchSaving,
  monthlyEquivalentCents,
} from "@menao/core";
import { ArrowRight, Check, Inbox, PhoneCall } from "lucide-react";
import { useState } from "react";
import { BillingSwitch } from "@/components/pro-landing/plans/billing-switch";
import { KITS, KitPhoto } from "@/components/pro-landing/plans/kit-photo";
import type { PricingPlan } from "@/components/pro-landing/pricing-plans";
import { Rolling } from "@/components/pro-landing/rolling";
import { Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import "@/components/pro-landing/landing.css";
import "@/components/site-decors/enamel.css";
import "./plan-reveal.css";

const l = fr.pro.landing;
const t = l.reveal;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const price = (cents: number) => euros.format(cents / 100);

/**
 * « Vos tarifs » (F-503) : premier écran après la création du compte, avant tout document. Les trois
 * prix, ce qu'ils comprennent, et ce que l'artisan paiera, quand, deuxième année comprise.
 */
export function PlanReveal({ plans }: { plans: readonly PricingPlan[] }) {
  const [code, setCode] = useState(
    () => plans.find((plan) => plan.recommandee)?.code ?? plans[0]?.code ?? "",
  );
  const [yearly, setYearly] = useState(false);
  const plan = plans.find((p) => p.code === code) ?? plans[0];
  if (!plan) return null;
  const amount = (p: PricingPlan) =>
    yearly ? monthlyEquivalentCents(annualPriceCents(p.monthlyCents)) : p.monthlyCents;
  const next = plan.referenceCents ?? plan.monthlyCents;
  const due = (cents: number) =>
    yearly ? `${price(annualPriceCents(cents))} HT / an` : `${price(cents)} HT / mois`;

  return (
    <form className="pr-form" onSubmit={(event) => event.preventDefault()}>
      <div className="pr-switch">
        <BillingSwitch yearly={yearly} onChange={setYearly} />
      </div>
      <fieldset>
        <legend className="sr-only">{t.legend}</legend>
        <div className="pr-plans">
          {plans.map((p, i) => {
            const strike =
              !yearly && p.referenceCents && p.referenceCents > p.monthlyCents
                ? p.referenceCents
                : null;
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
                {p.recommandee && <span className="pr-label">{l.recommended}</span>}
                <span aria-hidden="true" className="pr-dot">
                  <Check strokeWidth={3.4} />
                </span>
                <span className="enamel pr-name">{p.nom}</span>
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
                      {(p.points ?? [])
                        .filter((point) => !point.absent)
                        .slice(0, 4)
                        .map((point) => (
                          <span key={`${point.strong ?? ""}${point.text ?? ""}`}>
                            <Check aria-hidden="true" strokeWidth={3} />
                            <span>{point.strong ?? point.text}</span>
                          </span>
                        ))}
                    </span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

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
              value: due(next),
              text: next === plan.monthlyCents ? t.afterSame : t.afterText,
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

      <div data-guide-bar className="pr-bar">
        <div>
          <p>
            <a href="#rappel" className={focusRing}>
              <PhoneCall aria-hidden="true" />
              {t.advisor}
            </a>
            <span>{t.change}</span>
          </p>
          <button type="button" className={`pr-later ${focusRing}`}>
            {t.later}
          </button>
          <Button type="submit" size="lg" block={false} className="rounded-full">
            {t.cta(plan.nom)}
            <ArrowRight aria-hidden="true" className="size-5" />
          </Button>
        </div>
      </div>
    </form>
  );
}
