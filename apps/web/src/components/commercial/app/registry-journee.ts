import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const day = () => import("./screens/journee-screens");
const tour = () => import("./screens/journee-tour-screens");

/** Écrans du groupe « journee » de l'espace commercial (ADR 0418). */
export const journeeScreens: readonly CommercialScreenDef[] = [
  // Menu de l'espace commercial : lu à l'ouverture.
  {
    path: "/commercial/journee",
    title: titled(fr.commercialProspects.day.title),
    Screen: lazy(() => day().then((m) => ({ default: m.DayScreen }))),
    load: day,
    view: "journee",
  },
  {
    path: "/commercial/tournee",
    title: titled(fr.commercialField.tour.title),
    Screen: lazy(() => tour().then((m) => ({ default: m.TourScreen }))),
    load: tour,
    view: "tournee",
  },
  {
    path: "/commercial/planning",
    title: titled(fr.commercialLaunch.title),
    Screen: lazy(() => day().then((m) => ({ default: m.PlanningScreen }))),
    load: day,
    view: "planning",
  },
  // Lus quand leur lien est à l'écran.
  {
    path: "/commercial/tournee/[id]",
    title: titled(fr.commercialField.tour.title),
    Screen: lazy(() => tour().then((m) => ({ default: m.TourSummaryScreen }))),
    load: tour,
    view: "tournee-bilan",
    onSight: true,
  },
  {
    path: "/commercial/annonces",
    title: titled(fr.commercialTeam.announcements.title),
    Screen: lazy(() => day().then((m) => ({ default: m.AnnouncementsScreen }))),
    load: day,
    view: "annonces",
    onSight: true,
  },
  {
    path: "/commercial/objection",
    title: titled(fr.commercialCoach.objection.title),
    Screen: lazy(() => day().then((m) => ({ default: m.ObjectionScreen }))),
    load: day,
    view: "objection",
    onSight: true,
  },
  {
    path: "/commercial/notifications",
    title: titled(fr.commercialField.moments.push.title),
    Screen: lazy(() => day().then((m) => ({ default: m.NotificationsScreen }))),
    load: day,
    view: "notifications",
    onSight: true,
  },
];
