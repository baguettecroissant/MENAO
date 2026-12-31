import { LEDGER_INVOICE_COLUMNS } from "@menao/core";
import { allRows } from "./all-rows";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/**
 * De quoi compter l'argent reçu et ce qui reste dû (`collectedMoney`, `quoteDues`, @menao/core),
 * comme sur le site (F-491) : paiements, factures, avenants signés et retenues des devis signés.
 * Null si une lecture manque : mieux vaut aucun montant qu'un montant faux.
 */
export async function loadMoneyLedger() {
  const artisanId = await myArtisanKey();
  const [payments, invoices, amendments, retentions] = await Promise.all([
    allRows((from, to) =>
      supabase
        .from("payments")
        .select("chantier_id, quote_id, kind, status, amount_cents, paid_at")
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
  return payments && invoices && amendments && retentions
    ? { payments, invoices, amendments, retentions }
    : null;
}

/** Rien d'encaissé ni de dû : tant que l'argent n'a pas pu être lu, ou pour qui n'y a pas droit. */
export const EMPTY_LEDGER: NonNullable<Awaited<ReturnType<typeof loadMoneyLedger>>> = {
  payments: [],
  invoices: [],
  amendments: [],
  retentions: [],
};
