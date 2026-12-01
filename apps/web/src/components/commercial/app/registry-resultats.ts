import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const screens = () => import("./screens/resultats-screens");

/**
 * Écrans du groupe « resultats » de l'espace commercial (ADR 0418) : « Mes gains » du menu, lu à
 * l'ouverture ; les autres (relevé, primes à venir, facturation, défi, bilan du lundi), plus
 * rares, quand leur lien est à l'écran.
 */
export const resultatsScreens: readonly CommercialScreenDef[] = [
  {
    path: "/commercial/resultats",
    title: titled(fr.commercialResults.title),
    Screen: lazy(() => screens().then((m) => ({ default: m.ResultsScreen }))),
    load: screens,
    view: "resultats",
  },
  {
    path: "/commercial/resultats/a-venir",
    title: titled(fr.commercialGains.hero.upcoming),
    Screen: lazy(() => screens().then((m) => ({ default: m.UpcomingScreen }))),
    load: screens,
    view: "a-venir",
    onSight: true,
  },
  {
    path: "/commercial/resultats/releve/[id]",
    title: titled(fr.commercialGains.steps.ctaShort),
    Screen: lazy(() => screens().then((m) => ({ default: m.StatementScreen }))),
    load: screens,
    view: "releve",
    onSight: true,
  },
  {
    path: "/commercial/facturation",
    title: titled(fr.commercialGains.billing.title),
    Screen: lazy(() => screens().then((m) => ({ default: m.BillingScreen }))),
    load: screens,
    view: "facturation",
    onSight: true,
  },
  {
    path: "/commercial/defi",
    title: titled(fr.commercialTeam.challenge.eyebrow),
    Screen: lazy(() => screens().then((m) => ({ default: m.ChallengeScreen }))),
    load: screens,
    view: "defi",
    onSight: true,
  },
  {
    path: "/commercial/semaine",
    title: titled(fr.commercialCoach.week.title),
    Screen: lazy(() => screens().then((m) => ({ default: m.WeekScreen }))),
    load: screens,
    view: "semaine",
    onSight: true,
  },
];
