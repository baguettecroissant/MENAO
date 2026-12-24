import carreleurLarge from "@/components/site-decors/trades/assets/chantier-carreleur-large.avif";
import climaticienLarge from "@/components/site-decors/trades/assets/chantier-climaticien-large.avif";
import couvreurLarge from "@/components/site-decors/trades/assets/chantier-couvreur-large.avif";
import electricienLarge from "@/components/site-decors/trades/assets/chantier-electricien-large.avif";
import etancheurLarge from "@/components/site-decors/trades/assets/chantier-etancheur-large.avif";
import facadierLarge from "@/components/site-decors/trades/assets/chantier-facadier-large.avif";
import maconLarge from "@/components/site-decors/trades/assets/chantier-macon-large.avif";
import menuisierLarge from "@/components/site-decors/trades/assets/chantier-menuisier-large.avif";
import paysagisteLarge from "@/components/site-decors/trades/assets/chantier-paysagiste-large.avif";
import peintreLarge from "@/components/site-decors/trades/assets/chantier-peintre-large.avif";
import plaquisteLarge from "@/components/site-decors/trades/assets/chantier-plaquiste-large.avif";
import plombierLarge from "@/components/site-decors/trades/assets/chantier-plombier-large.avif";
import serrurierLarge from "@/components/site-decors/trades/assets/chantier-serrurier-large.avif";
import terrassierLarge from "@/components/site-decors/trades/assets/chantier-terrassier-large.avif";
import carreleur from "./assets/trades/carreleur.avif";
import climaticien from "./assets/trades/climaticien.avif";
import couvreur from "./assets/trades/couvreur.avif";
import electricien from "./assets/trades/electricien.avif";
import etancheur from "./assets/trades/etancheur.avif";
import facadier from "./assets/trades/facadier.avif";
import macon from "./assets/trades/macon.avif";
import menuisier from "./assets/trades/menuisier.avif";
import paysagiste from "./assets/trades/paysagiste.avif";
import peintre from "./assets/trades/peintre.avif";
import plaquiste from "./assets/trades/plaquiste.avif";
import plombier from "./assets/trades/plombier.avif";
import serrurier from "./assets/trades/serrurier.avif";
import terrassier from "./assets/trades/terrassier.avif";

type TradeCover = {
  /** Le geste du métier, pour une carte (960 × 348). */
  card: string;
  /** La scène entière, pour un bandeau : le texte tient à gauche, sur le mur. */
  wide: string;
  /** Hauteur du geste dans la scène, en % (`object-position`). */
  at: number;
};

/** Couvertures par métier de l'espace du particulier (F-353), quand il n'y a pas de photo. */
const TRADE_COVERS: Partial<Record<string, TradeCover>> = {
  carreleur: { card: carreleur.src, wide: carreleurLarge.src, at: 68 },
  climaticien: { card: climaticien.src, wide: climaticienLarge.src, at: 57 },
  couvreur: { card: couvreur.src, wide: couvreurLarge.src, at: 43 },
  electricien: { card: electricien.src, wide: electricienLarge.src, at: 18 },
  etancheur: { card: etancheur.src, wide: etancheurLarge.src, at: 82 },
  facadier: { card: facadier.src, wide: facadierLarge.src, at: 18 },
  macon: { card: macon.src, wide: maconLarge.src, at: 43 },
  menuisier: { card: menuisier.src, wide: menuisierLarge.src, at: 62 },
  paysagiste: { card: paysagiste.src, wide: paysagisteLarge.src, at: 82 },
  peintre: { card: peintre.src, wide: peintreLarge.src, at: 18 },
  plaquiste: { card: plaquiste.src, wide: plaquisteLarge.src, at: 18 },
  plombier: { card: plombier.src, wide: plombierLarge.src, at: 57 },
  serrurier: { card: serrurier.src, wide: serrurierLarge.src, at: 50 },
  terrassier: { card: terrassier.src, wide: terrassierLarge.src, at: 43 },
};

export function tradeCover(code: string | null | undefined): TradeCover | null {
  return (code && TRADE_COVERS[code]) || null;
}
