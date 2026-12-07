/**
 * Trajets de la journée et jours libres (F-203). Temps de route estimé gratuitement, à vol d'oiseau
 * corrigé (« environ »), sans service de calcul d'itinéraire : l'artisan voit l'ordre de grandeur et
 * l'heure de départ conseillée.
 */
import { parisDateTime, type AgendaItem } from "./agenda";
import { distanceMeters, type GeoPoint } from "./commercial-tour";

/** Détour de la route par rapport à la ligne droite. */
const ROAD_FACTOR = 1.3;
/** Vitesses moyennes (km/h) : en ville et alentours, puis sur les plus longs trajets. */
const TOWN_KMH = 40;
const ROAD_KMH = 55;
const TOWN_KM = 15;
/** Se garer, sortir le matériel. */
const PARKING_MINUTES = 5;

/** Minutes de route estimées entre deux points, arrondies à 5 minutes (0 sur place). */
export function travelMinutes(a: GeoPoint, b: GeoPoint): number {
  return roadMinutes(distanceMeters(a, b) / 1000);
}

/**
 * Minutes de route estimées pour une distance à vol d'oiseau en kilomètres (trajet affiché sur la
 * fiche d'une demande, lot 101), arrondies à 5 minutes (0 sur place).
 */
export function roadMinutes(km: number): number {
  if (km < 0.3) return 0;
  const road = km * ROAD_FACTOR;
  const minutes = (road / (road <= TOWN_KM ? TOWN_KMH : ROAD_KMH)) * 60 + PARKING_MINUTES;
  return Math.max(5, Math.round(minutes / 5) * 5);
}

export type Route = {
  minutes: number;
  /** Heure de départ conseillée (instant ISO). */
  departAt: string;
  /** Premier trajet du jour, depuis le point de départ de l'artisan. */
  fromHome: boolean;
};

/**
 * Trajet avant chaque visite ou jour de travaux dont le lieu est connu : depuis le point de départ
 * de l'artisan pour le premier de la journée, sinon depuis le lieu précédent.
 */
export function dayRoutes(
  items: readonly AgendaItem[],
  points: Readonly<Record<string, GeoPoint>>,
  home: GeoPoint | null,
): Map<string, Route> {
  const routes = new Map<string, Route>();
  const located = items
    .filter(
      (i) => i.chantierId && points[i.chantierId] && i.kind !== "propose" && i.kind !== "occupe",
    )
    .map((i) => ({ item: i, date: parisDateTime(new Date(i.start)).date }))
    .sort((a, b) => a.item.start.localeCompare(b.item.start));
  let day = "";
  let previous: GeoPoint | null = null;
  for (const { item, date } of located) {
    const point = points[item.chantierId ?? ""];
    if (!point) continue;
    const fromHome = date !== day;
    if (fromHome) {
      day = date;
      previous = home;
    }
    if (previous) {
      const minutes = travelMinutes(previous, point);
      if (minutes > 0) {
        routes.set(item.id, {
          minutes,
          departAt: new Date(new Date(item.start).getTime() - minutes * 60_000).toISOString(),
          fromHome,
        });
      }
    }
    previous = point;
  }
  return routes;
}

/** Route totale d'une journée (éléments donnés) et première heure de départ. */
export function dayTravel(
  routes: ReadonlyMap<string, Route>,
  itemIds: readonly string[],
): { minutes: number; firstDepart: string | null } {
  const list = itemIds.flatMap((id) => {
    const r = routes.get(id);
    return r ? [r] : [];
  });
  return {
    minutes: list.reduce((sum, r) => sum + r.minutes, 0),
    firstDepart: list.map((r) => r.departAt).sort()[0] ?? null,
  };
}
