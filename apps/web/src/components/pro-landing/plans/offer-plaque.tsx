import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import "./offer-plaque.css";

const t = fr.pro.landing.offer;

/**
 * Offre de lancement (F-233, ADR 0431) sur une plaque émaillée : tarif de la première année payante
 * (ADR 0520), jamais de compteur ni de places restantes (décision de l'utilisateur du 04/12/2026).
 */
export function OfferPlaque() {
  return (
    <div className="op-plaque">
      <p>
        <span className="op-title">{t.title}</span>
        <span className="op-text">{frenchSpacing(t.text)}</span>
      </p>
    </div>
  );
}
