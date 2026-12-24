import { ArrowRight } from "lucide-react";
import type { CSSProperties } from "react";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { Headline } from "../../pro-landing/headline";
import { StepsTrack } from "./steps-track";
import "./steps.css";
import { STEP_SHOTS } from "./shots";

const t = fr.pro.landing;

/** Couleurs du haut de l'image au fil des étapes, derrière l'heure sur iPhone. */
const EDGE = "#b1927c #b1927c #b89c85 #cdb8a4 #cfbaa6 #c9ab91 #caac92 #8a5c38 #905736";

/**
 * « De l'inscription au premier chantier » devant une pièce qui avance avec les étapes (F-348) :
 * même cadrage, quatre états, l'un recouvre l'autre au défilement.
 */
export function Steps() {
  const { items } = t.steps;
  return (
    <section aria-labelledby="pro-steps" className="pt-24 lg:pt-40">
      <div className="pl-grow mx-auto max-w-[80rem] px-5 sm:px-10">
        <Headline id="pro-steps" title={t.steps.title} subtitle={t.steps.subtitle} align="center" />
      </div>
      <div className="mt-10 lg:mt-14">
        <StepsTrack count={items.length} edge={EDGE}>
          <div className="ws-stage" data-head="wall" data-solid>
            <div aria-hidden="true" className="ws-picture">
              {STEP_SHOTS.map((shot, k) => (
                <div key={shot.wide.src} className="ws-layer" style={{ "--k": k } as CSSProperties}>
                  <picture>
                    <source media="(min-width: 64rem)" srcSet={shot.wide.src} />
                    <img src={shot.tall.src} alt="" loading="lazy" decoding="async" />
                  </picture>
                </div>
              ))}
            </div>
            <div className="ws-panel">
              <div aria-hidden="true" className="ws-bars">
                {items.map((step, k) => (
                  <span key={step.title} style={{ "--k": k } as CSSProperties} />
                ))}
              </div>
              <ol className="ws-list">
                {items.map((step, k) => (
                  <li key={step.title} style={{ "--k": k } as CSSProperties}>
                    <span className="ws-number font-display">{k + 1}</span>
                    <div>
                      <h3 className="ws-title">{frenchSpacing(step.title)}</h3>
                      <p className="ws-text">{frenchSpacing(step.text)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </StepsTrack>
      </div>
      <div className="mt-10 flex justify-center px-5 lg:mt-14">
        <ButtonLink href="/pro/inscription" size="lg">
          {t.hero.signUp}
          <ArrowRight aria-hidden="true" className="size-4" />
        </ButtonLink>
      </div>
    </section>
  );
}
