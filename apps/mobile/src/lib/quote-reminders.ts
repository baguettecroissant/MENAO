import { fr } from "@/i18n/fr";
import { supabase } from "./supabase";

/**
 * Devis qui attendent une réponse et leur dernière relance (F-454, ADR 0616) ; null : lecture
 * impossible, on ne propose alors pas de relancer.
 */
export async function loadQuoteReminders(): Promise<Record<string, string | null> | null> {
  const { data, error } = await supabase.rpc("artisan_quote_reminders");
  if (error || !data) return null;
  return Object.fromEntries(data.map((r) => [r.quote_id, r.reminded_at as string | null]));
}

/** « Relancer » : au plus une fois tous les 3 jours, jamais le jour de l'envoi (la base décide). */
export async function remindQuote(quoteId: string): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_remind_quote", { p_quote_id: quoteId });
  if (!error) return null;
  return error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;
}
