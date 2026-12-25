import type { StaticImageData } from "next/image";
import carreleur from "./assets/metier-carreleur.avif";
import climaticien from "./assets/metier-climaticien.avif";
import couvreur from "./assets/metier-couvreur.avif";
import electricien from "./assets/metier-electricien.avif";
import etancheur from "./assets/metier-etancheur.avif";
import facadier from "./assets/metier-facadier.avif";
import macon from "./assets/metier-macon.avif";
import menuisier from "./assets/metier-menuisier.avif";
import paysagiste from "./assets/metier-paysagiste.avif";
import peintre from "./assets/metier-peintre.avif";
import plaquiste from "./assets/metier-plaquiste.avif";
import plombier from "./assets/metier-plombier.avif";
import serrurier from "./assets/metier-serrurier.avif";
import terrassier from "./assets/metier-terrassier.avif";
import maisonCarreleur from "./assets/maison-carreleur.avif";
import maisonClimaticien from "./assets/maison-climaticien.avif";
import maisonCouvreur from "./assets/maison-couvreur.avif";
import maisonElectricien from "./assets/maison-electricien.avif";
import maisonEtancheur from "./assets/maison-etancheur.avif";
import maisonFacadier from "./assets/maison-facadier.avif";
import maisonMacon from "./assets/maison-macon.avif";
import maisonMenuisier from "./assets/maison-menuisier.avif";
import maisonPaysagiste from "./assets/maison-paysagiste.avif";
import maisonPeintre from "./assets/maison-peintre.avif";
import maisonPlaquiste from "./assets/maison-plaquiste.avif";
import maisonPlombier from "./assets/maison-plombier.avif";
import maisonSerrurier from "./assets/maison-serrurier.avif";
import maisonTerrassier from "./assets/maison-terrassier.avif";

/** La maison d'un métier : sa façade, porte fermée, et l'artisan au travail derrière la porte. */
type House = {
  front: StaticImageData;
  inside: StaticImageData;
  /** Couleur du mur juste sous l'heure, pour les bords d'écran de l'iPhone. */
  top: string;
  /** Sur téléphone, part du haut de la façade laissée au mur du titre : auvent, fleurs. */
  veil?: number;
};

export const HOUSES: Record<string, House> = {
  electricien: { front: maisonElectricien, inside: electricien, top: "#f2cd84" },
  plombier: { front: maisonPlombier, inside: plombier, top: "#ed967e" },
  macon: { front: maisonMacon, inside: macon, top: "#c0a487" },
  climaticien: { front: maisonClimaticien, inside: climaticien, top: "#f0eae6" },
  peintre: { front: maisonPeintre, inside: peintre, top: "#f2ab42" },
  plaquiste: { front: maisonPlaquiste, inside: plaquiste, top: "#c2be9d" },
  carreleur: { front: maisonCarreleur, inside: carreleur, top: "#e6e0dc" },
  menuisier: { front: maisonMenuisier, inside: menuisier, top: "#ea814a" },
  couvreur: { front: maisonCouvreur, inside: couvreur, top: "#f1c191", veil: 0.1 },
  etancheur: { front: maisonEtancheur, inside: etancheur, top: "#8793a0" },
  facadier: { front: maisonFacadier, inside: facadier, top: "#e19273" },
  serrurier: { front: maisonSerrurier, inside: serrurier, top: "#d9ba99" },
  terrassier: { front: maisonTerrassier, inside: terrassier, top: "#ecc290" },
  paysagiste: { front: maisonPaysagiste, inside: paysagiste, top: "#dec2a3", veil: 0.05 },
};
