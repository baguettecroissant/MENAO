import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { QUOTE_SETTINGS_KEY } from "@/lib/artisan/quote-settings-queries";
import { loadQuoteSettingsView } from "@/lib/artisan/quote-settings-view";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.quoteSettings.title} — MENAO` };

/**
 * « Mes réglages de devis » (F-235, ADR 0433, maquette du lot 94). Patron et chef d'équipe ;
 * l'écran est affiché par le navigateur (ADR 0416), le serveur envoie les réglages au cache.
 */
export default async function QuoteSettingsPage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return <Seed queryKey={QUOTE_SETTINGS_KEY} seed={loadQuoteSettingsView(supabase, artisanId)} />;
}
