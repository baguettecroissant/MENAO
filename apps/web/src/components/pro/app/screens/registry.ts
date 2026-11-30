import type { TeamPermission } from "@menao/core";
import type { QueryClient } from "@tanstack/react-query";
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { fr } from "@/i18n/fr";
import { libraryQuery } from "@/lib/artisan/library-queries";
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
import { profileHubQuery } from "@/lib/artisan/profile-hub-queries";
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
  /** Données de l'écran, lues d'avance (sans effet si elles sont déjà fraîches). */
  preload?: (ctx: Preload) => void;
};

const money = () => import("./money-screens");
const profile = () => import("./profile-screen");
const titled = (name: string) => `${name} — MENAO`;

export const SCREENS: readonly ScreenDef[] = [
  {
    path: "/pro/mon-profil",
    title: titled(fr.pro.hub.title),
    Screen: lazy(() => profile().then((m) => ({ default: m.ProfileScreen }))),
    load: profile,
    preload: ({ queryClient }) => void queryClient.prefetchQuery(profileHubQuery),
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
    preload: ({ queryClient }) => void queryClient.prefetchQuery(libraryQuery),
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
