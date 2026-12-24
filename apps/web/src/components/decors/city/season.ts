/** Le Père Noël passe du 1er décembre au 1er janvier inclus ; le reste de l'année, rien n'est chargé. */
export const isChristmas = (day: Date) =>
  day.getMonth() === 11 || (day.getMonth() === 0 && day.getDate() === 1);
