/** Qui se promène, où et à quelle allure (F-351). Distances en mètres, vitesses en mètres par seconde. */
export type Way = 1 | -1;
/** Un personnage dans la planche d'images : 36 pixels par mètre. */
export type Look = {
  /** Première image : à gauche, en haut. */
  at: readonly [number, number];
  size: readonly [number, number];
  /** Sens de l'image. */
  faces: Way;
  /** Longueur d'un cycle de pas, ou d'un tour de pédales. */
  stride: number;
  poses: number;
  /** Milieu de l'image, devant le personnage. */
  middle: number;
};

export const SHEET = { w: 1920, h: 1504 };
const walker = (i: number, stride: number): Look => ({
  at: [(i % 2) * 896, Math.floor(i / 2) * 74],
  size: [56, 74],
  faces: i < 8 ? 1 : -1,
  stride,
  poses: 16,
  middle: 0,
});
const dog = (i: number): Look => ({
  at: [i * 896, 592],
  size: [56, 40],
  faces: i ? -1 : 1,
  stride: 0.7,
  poses: 16,
  middle: i ? 0.14 : -0.14,
});
const bike = (i: number): Look => ({
  at: [(i % 2) * 912, 632 + Math.floor(i / 2) * 76],
  size: [76, 76],
  faces: i < 2 ? 1 : -1,
  stride: 3.9,
  poses: 12,
  middle: i < 2 ? 0.03 : -0.03,
});
const LOOKS = {
  shorts: walker(0, 1.5),
  coral: walker(1, 1.42),
  runner: walker(2, 1.78),
  tote: walker(3, 1.5),
  panama: walker(4, 1.18),
  boy: walker(5, 0.97),
  tourist: walker(6, 1.53),
  sky: walker(7, 1.38),
  master: walker(8, 1.5),
  jogger: walker(9, 1.72),
  saffron: walker(10, 1.38),
  polo: walker(11, 1.54),
  lady: walker(12, 1.07),
  teen: walker(13, 1.54),
  girl: walker(14, 0.94),
  capeline: walker(15, 1.42),
  black: dog(0),
  golden: dog(1),
  flowers: bike(0),
  racer: bike(1),
  commuter: bike(2),
  bread: bike(3),
} satisfies Record<string, Look>;
type Name = keyof typeof LOOKS;

/** Promeneurs qui vont ensemble : allure, puis qui, avec son avance et son écart. */
const GROUPS: readonly (readonly [number, ...(readonly [Name, number, number])[]])[] = [
  [1.12, ["coral", 0, 0], ["shorts", 0.3, 0.7]],
  [0.8, ["lady", 0, 0]],
  [1.42, ["teen", 0, 0]],
  [1.05, ["sky", 0, 0], ["boy", 0.4, 0.55]],
  [1.3, ["polo", 0, 0]],
  [1.2, ["master", 0, 0], ["golden", 0.95, 0.1]],
  [1.15, ["tote", 0, 0], ["capeline", 0.2, 0.65]],
  [0.84, ["panama", 0, 0]],
  [1.24, ["tourist", 0, 0]],
  [1.05, ["saffron", 0, 0], ["girl", -0.35, 0.6]],
  [1.22, ["shorts", 0, 0], ["polo", -0.25, 0.7]],
  [0.8, ["panama", 0, 0], ["lady", 0.25, 0.6]],
  [1.18, ["capeline", 0, 0]],
  [1.3, ["teen", 0, 0], ["tote", 0.3, 0.6]],
  [1.2, ["master", 0, 0], ["black", 0.95, 0.1]],
  [1.1, ["tourist", 0, 0], ["sky", 0.25, 0.7]],
];

/** Quelqu'un en route : sa place au départ, son avance sur le groupe, sa voie, son bout de trottoir. */
export type Step = {
  look: Look;
  way: Way;
  pace: number;
  at: number;
  ahead: number;
  lane: number;
  span: readonly [number, number];
};
/** La promenade fait une boucle : au-delà, on est hors de l'image. */
export const REACH = 122;
const ALL = [-REACH, REACH] as const;

/** Hasard toujours le même : l'image d'attente et le décor animé montrent la même scène. */
export const chance = (i: number) => {
  const x = Math.sin(i * 91.7 + 13.1) * 43758.5453;
  return x - Math.floor(x);
};

/** Des groupes répartis sur un bout de trottoir, dans un sens ; `first` : le premier de la liste. */
function stroll(way: Way, count: number, first: number, span: Step["span"], lanes: number[]) {
  const [from, to] = span;
  return Array.from({ length: count }, (_, i) => {
    const [pace, ...who] = GROUPS[(first + i * 5) % GROUPS.length]!;
    const at = from + ((to - from) * (i + 0.7 * chance(first + i * 3))) / count;
    const lane = lanes[(first + i) % lanes.length]!;
    return who.map(([name, ahead, aside]): Step => ({
      look: LOOKS[name],
      way,
      pace,
      at,
      ahead,
      lane: lane + aside,
      span,
    }));
  }).flat();
}
const alone = (name: Name, way: Way, pace: number, at: number, lane: number): Step => ({
  look: LOOKS[name],
  way,
  pace,
  at,
  ahead: 0,
  lane,
  span: ALL,
});

/** Le trottoir des façades, derrière les voitures : jamais personne au pied de l'échafaudage. */
export function sidewalk(tall: boolean): Step[] {
  const lanes = [-1.3, -2.2, -1.8];
  const left = [-REACH, tall ? 6 : 36] as const;
  const right = [68, REACH] as const;
  return [
    ...stroll(1, 8, 3, left, lanes),
    ...stroll(-1, 8, 10, left, lanes),
    ...(tall ? [] : [...stroll(1, 3, 6, right, lanes), ...stroll(-1, 3, 1, right, lanes)]),
  ];
}

/**
 * Le bord de mer : la piste cyclable, puis les promeneurs. Départs choisis pour que personne ne
 * passe devant la première chute du cycliste maladroit.
 */
export function seaside(): Step[] {
  const lanes = [-23.6, -21.6, -25, -22.6, -24.3];
  return [
    alone("commuter", -1, 4.7, 38, -19),
    alone("bread", -1, 4.1, -114, -19),
    alone("racer", 1, 6.4, -120, -19.7),
    alone("flowers", 1, 3.9, -80, -19.7),
    alone("runner", 1, 2.7, -62, -21.4),
    alone("jogger", -1, 2.6, 71, -21.9),
    alone("runner", -1, 2.65, -28, -22.2),
    alone("jogger", 1, 2.55, 96, -21.5),
    ...stroll(1, 21, 21, ALL, lanes),
    ...stroll(-1, 21, 0, ALL, lanes),
  ];
}
