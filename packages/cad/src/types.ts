import type { SymbolKind } from "@menao/core";

/** Point du dessin. Les y montent vers le haut, comme dans AutoCAD. */
export type Pt = { x: number; y: number };

/** Transformation affine : x' = a·x + c·y + e ; y' = b·x + d·y + f. */
export type Matrix = readonly [number, number, number, number, number, number];

export type Rgb = readonly [number, number, number];

export type Box = { minX: number; minY: number; maxX: number; maxY: number };

type Common = {
  /** Calque effectif : celui de l'insertion pour un objet posé sur le calque « 0 » d'un bloc. */
  layer: string;
  /** Calques des blocs qui contiennent l'objet : un calque gelé dans une fenêtre les masque tous. */
  chain: readonly string[];
  color: Rgb;
  /** Objet d'une cote ou d'une ligne de repère : dessiné, mais jamais pris pour un mur. */
  soft: boolean;
  /** Bloc qui contient l'objet (porte, meuble…), sinon une chaîne vide. */
  block: string;
};

export type CadLine = Common & { kind: "line"; points: Pt[]; closed: boolean };
export type CadFill = Common & { kind: "fill"; loops: Pt[][]; solid: boolean };
export type CadText = Common & {
  kind: "text";
  lines: string[];
  /** Point d'ancrage du texte et sa place dans le bloc de texte (0 à 1, depuis le haut à gauche). */
  at: Pt;
  alignX: 0 | 0.5 | 1;
  alignY: 0 | 0.5 | 1 | "base";
  /** Hauteur des majuscules et angle en radians. */
  height: number;
  angle: number;
  stretch: number;
};
export type CadShape = CadLine | CadFill | CadText;

/** Arc qui peut être le débattement d'une porte. */
export type CadArc = {
  center: Pt;
  start: Pt;
  end: Pt;
  radius: number;
  /** Ouverture de l'arc, en radians. */
  sweep: number;
  layer: string;
  chain: readonly string[];
  /** Tracé de l'arc dans `shapes`, retiré quand l'arc est une porte. */
  shape: CadLine;
};

/** Fenêtre d'une présentation : partie du dessin montrée sur la feuille. */
export type CadViewport = {
  box: Box;
  /** Du dessin (unités du fichier) vers la feuille. */
  matrix: Matrix;
  /** Unités de la feuille par unité du dessin. */
  scale: number;
  frozen: ReadonlySet<string>;
};

/** Bloc posé dans le dessin, qui peut être un symbole (prise, luminaire, lavabo…). */
export type CadSymbol = {
  /** Type dit par le nom du bloc ; null quand le nom ne dit rien (« E-14 »). */
  kind: SymbolKind | null;
  block: string;
  /** Centre et plus grand côté de ses tracés, dans les unités du dessin. */
  at: Pt;
  size: number;
  /** Un de ses tracés : il dit dans quelle vue le symbole se trouve, et s'il y est visible. */
  mark: CadShape;
  /** Bloc qui le contient. */
  parent: CadSymbol | null;
};

export type CadLayout = { name: string; shapes: CadShape[]; viewports: CadViewport[] };

export type CadDrawing = {
  format: "dwg" | "dxf";
  shapes: CadShape[];
  arcs: CadArc[];
  layouts: CadLayout[];
  /** Blocs posés dans le dessin et leur nombre (portes, prises, meubles…). */
  blocks: Map<string, number>;
  /** Les mêmes, un par un, avec leur place dans l'espace objet. */
  symbols: CadSymbol[];
  /** Unité annoncée par le fichier, en millimètres ; null si elle n'est pas renseignée. */
  headerUnitMm: number | null;
  /** Fichiers liés absents du dessin (références externes, images, PDF). */
  missing: string[];
  /** Objets que la lecture ne sait pas dessiner. */
  notRead: number;
};

/** Pièce mesurée dans le dessin. */
export type CadRoom = {
  name: string;
  /** Contour en millimètres, dans le dessin. */
  contour: Pt[];
  areaMm2: number;
  perimeterMm: number;
  /** Surface écrite par l'architecte à côté du nom, en m². */
  writtenM2: number | null;
};

export type CadErrorCode = "unreadable" | "version" | "empty";

export class CadError extends Error {
  readonly code: CadErrorCode;
  constructor(code: CadErrorCode, message: string = code) {
    super(message);
    this.name = "CadError";
    this.code = code;
  }
}
