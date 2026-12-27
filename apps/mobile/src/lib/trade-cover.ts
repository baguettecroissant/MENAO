import type { ImageSourcePropType } from "react-native";
import { toolsTrade } from "./trade-tools";

type TradeCover = {
  /** Le geste du métier, pour une carte. */
  card: ImageSourcePropType;
  /** La scène entière, pour un bandeau : le texte tient à gauche, sur le mur. */
  wide: ImageSourcePropType;
};

/** Couvertures par métier de l'espace du particulier, les mêmes que sur le site (F-353, F-444). */
const TRADE_COVERS: Record<string, TradeCover> = {
  carreleur: {
    card: require("../../assets/trades/carreleur-card.webp"),
    wide: require("../../assets/trades/carreleur-wide.webp"),
  },
  climaticien: {
    card: require("../../assets/trades/climaticien-card.webp"),
    wide: require("../../assets/trades/climaticien-wide.webp"),
  },
  couvreur: {
    card: require("../../assets/trades/couvreur-card.webp"),
    wide: require("../../assets/trades/couvreur-wide.webp"),
  },
  electricien: {
    card: require("../../assets/trades/electricien-card.webp"),
    wide: require("../../assets/trades/electricien-wide.webp"),
  },
  etancheur: {
    card: require("../../assets/trades/etancheur-card.webp"),
    wide: require("../../assets/trades/etancheur-wide.webp"),
  },
  facadier: {
    card: require("../../assets/trades/facadier-card.webp"),
    wide: require("../../assets/trades/facadier-wide.webp"),
  },
  macon: {
    card: require("../../assets/trades/macon-card.webp"),
    wide: require("../../assets/trades/macon-wide.webp"),
  },
  menuisier: {
    card: require("../../assets/trades/menuisier-card.webp"),
    wide: require("../../assets/trades/menuisier-wide.webp"),
  },
  paysagiste: {
    card: require("../../assets/trades/paysagiste-card.webp"),
    wide: require("../../assets/trades/paysagiste-wide.webp"),
  },
  peintre: {
    card: require("../../assets/trades/peintre-card.webp"),
    wide: require("../../assets/trades/peintre-wide.webp"),
  },
  plaquiste: {
    card: require("../../assets/trades/plaquiste-card.webp"),
    wide: require("../../assets/trades/plaquiste-wide.webp"),
  },
  plombier: {
    card: require("../../assets/trades/plombier-card.webp"),
    wide: require("../../assets/trades/plombier-wide.webp"),
  },
  serrurier: {
    card: require("../../assets/trades/serrurier-card.webp"),
    wide: require("../../assets/trades/serrurier-wide.webp"),
  },
  terrassier: {
    card: require("../../assets/trades/terrassier-card.webp"),
    wide: require("../../assets/trades/terrassier-wide.webp"),
  },
};

/** Couverture d'un métier, par son code ou son libellé ; null pour un métier sans photo. */
export function tradeCover(trade: string | null | undefined): TradeCover | null {
  const code = toolsTrade(trade);
  return (code && TRADE_COVERS[code]) || null;
}
