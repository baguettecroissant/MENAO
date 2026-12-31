import { TRIAL_DAYS } from "@menao/core";
import { ArrowRight } from "lucide-react";
import type { StaticImageData } from "next/image";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { PlanFacts } from "@/lib/site/pro-plans";
import { frenchSpacing } from "@/lib/site/typography";
import acompte from "../../site-decors/pro/assets/acompte-carte.avif";
import sonnerie from "../../site-decors/pro/assets/sonnerie-carte.avif";
import type { ComparedPlan } from "../plan-comparison";
import demandes from "./assets/demandes.avif";
import devis from "./assets/devis.avif";
import equipe from "./assets/equipe.avif";
import marge from "./assets/marge.avif";
import "./premium-night.css";

const t = fr.pro.landing;
const c = t.compare;
const number = new Intl.NumberFormat("fr-FR");
const TRIAL_MONTHS = Math.round(TRIAL_DAYS / 30);

/**
 * Ce que la formule recommandée ajoute (ADR 0368, F-348) : six tirages photo punaisés sur le mur du
 * soir, sous la lanterne.
 */
export function PremiumNight({
  plan,
  price,
  base,
  added,
  facts,
}: {
  plan: ComparedPlan;
  /** Prix mensuel déjà mis en forme. */
  price: string | null;
  base: ComparedPlan;
  added: number;
  facts: PlanFacts;
}) {
  const h = c.highlights;
  const prints: { image: StaticImageData; at?: string; title: string; text: string }[] = [
    {
      image: sonnerie,
      title: h.secretary.title,
      text: h.secretary.text(number.format(facts.minutes ?? 0)),
    },
    ...(facts.requests && facts.baseRequests
      ? [
          {
            image: demandes,
            at: "100% 40%",
            title: h.requests.title(facts.requests),
            text: h.requests.text(base.nom, facts.baseRequests),
          },
        ]
      : []),
    { image: devis, title: h.quote.title, text: h.quote.text },
    { image: acompte, title: h.money.title, text: h.money.text },
    { image: marge, title: h.margin.title, text: h.margin.text },
    ...(facts.accounts
      ? [{ image: equipe, title: h.team.title, text: h.team.text(facts.accounts) }]
      : []),
  ];
  return (
    <section aria-labelledby="comparatif-ajoute" className="pn-adds">
      <div className="pn-head">
        <div>
          <span className="pc-label pn-label">{c.recommendedBadge}</span>
          <h3 id="comparatif-ajoute" className="pn-title">
            {frenchSpacing(c.adds(plan.nom, base.nom, added))}
          </h3>
          <p className="pn-lead">
            <span className="lg:hidden">{c.swipe}</span>
            <span className="hidden lg:inline">{frenchSpacing(c.addsLead)}</span>
          </p>
        </div>
        <div className="pn-offer">
          {price && (
            <p>
              <b>{price}</b> <span>{t.perMonth}</span>
            </p>
          )}
          {plan.ouverte && (
            <ButtonLink href="/pro/inscription" size="lg" className="pn-button">
              {c.tryPlan(plan.nom, TRIAL_MONTHS)}
              <ArrowRight aria-hidden="true" className="size-[1.125rem]" strokeWidth={2.4} />
            </ButtonLink>
          )}
        </div>
      </div>
      {/* Rangée qui défile sur téléphone : accessible au clavier. */}
      <ul tabIndex={0} aria-labelledby="comparatif-ajoute" className="pn-prints">
        {prints.map(({ image, at, title, text }) => (
          <li key={title} className="pn-print">
            {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
            <img
              src={image.src}
              alt=""
              loading="lazy"
              decoding="async"
              style={at ? { objectPosition: at } : undefined}
            />
            <b>{frenchSpacing(title)}</b>
            <span>{frenchSpacing(text)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
