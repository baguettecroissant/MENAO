/** Résolutions essayées, de la plus fine à la plus légère. */
export const RATIOS = [2, 1.75, 1.5, 1.25, 1, 0.8];
/** Celle d'un deuxième essai, quand l'appareil a repris la carte graphique : sa place dans la liste. */
export const LIGHT = 2;

/** Secondes laissées de côté après chaque changement, puis secondes et images mesurées. */
const REST = 0.8;
const SPAN = { seconds: 1, frames: 36 };
/** Images d'un quart de seconde ou plus, à la suite : l'appareil ne suit pas du tout. */
const STALLED = 8;

/**
 * Résolution suivant la fluidité mesurée : -1, une image plus légère (-2 : moins de vingt images par
 * seconde, à ne pas garder une fois au plus léger ; -3 : quatre au plus, à arrêter) ; 1, revenir à
 * la précédente.
 * Un iPhone en économie d'énergie s'en tient à 30 images par seconde : si alléger l'image n'y change
 * rien, c'est le téléphone qui le veut ainsi, on garde alors la plus belle.
 */
export function createPace(): (dt: number) => -3 | -2 | -1 | 0 | 1 {
  let rest = REST;
  let sum = 0;
  let times: number[] = [];
  let before = 0;
  let capped = false;
  let stalled = 0;
  return (dt) => {
    // Une seule image très longue : l'onglet revient au premier plan.
    stalled = dt >= 0.25 ? stalled + 1 : 0;
    if (stalled === STALLED) return -3;
    if (dt >= 0.25 || (rest -= dt) > 0) return 0;
    sum += dt;
    times.push(dt);
    if (times.length < SPAN.frames && sum < SPAN.seconds) return 0;
    const pace = times.sort((a, b) => a - b)[Math.floor(times.length * 0.6)]!;
    sum = 0;
    times = [];
    const last = before;
    before = 0;
    if (last && last < 1 / 27 && pace > last * 0.9) {
      capped = true;
      rest = REST;
      return 1;
    }
    if (pace < (capped ? 1 / 26 : 1 / 40)) return 0;
    before = pace;
    rest = REST;
    return pace > 1 / 20 ? -2 : -1;
  };
}
