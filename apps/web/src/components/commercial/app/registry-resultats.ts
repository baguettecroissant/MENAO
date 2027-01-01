import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const screens = () => import("./screens/resultats-screens");
const results = () => import("@/components/commercial/v3/screens/results-screen");
const me = () => import("@/components/commercial/v3/screens/me-screen");
const book = () => import("@/components/commercial/v3/screens/guestbook-screen");

/**
 * Écrans du groupe « resultats » de l'espace commercial (ADR 0418, 0673) : « Résultats » du menu,
 * lu à l'ouverture ; les autres (espace personnel, gains, livre d'or, relevé, primes à venir,
 * facturation, défi), quand leur lien est à l'écran.
 */
export const resultatsScreens: readonly CommercialScreenDef[] = [
  {
    path: "/commercial/resultats",
    title: titled(fr.advisor.results.title),
    Screen: lazy(() => results().then((m) => ({ default: m.ResultsScreen }))),
    load: results,
    view: "resultats",
  },
  {
    path: "/commercial/moi",
    title: titled(fr.advisor.me.title),
    Screen: lazy(() => me().then((m) => ({ default: m.MeScreen }))),
    load: me,
    view: "gains",
    onSight: true,
  },
  {
    path: "/commercial/gains",
    title: titled(fr.commercialResults.title),
    Screen: lazy(() => screens().then((m) => ({ default: m.GainsScreen }))),
    load: screens,
    view: "gains",
    onSight: true,
  },
  {
    path: "/commercial/livre-dor",
    title: titled(fr.advisor.guestbook.title),
    Screen: lazy(() => book().then((m) => ({ default: m.GuestbookScreen }))),
    load: book,
    view: "livre-dor",
    onSight: true,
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
];
