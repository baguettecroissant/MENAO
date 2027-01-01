import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const day = () => import("./screens/journee-screens");
const home = () => import("@/components/commercial/v3/screens/home-screen");
const week = () => import("@/components/commercial/v3/screens/planning-screen");
const ride = () => import("@/components/commercial/v3/screens/ride-screen");
const tour = () => import("./screens/journee-tour-screens");

/** Écrans du groupe « journee » de l'espace commercial (ADR 0418). */
export const journeeScreens: readonly CommercialScreenDef[] = [
  // Menu de l'espace commercial : lu à l'ouverture.
  {
    path: "/commercial/journee",
    title: titled(fr.advisor.tabs.home),
    Screen: lazy(() => home().then((m) => ({ default: m.HomeScreen }))),
    load: home,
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
    title: titled(fr.advisor.planning.title),
    Screen: lazy(() => week().then((m) => ({ default: m.PlanningScreen }))),
    load: week,
    view: "planning",
  },
  {
    path: "/commercial/en-tournee",
    title: titled(fr.advisor.ride.label),
    Screen: lazy(() => ride().then((m) => ({ default: m.RideScreen }))),
    load: ride,
    view: "en-tournee",
  },
  // Lus quand leur lien est à l'écran.
  {
    path: "/commercial/lancement",
    title: titled(fr.commercialLaunch.title),
    Screen: lazy(() => day().then((m) => ({ default: m.LaunchScreen }))),
    load: day,
    view: "lancement",
    onSight: true,
  },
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
