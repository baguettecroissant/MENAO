import { FunctionsHttpError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{64}$/;

/**
 * Facture d'un chantier du carnet lue par le lien du devis (F-298, lot 113, ADR 0491) : facture
 * acquittée après un paiement, ou situation à régler. generate-pdf avec le jeton du lien ;
 * client_invoice_document ne renvoie que les factures de ce chantier.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; invoiceId: string }> },
) {
  const { id, invoiceId } = await params;
  if (!TOKEN.test(id) || !UUID.test(invoiceId)) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const { data, error, response } = await supabase.functions.invoke<Blob>("generate-pdf", {
    body: { invoiceId, token: id },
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
