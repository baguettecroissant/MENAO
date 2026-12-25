import type { Posters, Still } from "../decors/city/posters";
import posterPhone from "./assets/ville-bandeau-telephone.webp";
import posterTablet from "./assets/ville-bandeau-tablette.webp";
import posterWide from "./assets/ville-bandeau-large.webp";
import phone1 from "./assets/ville-etape-1-telephone.webp";
import tablet1 from "./assets/ville-etape-1-tablette.webp";
import wide1 from "./assets/ville-etape-1-large.webp";
import phone2 from "./assets/ville-etape-2-telephone.webp";
import tablet2 from "./assets/ville-etape-2-tablette.webp";
import wide2 from "./assets/ville-etape-2-large.webp";
import phone3 from "./assets/ville-etape-3-telephone.webp";
import tablet3 from "./assets/ville-etape-3-tablette.webp";
import wide3 from "./assets/ville-etape-3-large.webp";
import phone4 from "./assets/ville-etape-4-telephone.webp";
import tablet4 from "./assets/ville-etape-4-tablette.webp";
import wide4 from "./assets/ville-etape-4-large.webp";
import phone5 from "./assets/ville-etape-5-telephone.webp";
import tablet5 from "./assets/ville-etape-5-tablette.webp";
import wide5 from "./assets/ville-etape-5-large.webp";

/** Première image de l'accueil, selon les proportions de l'écran : la même vue que l'animation. */
export const TOWN_POSTERS: Posters = {
  phone: { src: posterPhone.src, w: 440, h: 920, f: 1540, cy: 670 },
  tablet: { src: posterTablet.src, w: 900, h: 1200, f: 3100, cy: 768 },
  wide: { src: posterWide.src, w: 1960, h: 900, f: 2325, cy: 558 },
};

/** Vues fixes des temps suivants, quand l'animation n'est pas affichée. */
export const TOWN_STILLS: Still[] = [
  { phone: phone1.src, tablet: tablet1.src, wide: wide1.src },
  { phone: phone2.src, tablet: tablet2.src, wide: wide2.src },
  { phone: phone3.src, tablet: tablet3.src, wide: wide3.src },
  { phone: phone4.src, tablet: tablet4.src, wide: wide4.src },
  { phone: phone5.src, tablet: tablet5.src, wide: wide5.src },
];
