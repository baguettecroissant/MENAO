import { loadQuoteArticles } from "@/lib/artisan/quote-articles";
import { requireTeamPermission } from "@/lib/artisan/space";

/**
 * Articles proposés pendant la saisie d'un devis ou d'une facture (F-377) : ouvrages de la
 * bibliothèque et lignes des derniers devis. Patron et chef d'équipe, comme la bibliothèque.
 */
export async function GET() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return Response.json(await loadQuoteArticles(supabase, artisanId), {
    headers: { "cache-control": "private, no-store" },
  });
}
