/**
 * Données de la rubrique Argent en mode appli (ADR 0409) : devis, factures et dépenses, lus de la
 * même façon au serveur (premier affichage) et dans le navigateur (cache). Droits du compte (RLS).
 */
import {
  DEFAULT_DEPOSIT_PERCENT,
  DEFAULT_START_PERCENT,
  parseAiAgents,
  parseMoneyOverview,
  type ExpenseRow,
} from "@menao/core";
import type { AgendaActivity, AgendaClient } from "./agenda-data";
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

/** « Suivi » dans la formule (agent comptable avancé, ADR 0237) : onglet affiché ou non. */
export const advancedAccountingKey = [...PRO_KEY, "suivi-inclus"] as const;
export async function fetchAdvancedAccounting(supabase: AgendaClient): Promise<boolean> {
  const { data } = await supabase.rpc("my_ai_agents");
  return parseAiAgents(data).agents.advancedAccounting;
}

/** « Suivi » de la rubrique Argent (F-87, ADR 0237) ; null : hors formule. */
export const moneyOverviewKey = [...MONEY_KEY, "suivi"] as const;
export async function fetchMoneyOverview(supabase: AgendaClient) {
  const { data } = await supabase.rpc("my_money_overview");
  return parseMoneyOverview(data);
}

/** Échéancier par défaut proposé à chaque devis (F-146). */
export const paymentDefaultsKey = (artisanId: string) =>
  [...MONEY_KEY, "echeancier", artisanId] as const;
export async function fetchPaymentDefaults(supabase: AgendaClient, artisanId: string) {
  const [{ data }, { data: agents }] = await Promise.all([
    supabase
      .from("artisans")
      .select("default_deposit_percent, default_start_percent")
      .eq("id", artisanId)
      .single(),
    supabase.rpc("my_ai_agents"),
  ]);
  // Paiement au démarrage : formules Premium et Ultimate (ADR 0431).
  const startAllowed = parseAiAgents(agents).agents.paymentSchedule;
  return {
    deposit: data?.default_deposit_percent ?? DEFAULT_DEPOSIT_PERCENT,
    start: startAllowed ? (data?.default_start_percent ?? DEFAULT_START_PERCENT) : 0,
    startAllowed,
  };
}

/**
 * Chantiers proposés dans le formulaire d'une dépense : titre et client, les plus récents d'abord.
 * Tirés des chantiers déjà lus pour la liste (`artisan_chantiers`).
 */
export function expenseChantierOptions(
  chantiers: AgendaActivity["chantiers"],
): { id: string; label: string }[] {
  return chantiers.map((c) => {
    const client = [c.client_first_name, c.client_last_name].filter(Boolean).join(" ");
    return { id: c.chantier_id, label: client ? `${c.title} — ${client}` : c.title };
  });
}
