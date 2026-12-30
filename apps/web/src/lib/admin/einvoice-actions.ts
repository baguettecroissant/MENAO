"use server";

import { requireAct, requireView } from "./guard";

/**
 * « Renvoyer » une facture électronique corrigée (lot 122, F-317, ADR 0506) : nouvelle série de
 * tentatives à la relève suivante. L'équipe seulement (vérifié aussi par la base).
 */
export async function retryEInvoiceEmission(invoiceId: string): Promise<{ ok: boolean }> {
  if (!/^[0-9a-f-]{36}$/.test(invoiceId)) return { ok: false };
  const { supabase } = await requireAct("argent", "reglages");
  const { error } = await supabase.rpc("admin_einvoice_retry", { p_invoice_id: invoiceId });
  return { ok: !error };
}

const UUID = /^[0-9a-f-]{36}$/;
const REFUSAL_REASONS = ["prix", "deja_payee", "pas_pour_nous", "doublon", "autre"];

/** « Renvoyer » une facture de MENAO corrigée (lot F, ADR 0507). Admin seulement. */
export async function retryMenaoInvoice(id: string): Promise<{ ok: boolean }> {
  if (!UUID.test(id)) return { ok: false };
  const { supabase } = await requireAct("argent");
  const { error } = await supabase.rpc("admin_menao_invoice_retry", { p_id: id });
  return { ok: !error };
}

/** Refus d'une facture reçue par Menao France, avec un motif renvoyé au fournisseur. */
export async function refuseMenaoInvoice(
  id: string,
  reason: string,
  note: string,
): Promise<{ ok: boolean }> {
  if (!UUID.test(id) || !REFUSAL_REASONS.includes(reason)) return { ok: false };
  const { supabase } = await requireAct("argent");
  const { error } = await supabase.rpc("admin_menao_invoice_refuse", {
    p_id: id,
    p_reason: reason,
    p_note: note.slice(0, 300),
  });
  return { ok: !error };
}

/** Lien signé (5 minutes) vers le PDF d'une facture reçue par Menao France. */
export async function menaoInvoicePdfUrl(id: string): Promise<{ url: string | null }> {
  if (!UUID.test(id)) return { url: null };
  const { supabase } = await requireView("argent");
  const { data: row } = await supabase
    .from("menao_invoices_in")
    .select("pdf_path")
    .eq("id", id)
    .maybeSingle();
  if (!row) return { url: null };
  const { data } = await supabase.storage
    .from("menao-einvoices")
    .createSignedUrl(row.pdf_path, 300);
  return { url: data?.signedUrl ?? null };
}
