import assistantsTall from "./assets/chantier-assistants-haut.webp";
import assistantsWide from "./assets/chantier-assistants-large.webp";
import step1Tall from "./assets/chantier-etape-1-haut.webp";
import step1Wide from "./assets/chantier-etape-1-large.webp";
import step2Tall from "./assets/chantier-etape-2-haut.webp";
import step2Wide from "./assets/chantier-etape-2-large.webp";
import step3Tall from "./assets/chantier-etape-3-haut.webp";
import step3Wide from "./assets/chantier-etape-3-large.webp";
import step4Tall from "./assets/chantier-etape-4-haut.webp";
import step4Wide from "./assets/chantier-etape-4-large.webp";
import eveningTall from "./assets/chantier-fin-haut.webp";
import eveningWide from "./assets/chantier-fin-large.webp";
import roofsTall from "./assets/ville-assistants-haut.webp";
import roofsWide from "./assets/ville-assistants-large.webp";
import cityTall from "./assets/ville-fin-haut.webp";
import cityWide from "./assets/ville-fin-large.webp";
import type { Shot } from "./shot";

/** Photos partagées par la page /pro, l'accueil et les pages du site (F-348). */
export const SHOTS = {
  /** L'artisan au travail, de dos, dans la pièce en chantier. */
  worker: { wide: assistantsWide, tall: assistantsTall },
  /** La même pièce, le soir, une fois terminée. */
  roomEvening: { wide: eveningWide, tall: eveningTall },
  /** Un chantier en plein ciel, au-dessus de la ville. */
  roofs: { wide: roofsWide, tall: roofsTall },
  /** La ville et la baie, la nuit. */
  cityNight: { wide: cityWide, tall: cityTall },
} satisfies Record<string, Shot>;

/** La pièce, d'une étape à la suivante : même cadrage, quatre états. */
export const STEP_SHOTS: readonly Shot[] = [
  { wide: step1Wide, tall: step1Tall },
  { wide: step2Wide, tall: step2Tall },
  { wide: step3Wide, tall: step3Tall },
  { wide: step4Wide, tall: step4Tall },
];
