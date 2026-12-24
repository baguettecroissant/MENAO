import type { ReactNode } from "react";
import { InView } from "../pro-landing/in-view";
import { RequestDoors } from "../site-decors/contact/request-doors";
import "./artisan-door.css";

/**
 * La porte de l'artisan (F-358), à son nom : on y glisse sa demande. La lettre s'engage dans la fente
 * quand on s'apprête à appuyer (`door-card-cta`), ou quand la porte arrive à l'écran sur téléphone. Le bouton
 * n'est dans la carte que si elle est à côté de la fiche ; sinon c'est la barre du bas qui le porte.
 */
export function ArtisanDoor({ name, children }: { name: string; children: ReactNode }) {
  return (
    <InView amount={0.5} className="door-card">
      <RequestDoors names={[name]} />
      <div className="door-card-text">{children}</div>
    </InView>
  );
}
