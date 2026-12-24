import chantierLarge from "../decors/page/assets/chantier-assistants-large.webp";
import type { Shot } from "../decors/page/shot";
import palierHaut from "../home-decors/assets/palier-haut.webp";
import palierLarge from "../home-decors/assets/palier-large.webp";
import nuitHaut from "./assets/bain-nuit-haut.avif";
import nuitLarge from "./assets/bain-nuit-large.avif";
import porteNuitHaut from "./assets/porte-nuit-haut.avif";
import porteNuitLarge from "./assets/porte-nuit-large.avif";
import posePlanHaut from "./assets/pose-plan-haut.avif";
import posePlanLarge from "./assets/pose-plan-large.avif";
import poseHaut from "./assets/pose-haut.avif";
import rueNuitHaut from "./assets/rue-nuit-haut.avif";
import rueNuitLarge from "./assets/rue-nuit-large.avif";
import sonnerHaut from "./assets/sonner-haut.avif";
import sonnerLarge from "./assets/sonner-large.avif";

/** Un artisan sur son chantier, le mur libre à gauche : le décor de la page /pro. */
export const SITE: Shot = { wide: chantierLarge, tall: poseHaut };

/** Poignée de main sur le palier, à la fin des travaux : les garanties de l'accueil. */
export const HANDSHAKE: Shot = { wide: palierLarge, tall: palierHaut };

/** La salle de bain de « Comment ça marche », le soir. */
export const NIGHT_BATH = { shot: { wide: nuitLarge, tall: nuitHaut }, ground: "62 39 21" };

/** La porte des garanties, le soir. */
export const NIGHT_DOOR = {
  shot: { wide: porteNuitLarge, tall: porteNuitHaut },
  ground: "47 34 31",
};

/** Une porte ouverte dans la rue des métiers, la nuit. */
export const NIGHT_STREET = {
  shot: { wide: rueNuitLarge, tall: rueNuitHaut },
  ground: "34 24 22",
};

/** On sonne à l'interphone des questions, le soir. */
export const RINGING = {
  shot: { wide: sonnerLarge, tall: sonnerHaut },
  ground: "38 15 8",
};

/** L'artisan de /pro, cadré de plus près sur téléphone, et le même en dessin d'architecte. */
export const FITTING = {
  shot: { wide: chantierLarge, tall: poseHaut },
  drawing: { wide: posePlanLarge, tall: posePlanHaut },
  wall: "204 187 171",
};
