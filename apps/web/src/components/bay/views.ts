/**
 * Images de la baie (F-353, F-354, F-359), rendues en 3D : trois points de vue, quatre lumières, deux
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
import siteTallDawnFar from "./assets/site-tall-dawn-far.avif";
import siteTallDawnTown from "./assets/site-tall-dawn-town.avif";
import siteTallDayFar from "./assets/site-tall-day-far.avif";
import siteTallDayTown from "./assets/site-tall-day-town.avif";
import siteTallEveningFar from "./assets/site-tall-evening-far.avif";
import siteTallEveningTown from "./assets/site-tall-evening-town.avif";
import siteTallNightFar from "./assets/site-tall-night-far.avif";
import siteTallNightTown from "./assets/site-tall-night-town.avif";
import siteWideDawnFar from "./assets/site-wide-dawn-far.avif";
import siteWideDawnTown from "./assets/site-wide-dawn-town.avif";
import siteWideDayFar from "./assets/site-wide-day-far.avif";
import siteWideDayTown from "./assets/site-wide-day-town.avif";
import siteWideEveningFar from "./assets/site-wide-evening-far.avif";
import siteWideEveningTown from "./assets/site-wide-evening-town.avif";
import siteWideNightFar from "./assets/site-wide-night-far.avif";
import siteWideNightTown from "./assets/site-wide-night-town.avif";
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

/** La baie vue des toits (particulier), du chantier (artisan) ou de la colline (équipe). */
export type BayView = "roofs" | "site" | "city";

export const BAY_VIEWS: Record<BayView, Record<SkyMoment, { far: Plane; town: Plane }>> = {
  roofs: {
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
  },
  site: {
    dawn: {
      far: { wide: siteWideDawnFar.src, tall: siteTallDawnFar.src },
      town: { wide: siteWideDawnTown.src, tall: siteTallDawnTown.src },
    },
    day: {
      far: { wide: siteWideDayFar.src, tall: siteTallDayFar.src },
      town: { wide: siteWideDayTown.src, tall: siteTallDayTown.src },
    },
    evening: {
      far: { wide: siteWideEveningFar.src, tall: siteTallEveningFar.src },
      town: { wide: siteWideEveningTown.src, tall: siteTallEveningTown.src },
    },
    night: {
      far: { wide: siteWideNightFar.src, tall: siteTallNightFar.src },
      town: { wide: siteWideNightTown.src, tall: siteTallNightTown.src },
    },
  },
  city: {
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
  },
};

export const BAY_BOATS: Record<SkyMoment, Record<"ferry" | "pointu" | "sloop", string>> = {
  dawn: { ferry: ferryDawn.src, pointu: pointuDawn.src, sloop: sloopDawn.src },
  day: { ferry: ferryDay.src, pointu: pointuDay.src, sloop: sloopDay.src },
  evening: { ferry: ferryEvening.src, pointu: pointuEvening.src, sloop: sloopEvening.src },
  night: { ferry: ferryNight.src, pointu: pointuNight.src, sloop: sloopNight.src },
};
