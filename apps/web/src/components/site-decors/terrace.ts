import type { Shot } from "../decors/page/shot";
import haut from "./assets/terrasse-nuit-haut.avif";
import large from "./assets/terrasse-nuit-large.avif";

/** La terrasse de l'accueil, la nuit, face à la baie : fin de page, texte dans le ciel. */
export const NIGHT_TERRACE: { shot: Shot; ground: string; layout: "top"; drop: string } = {
  shot: { wide: large, tall: haut },
  ground: "14 20 46",
  layout: "top",
  drop: "22%",
};
