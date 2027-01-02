import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Un fichier de la reprise, ou une facture d'avant MENAO (F-519) : adresse signée d'une minute. La
 * base ne montre ces lignes, et le rangement ces fichiers, qu'à leur patron.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const [archived, deposited] = await Promise.all([
    supabase.from("archived_invoices").select("path").eq("id", id).maybeSingle(),
    supabase.from("data_import_files").select("path").eq("id", id).maybeSingle(),
  ]);
  if (archived.error || deposited.error) return new Response(null, { status: 502 });
  const path = archived.data?.path ?? deposited.data?.path;
  if (!path) return new Response(null, { status: 404 });
  const { data } = await supabase.storage.from("data-imports").createSignedUrl(path, 60);
  if (!data) return new Response(null, { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { location: data.signedUrl, "cache-control": "private, no-store" },
  });
}
