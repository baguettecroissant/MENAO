import { agendaLoadRange, agendaViewFrom, type TeamPermission } from "@menao/core";
import type { QueryClient } from "@tanstack/react-query";
import { lazy } from "react";
import type { BaseScreen } from "@/components/app/screens";
import { fr } from "@/i18n/fr";
import { FREE_DAYS_HORIZON } from "@/lib/artisan/agenda-free-days";
import {
  agendaAbsencesQuery,
  agendaActivityQuery,
  agendaItemsQuery,
} from "@/lib/artisan/agenda-queries";
import { fetchLetters, LETTERS_STALE_MS, lettersKey } from "@/lib/artisan/letters-data";
import { fetchNotes, NOTES_STALE_MS, notesKey } from "@/lib/artisan/notes-data";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import type { FicheKind } from "@/lib/artisan/fiche-queries";
import { conversationsQuery, dashboardQuery, requestsQuery } from "@/lib/artisan/menu-queries";
import {
  advancedAccountingKey,
  expenseInboundAddressKey,
  expenseInboxKey,
  expensesKey,
  fetchAdvancedAccounting,
  fetchExpenseInboundAddress,
  fetchExpenseInbox,
  fetchExpenses,
  fetchInvoices,
  fetchMoneyEnsemble,
  fetchQuoteReminders,
  fetchQuotes,
  invoicesKey,
  moneyEnsembleKey,
  quoteRemindersKey,
  quotesKey,
} from "@/lib/artisan/money-data";
import type { MenuViewName } from "@/lib/artisan/view-refs";
import type { createClient } from "@/lib/supabase/client";
import type { ProSpace } from "../space-context";

type Preload = {
  queryClient: QueryClient;
  supabase: ReturnType<typeof createClient>;
  space: ProSpace;
};

export { matchPath, type ScreenProps } from "@/components/app/screens";

/**
 * Écran de l'espace pro affiché par le navigateur (navigation sans serveur, ADR 0413) : son
 * adresse, son titre d'onglet, le droit qu'il demande, son code (chargé à part) et la lecture de
 * ses données, faite d'avance pour qu'il s'ouvre sans attente.
 */
export type ScreenDef = BaseScreen & {
  permission?: TeamPermission;
  /** Données lues d'avance dans Supabase (sans effet si elles sont déjà fraîches). */
  preload?: (ctx: Preload) => Promise<unknown>;
  /** Vue rendue par le serveur, lue d'avance elle aussi. */
  view?: MenuViewName;
  /** Fiche à identifiant : lue d'avance quand son lien est à l'écran (ADR 0415). */
  fiche?: FicheKind;
  /**
   * Vue lue d'avance seulement quand son lien est à l'écran, pas à l'ouverture de l'espace : écrans
   * moins visités (lot C, ADR 0416).
   */
  onSight?: true;
};

const home = () => import("./home-screens");
const agenda = () => import("./agenda-screen");
const notes = () => import("./notes-screen");
const messages = () => import("./messages-screen");
const secretary = () => import("./secretary-screen");
const storefront = () => import("./storefront-screens");
const letters = () => import("./letters-screen");
const money = () => import("./money-screens");
const dataImport = () => import("../../import/import-view");
const balance = () => import("./balance-screen");
const company = () => import("./company-screen");
const chantier = () => import("./chantier-screen");
const fiches = () => import("./fiche-screens");
const quoteEditor = () => import("./quote-editor-screen");
const work = () => import("./work-screen");
const space = () => import("./space-screens");
const moneyTools = () => import("./money-tool-screens");
const technicalNote = () => import("./technical-note-screen");
const quoteSteps = () => import("./quote-step-screens");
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
      return space.teamPosition === "ouvrier"
        ? queryClient.prefetchQuery(agendaActivityQuery(supabase, space.artisanId))
        : queryClient.prefetchQuery(dashboardQuery(queryClient, supabase, space));
    },
  },
  {
    path: "/pro/demandes",
    title: titled(fr.pro.onboarding.requests.title),
    permission: "requests",
    Screen: lazy(() => home().then((m) => ({ default: m.RequestsScreen }))),
    load: home,
    preload: ({ queryClient, supabase, space }) =>
      queryClient.prefetchQuery(requestsQuery(queryClient, supabase, space)),
  },
  {
    path: "/pro/chantiers",
    title: titled(fr.pro.chantiers.title),
    Screen: lazy(() => home().then((m) => ({ default: m.ChantiersScreen }))),
    load: home,
    preload: ({ queryClient, supabase, space }) =>
      queryClient.prefetchQuery(agendaActivityQuery(supabase, space.artisanId)),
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
      return Promise.all([
        queryClient.prefetchQuery(agendaItemsQuery(supabase, artisanId, range.first, range.last)),
        queryClient.prefetchQuery(
          agendaAbsencesQuery(supabase, artisanId, range.first, range.absencesTo),
        ),
        range.upcoming &&
          queryClient.prefetchQuery(
            agendaItemsQuery(supabase, artisanId, range.upcoming.first, range.upcoming.last),
          ),
      ]);
    },
  },
  {
    path: "/pro/notes",
    title: titled(fr.pro.notes.title),
    Screen: lazy(() => notes().then((m) => ({ default: m.NotesScreen }))),
    load: notes,
    preload: ({ queryClient, supabase, space }) =>
      queryClient.prefetchQuery({
        queryKey: notesKey(space.artisanId),
        queryFn: () => fetchNotes(supabase),
        staleTime: NOTES_STALE_MS,
      }),
  },
  {
    path: "/pro/courriers",
    title: titled(fr.pro.letters.title),
    permission: "money",
    Screen: lazy(() => letters().then((m) => ({ default: m.LettersScreen }))),
    load: letters,
    preload: ({ queryClient, supabase, space }) =>
      queryClient.prefetchQuery({
        queryKey: lettersKey(space.artisanId),
        queryFn: () => fetchLetters(supabase),
        staleTime: LETTERS_STALE_MS,
      }),
  },
  {
    path: "/pro/messages",
    title: titled(fr.messages.title),
    Screen: lazy(() => messages().then((m) => ({ default: m.MessagesScreen }))),
    load: messages,
    preload: ({ queryClient, supabase, space }) =>
      queryClient.prefetchQuery(conversationsQuery(supabase, space.artisanId)),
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
  // Onglet « Partager » de Ma vitrine (lot 104, ADR 0447).
  {
    path: "/pro/partager",
    title: titled(fr.pro.space.storefront),
    permission: "storefront",
    Screen: lazy(() => storefront().then((m) => ({ default: m.ShareScreen }))),
    load: storefront,
    view: "partager",
  },
  // « Mon entreprise » remplace « Mon profil » (lot 104, ADR 0447).
  {
    path: "/pro/entreprise",
    title: titled(fr.pro.company.title),
    Screen: lazy(() => company().then((m) => ({ default: m.CompanyScreen }))),
    load: company,
    view: "entreprise",
  },
  {
    path: "/pro/argent",
    title: titled(fr.proLive.money.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.MoneyEnsembleScreen }))),
    load: money,
    preload: ({ queryClient, supabase, space }) =>
      Promise.all([
        queryClient.prefetchQuery({
          queryKey: moneyEnsembleKey(space.artisanId),
          queryFn: () => fetchMoneyEnsemble(supabase, space.artisanId),
        }),
        queryClient.prefetchQuery({
          queryKey: advancedAccountingKey,
          queryFn: () => fetchAdvancedAccounting(supabase),
          staleTime: 10 * 60_000,
        }),
      ]),
  },
  {
    path: "/pro/argent/solde",
    title: titled(fr.proLive.balance.title),
    permission: "money",
    Screen: lazy(() => balance().then((m) => ({ default: m.BalanceScreen }))),
    load: balance,
  },
  {
    path: "/pro/devis",
    title: titled(fr.pro.quote.list.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.QuotesScreen }))),
    load: money,
    preload: ({ queryClient, supabase, space }) =>
      Promise.all([
        queryClient.prefetchQuery({
          queryKey: quotesKey(space.artisanId),
          queryFn: () => fetchQuotes(supabase),
        }),
        queryClient.prefetchQuery({
          queryKey: quoteRemindersKey(space.artisanId),
          queryFn: () => fetchQuoteReminders(supabase),
        }),
        queryClient.prefetchQuery({
          queryKey: advancedAccountingKey,
          queryFn: () => fetchAdvancedAccounting(supabase),
          staleTime: 10 * 60_000,
        }),
      ]),
  },
  {
    path: "/pro/factures",
    title: titled(fr.pro.invoices.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.InvoicesScreen }))),
    load: money,
    preload: ({ queryClient, supabase, space }) =>
      queryClient.prefetchQuery({
        queryKey: invoicesKey(space.artisanId),
        queryFn: () => fetchInvoices(supabase, space.artisanId),
      }),
  },
  {
    path: "/pro/clients",
    title: titled(fr.pro.clients.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.ClientsScreen }))),
    load: money,
    preload: ({ queryClient, supabase, space }) =>
      queryClient.prefetchQuery({
        queryKey: carnetKey(space.artisanId),
        queryFn: () => fetchCarnet(supabase),
      }),
  },
  {
    path: "/pro/depenses",
    title: titled(fr.pro.expenses.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.ExpensesScreen }))),
    load: money,
    preload: ({ queryClient, supabase, space }) =>
      Promise.all([
        queryClient.prefetchQuery({
          queryKey: expensesKey(space.artisanId),
          queryFn: () => fetchExpenses(supabase),
        }),
        // Pièces « À vérifier » (F-302, ADR 0495).
        queryClient.prefetchQuery({
          queryKey: expenseInboxKey(space.artisanId),
          queryFn: () => fetchExpenseInbox(supabase),
        }),
        // Adresse de transfert par e-mail (F-304, ADR 0497).
        queryClient.prefetchQuery({
          queryKey: expenseInboundAddressKey(space.artisanId),
          queryFn: () => fetchExpenseInboundAddress(supabase),
          staleTime: Infinity,
        }),
      ]),
  },
  {
    path: "/pro/bibliotheque",
    title: titled(fr.pro.library.title),
    permission: "money",
    Screen: lazy(() => money().then((m) => ({ default: m.LibraryScreen }))),
    load: money,
    view: "bibliotheque",
  },
  // Fiches à identifiant (ADR 0415).
  {
    path: "/pro/chantiers/[id]",
    title: titled(fr.pro.appointment.pageTitle),
    Screen: lazy(() => chantier().then((m) => ({ default: m.ChantierScreen }))),
    load: chantier,
    fiche: "chantier",
  },
  {
    path: "/pro/chantiers/[id]/devis",
    title: titled(fr.pro.quote.title),
    permission: "money",
    Screen: lazy(() => quoteEditor().then((m) => ({ default: m.QuoteEditorScreen }))),
    load: quoteEditor,
    fiche: "devis-editeur",
  },
  {
    path: "/pro/demandes/[id]",
    title: titled(fr.pro.onboarding.requests.title),
    permission: "requests",
    Screen: lazy(() => fiches().then((m) => ({ default: m.RequestScreen }))),
    load: fiches,
    fiche: "demande",
  },
  {
    path: "/pro/messages/[id]",
    title: titled(fr.messages.title),
    Screen: lazy(() => fiches().then((m) => ({ default: m.ConversationScreen }))),
    load: fiches,
    fiche: "conversation",
  },
  {
    path: "/pro/depenses/[id]",
    title: titled(fr.pro.expenses.title),
    permission: "money",
    Screen: lazy(() => fiches().then((m) => ({ default: m.ExpenseScreen }))),
    load: fiches,
    fiche: "depense",
  },
  {
    path: "/pro/bibliotheque/nouveau",
    title: titled(fr.pro.library.title),
    permission: "money",
    Screen: lazy(() => work().then((m) => ({ default: m.WorkScreen }))),
    load: work,
  },
  {
    path: "/pro/bibliotheque/[id]",
    title: titled(fr.pro.library.title),
    permission: "money",
    Screen: lazy(() => work().then((m) => ({ default: m.WorkScreen }))),
    load: work,
  },
  // Reste de l'espace pro (lot C, ADR 0416).
  {
    path: "/pro/equipe",
    title: titled(fr.pro.team.title),
    permission: "team",
    Screen: lazy(() => space().then((m) => ({ default: m.TeamScreen }))),
    load: space,
    view: "equipe",
    onSight: true,
  },
  {
    path: "/pro/aide",
    title: titled(fr.pro.helpCenter.title),
    Screen: lazy(() => space().then((m) => ({ default: m.HelpScreen }))),
    load: space,
  },
  {
    path: "/pro/comptable",
    title: titled(fr.pro.accountant.title),
    permission: "accounting",
    Screen: lazy(() => space().then((m) => ({ default: m.AccountantScreen }))),
    load: space,
    // Lien rangé dans le menu « … » de Factures et Dépenses, jamais visible : lu à l'ouverture.
    view: "comptable",
  },
  {
    path: "/pro/agenda/disponibilites",
    title: titled(fr.pro.agenda.availability.title),
    permission: "agenda",
    Screen: lazy(() => space().then((m) => ({ default: m.AvailabilityPageScreen }))),
    load: space,
    view: "disponibilites",
    onSight: true,
  },
  {
    path: "/pro/demandes/appels-offres",
    title: titled(fr.pro.tenders.title),
    permission: "requests",
    Screen: lazy(() => space().then((m) => ({ default: m.TendersScreen }))),
    load: space,
    view: "appels-offres",
    onSight: true,
  },
  {
    path: "/pro/bibliotheque/augmenter",
    title: titled(fr.pro.library.raise.title),
    permission: "money",
    Screen: lazy(() => moneyTools().then((m) => ({ default: m.LibraryRaiseScreen }))),
    load: moneyTools,
  },
  {
    path: "/pro/reprise",
    title: titled(fr.pro.reprise.title),
    permission: "money",
    Screen: lazy(() => dataImport().then((m) => ({ default: m.ImportView }))),
    load: dataImport,
  },
  {
    path: "/pro/bibliotheque/importer",
    title: titled(fr.pro.library.importer.title),
    permission: "money",
    Screen: lazy(() => moneyTools().then((m) => ({ default: m.LibraryImportScreen }))),
    load: moneyTools,
  },
  {
    path: "/pro/bibliotheque/prix-factures",
    title: titled(fr.pro.library.invoices.title),
    permission: "money",
    Screen: lazy(() => moneyTools().then((m) => ({ default: m.InvoicePricesScreen }))),
    load: moneyTools,
  },
  {
    path: "/pro/devis/reglages",
    title: titled(fr.pro.quoteSettings.title),
    permission: "money",
    Screen: lazy(() => moneyTools().then((m) => ({ default: m.QuoteSettingsScreen }))),
    load: moneyTools,
  },
  {
    path: "/pro/depenses/nouvelle",
    title: titled(fr.pro.expenses.form.newTitle),
    permission: "money",
    Screen: lazy(() => moneyTools().then((m) => ({ default: m.NewExpenseScreen }))),
    load: moneyTools,
  },
  {
    path: "/pro/depenses/[id]/modifier",
    title: titled(fr.pro.expenses.form.editTitle),
    permission: "money",
    Screen: lazy(() => moneyTools().then((m) => ({ default: m.EditExpenseScreen }))),
    load: moneyTools,
    fiche: "depense",
  },
  {
    path: "/pro/chantiers/[id]/devis/apercu",
    title: titled(fr.pro.quote.preview.title),
    permission: "money",
    Screen: lazy(() => quoteSteps().then((m) => ({ default: m.QuotePreviewScreen }))),
    load: quoteSteps,
    fiche: "devis-apercu",
  },
  {
    path: "/pro/chantiers/[id]/devis/envoi",
    title: titled(fr.pro.quote.send.title),
    permission: "money",
    Screen: lazy(() => quoteSteps().then((m) => ({ default: m.QuoteSendScreen }))),
    load: quoteSteps,
    fiche: "devis-envoi",
  },
  {
    path: "/pro/chantiers/[id]/note",
    title: titled(fr.pro.note.title),
    Screen: lazy(() => technicalNote().then((m) => ({ default: m.TechnicalNoteScreen }))),
    load: technicalNote,
  },
  {
    path: "/pro/chantiers/[id]/signaler",
    title: titled(fr.dispute.reportTitle),
    Screen: lazy(() => quoteSteps().then((m) => ({ default: m.ReportScreen }))),
    load: quoteSteps,
    fiche: "signalement",
  },
];
