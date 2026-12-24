import type { Posters } from "../decors/city/posters";
import posterPhone from "./assets/ville-bandeau-telephone.webp";
import posterTablet from "./assets/ville-bandeau-tablette.webp";
import posterWide from "./assets/ville-bandeau-large.webp";
import tall1 from "./assets/ville-etape-1-haut.webp";
import wide1 from "./assets/ville-etape-1-large.webp";
import tall2 from "./assets/ville-etape-2-haut.webp";
import wide2 from "./assets/ville-etape-2-large.webp";
import tall3 from "./assets/ville-etape-3-haut.webp";
import wide3 from "./assets/ville-etape-3-large.webp";
import tall4 from "./assets/ville-etape-4-haut.webp";
import wide4 from "./assets/ville-etape-4-large.webp";
import tall5 from "./assets/ville-etape-5-haut.webp";
import wide5 from "./assets/ville-etape-5-large.webp";

/** Première image de l'accueil, selon les proportions de l'écran : la même vue que l'animation. */
export const TOWN_POSTERS: Posters = {
  phone: { src: posterPhone.src, w: 440, h: 920, f: 1540, cy: 670 },
  tablet: { src: posterTablet.src, w: 900, h: 1200, f: 3100, cy: 768 },
  wide: { src: posterWide.src, w: 1960, h: 900, f: 2325, cy: 558 },
};

/** Vues fixes des temps suivants, quand l'animation n'est pas affichée. */
export const TOWN_STILLS = [
  { wide: wide1.src, tall: tall1.src },
  { wide: wide2.src, tall: tall2.src },
  { wide: wide3.src, tall: tall3.src },
  { wide: wide4.src, tall: tall4.src },
  { wide: wide5.src, tall: tall5.src },
];
