/**
 * Données de la rubrique Argent en mode appli (ADR 0409) : devis, factures et dépenses, lus de la
 * même façon au serveur (premier affichage) et dans le navigateur (cache). Droits du compte (RLS).
 */
import type { ExpenseRow } from "@menao/core";
import type { AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

/** Toute la rubrique Argent en cache. */
export const MONEY_KEY = [...PRO_KEY, "argent"] as const;
export const quotesKey = (artisanId: string) => [...MONEY_KEY, "devis", artisanId] as const;
export const invoicesKey = (artisanId: string) => [...MONEY_KEY, "factures", artisanId] as const;
export const expensesKey = (artisanId: string) => [...MONEY_KEY, "depenses", artisanId] as const;

/** Devis de l'artisan (artisan_quotes), du plus récent au plus ancien. */
export async function fetchQuotes(supabase: AgendaClient) {
  const { data } = await supabase.rpc("artisan_quotes");
  return data ?? [];
}
export type QuoteRows = Awaited<ReturnType<typeof fetchQuotes>>;

/** Factures émises par l'artisan, les plus récentes d'abord. */
export async function fetchInvoices(supabase: AgendaClient, artisanId: string) {
  const { data } = await supabase
    .from("invoices")
    .select("id, numero, kind, issued_on, total_ttc_cents, document")
    .eq("artisan_id", artisanId)
    .order("issued_on", { ascending: false })
    .order("numero", { ascending: false });
  return data ?? [];
}
export type InvoiceRows = Awaited<ReturnType<typeof fetchInvoices>>;

export const EXPENSE_COLUMNS =
  "id, title, supplier_name, reference, kind, category, issued_on, due_on, paid_on, total_ht_cents, total_tva_cents, total_ttc_cents, chantier_id, document_mime, chantier:chantiers(title)";

export type ExpenseSelected = Omit<ExpenseRow, "chantier_title" | "total_ttc_cents"> & {
  total_ttc_cents: number | null;
  chantier: { title: string } | null;
};

export const toExpenseRow = ({ chantier, ...expense }: ExpenseSelected): ExpenseRow => ({
  ...expense,
  total_ttc_cents: expense.total_ttc_cents ?? expense.total_ht_cents + expense.total_tva_cents,
  chantier_title: chantier?.title ?? null,
});

/** Dépenses de l'artisan (F-62), les plus récentes d'abord. La RLS limite aux siennes. */
export async function fetchExpenses(supabase: AgendaClient): Promise<ExpenseRow[]> {
  const { data } = await supabase
    .from("expenses")
    .select(EXPENSE_COLUMNS)
    .order("issued_on", { ascending: false })
    .order("created_at", { ascending: false });
  return ((data ?? []) as ExpenseSelected[]).map(toExpenseRow);
}
