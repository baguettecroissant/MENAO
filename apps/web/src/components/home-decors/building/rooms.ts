import grand from "../assets/immeuble-large.avif";
import grandNuit from "../assets/immeuble-large-nuit.avif";
import haut from "../assets/immeuble-haut.avif";
import hautNuit from "../assets/immeuble-haut-nuit.avif";

type Box = readonly [number, number, number, number];
/** Une pièce de l'immeuble : son métier, sa place dans la photo, l'épaisseur visible de ses murs. */
export type Room = {
  /** Code du métier ; aucun pour une pièce qui s'allume au passage. */
  code: string | null;
  /** Gauche, haut, droite, bas, en pixels de la photo. */
  box: Box;
  /** Mur gauche, plafond, mur droit, sol, jusqu'au mur du fond ; aucun : pas de profondeur. */
  walls?: Box;
  /** Lieu à ciel ouvert : largeur sur laquelle sa lumière se perd. */
  halo?: number;
  /** Rapprochement de la caméra, si ce n'est pas celui des autres pièces. */
  zoom?: number;
  /** Place de l'étiquette, si ce n'est pas le bas de la pièce. */
  tag?: Box;
};
export type Layout = {
  size: readonly [number, number];
  lit: string;
  night: string;
  /** Bords de l'immeuble, toujours visibles en entier. */
  house: Box;
  zoom: number;
  /** Place de la pièce visitée dans l'écran, de 0 à 1. */
  focus: readonly [number, number];
  /** Pièce sans métier, qui porte à la fin le lien vers tous les métiers. */
  all: Box;
  /** Pièces dans l'ordre de la visite : étage par étage, en allant et venant. */
  rooms: readonly Room[];
};

const room = (code: string | null, box: Box, walls?: Box, more?: Partial<Room>): Room => ({
  code,
  box,
  walls,
  ...more,
});

export const WIDE: Layout = {
  size: [1536, 1024],
  lit: grand.src,
  night: grandNuit.src,
  house: [150, 0, 1506, 1024],
  zoom: 2.05,
  focus: [0.55, 0.42],
  all: [1083, 686, 1350, 895],
  rooms: [
    room("couvreur", [238, 70, 532, 238], [34, 40, 26, 26]),
    room("plaquiste", [557, 75, 787, 238], [30, 48, 24, 26]),
    room(null, [807, 75, 1055, 235], [30, 40, 26, 28]),
    room("etancheur", [1078, 66, 1360, 240], [40, 90, 40, 26]),
    room("peintre", [1058, 262, 1358, 443], [26, 26, 70, 26]),
    room("carreleur", [806, 260, 1038, 443], [24, 26, 36, 26]),
    room("plombier", [552, 258, 783, 445], [26, 24, 55, 24]),
    room("climaticien", [236, 260, 526, 445], [54, 26, 24, 24]),
    room("electricien", [232, 468, 538, 664], [60, 34, 30, 40]),
    room(null, [556, 468, 788, 662], [24, 24, 24, 24]),
    room(null, [808, 468, 1085, 667], [30, 26, 26, 36]),
    room("menuisier", [1102, 466, 1352, 666], [14, 14, 10, 36]),
    room(null, [1083, 686, 1350, 895], [36, 26, 60, 40]),
    room("macon", [803, 685, 1060, 897]),
    room("serrurier", [566, 684, 775, 897], [40, 26, 40, 34]),
    room("paysagiste", [234, 690, 536, 900], [50, 26, 30, 34]),
    room("terrassier", [250, 915, 440, 1000], undefined, { halo: 150, tag: [438, 912, 566, 968] }),
    room("facadier", [1378, 92, 1500, 990], undefined, {
      zoom: 1.35,
      halo: 70,
      tag: [1378, 560, 1500, 640],
    }),
  ],
};

export const TALL: Layout = {
  size: [1024, 1536],
  lit: haut.src,
  night: hautNuit.src,
  house: [44, 0, 994, 1536],
  zoom: 1.85,
  focus: [0.5, 0.45],
  all: [520, 980, 877, 1170],
  rooms: [
    room("couvreur", [116, 95, 482, 292], [34, 30, 30, 26]),
    room("etancheur", [522, 100, 880, 306], [40, 90, 40, 26]),
    room("climaticien", [522, 322, 872, 516], [30, 24, 24, 24]),
    room("plaquiste", [108, 318, 482, 516], [60, 46, 36, 28]),
    room("plombier", [110, 538, 480, 740], [36, 24, 66, 26]),
    room("carreleur", [516, 538, 875, 738], [24, 26, 36, 26]),
    room("peintre", [520, 757, 877, 955], [30, 26, 44, 28]),
    room("electricien", [104, 757, 480, 960], [78, 34, 30, 36]),
    room("menuisier", [106, 980, 480, 1172], [48, 14, 42, 20]),
    room(null, [520, 980, 877, 1170], [24, 24, 24, 24]),
    room("macon", [520, 1190, 877, 1388]),
    room("serrurier", [104, 1190, 480, 1392], [36, 24, 36, 34]),
    room("paysagiste", [150, 1410, 440, 1510], undefined, { halo: 120 }),
    room("terrassier", [580, 1420, 830, 1510], undefined, { halo: 120 }),
    room("facadier", [903, 95, 995, 1480], undefined, {
      zoom: 1.12,
      halo: 60,
      tag: [796, 700, 994, 762],
    }),
  ],
};

export const layoutFor = (w: number, h: number) => (w < h ? TALL : WIDE);

export type Frame = { x: number; y: number; scale: number };
/** Hauteur occupée par le menu du site, en pixels. */
const HEADER = 72;
/** L'immeuble entier dans l'écran : centre de l'image regardé et grossissement. */
export function overview({ size, house }: Layout, w: number, h: number): Frame {
  const [W, H] = size;
  const tall = H > W;
  // Large : la photo couvre l'écran tant que l'immeuble n'y perd presque rien.
  const scale = tall
    ? Math.min(w / (house[2] - house[0]), (h - HEADER) / (H * 1.01))
    : Math.min(Math.max(w / W, h / H), h / (H * 0.965));
  const free = h - H * scale;
  // Un peu de ciel sous le menu ; le reste de la place en bas, pour le nom du métier.
  const top = tall ? Math.max(HEADER * 0.5, free * 0.3) : Math.max(free * 0.5, 0.012 * h);
  const x = tall ? (house[0] + house[2]) / 2 : W * scale >= w ? W / 2 : (house[0] + house[2]) / 2;
  return { x, y: (h / 2 - top) / scale, scale };
}

export type Stop = {
  code: string | null;
  room: number;
  x: number;
  y: number;
  zoom: number;
  at: number;
};
/** La visite commence après un temps d'arrêt devant l'immeuble éteint, et finit avant la vue d'ensemble. */
const VISIT = [0.1, 0.85] as const;
/** Une pièce sans métier ne fait que passer. */
const PASSING = 0.5;
export function visit({ rooms, zoom }: Layout): Stop[] {
  const weights = rooms.map(({ code }) => (code ? 1 : PASSING));
  const total = weights.slice(1).reduce((sum, w, k) => sum + (w + weights[k]!) / 2, 0);
  let done = 0;
  return rooms.map(({ code, box, zoom: own }, k) => {
    if (k) done += (weights[k]! + weights[k - 1]!) / 2;
    return {
      code,
      room: k,
      x: (box[0] + box[2]) / 2,
      y: (box[1] + box[3]) / 2,
      zoom: own ?? zoom,
      at: VISIT[0] + ((VISIT[1] - VISIT[0]) * done) / total,
    };
  });
}
/** À partir de là, tout l'immeuble est allumé et chaque pièce se choisit. */
export const OPEN = 0.93;
