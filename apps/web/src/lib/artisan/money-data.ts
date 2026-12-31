/**
 * Données de la rubrique Argent en mode appli (ADR 0409) : devis, factures et dépenses, lus de la
 * même façon au serveur (premier affichage) et dans le navigateur (cache). Droits du compte (RLS).
 */
import {
  DEFAULT_DEPOSIT_PERCENT,
  DEFAULT_START_PERCENT,
  LEDGER_INVOICE_COLUMNS,
  expenseChantierOption,
  expenseInboundAddress,
  parseAiAgents,
  parseInvoiceEReporting,
  parseExpensePieces,
  parseMoneyOverview,
  vatSettingsPending,
  type ExpenseChantierOption,
  type ExpensePiece,
  type ExpenseRow,
  type RecordedExpense,
} from "@menao/core";
import { allRows } from "@/lib/supabase/all-rows";
import type { AgendaActivity, AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

/** Toute la rubrique Argent en cache. */
export const MONEY_KEY = [...PRO_KEY, "argent"] as const;
export const quotesKey = (artisanId: string) => [...MONEY_KEY, "devis", artisanId] as const;
export const quoteRemindersKey = (artisanId: string) =>
  [...MONEY_KEY, "relances", artisanId] as const;
export const invoicesKey = (artisanId: string) => [...MONEY_KEY, "factures", artisanId] as const;
export const expensesKey = (artisanId: string) => [...MONEY_KEY, "depenses", artisanId] as const;

/**
 * « Confirmez votre TVA » (lot 118, F-311, ADR 0502) : vrai tant que le régime de TVA n'est pas
 * confirmé. Le bandeau ne concerne que le responsable de l'entreprise.
 */
export const vatPendingKey = (artisanId: string) => [...MONEY_KEY, "tva", artisanId] as const;
export async function fetchVatPending(supabase: AgendaClient, artisanId: string): Promise<boolean> {
  const { data } = await supabase
    .from("artisans")
    .select("regime_tva")
    .eq("id", artisanId)
    .maybeSingle();
  // Fiche illisible : pas de bandeau plutôt qu'un bandeau à tort.
  return data ? vatSettingsPending(data.regime_tva) : false;
}

/** Une lecture en erreur est une erreur, jamais une liste vide (F-491) : l'écran propose de réessayer. */
function readOrThrow<T>({ data, error }: { data: T | null; error: unknown }): T {
  if (error || data === null) throw new Error("Lecture impossible.", { cause: error });
  return data;
}

/** Devis de l'artisan (artisan_quotes), du plus récent au plus ancien. */
export async function fetchQuotes(supabase: AgendaClient) {
  return readOrThrow(await supabase.rpc("artisan_quotes"));
}
export type QuoteRows = Awaited<ReturnType<typeof fetchQuotes>>;

/** Factures émises par l'artisan, les plus récentes d'abord. */
export async function fetchInvoices(supabase: AgendaClient, artisanId: string) {
  return allRows((from, to) =>
    supabase
      .from("invoices")
      .select(
        "id, numero, kind, issued_on, total_ttc_cents, retention_cents, document, paid_on, due_on, credited_invoice_id",
      )
      .eq("artisan_id", artisanId)
      .order("issued_on", { ascending: false })
      .order("numero", { ascending: false })
      .order("id")
      .range(from, to),
  );
}
export type InvoiceRows = Awaited<ReturnType<typeof fetchInvoices>>;

/**
 * Déclaration des ventes aux particuliers (lot 121, F-315, ADR 0505) : l'état de chaque facture,
 * pour la mention sous la facture. Le patron et les chefs ; null pour les autres.
 */
export const invoiceEReportingKey = (artisanId: string) =>
  [...MONEY_KEY, "declaration", artisanId] as const;
export async function fetchInvoiceEReporting(supabase: AgendaClient) {
  const { data, error } = await supabase.rpc("my_invoice_ereporting");
  return error ? null : parseInvoiceEReporting(data);
}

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
  const rows: ExpenseSelected[] = await allRows((from, to) =>
    supabase
      .from("expenses")
      .select(EXPENSE_COLUMNS)
      .order("issued_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return rows.map(toExpenseRow);
}

/**
 * Pièces « À vérifier » (F-302, ADR 0495) : ce qui est arrivé sans saisie (dépôt groupé, ticket d'un
 * membre de l'équipe), les plus récentes d'abord, et de quoi repérer les doublons parmi les
 * dépenses enregistrées. Le patron seul (RLS) ; rien pour les autres comptes.
 */
export const expenseInboxKey = (artisanId: string) =>
  [...MONEY_KEY, "a-verifier", artisanId] as const;

export const EXPENSE_PIECE_COLUMNS =
  "id, source, sender_first_name, note, chantier_id, chantier_hint, is_read, title, supplier_name, reference, kind, category, issued_on, due_on, paid, total_ht_cents, total_tva_cents, lines, document_mime, created_at";

export type ExpenseInboxData = { pieces: ExpensePiece[]; recorded: RecordedExpense[] };

export async function fetchExpenseInbox(supabase: AgendaClient): Promise<ExpenseInboxData> {
  const pieces = parseExpensePieces(
    readOrThrow(
      await supabase
        .from("expense_pieces")
        .select(EXPENSE_PIECE_COLUMNS)
        .order("created_at", { ascending: false }),
    ),
  );
  if (pieces.length === 0) return { pieces, recorded: [] };
  // Dépenses déjà enregistrées, pour l'alerte de doublon (expensePieceDuplicate, @menao/core).
  const expenses = await allRows((from, to) =>
    supabase
      .from("expenses")
      .select(
        "supplier_name, reference, issued_on, total_ht_cents, total_tva_cents, total_ttc_cents, created_at",
      )
      .order("id")
      .range(from, to),
  );
  return {
    pieces,
    recorded: expenses.map((expense) => ({
      supplier_name: expense.supplier_name,
      reference: expense.reference,
      issued_on: expense.issued_on,
      total_ttc_cents: expense.total_ttc_cents ?? expense.total_ht_cents + expense.total_tva_cents,
      created_at: expense.created_at,
    })),
  };
}

/**
 * Adresse e-mail de transfert des factures (F-304, ADR 0497) : une par entreprise, créée à la
 * première demande. Null tant que la réception n'est pas en service (réglage en base), et pour
 * tout autre compte que le patron : le bloc n'est alors pas affiché. Hors de MONEY_KEY : elle ne
 * change pas avec les dépenses.
 */
export const expenseInboundAddressKey = (artisanId: string) =>
  [...PRO_KEY, "adresse-factures", artisanId] as const;

export async function fetchExpenseInboundAddress(supabase: AgendaClient): Promise<string | null> {
  const { data } = await supabase.rpc("artisan_expense_inbound_address");
  return typeof data === "string" && data !== ""
    ? expenseInboundAddress(data, process.env.NEXT_PUBLIC_EXPENSE_INBOUND_DOMAIN)
    : null;
}

/** Pièce d'une ligne de « À vérifier » : URL signée de 10 minutes (espace privé, règle 8). */
export async function fetchExpensePieceDocumentUrl(
  supabase: AgendaClient,
  pieceId: string,
): Promise<string | null> {
  const { data: piece } = await supabase
    .from("expense_pieces")
    .select("document_path")
    .eq("id", pieceId)
    .maybeSingle();
  if (!piece) return null;
  const { data } = await supabase.storage
    .from("expense-documents")
    .createSignedUrl(piece.document_path, 600);
  return data?.signedUrl ?? null;
}

/**
 * « Fichier d'origine » d'une facture électronique (lot 119, ADR 0503) : URL signée de 10 minutes
 * du fichier reçu (Factur-X, UBL ou CII), trouvé au registre par sa pièce ou sa dépense. Le patron
 * seul (RLS) : null pour tout autre compte et toute autre pièce.
 */
export async function fetchEInvoiceOriginalUrl(
  supabase: AgendaClient,
  of: { pieceId: string } | { expenseId: string },
): Promise<string | null> {
  const query = supabase.from("received_einvoices").select("original_path");
  const { data } = await (
    "pieceId" in of ? query.eq("piece_id", of.pieceId) : query.eq("expense_id", of.expenseId)
  )
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const { data: signed } = await supabase.storage
    .from("einvoice-originals")
    .createSignedUrl(data.original_path, 600);
  return signed?.signedUrl ?? null;
}

/** « Suivi » dans la formule (agent comptable avancé, ADR 0237) : onglet affiché ou non. */
export const advancedAccountingKey = [...PRO_KEY, "suivi-inclus"] as const;
export async function fetchAdvancedAccounting(supabase: AgendaClient): Promise<boolean> {
  return parseAiAgents(readOrThrow(await supabase.rpc("my_ai_agents"))).agents.advancedAccounting;
}

/** « Suivi » de la rubrique Argent (F-87, ADR 0237) ; null : hors formule. */
export const moneyOverviewKey = [...MONEY_KEY, "suivi"] as const;
export async function fetchMoneyOverview(supabase: AgendaClient) {
  const { data, error } = await supabase.rpc("my_money_overview");
  if (error) throw new Error("Lecture impossible.", { cause: error });
  return parseMoneyOverview(data);
}

/** Échéancier par défaut proposé à chaque devis (F-146). */
export const paymentDefaultsKey = (artisanId: string) =>
  [...MONEY_KEY, "echeancier", artisanId] as const;
export async function fetchPaymentDefaults(supabase: AgendaClient, artisanId: string) {
  const { data } = await supabase
    .from("artisans")
    .select("default_deposit_percent, default_start_percent")
    .eq("id", artisanId)
    .single();
  return {
    deposit: data?.default_deposit_percent ?? DEFAULT_DEPOSIT_PERCENT,
    start: data?.default_start_percent ?? DEFAULT_START_PERCENT,
  };
}

/**
 * Chantiers proposés dans le formulaire d'une dépense : titre court, client et ville
 * (`expenseChantierLabel`, F-269), les plus récents d'abord. Tirés des chantiers déjà lus pour la
 * liste (`artisan_chantiers`).
 */
export function expenseChantierOptions(
  chantiers: AgendaActivity["chantiers"],
): ExpenseChantierOption[] {
  return chantiers.map(expenseChantierOption);
}

/**
 * « Vue d'ensemble » d'Argent (lot 102, F-246, ADR 0444) : paiements, devis, chantiers, factures et
 * dépenses de l'artisan (droits du compte, RLS), et dernières relances des devis.
 */
export const moneyEnsembleKey = (artisanId: string) =>
  [...MONEY_KEY, "ensemble", artisanId] as const;

/**
 * Devis qui attendent une réponse et leur dernière relance (F-454) ; null : lecture impossible, on
 * ne propose alors pas de relancer.
 */
export async function fetchQuoteReminders(
  supabase: AgendaClient,
): Promise<Record<string, string | null> | null> {
  const { data, error } = await supabase.rpc("artisan_quote_reminders");
  if (error || !data) return null;
  return Object.fromEntries(data.map((r) => [r.quote_id, r.reminded_at as string | null]));
}

/**
 * De quoi compter l'argent reçu et ce qui reste dû (`collectedMoney`, `quoteDues`, @menao/core) :
 * paiements, factures, avenants signés et retenues des devis signés. Lu en entier ou pas du tout.
 */
export async function fetchMoneyLedger(supabase: AgendaClient, artisanId: string) {
  const [payments, invoices, amendments, retentions] = await Promise.all([
    allRows((from, to) =>
      supabase
        .from("payments")
        .select("id, chantier_id, quote_id, kind, status, amount_cents, paid_at")
        .eq("artisan_id", artisanId)
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from("invoices")
        .select(LEDGER_INVOICE_COLUMNS)
        .eq("artisan_id", artisanId)
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from("quote_amendments")
        .select("quote_id, total_ttc_cents")
        .eq("artisan_id", artisanId)
        .eq("status", "signe")
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from("quotes")
        .select("id, retention_percent")
        .eq("artisan_id", artisanId)
        .eq("status", "signe")
        .eq("retention_mode", "retenue")
        .order("id")
        .range(from, to),
    ),
  ]);
  return { payments, invoices, amendments, retentions };
}

export async function fetchMoneyEnsemble(supabase: AgendaClient, artisanId: string) {
  const [ledger, quotes, chantiers, expenses, { data: profits }, reminders] = await Promise.all([
    fetchMoneyLedger(supabase, artisanId),
    fetchQuotes(supabase),
    supabase.rpc("artisan_chantiers").then(readOrThrow),
    allRows((from, to) =>
      supabase
        .from("expenses")
        .select("issued_on, total_ht_cents")
        .order("issued_on", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    // Rentabilité par chantier (F-301, ADR 0494) : en plus ; illisible, sa ligne n'est pas montrée.
    supabase.rpc("artisan_chantier_profits"),
    fetchQuoteReminders(supabase),
  ]);
  const chantierRows = chantiers.map((c) => ({
    chantier_id: c.chantier_id,
    status: c.status,
    title: c.title,
    client_first_name: c.client_first_name,
    client_last_name: c.client_last_name,
    start_at: c.start_at,
  }));
  return {
    ...ledger,
    quotes,
    chantiers: chantierRows,
    expenses,
    profits: profits ?? [],
    reminders,
  };
}
export type MoneyEnsembleData = Awaited<ReturnType<typeof fetchMoneyEnsemble>>;
