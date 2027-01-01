import type { SkyMoment } from "@menao/core";
import type { StaticImageData } from "next/image";
import closedDawn from "./assets/street-closed-dawn.avif";
import closedDawnS from "./assets/street-closed-dawn-s.avif";
import closedDay from "./assets/street-closed-day.avif";
import closedDayS from "./assets/street-closed-day-s.avif";
import closedEvening from "./assets/street-closed-evening.avif";
import closedEveningS from "./assets/street-closed-evening-s.avif";
import closedNight from "./assets/street-closed-night.avif";
import closedNightS from "./assets/street-closed-night-s.avif";
import openDawn from "./assets/street-open-dawn.avif";
import openDawnS from "./assets/street-open-dawn-s.avif";
import openDay from "./assets/street-open-day.avif";
import openDayS from "./assets/street-open-day-s.avif";
import openEvening from "./assets/street-open-evening.avif";
import openEveningS from "./assets/street-open-evening-s.avif";
import openNight from "./assets/street-open-night.avif";
import openNightS from "./assets/street-open-night-s.avif";

/** Façades de la photo, de gauche à droite : plombier, électricien, carreleur, menuisier, peintre. */
export const FACADES = 5;

type StreetPhotos = Record<"closed" | "closedSmall" | "open" | "openSmall", StaticImageData>;

/** La même rue, rideaux baissés puis levés, aux quatre lumières de Nice. */
export const STREETS: Record<SkyMoment, StreetPhotos> = {
  dawn: { closed: closedDawn, closedSmall: closedDawnS, open: openDawn, openSmall: openDawnS },
  day: { closed: closedDay, closedSmall: closedDayS, open: openDay, openSmall: openDayS },
  evening: {
    closed: closedEvening,
    closedSmall: closedEveningS,
    open: openEvening,
    openSmall: openEveningS,
  },
  night: { closed: closedNight, closedSmall: closedNightS, open: openNight, openSmall: openNightS },
};

/** Atelier le plus proche de chaque métier du référentiel. */
const FACADE_OF_TRADE: Record<string, number> = {
  plombier: 0,
  climaticien: 0,
  electricien: 1,
  serrurier: 1,
  carreleur: 2,
  macon: 2,
  terrassier: 2,
  etancheur: 2,
  menuisier: 3,
  couvreur: 3,
  paysagiste: 3,
  peintre: 4,
  plaquiste: 4,
  facadier: 4,
};

/** Code du métier, du code lui-même (« macon ») ou du nom affiché (« Jardinier / paysagiste »). */
export function tradeCodeOf(trade: string | null | undefined): string | null {
  const name = (trade ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return Object.keys(FACADE_OF_TRADE).find((key) => name.includes(key)) ?? null;
}

export function facadeOf(trade: string | null | undefined): number {
  const code = tradeCodeOf(trade);
  return (code && FACADE_OF_TRADE[code]) || 0;
}
