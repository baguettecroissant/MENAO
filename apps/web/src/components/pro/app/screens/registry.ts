import { agendaLoadRange, agendaViewFrom, type TeamPermission } from "@menao/core";
import type { QueryClient } from "@tanstack/react-query";
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { fr } from "@/i18n/fr";
import { FREE_DAYS_HORIZON } from "@/lib/artisan/agenda-month-stats";
import {
  agendaAbsencesQuery,
  agendaActivityQuery,
  agendaItemsQuery,
} from "@/lib/artisan/agenda-queries";
import { conversationsQuery, dashboardQuery, requestsQuery } from "@/lib/artisan/menu-queries";
import type { MenuViewName } from "@/lib/artisan/menu-views-actions";
import {
  advancedAccountingKey,
  expensesKey,
  fetchAdvancedAccounting,
  fetchExpenses,
  fetchInvoices,
  fetchPaymentDefaults,
  fetchQuotes,
  invoicesKey,
  paymentDefaultsKey,
  quotesKey,
} from "@/lib/artisan/money-data";
import type { createClient } from "@/lib/supabase/client";
import type { ProSpace } from "../space-context";

type Preload = {
  queryClient: QueryClient;
  supabase: ReturnType<typeof createClient>;
  space: ProSpace;
};

/**
 * Écran de l'espace pro affiché par le navigateur (navigation sans serveur, ADR 0413) : son
 * adresse, son titre d'onglet, le droit qu'il demande, son code (chargé à part) et la lecture de
 * ses données, faite d'avance pour qu'il s'ouvre sans attente.
 */
export type ScreenDef = {
  path: string;
  title: string;
  permission?: TeamPermission;
  Screen: LazyExoticComponent<ComponentType>;
  /** Code de l'écran, chargé d'avance. */
  load: () => Promise<unknown>;
  /** Données lues d'avance dans Supabase (sans effet si elles sont déjà fraîches). */
  preload?: (ctx: Preload) => void;
  /** Vue rendue par le serveur : lue d'avance avec les autres, en un seul aller-retour. */
  view?: MenuViewName;
};

const home = () => import("./home-screens");
const agenda = () => import("./agenda-screen");
const messages = () => import("./messages-screen");
const secretary = () => import("./secretary-screen");
const storefront = () => import("./storefront-screens");
const money = () => import("./money-screens");
const profile = () => import("./profile-screen");
const titled = (name: string) => `${name} — MENAO`;

export const SCREENS: readonly ScreenDef[] = [
  // Menu de l'espace pro (ADR 0414), dans l'ordre du menu.
  {
    path: "/pro/tableau-de-bord",
    title: titled(fr.pro.dashboard.title),
    Screen: lazy(() => home().then((m) => ({ default: m.DashboardScreen }))),
    load: home,
    preload: ({ queryClient, supabase, space }) => {
      // Ouvrier (ADR 0241) : ses chantiers seulement, sans les chiffres de l'accueil.
      if (space.teamPosition === "ouvrier") {
        void queryClient.prefetchQuery(agendaActivityQuery(supabase, space.artisanId));
      } else {
        void queryClient.prefetchQuery(dashboardQuery(queryClient, supabase, space));
      }
    },
  },
  {
    path: "/pro/demandes",
    title: titled(fr.pro.onboarding.requests.title),
    permission: "requests",
    Screen: lazy(() => home().then((m) => ({ default: m.RequestsScreen }))),
    load: home,
    preload: ({ queryClient, supabase, space }) =>
      void queryClient.prefetchQuery(requestsQuery(queryClient, supabase, space)),
  },
  {
    path: "/pro/chantiers",
    title: titled(fr.pro.chantiers.title),
    Screen: lazy(() => home().then((m) => ({ default: m.ChantiersScreen }))),
    load: home,
    preload: ({ queryClient, supabase, space }) =>
      void queryClient.prefetchQuery(agendaActivityQuery(supabase, space.artisanId)),
  },
  {
    path: "/pro/agenda",
    title: titled(fr.pro.agenda.title),
    Screen: lazy(() => agenda().then((m) => ({ default: m.AgendaScreen }))),
    load: agenda,
    view: "agenda",
    // Période affichée à l'ouverture (vue et jour par défaut) : lue d'avance elle aussi.
    preload: ({ queryClient, supabase, space }) => {
      const { view, date } = agendaViewFrom({}, space.today);
      const range = agendaLoadRange(view, date, space.today, FREE_DAYS_HORIZON);
      const { artisanId } = space;
      void queryClient.prefetchQuery(
        agendaItemsQuery(supabase, artisanId, range.first, range.last),
      );
      void queryClient.prefetchQuery(
        agendaAbsencesQuery(supabase, artisanId, range.first, range.absencesTo),
      );
      if (range.upcoming) {
        void queryClient.prefetchQuery(
          agendaItemsQuery(supabase, artisanId, range.upcoming.first, range.upcoming.last),
        );
      }
    },
  },
  {
    path: "/pro/messages",
    title: titled(fr.messages.title),
    Screen: lazy(() => messages().then((m) => ({ default: m.MessagesScreen }))),
    load: messages,
    preload: ({ queryClient, supabase, space }) =>
      void queryClient.prefetchQuery(conversationsQuery(supabase, space.artisanId)),
  },
  {
    path: "/pro/secretaire",
    title: titled(fr.pro.secretaryPage.title),
    permission: "secretary",
    Screen: lazy(() => secretary().then((m) => ({ default: m.SecretaryScreen }))),
    load: secretary,
    view: "secretaire",
  },
  {
    path: "/pro/profil",
    title: titled(fr.pro.publicProfile.title),
    permission: "storefront",
    Screen: lazy(() => storefront().then((m) => ({ default: m.StorefrontProfileScreen }))),
    load: storefront,
    view: "fiche",
  },
  {
    path: "/pro/avis",
    title: titled(fr.pro.reviews.title),
    permission: "storefront",
    Screen: lazy(() => storefront().then((m) => ({ default: m.ReviewsListScreen }))),
    load: storefront,
    view: "avis",
  },
  {
    path: "/pro/grade",
    title: titled(fr.pro.grade.title),
    permission: "storefront",
    Screen: lazy(() => storefront().then((m) => ({ default: m.GradeProgressScreen }))),
    load: storefront,
    view: "grade",
  },
  {
    path: "/pro/mon-profil",
    title: titled(fr.pro.hub.title),
    Screen: lazy(() => profile().then((m) => ({ default: m.ProfileScreen }))),
    load: profile,
    view: "profil",
  },
  {
    path: "/pro/devis",
    title: titled(fr.pro.quote.list.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.QuotesScreen }))),
    load: money,
    preload: ({ queryClient, supabase, space }) => {
      void queryClient.prefetchQuery({
        queryKey: quotesKey(space.artisanId),
        queryFn: () => fetchQuotes(supabase),
      });
      void queryClient.prefetchQuery({
        queryKey: advancedAccountingKey,
        queryFn: () => fetchAdvancedAccounting(supabase),
        staleTime: 10 * 60_000,
      });
    },
  },
  {
    path: "/pro/factures",
    title: titled(fr.pro.invoices.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.InvoicesScreen }))),
    load: money,
    preload: ({ queryClient, supabase, space }) =>
      void queryClient.prefetchQuery({
        queryKey: invoicesKey(space.artisanId),
        queryFn: () => fetchInvoices(supabase, space.artisanId),
      }),
  },
  {
    path: "/pro/depenses",
    title: titled(fr.pro.expenses.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.ExpensesScreen }))),
    load: money,
    preload: ({ queryClient, supabase, space }) =>
      void queryClient.prefetchQuery({
        queryKey: expensesKey(space.artisanId),
        queryFn: () => fetchExpenses(supabase),
      }),
  },
  {
    path: "/pro/bibliotheque",
    title: titled(fr.pro.library.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.LibraryScreen }))),
    load: money,
    view: "bibliotheque",
  },
  {
    path: "/pro/suivi",
    title: titled(fr.pro.moneyOverview.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.MoneyOverviewScreen }))),
    load: money,
  },
  {
    path: "/pro/paiements",
    title: fr.pro.payments.metaTitle,
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.PaymentsScreen }))),
    load: money,
    preload: ({ queryClient, supabase, space }) =>
      void queryClient.prefetchQuery({
        queryKey: paymentDefaultsKey(space.artisanId),
        queryFn: () => fetchPaymentDefaults(supabase, space.artisanId),
      }),
  },
];
