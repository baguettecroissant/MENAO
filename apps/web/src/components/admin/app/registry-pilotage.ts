import { lazy } from "react";
import { fr } from "@/i18n/fr";
import type { AdminScreenDef } from "./types";

const launch = () => import("./screens/pilotage-lancement");
const launchFollow = () => import("./screens/pilotage-lancement-suivi");
const settings = () => import("./screens/pilotage-reglages");
const follow = () => import("./screens/pilotage-suivi");
const tower = () => import("./screens/pilotage-tour");

const admin = fr.admin.title;
const tl = fr.admin.launch;
/** Titre d'un onglet du lancement : « Chiffres · Lancement — Administration ». */
const launchTab = (title: string) => `${title} · ${tl.title} — ${admin}`;

/**
 * Écrans du groupe « pilotage » de l'administration (ADR 0419) : lancement, réglages, listes,
 * suivi technique, activité et journal. Les rubriques du menu sont lues à l'ouverture, les autres
 * quand leur lien est à l'écran. Les adresses fixes du lancement (`chiffres`, `codes`, `rythme`,
 * `taches/nouvelle`) passent avant le modèle `[id]` du même niveau.
 */
export const pilotageScreens: readonly AdminScreenDef[] = [
  // Tour de contrôle des demandes (ADR 0420) : chiffres du jour, lus à l'ouverture de l'écran.
  {
    path: "/admin/tour-de-controle",
    title: `${fr.admin.tower.title} — ${admin}`,
    Screen: lazy(() => tower().then((m) => ({ default: m.TowerScreen }))),
    load: tower,
    view: "tour-de-controle",
    ahead: false,
  },
  // Rubriques du menu : lues à l'ouverture.
  {
    path: "/admin/lancement",
    title: `${tl.title} — ${admin}`,
    Screen: lazy(() => launch().then((m) => ({ default: m.LaunchScreen }))),
    load: launch,
    view: "lancement",
  },
  {
    path: "/admin/reglages",
    title: `${fr.admin.settingsPage.title} — ${admin}`,
    Screen: lazy(() => settings().then((m) => ({ default: m.SettingsScreen }))),
    load: settings,
    view: "reglages",
  },
  {
    path: "/admin/referentiels",
    title: `${fr.admin.references.title} — ${admin}`,
    Screen: lazy(() => settings().then((m) => ({ default: m.ReferencesScreen }))),
    load: settings,
    view: "referentiels",
  },
  {
    path: "/admin/journal",
    title: `${fr.admin.journal.title} — ${admin}`,
    Screen: lazy(() => follow().then((m) => ({ default: m.JournalScreen }))),
    load: follow,
    view: "journal",
  },
  {
    path: "/admin/technique",
    title: `${fr.admin.ai.title} — ${admin}`,
    Screen: lazy(() => follow().then((m) => ({ default: m.AiScreen }))),
    load: follow,
    view: "technique",
  },
  // Onglets et fiches : lus quand leur lien est à l'écran.
  {
    path: "/admin/lancement/chiffres",
    title: launchTab(tl.figures.title),
    Screen: lazy(() => launchFollow().then((m) => ({ default: m.LaunchFiguresTabScreen }))),
    load: launchFollow,
    view: "lancement-chiffres",
    onSight: true,
  },
  {
    path: "/admin/lancement/codes",
    title: launchTab(tl.codes.title),
    Screen: lazy(() => launchFollow().then((m) => ({ default: m.LaunchCodesScreen }))),
    load: launchFollow,
    view: "lancement-codes",
    onSight: true,
  },
  {
    path: "/admin/lancement/codes/[id]",
    title: launchTab(tl.codes.title),
    Screen: lazy(() => launchFollow().then((m) => ({ default: m.LaunchCodeScreen }))),
    load: launchFollow,
    view: "lancement-codes-fiche",
    onSight: true,
  },
  {
    path: "/admin/lancement/rythme",
    title: launchTab(tl.pace.title),
    Screen: lazy(() => launchFollow().then((m) => ({ default: m.LaunchPaceScreen }))),
    load: launchFollow,
    view: "lancement-rythme",
    onSight: true,
  },
  {
    path: "/admin/lancement/rythme/reglages",
    title: launchTab(tl.pace.settings.title),
    Screen: lazy(() => launchFollow().then((m) => ({ default: m.LaunchPaceSettingsScreen }))),
    load: launchFollow,
    view: "lancement-rythme-reglages",
    onSight: true,
  },
  {
    path: "/admin/lancement/taches/nouvelle",
    title: `${tl.title} — ${admin}`,
    Screen: lazy(() => launch().then((m) => ({ default: m.LaunchNewTaskScreen }))),
    load: launch,
    view: "lancement-taches-nouvelle",
    onSight: true,
  },
  {
    path: "/admin/lancement/taches/[id]",
    title: `${tl.title} — ${admin}`,
    Screen: lazy(() => launch().then((m) => ({ default: m.LaunchTaskScreen }))),
    load: launch,
    view: "lancement-taches-fiche",
    onSight: true,
  },
  {
    path: "/admin/lancement/[id]",
    title: `${tl.title} — ${admin}`,
    Screen: lazy(() => launch().then((m) => ({ default: m.LaunchMemberScreen }))),
    load: launch,
    view: "lancement-fiche",
    onSight: true,
  },
  {
    path: "/admin/reglages/equipe",
    title: `${fr.admin.settingsPage.tabs.team} — ${admin}`,
    Screen: lazy(() => settings().then((m) => ({ default: m.StaffScreen }))),
    load: settings,
    view: "reglages-equipe",
    onSight: true,
  },
  {
    path: "/admin/technique/notifications",
    title: `${fr.admin.webhooks.title} — ${admin}`,
    Screen: lazy(() => follow().then((m) => ({ default: m.WebhooksScreen }))),
    load: follow,
    view: "technique-notifications",
    onSight: true,
  },
  {
    path: "/admin/technique/factures-electroniques",
    title: `${fr.admin.einvoices.title} — ${admin}`,
    Screen: lazy(() => follow().then((m) => ({ default: m.EInvoicesScreen }))),
    load: follow,
    view: "technique-factures",
    onSight: true,
  },
  {
    path: "/admin/activite",
    title: `${fr.admin.activityLog.title} — ${admin}`,
    Screen: lazy(() => follow().then((m) => ({ default: m.ActivityScreen }))),
    load: follow,
    view: "activite",
    onSight: true,
  },
];
