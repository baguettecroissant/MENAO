import { Check } from "lucide-react";
import type { CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import type { Shot } from "../decors/page/shot";
import { SearchBox } from "./search-box";

const t = fr.site.cta;

/** Fin de l'accueil (F-01) : le décor du haut de page, le soir, et la recherche une seconde fois. */
export function Closing({
  shot,
  ground,
}: {
  shot: Shot;
  /** Couleur du ciel derrière le texte : trois composantes, « r g b ». */
  ground: string;
}) {
  return (
    <section
      aria-labelledby="home-cta"
      className="hc-scene"
      data-head="light"
      data-layout="top"
      style={{ "--ground": ground } as CSSProperties}
    >
      <div className="hc-picture">
        <picture>
          <source media="(min-width: 64rem) and (min-aspect-ratio: 1/1)" srcSet={shot.wide.src} />
          <img src={shot.tall.src} alt="" loading="lazy" decoding="async" className="hc-photo" />
        </picture>
        <span aria-hidden="true" className="hc-shade" />
      </div>
      <div className="hc-text">
        <h2 id="home-cta" className="hh-title pl-rise">
          {frenchSpacing(t.title)}
        </h2>
        <p className="hh-lead">{frenchSpacing(t.text)}</p>
        <div className="hc-search">
          <SearchBox id="final-q" labelledBy="home-cta" />
        </div>
        <ul className="hc-points">
          {t.reassurance.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <Check aria-hidden="true" strokeWidth={3} className="size-4 text-[#8ff0c2]" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
