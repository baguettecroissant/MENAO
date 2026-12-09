import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Attestation de décennale de l'artisan, pour le client du chantier (F-269, ADR 0465) : la base ne
 * la renvoie qu'au client d'un chantier qui a reçu un devis ; le fichier reste dans l'espace privé
 * « artisan-documents » et s'ouvre par une URL signée d'une minute (CLAUDE.md règle 8), refaite à
 * chaque clic.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.rpc("chantier_decennale_attestation", { p_chantier_id: id });
  const path = data?.[0]?.storage_path;
  if (!path) return new Response(null, { status: 404 });
  const { data: signed } = await supabase.storage
    .from("artisan-documents")
    .createSignedUrl(path, 60);
  if (!signed?.signedUrl) return new Response(null, { status: 502 });
  return new Response(null, {
    status: 303,
    headers: { location: signed.signedUrl, "cache-control": "private, no-store" },
  });
}
