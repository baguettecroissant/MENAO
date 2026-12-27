/**
 * Plans de l'espace d'exemples : l'appartement de 3 pièces (F-420, ADR 0588) et la maison de
 * plain-pied (F-436, ADR 0603). Cotes intérieures en centimètres, une seule source pour le relevé,
 * les contours et le dessin (`apps/web/scripts/plan-exemple.mjs`). Aucun import : le script lit ce
 * fichier tel quel.
 */

type Point = readonly [number, number];

export type ExamplePlanRoom = {
  name: string;
  /** Contour intérieur, en cm. */
  points: readonly Point[];
  wet?: boolean;
  /** Dégagement, WC, rangement : hors surface de vie. */
  secondary?: boolean;
  /** Ce que le plan écrit dans la pièce. */
  floor: string;
  walls?: string;
};

const box = (x1: number, y1: number, x2: number, y2: number): readonly Point[] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];

/** Image du plan : pixels par centimètre, et place du coin intérieur haut gauche. */
export const EXAMPLE_PLAN_SHEET = {
  width: 2600,
  height: 2240,
  pxPerCm: 2,
  origin: { x: 210, y: 210 },
  /** Dimensions intérieures du logement et épaisseur des murs extérieurs, en cm. */
  inside: { width: 1100, height: 860 },
  wall: 30,
} as const;

export const EXAMPLE_PLAN_ROOMS: readonly ExamplePlanRoom[] = [
  {
    name: "Séjour",
    // Gaine technique dans l'angle : le contour n'est pas un simple rectangle.
    points: [
      [0, 0],
      [440, 0],
      [440, 60],
      [500, 60],
      [500, 530],
      [0, 530],
    ],
    floor: "Parquet chêne",
  },
  { name: "Cuisine", points: box(510, 0, 760, 400), floor: "Carrelage 60 × 60" },
  { name: "Chambre 1", points: box(770, 0, 1100, 400), floor: "Parquet chêne" },
  {
    name: "Dégagement",
    points: box(510, 410, 1100, 530),
    secondary: true,
    floor: "Parquet chêne",
  },
  { name: "Entrée", points: box(0, 540, 250, 860), secondary: true, floor: "Carrelage 60 × 60" },
  {
    name: "WC",
    points: box(260, 540, 380, 730),
    secondary: true,
    wet: true,
    floor: "Carrelage 30 × 30",
    walls: "Faïence h 1,20 m",
  },
  {
    name: "Rangement",
    points: box(260, 740, 380, 860),
    secondary: true,
    floor: "Carrelage 30 × 30",
  },
  {
    name: "Salle de bains",
    points: box(390, 540, 640, 860),
    wet: true,
    floor: "Carrelage 30 × 60",
    walls: "Faïence h 2,10 m",
  },
  { name: "Chambre 2", points: box(650, 540, 1100, 860), floor: "Parquet chêne" },
];

/** Porte : charnière, sens du mur et côté du débattement (dessin seulement). */
export type ExamplePlanDoor = {
  /** Coin haut gauche du passage, en cm. */
  at: Point;
  wall: "horizontal" | "vertical";
  /** Charnière au début ou à la fin du passage. */
  hinge: "start" | "end";
  /** Débat vers le haut ou la gauche, sinon vers le bas ou la droite. */
  before?: boolean;
  /** Porte d'un mur extérieur. */
  entrance?: boolean;
};

export const EXAMPLE_PLAN_DOORS: readonly ExamplePlanDoor[] = [
  { at: [90, 530], wall: "horizontal", hinge: "start", before: true },
  { at: [500, 430], wall: "vertical", hinge: "end", before: true },
  { at: [540, 400], wall: "horizontal", hinge: "start", before: true },
  { at: [800, 400], wall: "horizontal", hinge: "start", before: true },
  { at: [545, 530], wall: "horizontal", hinge: "end" },
  { at: [690, 530], wall: "horizontal", hinge: "start" },
  { at: [250, 570], wall: "vertical", hinge: "start", before: true },
  { at: [250, 760], wall: "vertical", hinge: "end", before: true },
  { at: [-30, 640], wall: "vertical", hinge: "start", entrance: true },
];

/** Fenêtre : début et largeur sur un mur extérieur, en cm. */
export type ExamplePlanWindow = {
  side: "top" | "right" | "bottom";
  from: number;
  size: number;
};

export const EXAMPLE_PLAN_WINDOWS: readonly ExamplePlanWindow[] = [
  { side: "top", from: 130, size: 240 },
  { side: "top", from: 575, size: 120 },
  { side: "top", from: 865, size: 140 },
  { side: "right", from: 640, size: 120 },
];

type SymbolName =
  | "point_lumineux"
  | "spot"
  | "applique"
  | "prise"
  | "prise_specialisee"
  | "interrupteur"
  | "prise_rj45_tv"
  | "tableau";

/** Symboles du plan d'électricité : type, puis leurs places en cm. */
export const EXAMPLE_PLAN_SYMBOLS: readonly (readonly [SymbolName, readonly Point[]])[] = [
  [
    "point_lumineux",
    [
      [250, 200],
      [935, 200],
      [875, 700],
      [650, 470],
      [950, 470],
      [125, 600],
      [320, 610],
      [320, 800],
    ],
  ],
  [
    "spot",
    [
      [580, 100],
      [690, 100],
      [580, 300],
      [690, 300],
      [450, 620],
      [580, 620],
      [450, 780],
      [580, 780],
    ],
  ],
  ["applique", [[562, 846]]],
  [
    "prise",
    [
      [14, 90],
      [14, 380],
      [70, 14],
      [420, 14],
      [486, 120],
      [486, 260],
      [524, 60],
      [524, 200],
      [746, 150],
      [784, 90],
      [784, 310],
      [1086, 200],
      [664, 620],
      [664, 800],
      [1086, 590],
      [404, 565],
      [626, 760],
      [860, 516],
      [14, 600],
    ],
  ],
  [
    "prise_specialisee",
    [
      [524, 130],
      [524, 270],
      [746, 60],
    ],
  ],
  [
    "interrupteur",
    [
      [14, 745],
      [185, 516],
      [486, 418],
      [524, 424],
      [640, 386],
      [900, 386],
      [530, 554],
      [790, 554],
      [274, 665],
      [236, 748],
      [1086, 470],
    ],
  ],
  [
    "prise_rj45_tv",
    [
      [14, 235],
      [1086, 300],
      [1086, 780],
    ],
  ],
  ["tableau", [[14, 820]]],
];

/** Maison de plain-pied : 12,00 × 9,00 m hors tout, toit à deux pans. */
export const EXAMPLE_HOUSE_SHEET = {
  ...EXAMPLE_PLAN_SHEET,
  width: 2760,
  height: 2320,
  inside: { width: 1140, height: 840 },
} as const;

export const EXAMPLE_HOUSE_ROOMS: readonly ExamplePlanRoom[] = [
  { name: "Chambre 1", points: box(0, 0, 330, 350), floor: "Parquet" },
  { name: "Chambre 2", points: box(340, 0, 670, 350), floor: "Parquet" },
  { name: "Salle de bains", points: box(680, 0, 910, 350), wet: true, floor: "Carrelage" },
  { name: "Cellier", points: box(920, 0, 1140, 190), secondary: true, floor: "Carrelage" },
  {
    name: "WC",
    points: box(920, 200, 1140, 350),
    secondary: true,
    wet: true,
    floor: "Carrelage",
  },
  { name: "Entrée", points: box(0, 360, 1140, 470), secondary: true, floor: "Carrelage" },
  { name: "Séjour et cuisine", points: box(0, 480, 760, 840), floor: "Carrelage" },
  { name: "Chambre 3", points: box(770, 480, 1140, 840), floor: "Parquet" },
];

export const EXAMPLE_HOUSE_DOORS: readonly ExamplePlanDoor[] = [
  { at: [230, 350], wall: "horizontal", hinge: "end", before: true },
  { at: [350, 350], wall: "horizontal", hinge: "start", before: true },
  { at: [800, 350], wall: "horizontal", hinge: "end", before: true },
  { at: [930, 350], wall: "horizontal", hinge: "start", before: true },
  { at: [140, 470], wall: "horizontal", hinge: "start" },
  { at: [790, 470], wall: "horizontal", hinge: "start" },
  { at: [-30, 373], wall: "vertical", hinge: "start", entrance: true },
  { at: [1140, 90], wall: "vertical", hinge: "end", entrance: true, before: true },
];

/** Hauteur d'une porte d'un mur extérieur, en cm. */
export const EXAMPLE_HOUSE_DOOR = { width: 83, height: 215 } as const;

export const EXAMPLE_HOUSE_WINDOWS: readonly (ExamplePlanWindow & { height: number })[] = [
  { side: "top", from: 105, size: 120, height: 125 },
  { side: "top", from: 445, size: 120, height: 125 },
  { side: "top", from: 765, size: 60, height: 75 },
  { side: "right", from: 600, size: 120, height: 125 },
  { side: "bottom", from: 90, size: 240, height: 215 },
  { side: "bottom", from: 430, size: 240, height: 215 },
];
