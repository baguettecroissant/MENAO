import type { PlanCardPoint } from "@menao/core";
import { Inbox, Sparkles } from "lucide-react";
import { ButtonLink, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { PricingPlan } from "../pricing-plans";
import { InView } from "../in-view";
import { Rolling } from "../rolling";
import "../landing.css";
import "../../site-decors/enamel.css";
import { KITS, KitPhoto } from "./kit-photo";
import { PencilStrike, PencilTick } from "./pencil";
import "./plans.css";
import "./plan-card.css";

const t = fr.pro.landing;

/** Montants déjà mis en forme : le calcul reste dans la page des prix. */
export type CardPrice = {
  shown: string;
  strike: string | null;
  saving: string | null;
  /** Sous le prix : prélèvements mensuels, ou montant facturé par an et engagement. */
  hints: readonly string[];
  then: string;
};

/**
 * Carte d'une formule (F-15, F-233, F-348) : l'objet photographié qui s'ouvre, le nom sur sa plaque
 * émaillée, puis le prix, les demandes et ce que la formule ajoute. La formule recommandée est en
 * tôle bleue, comme sa servante d'atelier ; les autres sont sur papier.
 */
export function PlanCard({
  plan,
  index,
  heading: Name,
  price,
  agents,
  points,
  allOf,
}: {
  plan: PricingPlan;
  index: number;
  heading: "h2" | "h3";
  /** Null sur le site public : seul le prix d'entrée s'affiche, sur la plaque (F-503). */
  price: CardPrice | null;
  /** Assistants inclus, en une ligne : seulement pour une formule sans points en base. */
  agents: string | null;
  points: readonly PlanCardPoint[];
  /** « L'essentiel », ou ce que la formule reprend de la précédente. */
  allOf: string | null;
}) {
  const wait = index * 220;
  return (
    <li
      className="pc-card"
      data-featured={plan.recommandee || undefined}
      data-unpriced={price ? undefined : ""}
    >
      <div className="pc-head">
        <KitPhoto kit={KITS[Math.min(index, KITS.length - 1)] ?? "base"} wait={wait} />
        {plan.recommandee && <span className="pc-label">{t.recommended}</span>}
        <Name className="enamel pc-name">{plan.nom}</Name>
      </div>
      <div className="pc-intro">
        {!plan.ouverte && <StatusBadge tone="neutral">{t.soon}</StatusBadge>}
        {plan.accroche && <p>{plan.accroche}</p>}
      </div>
      {price && (
        <InView amount={0.6} className="pc-price">
          <p className="pc-amount">
            {price.strike && (
              <span className="pc-was">
                <span className="sr-only">{t.offer.insteadOf(price.strike)}. </span>
                <s aria-hidden="true">
                  {price.strike}
                  <PencilStrike delay={wait + 500} />
                </s>
              </span>
            )}
            <Rolling value={price.shown} proportional className="pc-now" />
            <span className="pc-unit">{t.perMonth}</span>
          </p>
          {price.saving && <p className="pc-saving">{price.saving}</p>}
          {price.hints.map((hint) => (
            <p key={hint} className="pc-hint">
              {hint}
            </p>
          ))}
        </InView>
      )}
      {/* Les demandes de chantier d'abord (retour de l'utilisateur du 20/11/2026). */}
      {plan.requests != null && (
        <div className="pc-requests">
          <Inbox aria-hidden="true" />
          <p>
            <b>
              {plan.requests === "illimite"
                ? t.requests.unlimited
                : t.requests.limited(plan.requests)}
            </b>
            {plan.scope && (
              <span>
                {t.scope.trades(plan.scope.trades)} · {t.scope.accounts(plan.scope.accounts)}
              </span>
            )}
          </p>
        </div>
      )}
      <InView amount={0.25} className="pc-points">
        {agents && (
          <p className="pc-agents">
            <Sparkles aria-hidden="true" />
            {agents}
          </p>
        )}
        {allOf && <p className="pc-all">{allOf}</p>}
        <ul>
          {points.map((point, i) => (
            <li
              key={`${point.strong ?? ""}${point.text ?? ""}`}
              data-absent={point.absent || undefined}
            >
              {point.absent ? (
                <span aria-hidden="true" className="pc-dash" />
              ) : (
                <PencilTick n={i} delay={200 + i * 130} className="pc-tick" />
              )}
              <span>
                {point.absent && <span className="sr-only">{t.notIncluded} </span>}
                {point.strong && <b>{point.strong}</b>}
                {point.strong && point.text && !point.text.startsWith(",") ? " " : ""}
                {point.text}
              </span>
            </li>
          ))}
        </ul>
      </InView>
      <div className="pc-action">
        {plan.ouverte && (
          <>
            <ButtonLink
              href="/pro/inscription"
              size="lg"
              variant={plan.recommandee ? "primary" : "dark"}
              block
              className={plan.recommandee ? "pc-button" : ""}
            >
              {t.tryPlan(plan.nom)}
            </ButtonLink>
            <p className="pc-hint">{price?.then ?? t.entry.free}</p>
          </>
        )}
      </div>
    </li>
  );
}
