"use client";

import { useState, type ComponentProps } from "react";
import { ExpenseList } from "@/components/pro/expense-list";
import { InvoiceList } from "@/components/pro/invoice-list";
import { QuoteList } from "@/components/pro/quote-list";
import {
  MONEY_KEY,
  expensesKey,
  fetchExpenses,
  fetchInvoices,
  fetchQuotes,
  invoicesKey,
  quotesKey,
  type InvoiceRows,
  type QuoteRows,
} from "@/lib/artisan/money-data";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { useSeededQuery } from "@/lib/query/use-seeded-query";
import { createClient } from "@/lib/supabase/client";
import type { ExpenseRow } from "@menao/core";

/**
 * Rubrique Argent en mode appli (F-210, ADR 0409) : une liste déjà vue s'affiche aussitôt depuis
 * le cache, puis prend les données fraîches du serveur. Une étape de chantier (signature, acompte,
 * réception) relit devis et factures en direct.
 */
const LIVE: readonly LiveTable[] = [{ table: "chantier_events" }];

export function QuotesApp({
  artisanId,
  seed,
  tab,
  justSentId,
}: {
  artisanId: string;
  seed: Promise<QuoteRows>;
  tab: ComponentProps<typeof QuoteList>["tab"];
  /** Retour de « Envoyer le devis » (maquette « Devis envoyé »). */
  justSentId: string | null;
}) {
  const [supabase] = useState(createClient);
  const quotes = useSeededQuery({
    queryKey: quotesKey(artisanId),
    seed,
    queryFn: () => fetchQuotes(supabase),
  });
  useLiveRefresh("devis", artisanId, LIVE, MONEY_KEY);
  const justSent = quotes.find((q) => q.quote_id === justSentId && q.status === "envoye");
  return (
    <QuoteList quotes={quotes} tab={tab} justSentTo={justSent ? justSent.client_name : null} />
  );
}

export function InvoicesApp({
  artisanId,
  seed,
  accounting,
}: {
  artisanId: string;
  seed: Promise<InvoiceRows>;
  accounting: boolean;
}) {
  const [supabase] = useState(createClient);
  const invoices = useSeededQuery({
    queryKey: invoicesKey(artisanId),
    seed,
    queryFn: () => fetchInvoices(supabase, artisanId),
  });
  useLiveRefresh("factures", artisanId, LIVE, MONEY_KEY);
  return <InvoiceList invoices={invoices} accounting={accounting} />;
}

export function ExpensesApp({
  artisanId,
  seed,
  ...list
}: Omit<ComponentProps<typeof ExpenseList>, "expenses"> & {
  artisanId: string;
  seed: Promise<ExpenseRow[]>;
}) {
  const [supabase] = useState(createClient);
  const expenses = useSeededQuery({
    queryKey: expensesKey(artisanId),
    seed,
    queryFn: () => fetchExpenses(supabase),
  });
  return <ExpenseList {...list} expenses={expenses} />;
}
