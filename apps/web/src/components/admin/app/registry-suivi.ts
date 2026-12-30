import { lazy } from "react";
import { fr } from "@/i18n/fr";
import type { AdminScreenDef } from "./types";

const home = () => import("./screens/accueil");
const tasks = () => import("./screens/a-traiter");
const search = () => import("./screens/recherche");
const tickets = () => import("./screens/suivi-tickets");
const requests = () => import("./screens/suivi-demandes");
const chantiers = () => import("./screens/suivi-chantiers");
const people = () => import("./screens/suivi-personnes");
const secretary = () => import("./screens/suivi-secretaire");

const titled = (title: string) => `${title} — ${fr.admin.title}`;

/**
 * Écrans du groupe « suivi » de l'administration (ADR 0419). La conversation du chantier d'un
 * ticket (`/admin/tickets/[id]/conversation`) reste à la page du serveur : chaque ouverture est
 * inscrite au journal par la base (ADR 0277), elle ne doit jamais être lue d'avance.
 */
export const suiviScreens: readonly AdminScreenDef[] = [
  // Rubriques du menu : lues à l'ouverture.
  {
    path: "/admin",
    title: titled(fr.admin.sections.home),
    Screen: lazy(() => home().then((m) => ({ default: m.AdminHomeScreen }))),
    load: home,
    view: "accueil",
  },
  {
    path: "/admin/a-traiter",
    title: titled(fr.admin.sections.tasks),
    Screen: lazy(() => tasks().then((m) => ({ default: m.TasksScreen }))),
    load: tasks,
    view: "a-traiter",
  },
  {
    path: "/admin/tickets",
    title: titled(fr.admin.tickets.title),
    Screen: lazy(() => tickets().then((m) => ({ default: m.TicketsScreen }))),
    load: tickets,
    view: "tickets",
  },
  {
    path: "/admin/demandes",
    title: titled(fr.admin.followUp.requests.title),
    Screen: lazy(() => requests().then((m) => ({ default: m.RequestsScreen }))),
    load: requests,
    view: "demandes",
  },
  {
    path: "/admin/chantiers",
    title: titled(fr.admin.followUp.chantiers.title),
    Screen: lazy(() => chantiers().then((m) => ({ default: m.ChantiersScreen }))),
    load: chantiers,
    view: "chantiers",
  },
  {
    path: "/admin/personnes",
    title: titled(fr.admin.people.title),
    Screen: lazy(() => people().then((m) => ({ default: m.PeopleScreen }))),
    load: people,
    view: "personnes",
  },
  // Pilotes de la secrétaire (F-278, ADR 0474).
  {
    path: "/admin/secretaire",
    title: titled(fr.admin.secretary.title),
    Screen: lazy(() => secretary().then((m) => ({ default: m.SecretaryScreen }))),
    load: secretary,
    view: "secretaire",
  },
  // Recherche et fiches : lues quand leur lien est à l'écran.
  {
    path: "/admin/recherche",
    title: titled(fr.admin.search.title),
    Screen: lazy(() => search().then((m) => ({ default: m.AdminSearchScreen }))),
    load: search,
    view: "recherche",
    onSight: true,
  },
  {
    path: "/admin/tickets/[id]",
    title: titled(fr.admin.tickets.title),
    Screen: lazy(() => tickets().then((m) => ({ default: m.TicketScreen }))),
    load: tickets,
    view: "tickets-fiche",
    onSight: true,
  },
  {
    path: "/admin/demandes/[id]",
    title: titled(fr.admin.followUp.requests.title),
    Screen: lazy(() => requests().then((m) => ({ default: m.RequestScreen }))),
    load: requests,
    view: "demandes-fiche",
    onSight: true,
  },
  {
    path: "/admin/chantiers/[id]",
    title: titled(fr.admin.followUp.chantiers.title),
    Screen: lazy(() => chantiers().then((m) => ({ default: m.ChantierScreen }))),
    load: chantiers,
    view: "chantiers-fiche",
    onSight: true,
  },
  {
    path: "/admin/personnes/[id]",
    title: titled(fr.admin.people.title),
    Screen: lazy(() => people().then((m) => ({ default: m.PersonScreen }))),
    load: people,
    view: "personnes-fiche",
    onSight: true,
  },
];
