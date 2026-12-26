import { cardObject, type CardObject } from "@menao/core";
import creuxCarreleur from "./assets/creux-carreleur.webp";
import creuxCasque from "./assets/creux-casque.webp";
import creuxClimaticien from "./assets/creux-climaticien.webp";
import creuxCouvreur from "./assets/creux-couvreur.webp";
import creuxElectricien from "./assets/creux-electricien.webp";
import creuxEtancheur from "./assets/creux-etancheur.webp";
import creuxFacadier from "./assets/creux-facadier.webp";
import creuxMacon from "./assets/creux-macon.webp";
import creuxMenuisier from "./assets/creux-menuisier.webp";
import creuxPaysagiste from "./assets/creux-paysagiste.webp";
import creuxPeintre from "./assets/creux-peintre.webp";
import creuxPlaquiste from "./assets/creux-plaquiste.webp";
import creuxPlombier from "./assets/creux-plombier.webp";
import creuxSerrurier from "./assets/creux-serrurier.webp";
import creuxTerrassier from "./assets/creux-terrassier.webp";
import nuitCarreleur from "./assets/nuit-carreleur.webp";
import nuitCasque from "./assets/nuit-casque.webp";
import nuitClimaticien from "./assets/nuit-climaticien.webp";
import nuitCouvreur from "./assets/nuit-couvreur.webp";
import nuitElectricien from "./assets/nuit-electricien.webp";
import nuitEtancheur from "./assets/nuit-etancheur.webp";
import nuitFacadier from "./assets/nuit-facadier.webp";
import nuitMacon from "./assets/nuit-macon.webp";
import nuitMenuisier from "./assets/nuit-menuisier.webp";
import nuitPaysagiste from "./assets/nuit-paysagiste.webp";
import nuitPeintre from "./assets/nuit-peintre.webp";
import nuitPlaquiste from "./assets/nuit-plaquiste.webp";
import nuitPlombier from "./assets/nuit-plombier.webp";
import nuitSerrurier from "./assets/nuit-serrurier.webp";
import nuitTerrassier from "./assets/nuit-terrassier.webp";
import reliefCarreleur from "./assets/relief-carreleur.webp";
import reliefCasque from "./assets/relief-casque.webp";
import reliefClimaticien from "./assets/relief-climaticien.webp";
import reliefCouvreur from "./assets/relief-couvreur.webp";
import reliefElectricien from "./assets/relief-electricien.webp";
import reliefEtancheur from "./assets/relief-etancheur.webp";
import reliefFacadier from "./assets/relief-facadier.webp";
import reliefMacon from "./assets/relief-macon.webp";
import reliefMenuisier from "./assets/relief-menuisier.webp";
import reliefPaysagiste from "./assets/relief-paysagiste.webp";
import reliefPeintre from "./assets/relief-peintre.webp";
import reliefPlaquiste from "./assets/relief-plaquiste.webp";
import reliefPlombier from "./assets/relief-plombier.webp";
import reliefSerrurier from "./assets/relief-serrurier.webp";
import reliefTerrassier from "./assets/relief-terrassier.webp";

/**
 * L'objet d'un métier, sorti du papier (F-379) : au recto sur papier blanc (`relief`) ou bleu nuit
 * (`nuit`), au dos la même empreinte en bleu (`creux`). Images de 445 × 295 unités, fond perdu
 * compris (tirées de `medias/accueils/sources/cartes`, hors dépôt).
 */
export type CardPictures = { relief: string; creux: string; nuit: string };

const PICTURES: Record<CardObject, CardPictures> = {
  carreleur: { relief: reliefCarreleur.src, creux: creuxCarreleur.src, nuit: nuitCarreleur.src },
  casque: { relief: reliefCasque.src, creux: creuxCasque.src, nuit: nuitCasque.src },
  climaticien: {
    relief: reliefClimaticien.src,
    creux: creuxClimaticien.src,
    nuit: nuitClimaticien.src,
  },
  couvreur: { relief: reliefCouvreur.src, creux: creuxCouvreur.src, nuit: nuitCouvreur.src },
  electricien: {
    relief: reliefElectricien.src,
    creux: creuxElectricien.src,
    nuit: nuitElectricien.src,
  },
  etancheur: { relief: reliefEtancheur.src, creux: creuxEtancheur.src, nuit: nuitEtancheur.src },
  facadier: { relief: reliefFacadier.src, creux: creuxFacadier.src, nuit: nuitFacadier.src },
  macon: { relief: reliefMacon.src, creux: creuxMacon.src, nuit: nuitMacon.src },
  menuisier: { relief: reliefMenuisier.src, creux: creuxMenuisier.src, nuit: nuitMenuisier.src },
  paysagiste: {
    relief: reliefPaysagiste.src,
    creux: creuxPaysagiste.src,
    nuit: nuitPaysagiste.src,
  },
  peintre: { relief: reliefPeintre.src, creux: creuxPeintre.src, nuit: nuitPeintre.src },
  plaquiste: { relief: reliefPlaquiste.src, creux: creuxPlaquiste.src, nuit: nuitPlaquiste.src },
  plombier: { relief: reliefPlombier.src, creux: creuxPlombier.src, nuit: nuitPlombier.src },
  serrurier: { relief: reliefSerrurier.src, creux: creuxSerrurier.src, nuit: nuitSerrurier.src },
  terrassier: {
    relief: reliefTerrassier.src,
    creux: creuxTerrassier.src,
    nuit: nuitTerrassier.src,
  },
};

/** Images de la carte pour un métier (code de la fiche), le casque de chantier par défaut. */
export function cardPictures(tradeCode: string | null | undefined): CardPictures {
  return PICTURES[cardObject(tradeCode)];
}
