/**
 * Images de la baie (F-353, F-359), rendues en 3D : deux points de vue, quatre lumières, deux
 * cadrages (large, et téléphone sous 640 px), deux plans (le large, puis la ville découpée), et
 * trois bateaux.
 */
import type { SkyMoment } from "@menao/core";
import cityTallDawnFar from "./assets/city-tall-dawn-far.avif";
import cityTallDawnTown from "./assets/city-tall-dawn-town.avif";
import cityTallDayFar from "./assets/city-tall-day-far.avif";
import cityTallDayTown from "./assets/city-tall-day-town.avif";
import cityTallEveningFar from "./assets/city-tall-evening-far.avif";
import cityTallEveningTown from "./assets/city-tall-evening-town.avif";
import cityTallNightFar from "./assets/city-tall-night-far.avif";
import cityTallNightTown from "./assets/city-tall-night-town.avif";
import cityWideDawnFar from "./assets/city-wide-dawn-far.avif";
import cityWideDawnTown from "./assets/city-wide-dawn-town.avif";
import cityWideDayFar from "./assets/city-wide-day-far.avif";
import cityWideDayTown from "./assets/city-wide-day-town.avif";
import cityWideEveningFar from "./assets/city-wide-evening-far.avif";
import cityWideEveningTown from "./assets/city-wide-evening-town.avif";
import cityWideNightFar from "./assets/city-wide-night-far.avif";
import cityWideNightTown from "./assets/city-wide-night-town.avif";
import ferryDawn from "./assets/ferry-dawn.webp";
import ferryDay from "./assets/ferry-day.webp";
import ferryEvening from "./assets/ferry-evening.webp";
import ferryNight from "./assets/ferry-night.webp";
import pointuDawn from "./assets/pointu-dawn.webp";
import pointuDay from "./assets/pointu-day.webp";
import pointuEvening from "./assets/pointu-evening.webp";
import pointuNight from "./assets/pointu-night.webp";
import sloopDawn from "./assets/sloop-dawn.webp";
import sloopDay from "./assets/sloop-day.webp";
import sloopEvening from "./assets/sloop-evening.webp";
import sloopNight from "./assets/sloop-night.webp";

type Plane = { wide: string; tall: string };

/** La ville et sa baie vues de la colline du Château (équipe). */
export const BAY_PLANES: Record<SkyMoment, { far: Plane; town: Plane }> = {
  dawn: {
    far: { wide: cityWideDawnFar.src, tall: cityTallDawnFar.src },
    town: { wide: cityWideDawnTown.src, tall: cityTallDawnTown.src },
  },
  day: {
    far: { wide: cityWideDayFar.src, tall: cityTallDayFar.src },
    town: { wide: cityWideDayTown.src, tall: cityTallDayTown.src },
  },
  evening: {
    far: { wide: cityWideEveningFar.src, tall: cityTallEveningFar.src },
    town: { wide: cityWideEveningTown.src, tall: cityTallEveningTown.src },
  },
  night: {
    far: { wide: cityWideNightFar.src, tall: cityTallNightFar.src },
    town: { wide: cityWideNightTown.src, tall: cityTallNightTown.src },
  },
};

export const BAY_BOATS: Record<SkyMoment, Record<"ferry" | "pointu" | "sloop", string>> = {
  dawn: { ferry: ferryDawn.src, pointu: pointuDawn.src, sloop: sloopDawn.src },
  day: { ferry: ferryDay.src, pointu: pointuDay.src, sloop: sloopDay.src },
  evening: { ferry: ferryEvening.src, pointu: pointuEvening.src, sloop: sloopEvening.src },
  night: { ferry: ferryNight.src, pointu: pointuNight.src, sloop: sloopNight.src },
};
