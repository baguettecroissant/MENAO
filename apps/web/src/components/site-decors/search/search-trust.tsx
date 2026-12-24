import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import factureHaut from "../pro/assets/facture-haut.avif";
import facture from "../pro/assets/facture.avif";
import { ScenePicture } from "../scene-picture";
import "./search-trust.css";

const t = fr.trust;

/** Fin de la page de recherche : un artisan lit la demande sur son téléphone, et nos engagements. */
export function SearchTrust() {
  return (
    <section aria-labelledby="artisans-verifies" className="rt-scene" data-head="ink">
      <ScenePicture
        shot={{ wide: facture, tall: factureHaut }}
        className="rt-picture"
        photoClassName="rt-photo"
      />
      <div className="rt-text">
        <h2 id="artisans-verifies">{frenchSpacing(t.title)}</h2>
        <p className="sd-lead">{frenchSpacing(t.subtitle)}</p>
        <dl>
          {t.stats.map((stat) => (
            <div key={stat.label}>
              <dt>{frenchSpacing(stat.label)}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
