/**
 * Jours fériés français : les onze jours communs à toute la France, mêmes dates que
 * `app.is_french_public_holiday` en base. Dates AAAA-MM-JJ.
 */
const FIXED = ["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"];
/** Lundi de Pâques, jeudi de l'Ascension, lundi de Pentecôte : jours après le dimanche de Pâques. */
const AFTER_EASTER = [1, 39, 50];
const DAY_MS = 86_400_000;

/** Dimanche de Pâques, à minuit UTC (calendrier grégorien, algorithme de Meeus). */
function easterSunday(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((8 * b + 13) / 25) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

export function isPublicHoliday(date: string): boolean {
  if (FIXED.includes(date.slice(5))) return true;
  const day = Date.parse(`${date}T00:00:00Z`);
  return AFTER_EASTER.includes((day - easterSunday(Number(date.slice(0, 4)))) / DAY_MS);
}
