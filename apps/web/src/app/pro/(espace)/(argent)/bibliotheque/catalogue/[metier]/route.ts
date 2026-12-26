import { requireTeamPermission } from "@/lib/artisan/space";

/**
 * Bibliothèque MENAO d'un métier (F-378, ADR 0548), chargée par le navigateur quand elle sert :
 * onglet « Bibliothèque MENAO » ou saisie d'un devis. La base refuse ceux dont l'espace n'est pas
 * ouvert. Contenu commun, sans donnée de l'entreprise : le navigateur la garde une journée.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ metier: string }> }) {
  const { metier } = await params;
  if (!/^[a-z0-9-]{1,60}$/.test(metier)) return new Response(null, { status: 404 });
  const { supabase } = await requireTeamPermission("money");
  const { data, error } = await supabase.rpc("artisan_menao_catalogue", { p_trade_code: metier });
  if (error) return new Response(null, { status: error.code === "42501" ? 403 : 503 });
  return Response.json(data, { headers: { "cache-control": "private, max-age=86400" } });
}
