import { lazy } from "react";
import { fr } from "@/i18n/fr";
import type { AdminScreenDef } from "./types";

const calls = () => import("./screens/artisans-appels");
const files = () => import("./screens/artisans-files");
const sheet = () => import("./screens/artisans-fiche");
const compliance = () => import("./screens/artisans-conformite");

/**
 * Écrans du groupe « artisans » de l'administration (ADR 0419) : dossiers artisans, fiche d'un
 * artisan et rubrique « Conformité ». Titres d'onglet des anciennes pages (celui du back-office
 * quand la page n'en avait pas).
 */
export const artisansScreens: readonly AdminScreenDef[] = [
  // Rubriques du menu : lues à l'ouverture.
  {
    path: "/admin/appels",
    title: `${fr.admin.calls.title} — ${fr.admin.title}`,
    Screen: lazy(() => calls().then((m) => ({ default: m.CallsScreen }))),
    load: calls,
    view: "appels",
  },
  {
    path: "/admin/artisans",
    title: fr.admin.title,
    Screen: lazy(() => files().then((m) => ({ default: m.ArtisanFilesScreen }))),
    load: files,
    view: "artisans",
  },
  {
    path: "/admin/conformite",
    title: fr.admin.title,
    Screen: lazy(() => compliance().then((m) => ({ default: m.ComplianceRenewalsScreen }))),
    load: compliance,
    view: "conformite",
  },
  // Onglets et fiches : lus quand leur lien est à l'écran.
  {
    path: "/admin/artisans/inscriptions",
    title: fr.admin.title,
    Screen: lazy(() => files().then((m) => ({ default: m.StalledSignupsScreen }))),
    load: files,
    view: "artisans-inscriptions",
    onSight: true,
  },
  {
    path: "/admin/artisans/[id]",
    title: fr.admin.title,
    Screen: lazy(() => sheet().then((m) => ({ default: m.ArtisanScreen }))),
    load: sheet,
    view: "artisans-fiche",
    onSight: true,
    // Une vingtaine de lectures et des liens signés : lue à l'ouverture seulement.
    ahead: false,
  },
  {
    path: "/admin/conformite/echeances",
    title: fr.admin.title,
    Screen: lazy(() => compliance().then((m) => ({ default: m.ComplianceExpiringScreen }))),
    load: compliance,
    view: "conformite-echeances",
    onSight: true,
  },
  {
    path: "/admin/conformite/controles",
    title: `${fr.admin.spotChecks.title} — MENAO`,
    Screen: lazy(() => compliance().then((m) => ({ default: m.SpotChecksScreen }))),
    load: compliance,
    view: "conformite-controles",
    onSight: true,
  },
];
