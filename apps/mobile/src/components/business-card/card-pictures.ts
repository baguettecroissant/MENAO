import type { CardObject } from "@menao/core";
import type { ImageSourcePropType } from "react-native";

/**
 * L'objet de chaque métier, sorti du papier (F-379, ADR 0549) : en relief sur le recto blanc, en
 * creux au dos bleu, sur papier bleu nuit. Mêmes images que sur le site
 * (`apps/web/src/components/business-card/assets`).
 */
type CardPictures = Record<"relief" | "creux" | "nuit", ImageSourcePropType>;

export const CARD_PICTURES: Record<CardObject, CardPictures> = {
  carreleur: {
    relief: require("../../../assets/cards/relief-carreleur.webp"),
    creux: require("../../../assets/cards/creux-carreleur.webp"),
    nuit: require("../../../assets/cards/nuit-carreleur.webp"),
  },
  climaticien: {
    relief: require("../../../assets/cards/relief-climaticien.webp"),
    creux: require("../../../assets/cards/creux-climaticien.webp"),
    nuit: require("../../../assets/cards/nuit-climaticien.webp"),
  },
  couvreur: {
    relief: require("../../../assets/cards/relief-couvreur.webp"),
    creux: require("../../../assets/cards/creux-couvreur.webp"),
    nuit: require("../../../assets/cards/nuit-couvreur.webp"),
  },
  electricien: {
    relief: require("../../../assets/cards/relief-electricien.webp"),
    creux: require("../../../assets/cards/creux-electricien.webp"),
    nuit: require("../../../assets/cards/nuit-electricien.webp"),
  },
  etancheur: {
    relief: require("../../../assets/cards/relief-etancheur.webp"),
    creux: require("../../../assets/cards/creux-etancheur.webp"),
    nuit: require("../../../assets/cards/nuit-etancheur.webp"),
  },
  facadier: {
    relief: require("../../../assets/cards/relief-facadier.webp"),
    creux: require("../../../assets/cards/creux-facadier.webp"),
    nuit: require("../../../assets/cards/nuit-facadier.webp"),
  },
  macon: {
    relief: require("../../../assets/cards/relief-macon.webp"),
    creux: require("../../../assets/cards/creux-macon.webp"),
    nuit: require("../../../assets/cards/nuit-macon.webp"),
  },
  menuisier: {
    relief: require("../../../assets/cards/relief-menuisier.webp"),
    creux: require("../../../assets/cards/creux-menuisier.webp"),
    nuit: require("../../../assets/cards/nuit-menuisier.webp"),
  },
  paysagiste: {
    relief: require("../../../assets/cards/relief-paysagiste.webp"),
    creux: require("../../../assets/cards/creux-paysagiste.webp"),
    nuit: require("../../../assets/cards/nuit-paysagiste.webp"),
  },
  peintre: {
    relief: require("../../../assets/cards/relief-peintre.webp"),
    creux: require("../../../assets/cards/creux-peintre.webp"),
    nuit: require("../../../assets/cards/nuit-peintre.webp"),
  },
  plaquiste: {
    relief: require("../../../assets/cards/relief-plaquiste.webp"),
    creux: require("../../../assets/cards/creux-plaquiste.webp"),
    nuit: require("../../../assets/cards/nuit-plaquiste.webp"),
  },
  plombier: {
    relief: require("../../../assets/cards/relief-plombier.webp"),
    creux: require("../../../assets/cards/creux-plombier.webp"),
    nuit: require("../../../assets/cards/nuit-plombier.webp"),
  },
  serrurier: {
    relief: require("../../../assets/cards/relief-serrurier.webp"),
    creux: require("../../../assets/cards/creux-serrurier.webp"),
    nuit: require("../../../assets/cards/nuit-serrurier.webp"),
  },
  terrassier: {
    relief: require("../../../assets/cards/relief-terrassier.webp"),
    creux: require("../../../assets/cards/creux-terrassier.webp"),
    nuit: require("../../../assets/cards/nuit-terrassier.webp"),
  },
  casque: {
    relief: require("../../../assets/cards/relief-casque.webp"),
    creux: require("../../../assets/cards/creux-casque.webp"),
    nuit: require("../../../assets/cards/nuit-casque.webp"),
  },
};

/** La table d'enduit clair où les cartes sont posées, et l'ombre d'olivier qui passe dessus. */
export const TABLE: ImageSourcePropType = require("../../../assets/cards/table.webp");
export const TABLE_SHADE: ImageSourcePropType = require("../../../assets/cards/table-ombre.webp");
