/**
 * Tri « près de moi » de la liste Terrain (ADR 0452) : la position du téléphone, arrondie à une
 * centaine de mètres, passe par un cookie d'une heure (jamais dans l'adresse, donc jamais dans les
 * journaux) ; MENAO ne l'enregistre pas.
 */
export const NEAR_ME_COOKIE = "menao_pres";

/** « 43.703,7.266 » → coordonnées ; null si le cookie est absent ou invalide. */
export function parseNearMe(value: string | undefined): { lat: number; lng: number } | null {
  const match = /^(-?\d{1,2}(?:\.\d{1,4})?),(-?\d{1,3}(?:\.\d{1,4})?)$/.exec(value ?? "");
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
