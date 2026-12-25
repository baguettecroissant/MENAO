import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import { frenchSpacing, keepTogether } from "@/lib/site/typography";
import { SearchBox } from "./search-box";
import "./story.css";
import { TownScene } from "./town-scene";
import { TradePills } from "./trade-pills";

const t = fr.home;
const steps = fr.site.clientSteps;

/** Textes du récit : la recherche, les quatre étapes, puis la promesse. */
function Beats() {
  return (
    <>
      <section aria-labelledby="home-title" data-beat data-head="light" className="h-svh">
        <div data-fade className="hs-hero text-white">
          <h1 id="home-title" className="hs-title">
            {keepTogether(t.heroTitleStart)}{" "}
            <span className="whitespace-nowrap">{t.heroTitleAccent}</span>
          </h1>
          <p className="hs-lead">
            <strong className="block font-bold">{t.heroFree}</strong>
            {t.heroSubtitle}
          </p>
          <div className="hs-search" data-floor="">
            <SearchBox id="hero-q" live />
            <TradePills />
          </div>
        </div>
      </section>

      {steps.items.map((step, i) => (
        <section
          key={step.title}
          aria-labelledby={`home-step-${i + 1}`}
          data-beat
          data-head="light"
          className="pointer-events-none relative -mt-[25svh] h-[145svh]"
        >
          <div data-hold="">
            <div className="hs-row" data-frame="">
              <div data-fade data-side={i % 2 ? "right" : "left"} className="hs-step text-white">
                <h2 id={`home-step-${i + 1}`} className="hs-subtitle">
                  {frenchSpacing(step.title)}
                </h2>
                <p className="hs-text" data-floor="">
                  {frenchSpacing(step.text)}
                </p>
              </div>
            </div>
          </div>
        </section>
      ))}

      <section
        aria-labelledby="home-steps"
        data-beat
        data-head="light"
        className="pointer-events-none relative -mt-[25svh] h-[145svh]"
      >
        <div data-hold="always">
          <div className="hs-row" data-frame="">
            <div data-fade data-side="end" className="hs-step text-white">
              <h2 id="home-steps" className="hs-subtitle">
                {steps.title}
              </h2>
              <p className="hs-text">{frenchSpacing(steps.subtitle)}</p>
              <div className="hs-actions" data-floor="">
                <Link href="/recherche" className="hs-button group">
                  {steps.cta}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
                <Link href="/comment-ca-marche" className="hs-button-quiet">
                  {steps.more}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

/**
 * Haut de l'accueil (F-348), « de la ville jusque chez vous » : le téléphone est planté sur la
 * promenade. Il recopie la recherche, et trois toits de la ville y répondent dès qu'un métier est
 * reconnu ; au défilement, il s'envole pour montrer les quatre étapes pendant que le jour tombe.
 */
export function TownStory() {
  return (
    <div data-opening="light" data-head="light">
      <TownScene>
        <Beats />
      </TownScene>
    </div>
  );
}
