/**
 * Images de la baie (F-353, ADR 0535), rendues en 3D : quatre lumières, deux cadrages (large, et
 * téléphone sous 640 px), deux plans (le large, puis la ville découpée), et trois bateaux.
 */
import type { SkyMoment } from "@menao/core";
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
import tallDawnFar from "./assets/tall-dawn-far.avif";
import tallDawnTown from "./assets/tall-dawn-town.avif";
import tallDayFar from "./assets/tall-day-far.avif";
import tallDayTown from "./assets/tall-day-town.avif";
import tallEveningFar from "./assets/tall-evening-far.avif";
import tallEveningTown from "./assets/tall-evening-town.avif";
import tallNightFar from "./assets/tall-night-far.avif";
import tallNightTown from "./assets/tall-night-town.avif";
import wideDawnFar from "./assets/wide-dawn-far.avif";
import wideDawnTown from "./assets/wide-dawn-town.avif";
import wideDayFar from "./assets/wide-day-far.avif";
import wideDayTown from "./assets/wide-day-town.avif";
import wideEveningFar from "./assets/wide-evening-far.avif";
import wideEveningTown from "./assets/wide-evening-town.avif";
import wideNightFar from "./assets/wide-night-far.avif";
import wideNightTown from "./assets/wide-night-town.avif";

type Plane = { wide: string; tall: string };

export const BAY_VIEWS: Record<SkyMoment, { far: Plane; town: Plane }> = {
  dawn: {
    far: { wide: wideDawnFar.src, tall: tallDawnFar.src },
    town: { wide: wideDawnTown.src, tall: tallDawnTown.src },
  },
  day: {
    far: { wide: wideDayFar.src, tall: tallDayFar.src },
    town: { wide: wideDayTown.src, tall: tallDayTown.src },
  },
  evening: {
    far: { wide: wideEveningFar.src, tall: tallEveningFar.src },
    town: { wide: wideEveningTown.src, tall: tallEveningTown.src },
  },
  night: {
    far: { wide: wideNightFar.src, tall: tallNightFar.src },
    town: { wide: wideNightTown.src, tall: tallNightTown.src },
  },
};

export const BAY_BOATS: Record<SkyMoment, Record<"ferry" | "pointu" | "sloop", string>> = {
  dawn: { ferry: ferryDawn.src, pointu: pointuDawn.src, sloop: sloopDawn.src },
  day: { ferry: ferryDay.src, pointu: pointuDay.src, sloop: sloopDay.src },
  evening: { ferry: ferryEvening.src, pointu: pointuEvening.src, sloop: sloopEvening.src },
  night: { ferry: ferryNight.src, pointu: pointuNight.src, sloop: sloopNight.src },
};
