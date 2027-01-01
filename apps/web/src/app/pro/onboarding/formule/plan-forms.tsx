"use client";

import {
  ANNUAL_FREE_MONTHS,
  ENGAGEMENT_MONTHS,
  annualPriceCents,
  sepaDebitAllowed,
  subscriptionPaymentTtcCents,
  type PlanGains,
} from "@menao/core";
import { ArrowRight, CalendarDays, ChevronDown, CreditCard, Landmark } from "lucide-react";
import { useActionState, useState } from "react";
import { Alert, Button, focusRing, inputClasses } from "@/components/ui";
import { PlanDetails } from "@/components/pro/signup/plan-details";
import { KITS, KitPhoto } from "@/components/pro-landing/plans/kit-photo";
import { fr } from "@/i18n/fr";
import { openBillingPortal, prepareContract } from "@/lib/artisan/actions";
import { initialFormState, type FormState } from "@/lib/auth/form";
import type { FreeMonthsCalendar } from "@/lib/launch";
import { reachAction } from "@/lib/reach-server";

const t = fr.pro.onboarding.plans;

const c = t.checkout;
const euros = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export type CheckoutPlan = {
  code: string;
  nom: string;
  accroche: string | null;
  monthlyCents: number;
  /** Prix mensuel dès la deuxième année payante (contrat, article 7.3). */
  secondYearCents: number;
  /** Prix de référence barré pendant l'offre de lancement (ADR 0431) ; null : rien à barrer. */
  strikeCents?: number | null;
  /** Formule mise en avant (`plans.recommandee`) : encadré vert et badge. */
  featured: boolean;
  /** Tout ce qu'elle comprend (F-507). */
  contents?: PlanGains | null;
  /** Demandes de chantier par mois (plafond), sous le nom de la formule. */
  requests: number | "illimite" | null;
};

/**
 * Formule et paiement (F-184, ADR 0383 ; F-336, ADR 0519, maquette du lot 125) : formule, rythme,
 * prélèvement (déjà choisi) ou carte, calendrier. L'engagement s'accepte à la page suivante, avec le
 * contrat (F-337, ADR 0520) ; l'IBAN ou la carte se saisit ensuite.
 */
export function PlanCheckout({
  plans,
  defaultCode,
  defaultYearly = false,
  picked = false,
  offerPlaces = null,
  calendar = null,
}: {
  plans: CheckoutPlan[];
  defaultCode: string | null;
  /** Rythme déjà choisi sur « Voici vos tarifs » (F-503). */
  defaultYearly?: boolean;
  /** Formule déjà choisie avec les tarifs (F-507) : résumée en une ligne, avec « Changer ». */
  picked?: boolean;
  /** Places de l'offre de lancement en cours (ADR 0431) ; null sans offre. */
  offerPlaces?: number | null;
  /** MENAO pas encore ouvert : dates du début de la gratuité et du premier paiement, au plus tôt. */
  calendar?: FreeMonthsCalendar | null;
}) {
  const [state, action, pending] = useActionState(
    reachAction<FormState>(prepareContract),
    initialFormState,
  );
  const [code, setCode] = useState(defaultCode ?? plans[0]?.code ?? "");
  const [yearly, setYearly] = useState(defaultYearly);
  const [card, setCard] = useState(false);
  const [withCode, setWithCode] = useState(false);
  const [choosing, setChoosing] = useState(!picked);
  const plan = plans.find((p) => p.code === code) ?? plans[0];
  const period = yearly ? "annuel" : "mensuel";
  const debitAllowed = !plan || sepaDebitAllowed(plan.monthlyCents, period);
  const byCard = card || !debitAllowed;
  const ttc = plan
    ? euros.format(subscriptionPaymentTtcCents(plan.monthlyCents, period) / 100)
    : "—";
  return (
    <form
      action={action}
      data-signup-demo="plan"
      className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_25rem]"
    >
      <div className="ob-sheet ob-pad flex flex-col gap-4">
        {!choosing && plan ? (
          <PickedPlan
            plan={plan}
            index={plans.indexOf(plan)}
            previous={plans[plans.indexOf(plan) - 1]?.nom ?? null}
            yearly={yearly}
            offer={offerPlaces !== null}
            onChange={() => setChoosing(true)}
          />
        ) : (
          <>
            <fieldset className="flex flex-col gap-2.5">
              <legend className="sr-only">{c.planLegend}</legend>
              {plans.map((p) => (
                <label
                  key={p.code}
                  className={`relative flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-3.5 ${
                    p.featured
                      ? `mt-2.5 border-[2.5px] border-success bg-success-soft/50 pt-5 ${code === p.code ? "shadow-card" : ""}`
                      : code === p.code
                        ? "border-2 border-primary bg-surface"
                        : "border border-border bg-surface"
                  } has-focus-visible:ring-2 has-focus-visible:ring-primary`}
                >
                  {/* Formule mise en avant (retour de l'utilisateur du 20/11/2026). */}
                  {p.featured && (
                    <span className="absolute -top-3 left-4 rounded-chip bg-success px-2.5 py-1 text-xs font-bold text-white">
                      {c.featured}
                    </span>
                  )}
                  <input
                    type="radio"
                    name="plan"
                    value={p.code}
                    checked={code === p.code}
                    onChange={() => setCode(p.code)}
                    className={`size-5 shrink-0 ${p.featured ? "accent-success" : "accent-primary"}`}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[0.96875rem] font-bold">{p.nom}</span>
                    {p.requests != null ? (
                      <span className="text-sm font-semibold text-foreground">
                        {p.requests === "illimite"
                          ? c.requestsUnlimited
                          : c.requestsLimited(p.requests)}
                      </span>
                    ) : (
                      p.accroche && <span className="text-sm text-label">{p.accroche}</span>
                    )}
                  </span>
                  <span className="flex flex-col items-end">
                    {!yearly && p.strikeCents != null && (
                      <span className="text-xs text-label">
                        <span className="sr-only">
                          {fr.pro.landing.offer.insteadOf(
                            c.priceMonth(euros.format(p.strikeCents / 100)),
                          )}
                          .{" "}
                        </span>
                        <s aria-hidden="true">{c.priceMonth(euros.format(p.strikeCents / 100))}</s>
                      </span>
                    )}
                    <span className="font-bold whitespace-nowrap">
                      {yearly
                        ? c.priceYear(euros.format(annualPriceCents(p.monthlyCents) / 100))
                        : c.priceMonth(euros.format(p.monthlyCents / 100))}
                    </span>
                    <span className="text-xs text-label">{c.ht}</span>
                    <span className="max-w-32 text-xs font-semibold text-foreground sm:max-w-none">
                      {!yearly && p.secondYearCents === p.monthlyCents
                        ? c.secondYearSame
                        : c.secondYear(euros.format(p.secondYearCents / 100))}
                    </span>
                  </span>
                </label>
              ))}
              <p className="text-[0.8125rem] text-label">{c.requestsNote}</p>
              {offerPlaces !== null && (
                <p className="text-[0.8125rem] font-semibold text-success">
                  {fr.pro.landing.offer.title} : {fr.pro.landing.offer.text}
                </p>
              )}
            </fieldset>
            <fieldset className="flex gap-1 rounded-pill bg-border/60 p-1">
              <legend className="sr-only">{c.periodLegend}</legend>
              {[false, true].map((isYearly) => (
                <label
                  key={String(isYearly)}
                  className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-pill px-2 text-center text-sm font-bold ${
                    yearly === isYearly ? "bg-surface text-foreground shadow-card" : "text-label"
                  } has-focus-visible:ring-2 has-focus-visible:ring-primary`}
                >
                  <input
                    type="radio"
                    name="periodicite"
                    value={isYearly ? "annuel" : "mensuel"}
                    checked={yearly === isYearly}
                    onChange={() => setYearly(isYearly)}
                    className="sr-only"
                  />
                  {isYearly ? c.yearly(ANNUAL_FREE_MONTHS) : c.monthly}
                </label>
              ))}
            </fieldset>
          </>
        )}
        <section
          aria-labelledby="calendrier"
          className="flex flex-col rounded-2xl border border-border bg-surface px-4 py-1.5"
        >
          <h2
            id="calendrier"
            className="flex items-center gap-2 pt-2.5 pb-1 text-xs font-bold tracking-[0.06em] text-label uppercase"
          >
            <CalendarDays aria-hidden="true" className="size-4" />
            {c.calendarTitle}
          </h2>
          <dl className="flex flex-col text-sm">
            {[
              [c.trial, calendar ? c.trialFrom(calendar.opening) : c.trialValue, "font-semibold"],
              [
                c.first,
                calendar ? c.firstFrom(calendar.firstPayment, ttc) : c.firstValue(ttc),
                "font-semibold",
              ],
              [
                c.then,
                plan
                  ? yearly
                    ? c.thenYearly(euros.format(annualPriceCents(plan.monthlyCents) / 100))
                    : c.thenMonthly(euros.format(plan.monthlyCents / 100), ENGAGEMENT_MONTHS)
                  : "—",
                "font-semibold",
              ],
              // Formule résumée : le prix de la deuxième année, écrit sinon sous chaque formule.
              ...(!choosing && plan
                ? [
                    [
                      c.nextYears,
                      !yearly && plan.secondYearCents === plan.monthlyCents
                        ? c.nextYearsSame
                        : yearly
                          ? c.priceYearHt(
                              euros.format(annualPriceCents(plan.secondYearCents) / 100),
                            )
                          : c.priceMonthHt(euros.format(plan.secondYearCents / 100)),
                      "font-semibold",
                    ],
                  ]
                : []),
            ].map(([label, value, weight], i) => (
              <div
                key={label}
                className={`flex justify-between gap-3 py-2.5 ${i > 0 ? "border-t border-border" : ""}`}
              >
                <dt className="text-label">{label}</dt>
                <dd className={`text-right ${weight}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        {withCode ? (
          <label className="flex max-w-xs flex-col gap-1.5 text-sm font-semibold">
            {c.codeLabel}
            <input
              name="code"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={60}
              className={inputClasses}
            />
          </label>
        ) : (
          <button
            type="button"
            onClick={() => setWithCode(true)}
            className={`min-h-touch self-start rounded-sm text-sm font-bold text-primary-strong ${focusRing}`}
          >
            {c.codeToggle}
          </button>
        )}
      </div>
      <div className="ob-sheet ob-pad flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2.5">
          <legend className="pb-2.5 text-[0.96875rem] font-bold">{c.methodLegend}</legend>
          <label
            className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 has-focus-visible:ring-2 has-focus-visible:ring-primary ${
              byCard
                ? "border border-border bg-surface"
                : "border-2 border-primary bg-primary-softer"
            } ${debitAllowed ? "cursor-pointer" : "cursor-not-allowed"}`}
          >
            <input
              type="radio"
              name="moyen"
              value="prelevement"
              checked={!byCard}
              disabled={!debitAllowed}
              onChange={() => setCard(false)}
              className="size-5 shrink-0 accent-primary"
            />
            <Landmark aria-hidden="true" className="size-6 shrink-0 text-primary-strong" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2 text-[0.96875rem] font-bold">
                {c.debit}
                {debitAllowed && (
                  <span className="rounded-chip bg-success-soft px-2 py-0.5 text-xs font-bold text-success">
                    {c.debitBadge}
                  </span>
                )}
              </span>
              <span className="text-[0.8125rem] text-label">
                {debitAllowed ? c.debitText : c.debitLimit}
              </span>
            </span>
          </label>
          <label
            className={`flex min-h-13 cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5 has-focus-visible:ring-2 has-focus-visible:ring-primary ${
              byCard ? "border-2 border-primary bg-primary-softer" : "border border-border"
            }`}
          >
            <input
              type="radio"
              name="moyen"
              value="carte"
              checked={byCard}
              onChange={() => setCard(true)}
              className="size-5 shrink-0 accent-primary"
            />
            <CreditCard aria-hidden="true" className="size-6 shrink-0 text-label" />
            <span className={byCard ? "text-[0.96875rem] font-bold" : "text-sm text-label"}>
              {c.card}
            </span>
          </label>
        </fieldset>
        <p className="text-sm text-label">{c.refused}</p>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <Button type="submit" size="lg" disabled={pending || !plan}>
          <ArrowRight aria-hidden="true" className="size-5" />
          {c.submitContract}
        </Button>
      </div>
    </form>
  );
}

/** La formule retenue avec les tarifs, rappelée en une ligne (F-507) : le choix ne se refait pas. */
function PickedPlan({
  plan,
  index,
  previous,
  yearly,
  offer,
  onChange,
}: {
  plan: CheckoutPlan;
  /** Rang de la formule : sa photo, la même que sur l'écran des tarifs. */
  index: number;
  /** Formule juste en dessous, que celle-ci complète. */
  previous: string | null;
  yearly: boolean;
  offer: boolean;
  onChange: () => void;
}) {
  const strike = yearly ? null : plan.strikeCents;
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="ma-formule" className="flex flex-col gap-3">
      <input type="hidden" name="plan" value={plan.code} />
      <input type="hidden" name="periodicite" value={yearly ? "annuel" : "mensuel"} />
      <div className="flex items-start gap-4 sm:items-center">
        <span className="w-24 shrink-0 overflow-hidden rounded-2xl sm:w-32">
          <KitPhoto kit={KITS[Math.min(Math.max(index, 0), KITS.length - 1)] ?? "base"} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-sm font-semibold text-label">{c.planLegend}</span>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
            <h2
              id="ma-formule"
              className="font-display text-[1.75rem] leading-none font-bold tracking-tight"
            >
              {plan.nom}
            </h2>
            <p className="font-bold">
              {strike != null && (
                <>
                  <span className="sr-only">
                    {fr.pro.landing.offer.insteadOf(c.priceMonth(euros.format(strike / 100)))}{" "}
                  </span>
                  <s aria-hidden="true" className="mr-2 text-sm font-normal text-label">
                    {euros.format(strike / 100)} €
                  </s>
                </>
              )}
              {yearly
                ? c.priceYear(euros.format(annualPriceCents(plan.monthlyCents) / 100))
                : c.priceMonth(euros.format(plan.monthlyCents / 100))}{" "}
              <span className="text-xs font-normal whitespace-nowrap text-label">{c.ht}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p className="text-sm text-label">
              {plan.requests === "illimite"
                ? c.requestsUnlimited
                : plan.requests !== null
                  ? c.requestsLimited(plan.requests)
                  : plan.accroche}
            </p>
            <button
              type="button"
              onClick={onChange}
              className={`min-h-touch rounded-sm text-sm font-bold text-primary-strong underline-offset-2 hover:underline ${focusRing}`}
            >
              {c.change}
            </button>
          </div>
        </div>
      </div>
      {plan.contents && (
        <div className="flex flex-col gap-4 border-y border-border py-1">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className={`flex min-h-12 items-center justify-between gap-3 rounded-sm text-left text-[0.9375rem] font-bold text-primary-strong ${focusRing}`}
          >
            {open ? c.contentsHide : c.contents}
            <ChevronDown
              aria-hidden="true"
              className={`size-5 shrink-0 ${open ? "rotate-180" : ""}`}
            />
          </button>
          {open && <PlanDetails plan={plan.nom} previous={previous} contents={plan.contents} />}
        </div>
      )}
      <p className="text-[0.8125rem] text-label">{c.requestsNote}</p>
      {offer && plan.strikeCents !== null && (
        <p className="text-[0.8125rem] font-semibold text-success">
          {fr.pro.landing.offer.title} : {fr.pro.landing.offer.text}
        </p>
      )}
    </section>
  );
}

export function ManageSubscription() {
  const [state, action, pending] = useActionState(reachAction<FormState>(openBillingPortal), {});
  return (
    <form action={action} className="flex flex-col gap-2">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Button type="submit" variant="secondary" block={false} disabled={pending}>
        <CreditCard aria-hidden="true" className="size-4" />
        {t.manage}
      </Button>
    </form>
  );
}
