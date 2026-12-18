"use server";

import { requireAdmin } from "./guard";

/**
 * « Renvoyer » une facture électronique corrigée (lot 122, F-317, ADR 0506) : nouvelle série de
 * tentatives à la relève suivante. L'équipe seulement (vérifié aussi par la base).
 */
export async function retryEInvoiceEmission(invoiceId: string): Promise<{ ok: boolean }> {
  if (!/^[0-9a-f-]{36}$/.test(invoiceId)) return { ok: false };
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("admin_einvoice_retry", { p_invoice_id: invoiceId });
  return { ok: !error };
}
