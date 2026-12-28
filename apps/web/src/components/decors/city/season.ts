/**
 * Le Père Noël est parti le 28 décembre 2026, avant la date prévue. Rien de lui n'est chargé. Pour le
 * faire revenir un autre hiver, mettre `true` : il passe du 1er décembre au 1er janvier inclus.
 */
const SANTA_FLIES: boolean = false;

export const isChristmas = (day: Date) =>
  SANTA_FLIES && (day.getMonth() === 11 || (day.getMonth() === 0 && day.getDate() === 1));
