import { lazy } from "react";
import { fr } from "@/i18n/fr";
import type { AdminScreenDef } from "./types";

const commercials = () => import("./screens/equipe-commerciaux");
const commercialPages = () => import("./screens/equipe-commerciaux-pages");
const candidates = () => import("./screens/equipe-candidats");

const titled = (title: string) => `${title} — ${fr.admin.title}`;

/**
 * Écrans du groupe « equipe » de l'administration (ADR 0419) : les commerciaux, rubrique du menu
 * (« Apporteurs »), lus à l'ouverture ; leurs fiches, la carte, le pilotage et les candidats,
 * quand leur lien est à l'écran. Adresses fixes avant les fiches du même niveau.
 */
export const equipeScreens: readonly AdminScreenDef[] = [
  {
    path: "/admin/commerciaux",
    title: titled(fr.admin.commercials.title),
    Screen: lazy(() => commercials().then((m) => ({ default: m.CommercialsScreen }))),
    load: commercials,
    view: "commerciaux",
  },
  {
    path: "/admin/commerciaux/carte",
    title: titled(fr.commercialTeam.map.title),
    Screen: lazy(() => commercialPages().then((m) => ({ default: m.CommercialMapScreen }))),
    load: commercialPages,
    view: "commerciaux-carte",
    onSight: true,
  },
  {
    path: "/admin/commerciaux/pilotage",
    title: titled(fr.commercialTeam.pilot.title),
    Screen: lazy(() => commercialPages().then((m) => ({ default: m.CommercialPilotScreen }))),
    load: commercialPages,
    view: "commerciaux-pilotage",
    onSight: true,
  },
  {
    path: "/admin/commerciaux/[id]",
    title: titled(fr.admin.commercials.title),
    Screen: lazy(() => commercialPages().then((m) => ({ default: m.CommercialScreen }))),
    load: commercialPages,
    view: "commerciaux-fiche",
    onSight: true,
  },
  {
    path: "/admin/candidats",
    title: titled(fr.admin.candidates.title),
    Screen: lazy(() => candidates().then((m) => ({ default: m.CandidatesScreen }))),
    load: candidates,
    view: "candidats",
    onSight: true,
  },
  {
    path: "/admin/candidats/reunions",
    title: titled(fr.admin.candidates.meetings.title),
    Screen: lazy(() => candidates().then((m) => ({ default: m.MeetingsScreen }))),
    load: candidates,
    view: "candidats-reunions",
    onSight: true,
  },
  {
    path: "/admin/candidats/[id]",
    title: titled(fr.admin.candidates.title),
    Screen: lazy(() => candidates().then((m) => ({ default: m.CandidateScreen }))),
    load: candidates,
    view: "candidats-fiche",
    onSight: true,
  },
  {
    path: "/admin/candidats/[id]/test",
    title: titled(fr.admin.candidates.test.title),
    Screen: lazy(() => candidates().then((m) => ({ default: m.CandidateTestScreen }))),
    load: candidates,
    view: "candidats-fiche-test",
    onSight: true,
  },
];
