import type { Shot } from "../../decors/page/shot";
import electricienChantierHaut from "./assets/chantier-electricien-haut.avif";
import electricienChantierLarge from "./assets/chantier-electricien-large.avif";
import electricienMurHaut from "./assets/mur-electricien-haut.avif";
import electricienMurLarge from "./assets/mur-electricien-large.avif";
import plombierChantierHaut from "./assets/chantier-plombier-haut.avif";
import plombierChantierLarge from "./assets/chantier-plombier-large.avif";
import plombierMurHaut from "./assets/mur-plombier-haut.avif";
import plombierMurLarge from "./assets/mur-plombier-large.avif";
import maconChantierHaut from "./assets/chantier-macon-haut.avif";
import maconChantierLarge from "./assets/chantier-macon-large.avif";
import maconMurHaut from "./assets/mur-macon-haut.avif";
import maconMurLarge from "./assets/mur-macon-large.avif";
import climaticienChantierHaut from "./assets/chantier-climaticien-haut.avif";
import climaticienChantierLarge from "./assets/chantier-climaticien-large.avif";
import climaticienMurHaut from "./assets/mur-climaticien-haut.avif";
import climaticienMurLarge from "./assets/mur-climaticien-large.avif";
import peintreChantierHaut from "./assets/chantier-peintre-haut.avif";
import peintreChantierLarge from "./assets/chantier-peintre-large.avif";
import peintreMurHaut from "./assets/mur-peintre-haut.avif";
import peintreMurLarge from "./assets/mur-peintre-large.avif";
import plaquisteChantierHaut from "./assets/chantier-plaquiste-haut.avif";
import plaquisteChantierLarge from "./assets/chantier-plaquiste-large.avif";
import plaquisteMurHaut from "./assets/mur-plaquiste-haut.avif";
import plaquisteMurLarge from "./assets/mur-plaquiste-large.avif";
import carreleurChantierHaut from "./assets/chantier-carreleur-haut.avif";
import carreleurChantierLarge from "./assets/chantier-carreleur-large.avif";
import carreleurMurHaut from "./assets/mur-carreleur-haut.avif";
import carreleurMurLarge from "./assets/mur-carreleur-large.avif";
import menuisierChantierHaut from "./assets/chantier-menuisier-haut.avif";
import menuisierChantierLarge from "./assets/chantier-menuisier-large.avif";
import menuisierMurHaut from "./assets/mur-menuisier-haut.avif";
import menuisierMurLarge from "./assets/mur-menuisier-large.avif";
import couvreurChantierHaut from "./assets/chantier-couvreur-haut.avif";
import couvreurChantierLarge from "./assets/chantier-couvreur-large.avif";
import couvreurMurHaut from "./assets/mur-couvreur-haut.avif";
import couvreurMurLarge from "./assets/mur-couvreur-large.avif";
import etancheurChantierHaut from "./assets/chantier-etancheur-haut.avif";
import etancheurChantierLarge from "./assets/chantier-etancheur-large.avif";
import etancheurMurHaut from "./assets/mur-etancheur-haut.avif";
import etancheurMurLarge from "./assets/mur-etancheur-large.avif";
import facadierChantierHaut from "./assets/chantier-facadier-haut.avif";
import facadierChantierLarge from "./assets/chantier-facadier-large.avif";
import facadierMurHaut from "./assets/mur-facadier-haut.avif";
import facadierMurLarge from "./assets/mur-facadier-large.avif";
import serrurierChantierHaut from "./assets/chantier-serrurier-haut.avif";
import serrurierChantierLarge from "./assets/chantier-serrurier-large.avif";
import serrurierMurHaut from "./assets/mur-serrurier-haut.avif";
import serrurierMurLarge from "./assets/mur-serrurier-large.avif";
import terrassierChantierHaut from "./assets/chantier-terrassier-haut.avif";
import terrassierChantierLarge from "./assets/chantier-terrassier-large.avif";
import terrassierMurHaut from "./assets/mur-terrassier-haut.avif";
import terrassierMurLarge from "./assets/mur-terrassier-large.avif";
import paysagisteChantierHaut from "./assets/chantier-paysagiste-haut.avif";
import paysagisteChantierLarge from "./assets/chantier-paysagiste-large.avif";
import paysagisteMurHaut from "./assets/mur-paysagiste-haut.avif";
import paysagisteMurLarge from "./assets/mur-paysagiste-large.avif";

export type TradeShots = {
  /** Le mur de la maison du métier : il prolonge sa façade, derrière le titre. */
  wall: Shot;
  /** L'artisan au travail. Sur grand écran, il est à droite et le mur est libre à gauche. */
  scene: Shot;
  /** Place de l'artisan dans la largeur des deux photos : il est au milieu de la porte ouverte. */
  at: readonly [wide: number, tall: number];
  /** Haut de sa tête dans la hauteur de la photo : la porte et l'écran ne la coupent jamais. */
  head: readonly [wide: number, tall: number];
  /** Artisan proche du milieu : part libre à sa gauche, à hauteur du texte, sur la photo couchée. */
  free?: number;
  /** Bord où la photo couchée est calée quand elle dépasse : 0 à gauche, 1 à droite (par défaut). */
  pan?: number;
  /** Couleur du haut de la photo debout, derrière l'heure de l'iPhone. */
  edge: string;
};

/** Photos des pages métier (F-02), générées pour le site : aucune personne réelle. */
export const TRADE_SHOTS: Readonly<Record<string, TradeShots>> = {
  electricien: {
    wall: { wide: electricienMurLarge, tall: electricienMurHaut },
    scene: { wide: electricienChantierLarge, tall: electricienChantierHaut },
    at: [0.735, 0.55],
    head: [0.08, 0.045],
    edge: "#9a8877",
  },
  plombier: {
    wall: { wide: plombierMurLarge, tall: plombierMurHaut },
    scene: { wide: plombierChantierLarge, tall: plombierChantierHaut },
    at: [0.735, 0.5],
    head: [0.14, 0.08],
    free: 0.53,
    pan: 0.5,
    edge: "#b1aba5",
  },
  macon: {
    wall: { wide: maconMurLarge, tall: maconMurHaut },
    scene: { wide: maconChantierLarge, tall: maconChantierHaut },
    at: [0.72, 0.5],
    head: [0.125, 0.04],
    free: 0.54,
    pan: 0.5,
    edge: "#b9d5f2",
  },
  climaticien: {
    wall: { wide: climaticienMurLarge, tall: climaticienMurHaut },
    scene: { wide: climaticienChantierLarge, tall: climaticienChantierHaut },
    at: [0.63, 0.5],
    head: [0.19, 0.12],
    free: 0.36,
    pan: 0,
    edge: "#bddef5",
  },
  peintre: {
    wall: { wide: peintreMurLarge, tall: peintreMurHaut },
    scene: { wide: peintreChantierLarge, tall: peintreChantierHaut },
    at: [0.72, 0.55],
    head: [0.15, 0.12],
    edge: "#d4c8ba",
  },
  plaquiste: {
    wall: { wide: plaquisteMurLarge, tall: plaquisteMurHaut },
    scene: { wide: plaquisteChantierLarge, tall: plaquisteChantierHaut },
    at: [0.735, 0.52],
    head: [0.07, 0.05],
    edge: "#a69788",
  },
  carreleur: {
    wall: { wide: carreleurMurLarge, tall: carreleurMurHaut },
    scene: { wide: carreleurChantierLarge, tall: carreleurChantierHaut },
    at: [0.77, 0.52],
    head: [0.14, 0.03],
    edge: "#b3a292",
  },
  menuisier: {
    wall: { wide: menuisierMurLarge, tall: menuisierMurHaut },
    scene: { wide: menuisierChantierLarge, tall: menuisierChantierHaut },
    at: [0.72, 0.53],
    head: [0.335, 0.28],
    free: 0.52,
    pan: 0.5,
    edge: "#b7a394",
  },
  couvreur: {
    wall: { wide: couvreurMurLarge, tall: couvreurMurHaut },
    scene: { wide: couvreurChantierLarge, tall: couvreurChantierHaut },
    at: [0.71, 0.5],
    head: [0.125, 0.045],
    free: 0.51,
    pan: 0.5,
    edge: "#a0a197",
  },
  etancheur: {
    wall: { wide: etancheurMurLarge, tall: etancheurMurHaut },
    scene: { wide: etancheurChantierLarge, tall: etancheurChantierHaut },
    at: [0.655, 0.5],
    head: [0.145, 0.31],
    free: 0.45,
    pan: 0.25,
    edge: "#88b5e9",
  },
  facadier: {
    wall: { wide: facadierMurLarge, tall: facadierMurHaut },
    scene: { wide: facadierChantierLarge, tall: facadierChantierHaut },
    at: [0.735, 0.52],
    head: [0.05, 0.06],
    edge: "#bdb8b5",
  },
  serrurier: {
    wall: { wide: serrurierMurLarge, tall: serrurierMurHaut },
    scene: { wide: serrurierChantierLarge, tall: serrurierChantierHaut },
    at: [0.72, 0.48],
    head: [0.215, 0.11],
    edge: "#aca195",
  },
  terrassier: {
    wall: { wide: terrassierMurLarge, tall: terrassierMurHaut },
    scene: { wide: terrassierChantierLarge, tall: terrassierChantierHaut },
    at: [0.7, 0.36],
    head: [0.11, 0.09],
    edge: "#9fccfa",
  },
  paysagiste: {
    wall: { wide: paysagisteMurLarge, tall: paysagisteMurHaut },
    scene: { wide: paysagisteChantierLarge, tall: paysagisteChantierHaut },
    at: [0.735, 0.5],
    head: [0.105, 0.04],
    free: 0.5,
    pan: 0.5,
    edge: "#96988f",
  },
};
