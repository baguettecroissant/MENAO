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
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { BillingSwitch } from "./plans/billing-switch";
import { EntryPrice } from "./plans/entry-price";
import { OfferPlaque } from "./plans/offer-plaque";
import { PlanCard } from "./plans/plan-card";
import { YearCalendars } from "./plans/year-calendars";

const t = fr.pro.landing;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const price = (cents: number) => euros.format(cents / 100);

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

/**
 * Cartes des formules (F-15, ADR 0200) : paiement au mois, ou à l'année payé d'avance avec 1 mois
 * offert (prix ramené au mois), puis le fonctionnement de l'abonnement d'un an (ADR 0383).
 * Offre de lancement (F-233, ADR 0431, maquette du lot 93) : prix de référence barré et remise,
 * et des formules tranchées : chaque carte dit ce qu'elle ajoute à la précédente. Le tout accroché
 * à un mur au soleil (F-348) : une caisse à outils, une servante d'atelier, un fourgon équipé.
 */
export function PricingPlans({
  plans,
  offer = null,
  compact = false,
  priced = true,
}: {
  plans: PricingPlan[];
  /** Offre de lancement en cours ; sans elle, aucun prix n'est barré. */
  offer?: LaunchOffer | null;
  /** Aperçu de la page /pro (ADR 0265) : pas de choix mois/année, 3 points par formule, pas d'étapes. */
  compact?: boolean;
  /** Faux sur le site public (F-503) : le prix d'entrée seulement, aucun montant par formule. */
  priced?: boolean;
}) {
  const [yearly, setYearly] = useState(false);
  return (
    <>
      {priced && offer && <OfferPlaque />}
      {!priced && plans[0] && <EntryPrice amount={price(plans[0].monthlyCents)} />}
      {priced && !compact && <BillingSwitch yearly={yearly} onChange={setYearly} />}
      <div>
        <ul className="pc-list">
          {plans.map((plan, index) => {
            const annual = annualPriceCents(plan.monthlyCents);
            const shown = yearly ? monthlyEquivalentCents(annual) : plan.monthlyCents;
            const strike = strikePriceCents(shown, plan.referenceCents, offer);
            const saving = strike ? launchSaving(shown, strike) : null;
            const previous = plans[index - 1];
            const points = plan.points?.length ? plan.points : null;
            // Sans points en base : les avantages, et la ligne des assistants.
            const list =
              points ?? plan.avantages.map((text) => ({ strong: null, text, absent: false }));
            return (
              <PlanCard
                key={plan.code}
                plan={plan}
                index={index}
                heading={compact ? "h3" : "h2"}
                price={
                  !priced
                    ? null
                    : {
                        shown: price(shown),
                        strike: strike ? price(strike) : null,
                        saving: saving
                          ? compact
                            ? t.offer.savingShort(saving.percent)
                            : t.offer.saving(saving.percent, price(saving.savingCents))
                          : null,
                        // À l'année : le prix ramené au mois, le montant facturé par an en dessous.
                        hints: yearly
                          ? [
                              t.billing.yearlyHint(price(annual), ANNUAL_FREE_MONTHS),
                              t.billing.yearlyEngagement(ENGAGEMENT_MONTHS),
                            ]
                          : [t.billing.monthlyHint],
                        then: yearly
                          ? t.thenPriceYearly(price(annual))
                          : t.thenPrice(price(plan.monthlyCents)),
                      }
                }
                agents={points ? null : (plan.agents ?? null)}
                allOf={points ? (previous ? t.allOf(previous.nom) : t.essentials) : null}
                points={compact ? list.filter((point) => !point.absent).slice(0, 3) : list}
              />
            );
          })}
        </ul>
        <p className="pc-note">
          {t.requests.note}
          {priced && offer && !compact ? ` ${t.offer.note}` : ""}
        </p>
      </div>
      {!compact && <YearCalendars />}
    </>
  );
}
