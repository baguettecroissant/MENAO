import { FunctionsHttpError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{64}$/;

/**
 * PDF d'un avenant (lot 112 F1, F-295, ADR 0488), comme celui du devis : generate-pdf avec le
 * jeton de l'utilisateur (amendment_document ne renvoie rien aux autres comptes), ou le jeton du
 * lien du devis signé pour le client du carnet.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; amendmentId: string }> },
) {
  const { id, amendmentId } = await params;
  const byLink = TOKEN.test(id);
  if ((!byLink && !UUID.test(id)) || !UUID.test(amendmentId)) {
    return new Response(null, { status: 404 });
  }
  const supabase = await createClient();
  const { data, error, response } = await supabase.functions.invoke<Blob>("generate-pdf", {
    body: byLink ? { amendmentId, token: id } : { amendmentId },
  });
  if (error || !(data instanceof Blob)) {
    const notFound = error instanceof FunctionsHttpError && error.context.status === 404;
    return new Response(null, { status: notFound ? 404 : 502 });
  }
  return new Response(data, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": response?.headers.get("content-disposition") ?? "inline",
      "cache-control": "private, no-store",
    },
  });
}
