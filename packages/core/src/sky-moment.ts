/**
 * Lumière du moment à Nice (F-353, ADR 0535) : hauteur du soleil au-dessus de la baie, pour que le
 * décor de l'espace particulier soit à l'heure du dehors, été comme hiver. Calcul astronomique
 * simplifié (précision d'environ un demi-degré, soit deux ou trois minutes), sans réseau.
 */
export const SKY_MOMENTS = ["dawn", "day", "evening", "night"] as const;
export type SkyMoment = (typeof SKY_MOMENTS)[number];

/** Nice, en degrés. */
const LATITUDE = 43.7;
const LONGITUDE = 7.27;
/** Au-dessus : plein jour. */
const DAY_ABOVE = 7;
/** En dessous : nuit (fin du crépuscule civil). */
const NIGHT_BELOW = -6;

const RAD = Math.PI / 180;
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);

/** Hauteur du soleil à Nice, en degrés, et s'il monte encore (avant le midi solaire). */
export function sunOverNice(at: Date): { altitude: number; rising: boolean } {
  // Jours écoulés depuis le 1er janvier 2000 à midi (temps universel).
  const days = at.getTime() / 86_400_000 - 10_957.5;
  const anomaly = 357.529 + 0.98560028 * days;
  const longitude =
    280.459 + 0.98564736 * days + 1.915 * sin(anomaly) + 0.02 * sin(2 * anomaly);
  const tilt = 23.439;
  const rightAscension = Math.atan2(cos(tilt) * sin(longitude), cos(longitude)) / RAD;
  const declination = Math.asin(sin(tilt) * sin(longitude)) / RAD;
  const sidereal = (18.697374558 + 24.06570982441908 * days) * 15 + LONGITUDE;
  // Angle horaire ramené entre -180 et 180 : négatif le matin, positif l'après-midi.
  const hour = ((((sidereal - rightAscension + 180) % 360) + 360) % 360) - 180;
  const altitude =
    Math.asin(
      sin(LATITUDE) * sin(declination) + cos(LATITUDE) * cos(declination) * cos(hour),
    ) / RAD;
  return { altitude, rising: hour < 0 };
}

/** Aube, jour, soir ou nuit sur la baie de Nice. */
export function skyMoment(at: Date): SkyMoment {
  const { altitude, rising } = sunOverNice(at);
  if (altitude < NIGHT_BELOW) return "night";
  if (altitude > DAY_ABOVE) return "day";
  return rising ? "dawn" : "evening";
}
