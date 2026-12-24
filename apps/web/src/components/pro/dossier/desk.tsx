import tall from "./assets/chemise-haut.avif";
import wide from "./assets/chemise-large.avif";
import "./dossier.css";

/**
 * Le dossier de l'artisan après son inscription (F-348) : une chemise bleue ouverte sur l'établi, à
 * son nom. Elle reste à l'écran, les feuilles du dossier défilent dessus. Les classes `ob-…` et
 * `oc-…` des étapes ne changent d'allure qu'ici : les mêmes écrans, ouverts depuis « Mon
 * entreprise », gardent la leur.
 */
export function DossierDesk({ name }: { name: string | null }) {
  return (
    <div aria-hidden="true" className="ob-desk">
      <picture>
        <source media="(min-width: 64rem) and (min-aspect-ratio: 1/1)" srcSet={wide.src} />
        <img src={tall.src} alt="" fetchPriority="high" />
      </picture>
      {name && <span className="ob-tab" data-name={name} />}
    </div>
  );
}
