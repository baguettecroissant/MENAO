import type { StaticImageData } from "next/image";
import type { Edges } from "../../pro-landing/edges";
import chantierHautCarte from "../assets/chantier-haut-carte.webp";
import chantierHautJour from "../assets/chantier-haut-jour.webp";
import chantierHautNuit from "../assets/chantier-haut-nuit.webp";
import chantierHautSoir from "../assets/chantier-haut-soir.webp";
import chantierLargeCarte from "../assets/chantier-large-carte.webp";
import chantierLargeJour from "../assets/chantier-large-jour.webp";
import chantierLargeNuit from "../assets/chantier-large-nuit.webp";
import chantierLargeSoir from "../assets/chantier-large-soir.webp";

/**
 * Un temps du récit : l'heure, la place du téléphone à l'écran, l'écran affiché et la carte. Le
 * cadrage naturel de chaque photo est dans photo.css (`--px`, `--py`, `--zoom`).
 */
export type Beat = {
  /** 0 matin, 1 soir, 2 nuit. */
  hour: number;
  /** Hauteur de l'écran du téléphone, en part de la fenêtre ; 0 = cadrage naturel de la photo. */
  ph: number;
  /** Largeur à ne pas dépasser, en part de la fenêtre. */
  pw?: number;
  px: number;
  py: number;
  screen: number;
  card: number;
};
export type PhotoView = {
  /** Repères en pixels de la photo d'origine. */
  size: readonly [number, number];
  quad: readonly [number, number, number, number, number, number, number, number];
  radius: number;
  images: { day: string; dusk: string; night: string };
  /** Relief (rouge), eau (vert), mur éclairé (bleu). */
  map: string;
  /**
   * Contour du téléphone, posé sur son propre plan : débord autour de l'écran (gauche, haut, droite,
   * bas) et rayon des coins, en pixels de la photo. Le décor se complète derrière lui.
   */
  body: readonly [number, number, number, number, number];
  /** Part du rapprochement qui creuse le relief : 0 = simple agrandissement. */
  step: number;
  /** Déplacement du fond quand on bouge la souris, en pixels de la photo. */
  relief: number;
  /** Soleil sur le mur, le matin et le soir. */
  sun: readonly [number, number];
  /** Eau : ligne d'horizon (part de la hauteur), finesse, force et vitesse des rides. */
  sea: readonly [number, number, number, number];
  /** Éclats du soleil ou des lampes sur l'eau, le matin, le soir et la nuit. */
  glint: readonly [number, number, number];
  /** Vapeur : pied (x, y), demi-largeur et hauteur. */
  steam: readonly [number, number, number, number];
  dust: number;
  /** Rayon de lumière où flotte la poussière : centre et demi-tailles. */
  beam: readonly [number, number, number, number];
  /** Luminosité de l'écran le matin, le soir et la nuit. */
  glow: readonly [number, number, number];
  beats: readonly Beat[];
  /** Ce que le téléphone montre tout seul tant qu'on ne défile pas. */
  demo: readonly { screen: number; card: number; time: number; after?: number }[];
};
export type Scene = {
  wide: PhotoView;
  tall: PhotoView;
  /** Couleurs du haut et du bas de la photo, pour les bords de l'écran sur iPhone. */
  edges: Edges;
};

/** Demandes, demande, dictée, lignes du devis, encaissements, puis l'heure du soir. */
const DEMO: PhotoView["demo"] = [
  { screen: 0, card: 0, time: 4.6, after: 1.5 },
  { screen: 3, card: 1, time: 3.8 },
  { screen: 4, card: 2, time: 3.8 },
];

const src = (day: StaticImageData, dusk: StaticImageData, night: StaticImageData) => ({
  day: day.src,
  dusk: dusk.src,
  night: night.src,
});

/** Un appartement en travaux, la fenêtre ouverte sur les toits de Nice. */
export const CHANTIER: Scene = {
  edges: {
    top: ["#f7ebdf", "#f6ebe2", "#2a1f1f", "#2a1f1f", "#181720"],
    bottom: ["#b0937f", "#55504b", "#4a382b", "#3f2e23", "#3b3e4a"],
  },
  wide: {
    size: [1536, 1024],
    quad: [797.3, 168.6, 1067.7, 172.3, 1074, 769.3, 800.2, 771.4],
    radius: 35,
    body: [17.4, 12.6, 10.6, 12.8, 54],
    images: src(chantierLargeJour, chantierLargeSoir, chantierLargeNuit),
    map: chantierLargeCarte.src,
    step: 0.45,
    relief: 11,
    sun: [0.5, 0.2],
    sea: [0.288, 0.055, 0.02, 0.5],
    glint: [0.12, 0.7, 0.2],
    steam: [1279, 668, 26, 120],
    dust: 90,
    beam: [900, 560, 520, 330],
    glow: [0.97, 0.9, 0.86],
    beats: [
      { hour: 0, ph: 0, px: 0, py: 0, screen: 0, card: 0 },
      { hour: 0, ph: 0.76, px: 0.67, py: 0.55, screen: 1, card: 0 },
      { hour: 1, ph: 0.84, px: 0.7, py: 0.56, screen: 3, card: 1 },
      { hour: 1.08, ph: 0.74, px: 0.67, py: 0.55, screen: 4, card: 2 },
      { hour: 2, ph: 0, px: 0, py: 0, screen: 5, card: -1 },
    ],
    demo: DEMO,
  },
  tall: {
    size: [1024, 1726],
    quad: [386.4, 902.6, 637.8, 903, 638.2, 1476.5, 386.2, 1476.6],
    radius: 33,
    body: [15.1, 13, 10.6, 11.2, 52],
    images: src(chantierHautJour, chantierHautSoir, chantierHautNuit),
    map: chantierHautCarte.src,
    step: 0.45,
    relief: 7,
    sun: [0.5, 0.2],
    sea: [0.571, 0.055, 0.02, 0.5],
    glint: [0.12, 0.7, 0.2],
    steam: [812, 1366, 24, 110],
    dust: 60,
    beam: [560, 1250, 420, 360],
    glow: [0.97, 0.9, 0.86],
    beats: [
      { hour: 0, ph: 0, px: 0, py: 0, screen: 0, card: 0 },
      { hour: 0, ph: 0.52, pw: 0.62, px: 0.47, py: 0.69, screen: 1, card: 0 },
      { hour: 1, ph: 0.55, pw: 0.66, px: 0.53, py: 0.7, screen: 3, card: 1 },
      { hour: 1.08, ph: 0.52, pw: 0.62, px: 0.47, py: 0.69, screen: 4, card: 2 },
      { hour: 2, ph: 0, px: 0, py: 0, screen: 5, card: -1 },
    ],
    demo: DEMO,
  },
};
