"use client";

import {
  einvoiceInviteBanner,
  einvoiceSyncOnOpen,
  parseExpenseFilter,
  parisToday,
  teamCan,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PageLoading } from "@/components/page-loading";
import { ClientsView } from "@/components/pro/clients/clients-view";
import { EInvoiceBanner } from "@/components/pro/einvoice-banner";
import { NewQuoteButton } from "@/components/pro/clients/new-quote-drawer";
import { ExpenseInbox } from "@/components/pro/expense-inbox";
import { ExpenseList } from "@/components/pro/expense-list";
import { InvoiceList } from "@/components/pro/invoice-list";
import { type LibraryTab, LibraryView } from "@/components/pro/library-view";
import { MenaoLibraryStart } from "@/components/pro/menao-library-start";
import { CashCard } from "@/components/pro/live/cash-card";
import { MoneyEnsembleView } from "@/components/pro/live/money-ensemble-view";
import { PaymentMoment } from "@/components/pro/live/payment-moment";
import { QuoteList } from "@/components/pro/quote-list";
import { SectionTabs } from "@/components/pro/section-tabs";
import { VatBanner } from "@/components/pro/vat-banner";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { cashKey, fetchCash } from "@/lib/artisan/cash-data";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import { syncEInvoices } from "@/lib/artisan/einvoice-actions";
import { einvoiceKey, fetchEInvoiceConnection } from "@/lib/artisan/einvoice-data";
import {
  LIBRARY_AFTER_ACTION,
  LIBRARY_OWN_ACTIONS,
  libraryQuery,
} from "@/lib/artisan/library-queries";
import {
  MONEY_KEY,
  advancedAccountingKey,
  expenseInboundAddressKey,
  expenseInboxKey,
  expensesKey,
  fetchAdvancedAccounting,
  fetchExpenseInboundAddress,
  fetchExpenseInbox,
  fetchExpenses,
  fetchInvoiceEReporting,
  fetchInvoices,
  fetchMoneyEnsemble,
  fetchMoneyOverview,
  fetchQuotes,
  fetchVatPending,
  invoiceEReportingKey,
  invoicesKey,
  moneyEnsembleKey,
  moneyOverviewKey,
  fetchQuoteReminders,
  quoteRemindersKey,
  quotesKey,
  vatPendingKey,
} from "@/lib/artisan/money-data";
import { moneyEnsembleModel } from "@/lib/artisan/money-ensemble-model";
import { useBalance } from "@/lib/artisan/use-balance";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../space-context";

/** Une étape de chantier (signature, acompte, réception) relit devis et factures en direct. */
const LIVE: readonly LiveTable[] = [{ table: "chantier_events" }];

/**
 * Écrans de la rubrique Argent, affichés par le navigateur (navigation sans serveur, ADR 0413) :
 * les onglets et la liste viennent du cache, sans attendre le serveur ; les données fraîches
 * remplacent ensuite celles du cache.
 */
function MoneyFrame({ children }: { children: ReactNode }) {
  const { teamPosition } = useProSpace();
  return (
    <>
      <SectionTabs
        section="argent"
        accounting={teamCan(teamPosition, "accounting")}
        primary={<NewQuoteButton />}
      />
      {children}
    </>
  );
}

/**
 * « Vue d'ensemble » d'Argent (lot 102, F-246, ADR 0444 ; simplifiée par F-454, ADR 0616) : ce
 * qu'il faut faire rentrer, les mois, les marges ; carte « Paiement reçu » quand un paiement arrive.
 * Les paiements dus et les relances automatiques, quand la formule comprend l'agent comptable
 * avancé (ADR 0237).
 */
export function MoneyEnsembleScreen() {
  const { artisanId, teamPosition } = useProSpace();
  const params = useSearchParams();
  const [supabase] = useState(createClient);
  const [now] = useState(() => new Date());
  const { data, isError, refetch } = useQuery({
    queryKey: moneyEnsembleKey(artisanId),
    queryFn: () => fetchMoneyEnsemble(supabase, artisanId),
  });
  const { data: advanced } = useQuery({
    queryKey: advancedAccountingKey,
    queryFn: () => fetchAdvancedAccounting(supabase),
    staleTime: 10 * 60_000,
  });
  // Lu pour toutes les formules : les trop-perçus à rembourser s'affichent partout (F-297).
  const { data: overview } = useQuery({
    queryKey: moneyOverviewKey,
    queryFn: () => fetchMoneyOverview(supabase),
  });
  // « Confirmez votre TVA » (lot 118, ADR 0502) : responsable seulement, jusqu'à la réponse.
  const patron = teamPosition === "patron";
  const { data: vatPending } = useQuery({
    queryKey: vatPendingKey(artisanId),
    queryFn: () => fetchVatPending(supabase, artisanId),
    enabled: patron,
  });
  // « Recevez vos factures fournisseurs dans MENAO » (lot 120, décision 8) : responsable seulement.
  const { data: einvoice } = useQuery({
    queryKey: einvoiceKey(artisanId),
    queryFn: () => fetchEInvoiceConnection(supabase),
    enabled: patron,
  });
  // Trésorerie (F-486, ADR 0647) : le solde et les charges, responsable seulement.
  const queryClient = useQueryClient();
  const { data: cash } = useQuery({
    queryKey: cashKey,
    queryFn: () => fetchCash(supabase),
    enabled: patron,
  });
  // « Mon solde » (F-498) : illisible, la carte s'efface, la vue reste entière.
  const { enabled: hasBalance, balance, query: balanceQuery } = useBalance();
  useLiveRefresh("argent", artisanId, LIVE, MONEY_KEY);
  const model = data ? moneyEnsembleModel(data, now, params.get("annee")) : null;
  const notices = patron
    ? [
        vatPending ? <VatBanner key="tva" /> : null,
        einvoiceInviteBanner(einvoice ?? null) ? <EInvoiceBanner key="fe" /> : null,
      ].filter(Boolean)
    : [];
  return (
    <MoneyFrame>
      {model ? (
        <>
          <MoneyEnsembleView
            model={model}
            overview={overview ?? null}
            followed={Boolean(overview?.included && advanced === true)}
            now={now}
            balance={
              !hasBalance || balance === null || (!balance && balanceQuery.isError)
                ? undefined
                : (balance ?? null)
            }
            cash={
              cash?.included && (
                <CashCard
                  facts={cash}
                  now={now}
                  onSaved={() => queryClient.invalidateQueries({ queryKey: cashKey })}
                />
              )
            }
            notice={
              notices.length === 0 ? null : notices.length === 1 ? (
                notices[0]
              ) : (
                <div className="flex flex-col gap-3">{notices}</div>
              )
            }
          />
          <PaymentMoment artisanId={artisanId} payment={model.lastPayment} />
        </>
      ) : isError ? (
        <MoneyUnreadable onRetry={() => void refetch()} />
      ) : (
        <PageLoading />
      )}
    </MoneyFrame>
  );
}

/** Rien à montrer et lecture impossible (F-491) : le dire, avec « Réessayer ». */
function MoneyUnreadable({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-app flex-1 flex-col items-start gap-3 px-4 pt-6 sm:px-6">
      <Alert tone="error">{fr.pro.lists.unreadable}</Alert>
      <Button type="button" variant="secondary" size="sm" block={false} onClick={onRetry}>
        {fr.pro.lists.retry}
      </Button>
    </main>
  );
}

export function QuotesScreen() {
  const { artisanId } = useProSpace();
  const params = useSearchParams();
  const [supabase] = useState(createClient);
  const {
    data: quotes,
    isError,
    refetch,
  } = useQuery({
    queryKey: quotesKey(artisanId),
    queryFn: () => fetchQuotes(supabase),
  });
  // « Relancer » d'un toucher (F-454) : dernière relance de chaque devis en attente.
  const { data: reminders } = useQuery({
    queryKey: quoteRemindersKey(artisanId),
    queryFn: () => fetchQuoteReminders(supabase),
  });
  const [now] = useState(() => new Date());
  useLiveRefresh("devis", artisanId, LIVE, MONEY_KEY);
  // Retour de « Envoyer le devis » (maquette « Devis envoyé »).
  const justSentId = params.get("envoye");
  const justSent = quotes?.find((q) => q.quote_id === justSentId && q.status === "envoye");
  return (
    <MoneyFrame>
      {quotes ? (
        <QuoteList
          quotes={quotes}
          reminders={reminders ?? null}
          now={now}
          justSentTo={justSent ? justSent.client_name : null}
        />
      ) : isError ? (
        <MoneyUnreadable onRetry={() => void refetch()} />
      ) : (
        <PageLoading />
      )}
    </MoneyFrame>
  );
}

/** Carnet de clients (F-285, ADR 0480). */
export function ClientsScreen() {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const { data, isError } = useQuery({
    queryKey: carnetKey(artisanId),
    queryFn: () => fetchCarnet(supabase),
  });
  return (
    <MoneyFrame>
      {data ? (
        <ClientsView carnet={data} />
      ) : isError ? (
        <p className="mx-auto w-full max-w-app px-4 pt-6 text-sm text-danger sm:px-6">
          {fr.proLive.money.error}
        </p>
      ) : (
        <PageLoading />
      )}
    </MoneyFrame>
  );
}

export function InvoicesScreen() {
  const { artisanId, teamPosition } = useProSpace();
  const [supabase] = useState(createClient);
  const {
    data: invoices,
    isError,
    refetch,
  } = useQuery({
    queryKey: invoicesKey(artisanId),
    queryFn: () => fetchInvoices(supabase, artisanId),
  });
  const accounting = teamCan(teamPosition, "accounting");
  const { data: ereporting } = useQuery({
    queryKey: invoiceEReportingKey(artisanId),
    queryFn: () => fetchInvoiceEReporting(supabase),
    enabled: accounting,
  });
  useLiveRefresh("factures", artisanId, LIVE, MONEY_KEY);
  return (
    <MoneyFrame>
      {invoices ? (
        <InvoiceList
          invoices={invoices}
          accounting={accounting}
          artisanId={artisanId}
          ereporting={accounting ? ereporting : null}
        />
      ) : isError ? (
        <MoneyUnreadable onRetry={() => void refetch()} />
      ) : (
        <PageLoading />
      )}
    </MoneyFrame>
  );
}

export function ExpensesScreen() {
  const { artisanId, teamPosition } = useProSpace();
  const params = useSearchParams();
  const [supabase] = useState(createClient);
  const {
    data: expenses,
    isError,
    refetch,
  } = useQuery({
    queryKey: expensesKey(artisanId),
    queryFn: () => fetchExpenses(supabase),
  });
  // Pièces « À vérifier » (F-302) : hors de la liste et de ses chiffres tant qu'elles ne sont pas validées.
  const { data: inbox } = useQuery({
    queryKey: expenseInboxKey(artisanId),
    queryFn: () => fetchExpenseInbox(supabase),
  });
  // Adresse de transfert par e-mail (F-304, ADR 0497) : null tant que la réception est fermée.
  const { data: emailAddress } = useQuery({
    queryKey: expenseInboundAddressKey(artisanId),
    queryFn: () => fetchExpenseInboundAddress(supabase),
    staleTime: Infinity,
  });
  // Facture électronique (lot 120, ADR 0504) : responsable seulement. Reliée : une relève en tâche
  // de fond à l'ouverture (sans attendre ni rien afficher), puis « À vérifier » relu si des
  // factures sont arrivées.
  const patron = teamPosition === "patron";
  const queryClient = useQueryClient();
  const { data: einvoice } = useQuery({
    queryKey: einvoiceKey(artisanId),
    queryFn: () => fetchEInvoiceConnection(supabase),
    enabled: patron,
  });
  const synced = useRef(false);
  const syncNow = einvoiceSyncOnOpen(einvoice ?? null);
  useEffect(() => {
    if (!syncNow || synced.current) return;
    synced.current = true;
    syncEInvoices()
      .then((received) => {
        if (received > 0) {
          void queryClient.invalidateQueries({ queryKey: expenseInboxKey(artisanId) });
          void queryClient.invalidateQueries({ queryKey: einvoiceKey(artisanId) });
        }
      })
      .catch(() => undefined);
  }, [syncNow, queryClient, artisanId]);
  return (
    <MoneyFrame>
      {expenses ? (
        <ExpenseList
          einvoice={patron ? (einvoice ?? null) : null}
          expenses={expenses}
          inbox={
            <ExpenseInbox
              inbox={inbox ?? { pieces: [], recorded: [] }}
              emailAddress={emailAddress ?? null}
            />
          }
          filter={parseExpenseFilter(params.get("statut") ?? undefined)}
          query={(params.get("q") ?? "").slice(0, 100)}
          today={parisToday()}
          accounting={teamCan(teamPosition, "accounting")}
        />
      ) : isError ? (
        <MoneyUnreadable onRetry={() => void refetch()} />
      ) : (
        <PageLoading />
      )}
    </MoneyFrame>
  );
}

const count = (value: string | null, max: number) =>
  value !== null && new RegExp(`^\\d{1,${max}}$`).test(value) ? Number(value) : null;

/**
 * Bibliothèque d'ouvrages (F-141, ADR 0412). Au retour d'une action qui la change (import, hausse,
 * suppression…), on attend les données fraîches : le message annonce un changement que l'ancienne
 * liste ne montrerait pas.
 */
export function LibraryScreen() {
  const params = useSearchParams();
  const [openedAt] = useState(() => Date.now());
  const { data, dataUpdatedAt } = useQuery(libraryQuery);
  const afterAction = LIBRARY_AFTER_ACTION.some((name) => params.has(name));
  const ready = data && !(afterAction && dataUpdatedAt < openedAt);

  if (!ready) {
    return (
      <MoneyFrame>
        <PageLoading />
      </MoneyFrame>
    );
  }
  if (data.kind === "start") {
    return (
      <MoneyFrame>
        <main className="flex-1">
          <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 pt-5 pb-10 sm:px-6">
            <MenaoLibraryStart
              trades={data.trades}
              devisCount={data.devisCount}
              hourPriceCents={data.hourPriceCents}
              coef={data.coef}
            />
          </div>
        </main>
      </MoneyFrame>
    );
  }
  // La bibliothèque MENAO d'abord (F-378) ; une recherche venue d'ailleurs ou le retour d'une
  // action parlent de ses propres ouvrages.
  const asked = params.get("vue");
  const aboutMine = params.has("q") || LIBRARY_OWN_ACTIONS.some((name) => params.has(name));
  const tab: LibraryTab =
    asked === "fournitures"
      ? "fournitures"
      : data.catalogue && (asked === "menao" || (asked !== "ouvrages" && !aboutMine))
        ? "menao"
        : "ouvrages";
  const importedCount = count(params.get("importe"), 5);
  const facturesCount = count(params.get("factures"), 3);
  return (
    <MoneyFrame>
      <LibraryView
        library={data.library}
        view={tab}
        query={(params.get("q") ?? "").slice(0, 100)}
        metier={params.get("metier")}
        trades={data.trades}
        catalogue={data.catalogue}
        raise={data.raise}
        invoicePrices={{
          changes: data.invoicePrices.changes.length,
          fresh: data.invoicePrices.fresh.length,
        }}
        added={count(params.get("menao"), 4)}
        addedTrades={count(params.get("metiers"), 2) ?? 0}
        imported={
          importedCount === null
            ? null
            : { added: importedCount, updated: count(params.get("maj"), 5) ?? 0 }
        }
        undone={count(params.get("annule"), 5)}
        invoiceDone={
          facturesCount === null
            ? null
            : { updated: facturesCount, added: count(params.get("ajouts"), 3) ?? 0 }
        }
      />
    </MoneyFrame>
  );
}
