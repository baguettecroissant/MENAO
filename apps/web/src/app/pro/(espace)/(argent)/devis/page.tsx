import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import {
  fetchQuoteReminders,
  fetchQuotes,
  quoteRemindersKey,
  quotesKey,
} from "@/lib/artisan/money-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.quote.list.title} — MENAO` };

/**
 * Devis de l'artisan (maquettes « Devis – Aucun » et « Devis envoyés »). L'écran est affiché par
 * le navigateur (ADR 0413) ; le serveur vérifie le droit et envoie la liste au cache.
 */
export default async function QuotesPage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return (
    <>
      <Seed queryKey={quoteRemindersKey(artisanId)} seed={fetchQuoteReminders(supabase)} />
      <Seed queryKey={quotesKey(artisanId)} seed={fetchQuotes(supabase)} />
    </>
  );
}
