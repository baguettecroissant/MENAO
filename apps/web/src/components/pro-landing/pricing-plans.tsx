import type { PlanCardPoint } from "@menao/core";
import { fr } from "@/i18n/fr";
import { EntryPrice } from "./plans/entry-price";
import { PlanCard } from "./plans/plan-card";
import { YearCalendars } from "./plans/year-calendars";

const t = fr.pro.landing;

/** Une formule du site public, sans montant (F-503, ADR 0662) : les prix sont dans `RatePlan`. */
export type PricingPlan = {
  code: string;
  nom: string;
  accroche: string | null;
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
 * Cartes des formules (F-15, ADR 0200) : des formules tranchées, chaque carte dit ce qu'elle ajoute
 * à la précédente. Le tout accroché à un mur au soleil (F-348) : une caisse à outils, une servante
 * d'atelier, un fourgon équipé. Un seul montant, le prix d'entrée (F-503, ADR 0662), puis le
 * fonctionnement de l'abonnement d'un an (ADR 0383).
 */
export function PricingPlans({
  plans,
  entryCents,
  compact = false,
}: {
  plans: readonly PricingPlan[];
  entryCents: number | null;
  /** Aperçu de la page /pro (ADR 0265) : 3 points par formule, pas d'étapes. */
  compact?: boolean;
}) {
  return (
    <>
      {entryCents !== null && <EntryPrice cents={entryCents} />}
      <div>
        <ul className="pc-list">
          {plans.map((plan, index) => {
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
                agents={points ? null : (plan.agents ?? null)}
                allOf={points ? (previous ? t.allOf(previous.nom) : t.essentials) : null}
                points={compact ? list.filter((point) => !point.absent).slice(0, 3) : list}
              />
            );
          })}
        </ul>
        <p className="pc-note">{t.requests.note}</p>
      </div>
      {!compact && <YearCalendars />}
    </>
  );
}
