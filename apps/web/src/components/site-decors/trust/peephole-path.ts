export type Box = readonly [x: number, y: number, width: number, height: number];

/** Une photo et sa place : `at`, le point gardé au même endroit de l'écran ; `zoom`, au-delà de l'écran. */
export type Frame = {
  src: string;
  size: readonly [number, number];
  at: readonly [number, number];
  zoom?: number;
  /** Un repère de la photo (part de sa hauteur) qui ne remonte jamais au-dessus de cette ligne. */
  below?: readonly [mark: number, line: number];
};
/** Les deux photos d'un format, et ce qu'on y vise. */
export type Door = {
  door: Frame;
  /** Le judas dans la porte : centre et rayon de l'anneau, en parts de la photo (rayon : de sa largeur). */
  hole: readonly [number, number, number];
  /** Le battant bleu, en parts de la photo : gauche, haut, droite, bas. */
  leaf: readonly [number, number, number, number];
  landing: Frame;
  /** Le palier vu de plus loin, que la lentille courbe : la place qu'y tient la photo du palier. */
  around: { src: string; place: Box };
  /** Le visage de l'artisan sur le palier : son centre, et sa hauteur en parts de la photo. */
  face: readonly [number, number, number];
};

/** Place d'une photo qui couvre l'écran, comme `object-fit: cover` et `object-position`. */
export function cover({ size, at, zoom = 1, below }: Frame, width: number, height: number): Box {
  const k = Math.max(width / size[0], height / size[1]) * zoom;
  const [w, h] = [size[0] * k, size[1] * k];
  const top = (height - h) * at[1];
  return [
    (width - w) * at[0],
    below ? Math.min(0, Math.max(top, below[1] - below[0] * h)) : top,
    w,
    h,
  ];
}

/** Le visage de l'artisan à l'écran, une fois sur le palier : son centre, et la hauteur de sa tête. */
export function faceOn({ landing, face }: Door, width: number, height: number) {
  const [x, y, w, h] = cover(landing, width, height);
  return [x + w * face[0], y + h * face[1], h * face[2]] as const;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Part de l'ouverture dans l'anneau de laiton. */
const OPENING = 0.633;
const drift = (zoom: number) => 1 - zoom ** -0.8;

/**
 * La marche vers le judas : `at` va de 0 (devant la porte) à 1 (l'œil dans la lentille), d'un pas
 * toujours égal. En grossissant, le judas vient là où sera le visage de l'artisan : l'ouverture
 * s'écarte ensuite autour de lui, sans que rien ne glisse.
 */
export function walk(door: Door, width: number, height: number, at: number) {
  const box = cover(door.door, width, height);
  const spot = [box[0] + box[2] * door.hole[0], box[1] + box[3] * door.hole[1]] as const;
  const ring = box[2] * door.hole[2];
  const [x, y] = faceOn(door, width, height);
  const far = 1.04 * Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const last = far / (ring * OPENING);
  const zoom = last ** at;
  const moved = drift(zoom) / drift(last);
  return {
    box,
    spot,
    /** Rayon de l'anneau devant la porte. */
    ring,
    zoom,
    x: mix(spot[0], x, moved),
    y: mix(spot[1], y, moved),
    /** Rayon de l'ouverture à l'écran. */
    radius: ring * OPENING * zoom,
  };
}
export type Step = ReturnType<typeof walk>;

/** Ce qu'on voit à cet endroit de l'écran : le mur, le battant, l'anneau de laiton ou le palier. */
export function under(
  { leaf }: Door,
  { box, spot, ring, zoom, radius, ...hole }: Step,
  x: number,
  y: number,
) {
  const away = Math.hypot(x - hole.x, y - hole.y);
  if (away < radius * 0.94) return "landing";
  if (away < ring * zoom) return "ring";
  const u = (spot[0] + (x - hole.x) / zoom - box[0]) / box[2];
  const v = (spot[1] + (y - hole.y) / zoom - box[1]) / box[3];
  return u > leaf[0] && v > leaf[1] && u < leaf[2] && v < leaf[3] ? "door" : "wall";
}
export type Under = ReturnType<typeof under>;
