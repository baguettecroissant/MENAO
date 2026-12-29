import { lazy } from "react";
import type { BaseScreen } from "@/components/app/screens";
import { fr } from "@/i18n/fr";
import type { ClientViewKind } from "@/lib/client/views";

/**
 * Écran de l'espace client affiché par le navigateur (navigation sans serveur, ADR 0417) : son
 * adresse, son titre, son code et la vue qu'il affiche.
 */
export type ClientScreenDef = BaseScreen & {
  view: ClientViewKind;
  /** Lu d'avance seulement quand son lien est à l'écran (sinon à l'ouverture de l'espace). */
  onSight?: true;
};

const home = () => import("./screens/home-screen");
const menu = () => import("./screens/menu-screens");
const chantier = () => import("./screens/chantier-screen");
const quote = () => import("./screens/quote-screen");
const steps = () => import("./screens/step-screens");
const space = () => import("./screens/space-screens");
const logement = () => import("./screens/logement-screen");
const titled = (name: string) => `${name} — MENAO`;

export const CLIENT_SCREENS: readonly ClientScreenDef[] = [
  // Menu de l'espace client : lu à l'ouverture.
  {
    path: "/mon-espace",
    title: titled(fr.clientSpace.nav.home),
    Screen: lazy(() => home().then((m) => ({ default: m.HomeScreen }))),
    load: home,
    view: "accueil",
  },
  {
    path: "/mon-espace/messages",
    title: titled(fr.messages.title),
    Screen: lazy(() => menu().then((m) => ({ default: m.MessagesScreen }))),
    load: menu,
    view: "messages",
  },
  {
    path: "/mon-espace/documents",
    title: titled(fr.clientDocuments.title),
    Screen: lazy(() => menu().then((m) => ({ default: m.DocumentsScreen }))),
    load: menu,
    view: "documents",
  },
  // Espace vivant (F-237, ADR 0435) : rubriques du menu, lues à l'ouverture.
  {
    path: "/mon-espace/artisans",
    title: titled(fr.clientSpace.artisans.title),
    Screen: lazy(() => space().then((m) => ({ default: m.ArtisansScreen }))),
    load: space,
    view: "artisans",
  },
  {
    path: "/mon-espace/logement",
    title: titled(fr.clientSpace.logement.title),
    Screen: lazy(() => logement().then((m) => ({ default: m.LogementScreen }))),
    load: logement,
    view: "logement",
  },
  {
    path: "/mon-espace/aide",
    title: titled(fr.clientSpace.help.title),
    Screen: lazy(() => space().then((m) => ({ default: m.HelpScreen }))),
    load: space,
    view: "aide",
    onSight: true,
  },
  {
    path: "/mon-espace/application",
    title: titled(fr.clientSpace.app.title),
    Screen: lazy(() => space().then((m) => ({ default: m.AppScreen }))),
    load: space,
    view: "application",
    onSight: true,
  },
  // Lus quand leur lien est à l'écran.
  {
    path: "/mon-espace/nouvelle-demande",
    title: titled(fr.myChantiers.start),
    Screen: lazy(() => menu().then((m) => ({ default: m.NewRequestScreen }))),
    load: menu,
    view: "nouvelle-demande",
    onSight: true,
  },
  {
    path: "/mon-espace/inviter-un-artisan",
    title: titled(fr.inviteArtisan.title),
    Screen: lazy(() => menu().then((m) => ({ default: m.InviteScreen }))),
    load: menu,
    view: "inviter",
    onSight: true,
  },
  {
    path: "/mon-espace/chantiers/[id]",
    title: titled(fr.chantier.tabs.suivi),
    Screen: lazy(() => chantier().then((m) => ({ default: m.ChantierScreen }))),
    load: chantier,
    view: "chantier",
    onSight: true,
  },
  {
    path: "/mon-espace/devis/[id]",
    title: titled(fr.clientQuote.titleFallback),
    Screen: lazy(() => quote().then((m) => ({ default: m.QuoteScreen }))),
    load: quote,
    view: "devis",
    onSight: true,
  },
  {
    path: "/mon-espace/messages/[id]",
    title: titled(fr.messages.title),
    Screen: lazy(() => menu().then((m) => ({ default: m.ConversationScreen }))),
    load: menu,
    view: "conversation",
    onSight: true,
  },
  {
    path: "/mon-espace/chantiers/[id]/avis",
    title: titled(fr.review.pageTitle),
    Screen: lazy(() => steps().then((m) => ({ default: m.ReviewScreen }))),
    load: steps,
    view: "avis",
    onSight: true,
  },
  {
    path: "/mon-espace/chantiers/[id]/signaler",
    title: titled(fr.dispute.reportTitle),
    Screen: lazy(() => steps().then((m) => ({ default: m.ReportScreen }))),
    load: steps,
    view: "signalement",
    onSight: true,
  },
];
