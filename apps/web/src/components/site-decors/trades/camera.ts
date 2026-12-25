import { clamp, ease, span } from "../../home-decors/use-stage";

/** La porte dans la photo de la façade (rapport 2:3), en parts de sa largeur et de sa hauteur. */
export const DOOR = { width: 0.4688, height: 0.5977, middle: 0.6048 } as const;
/** Taille du chantier vu par la porte, avant d'entrer (1 : plein écran). */
export const FAR = 0.8;
/** La photo du chantier dépasse un peu de l'écran : rien ne se découvre sur les bords. */
export const SPARE = 1.04;
/** Bas du menu, avec un peu d'air, en pixels. */
const MENU = 88;

/** Part du défilement : on avance, on lit, puis la suite de la page recouvre la scène. */
const WAY = { wide: { walk: 95, hold: 45 }, tall: { walk: 95, hold: 8 } } as const;

/** Mesures de la scène, en pixels : la maison est au bord droit sur grand écran, au milieu sinon. */
export function layout(w: number, h: number, wide: boolean, at: number, pan = 1) {
  const house = wide ? (h * 2) / 3 : Math.max(w, (h * 2) / 3);
  const doorX = wide ? w - house / 2 : w / 2;
  const doorY = h - house * 1.5 * (1 - DOOR.middle);
  const ratio = wide ? 1.5 : 2 / 3;
  const width = Math.max(w, h * ratio) * SPARE;
  const left = wide ? (w - width) * pan : Math.min(0, Math.max(w - width, w / 2 - at * width));
  return { house, doorX, doorY, width, height: width / ratio, left };
}

/**
 * De combien descendre la photo pour que la tête de l'artisan reste entière : juste sous le linteau
 * quand on la voit par la porte (même calcul dans trade-visit.css), sous le menu une fois entré. Sur
 * un écran très large, la photo couchée dépasse beaucoup en haut et en bas. Jamais au-delà de ses
 * bords.
 */
export function lower(h: number, house: number, height: number, head: number) {
  const door = house * 1.5 * DOOR.height;
  const far = height * FAR;
  const slack = (far - door) / 2;
  const over = (height - h) / 2;
  return {
    door: Math.max(-slack, Math.min((0.5 - head) * far - door * 0.44, slack)),
    screen: Math.max(0, Math.min(MENU + over - head * height, over)),
  };
}

/**
 * On passe la porte (F-02). La façade, toute proche, grandit vite et sort de l'écran ; le chantier,
 * plus loin, grandit peu et finit plein écran. `at` : place de l'artisan dans la largeur de la photo ;
 * `pan` : bord où elle est calée sur grand écran ; `head` : haut de sa tête sur la photo ;
 * `over` : ce qui dépasse en haut d'une tablette debout (on finit sur le haut de la photo, jamais
 * sur un visage coupé).
 */
export function camera(
  p: number,
  w: number,
  h: number,
  wide: boolean,
  at: number,
  pan = 1,
  over = 0,
  head = 0.5,
) {
  const { house, doorX, doorY, width, height, left } = layout(w, h, wide, at, pan);
  const down = lower(h, house, height, head);
  const end = wide ? down.screen : over;
  const { walk, hold } = WAY[wide ? "wide" : "tall"];
  const total = walk + hold + 100;
  const z = ease(span(p, 0, walk / total));
  // À la fin, l'ouverture de la porte dépasse les quatre bords de l'écran.
  const last = 1.06 * Math.max(w / (house * DOOR.width), h / (house * 1.5 * DOOR.height), 1.7);
  const near = 1 / (1 - z * (1 - 1 / last));
  // Le chantier est plein écran dès que l'ouverture en touche les bords.
  const m = ease(clamp((near - 1) / 0.62));
  // La porte vient au milieu de l'écran sans que la façade en quitte le bord droit.
  const aside = doorX - w / 2;
  const slide = aside > 0 ? Math.min(aside * m, ((near - 1) * house) / 2) : 0;
  const s = FAR + (1 - FAR) * m;
  const px = (n: number) => `${n.toFixed(2)}px`;
  return {
    near,
    m,
    s,
    scene: `translate3d(${px((doorX - left - at * width) * (1 - m))}, ${px((doorY - h / 2 + down.door) * (1 - m) + end * m)}, 0) scale(${s.toFixed(4)})`,
    street: `translate3d(${px(-slide)}, ${px(((h + over) / 2 - doorY) * m)}, 0) scale(${near.toFixed(4)})`,
    fade: 1 - span(z, 0.93, 1),
    out: 1 - span(z, 0.02, 0.2),
    in: wide ? ease(span(p, (walk * 0.82) / total, (walk * 1.16) / total)) : 0,
  };
}
