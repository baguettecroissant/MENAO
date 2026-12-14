import { createClient } from "@/lib/supabase/server";

const TOKEN = /^[0-9a-f]{64}$/;

/**
 * Logo de l'artisan sur la page du devis reçu par lien (ADR 0480) : le visiteur n'a pas de compte,
 * le logo est lu par generate-pdf après contrôle du jeton.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!TOKEN.test(id)) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const { data, error, response } = await supabase.functions.invoke<Blob>("generate-pdf", {
    body: { token: id, logo: true },
  });
  if (error || !(data instanceof Blob)) return new Response(null, { status: 404 });
  return new Response(data, {
    headers: {
      "content-type": response?.headers.get("content-type") ?? "image/png",
      "cache-control": "private, max-age=3600",
    },
  });
}
