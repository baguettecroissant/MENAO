import { loadMemo } from "@/lib/artisan/tender-memo";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Mémoire technique (F-401, ADR 0570) : le dossier et l'entreprise, en données. Le document Word se
 * fabrique dans le navigateur, avec ce que l'artisan ajoute. La lecture passe par la RLS.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const memo = await loadMemo(await createClient(), id);
  if (!memo) return new Response(null, { status: 404 });
  return Response.json(memo, { headers: { "cache-control": "private, no-store" } });
}
