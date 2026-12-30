import { lazy } from "react";
import { fr } from "@/i18n/fr";
import type { AdminScreenDef } from "./types";

const money = () => import("./screens/argent-money");
const payouts = () => import("./screens/argent-a-verser");
const contributors = () => import("./screens/argent-contributors");
const steering = () => import("./screens/argent-steering");
const menaoInvoices = () => import("./screens/argent-factures-menao");

const titled = (title: string) => `${title} — ${fr.admin.title}`;

/** Écrans du groupe « argent » de l'administration (ADR 0419). */
export const argentScreens: readonly AdminScreenDef[] = [
  // Rubriques du menu : lues à l'ouverture.
  {
    path: "/admin/paiements",
    title: titled(fr.admin.payments.title),
    Screen: lazy(() => money().then((m) => ({ default: m.PaymentsScreen }))),
    load: money,
    view: "paiements",
  },
  {
    path: "/admin/abonnements",
    title: titled(fr.admin.subscriptions.title),
    Screen: lazy(() => money().then((m) => ({ default: m.SubscriptionsScreen }))),
    load: money,
    view: "abonnements",
  },
  {
    path: "/admin/objectifs",
    title: titled(fr.admin.leads.title),
    Screen: lazy(() => steering().then((m) => ({ default: m.LeadTargetsScreen }))),
    load: steering,
    view: "objectifs",
  },
  {
    path: "/admin/marche",
    title: titled(fr.admin.market.title),
    Screen: lazy(() => steering().then((m) => ({ default: m.MarketScreen }))),
    load: steering,
    view: "marche",
  },
  // Onglets et fiches : lus quand leur lien est à l'écran.
  {
    path: "/admin/abonnements/recharges",
    title: titled(fr.admin.tabs.subscriptions.topUps),
    Screen: lazy(() => money().then((m) => ({ default: m.TopUpsScreen }))),
    load: money,
    view: "abonnements-recharges",
    onSight: true,
  },
  {
    path: "/admin/abonnements/factures",
    title: titled(fr.admin.tabs.subscriptions.menaoInvoices),
    Screen: lazy(() => menaoInvoices().then((m) => ({ default: m.MenaoInvoicesScreen }))),
    load: menaoInvoices,
    view: "abonnements-factures",
    onSight: true,
  },
  {
    path: "/admin/a-verser",
    title: titled(fr.admin.payouts.title),
    Screen: lazy(() => payouts().then((m) => ({ default: m.PayoutsScreen }))),
    load: payouts,
    view: "a-verser",
    onSight: true,
  },
  {
    path: "/admin/parrainages",
    title: titled(fr.admin.referrals.title),
    Screen: lazy(() => contributors().then((m) => ({ default: m.ReferralsScreen }))),
    load: contributors,
    view: "parrainages",
    onSight: true,
  },
  {
    path: "/admin/partenaires",
    title: titled(fr.admin.partners.title),
    Screen: lazy(() => contributors().then((m) => ({ default: m.PartnersScreen }))),
    load: contributors,
    view: "partenaires",
    onSight: true,
  },
  {
    path: "/admin/partenaires/[id]",
    title: titled(fr.admin.partners.editTitle),
    Screen: lazy(() => contributors().then((m) => ({ default: m.PartnerScreen }))),
    load: contributors,
    view: "partenaires-fiche",
    onSight: true,
  },
];
