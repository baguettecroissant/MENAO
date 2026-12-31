import { planAddedFeatures, splitPlanComparison, type PlanComparison } from "@menao/core";
import type { CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import type { PlanFacts } from "@/lib/site/pro-plans";
import { frenchSpacing } from "@/lib/site/typography";
import "../site-decors/enamel.css";
import enduit from "../site-decors/wall/assets/enduit.webp";
import "./landing.css";
import nuit from "./plans/assets/nuit.avif";
import nuitHaut from "./plans/assets/nuit-haut.avif";
import "./plans/plan-card.css";
import "./plans/plans.css";
import { PlanList } from "./plans/plan-list";
import { PlanTable } from "./plans/plan-table";
import { PremiumNight } from "./plans/premium-night";
import type { PricingPlan } from "./pricing-plans";

const t = fr.pro.landing;
const c = t.compare;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

export type ComparedPlan = Pick<
  PricingPlan,
  "code" | "nom" | "accroche" | "monthlyCents" | "ouverte" | "recommandee"
>;

/**
 * Comparatif des formules (F-15, ADR 0200 ; repensé par l'ADR 0368, maquette lot 70) : la formule
 * recommandée en avant (« tout Base, plus N fonctions », colonne surlignée, seul bouton plein),
 * seulement ce qui change par défaut et les fonctions communes en pastilles. Sur téléphone, des
 * onglets par formule, la recommandée choisie d'office. Contenu lu en base (`plan_features`),
 * chiffres du bandeau lus dans `plans.limites`.
 * Décor (F-348) : le mur du soir et ses six tirages, puis une grande feuille pour le détail.
 */
export function PlanComparisonTable({
  plans,
  comparison,
  facts,
  priced = true,
}: {
  plans: ComparedPlan[];
  comparison: PlanComparison;
  facts: PlanFacts;
  /** Faux sur le site public (F-503). */
  priced?: boolean;
}) {
  const split = splitPlanComparison(comparison);
  const recIndex = plans.findIndex((plan) => plan.recommandee);
  const rec = recIndex >= 0 ? plans[recIndex] : undefined;
  const base = plans[0];
  const added = rec && base && recIndex > 0 ? planAddedFeatures(comparison, 0, recIndex) : 0;

  return (
    <section aria-labelledby="comparatif-formules">
      <div
        className="pn-wall"
        data-head="light"
        style={{ "--plaster": `url(${enduit.src})` } as CSSProperties}
      >
        <picture className="pn-photo">
          <source media="(min-width: 64rem)" srcSet={nuit.src} />
          {}
          <img src={nuitHaut.src} alt="" loading="lazy" decoding="async" />
        </picture>
        <div className="pl-grow pn-wrap">
          <div className="pn-words">
            <p className="pn-eyebrow">{c.eyebrow}</p>
            <h2 id="comparatif-formules" className="fo-title">
              {frenchSpacing(c.heading)}
            </h2>
            <p className="pn-lead hidden lg:block">{frenchSpacing(c.lead)}</p>
          </div>
          {rec && base && added > 0 && (
            <PremiumNight
              plan={rec}
              price={priced ? euros.format(rec.monthlyCents / 100) : null}
              base={base}
              added={added}
              facts={facts}
            />
          )}
        </div>
      </div>
      <div className="pl-grow pt-room">
        {/* Ordinateur : le tableau complet ; téléphone : une formule à la fois. */}
        <PlanTable
          plans={plans}
          priced={priced}
          recIndex={recIndex}
          groups={comparison}
          diffCount={split.total - split.common.length}
          commonCount={split.common.length}
        />
        <PlanList
          plans={plans}
          priced={priced}
          recIndex={recIndex}
          groups={split.differences}
          common={split.common}
        />
        <p className="pt-note">{t.plansNote}</p>
      </div>
    </section>
  );
}
