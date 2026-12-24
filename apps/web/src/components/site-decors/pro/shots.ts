import type { StaticImageData } from "next/image";
import type { Shot } from "@/components/decors/page/shot";
import type { ProFeatureSlug } from "@/lib/site/pro-features";
import acompteCarte from "./assets/acompte-carte.avif";
import acompteHaut from "./assets/acompte-haut.avif";
import acompte from "./assets/acompte.avif";
import dicteeCarte from "./assets/dictee-carte.avif";
import dicteeHaut from "./assets/dictee-haut.avif";
import dictee from "./assets/dictee.avif";
import factureCarte from "./assets/facture-carte.avif";
import factureHaut from "./assets/facture-haut.avif";
import facture from "./assets/facture.avif";
import sonnerieCarte from "./assets/sonnerie-carte.avif";
import sonnerieHaut from "./assets/sonnerie-haut.avif";
import sonnerie from "./assets/sonnerie.avif";

/** Une photo par fonction de l'Espace Pro, dans l'appartement en travaux de la page /pro (F-03). */
export const FEATURE_SHOTS: Record<
  ProFeatureSlug,
  { shot: Shot; card: StaticImageData; wall: string }
> = {
  "logiciel-devis": {
    shot: { wide: dictee, tall: dicteeHaut },
    card: dicteeCarte,
    wall: "206 187 167",
  },
  "secretaire-telephonique": {
    shot: { wide: sonnerie, tall: sonnerieHaut },
    card: sonnerieCarte,
    wall: "212 194 177",
  },
  "acompte-en-ligne": {
    shot: { wide: acompte, tall: acompteHaut },
    card: acompteCarte,
    wall: "205 186 167",
  },
  facturation: {
    shot: { wide: facture, tall: factureHaut },
    card: factureCarte,
    wall: "192 161 135",
  },
};
