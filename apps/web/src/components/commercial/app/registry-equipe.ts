import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const lead = () => import("@/components/commercial/v3/screens/lead-screens");
const t = fr.advisor.lead;

/** Espace du responsable (F-514, ADR 0673) : cinq écrans, une seule lecture de l'équipe. */
export const equipeScreens: readonly CommercialScreenDef[] = [
  {
    path: "/commercial/equipe",
    title: titled(t.title),
    Screen: lazy(() => lead().then((m) => ({ default: m.LeadTeamScreen }))),
    load: lead,
    view: "equipe",
    onSight: true,
  },
  {
    path: "/commercial/equipe/planning",
    title: titled(t.planning),
    Screen: lazy(() => lead().then((m) => ({ default: m.LeadPlanningScreen }))),
    load: lead,
    view: "equipe",
    onSight: true,
  },
  {
    path: "/commercial/equipe/terrain",
    title: titled(t.coverage),
    Screen: lazy(() => lead().then((m) => ({ default: m.LeadFieldScreen }))),
    load: lead,
    view: "equipe",
    onSight: true,
  },
  {
    path: "/commercial/equipe/resultats",
    title: titled(t.results),
    Screen: lazy(() => lead().then((m) => ({ default: m.LeadResultsScreen }))),
    load: lead,
    view: "equipe",
    onSight: true,
  },
  {
    path: "/commercial/equipe/livre-dor",
    title: titled(fr.advisor.guestbook.title),
    Screen: lazy(() => lead().then((m) => ({ default: m.LeadGuestbookScreen }))),
    load: lead,
    view: "equipe",
    onSight: true,
  },
];
