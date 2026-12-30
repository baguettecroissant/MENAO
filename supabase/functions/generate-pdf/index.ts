// Edge Function generate-pdf (F-20, F-35, F-25, F-136) : PDF des devis, des factures, des PV de
// réception et des DPGF chiffrés, à partir des fonctions SQL quote_document, invoice_document,
// reception_document et tender_document appelées avec le jeton de l'utilisateur (elles seules
// décident de l'accès). Devis : aperçu du brouillon non conservé, devis envoyé conservé tel
// qu'envoyé (F-21), devis signé chez le prestataire (F-13). Facture : produite une fois, conservée
// telle qu'émise. PV : signé chez le prestataire, sinon aperçu. DPGF : produit à la demande.
// Client de l'artisan sans compte (ADR 0480) : devis lu par client_quote_document avec le jeton
// de son lien ; ses factures (facture acquittée, situation à régler, lot 113) par
// client_invoice_document avec le même jeton.
// Avenant (lot 112 F1, ADR 0488) : amendment_document (patron, chef d'équipe pour son brouillon,
// particulier) ou client_amendment_document avec le jeton du lien du devis signé ; brouillon en
// aperçu, avenant envoyé produit à la demande depuis ses données figées, avenant signé : PDF signé
// conservé (bucket quote-signatures).
// ADR 0020, 0021, 0022, 0024, 0027, 0287.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  amendmentPdfData,
  amendmentPdfFilename,
  type AmendmentDocument,
} from "../../../packages/documents/src/amendment-data.ts";
import { renderAmendmentPdf } from "../../../packages/documents/src/amendment-pdf.ts";
import {
  invoicePdfData,
  invoicePdfFilename,
  type InvoiceDocument,
} from "../../../packages/documents/src/invoice-data.ts";
import {
  quotePdfData,
  quotePdfFilename,
  type QuoteDocument,
} from "../../../packages/documents/src/quote-data.ts";
import { renderQuotePdf } from "../../../packages/documents/src/quote-pdf.ts";
import {
  receptionPdfData,
  receptionPdfFilename,
  type ReceptionDocument,
} from "../../../packages/documents/src/reception-data.ts";
import { letterPdfFilename, type LetterDocument } from "../../../packages/documents/src/letter.ts";
import { renderLetterPdf } from "../../../packages/documents/src/letter-pdf.ts";
import { renderReceptionPdf } from "../../../packages/documents/src/reception-pdf.ts";
import { tenderPdfData, type TenderDocument } from "../../../packages/documents/src/tender-data.ts";
import { renderTenderPdf } from "../../../packages/documents/src/tender-pdf.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { invoicePdfBytes } from "../_shared/invoice-pdf.ts";
import { documentLogo } from "../_shared/logo.ts";
import { sentQuotePdf } from "../_shared/quote-pdf.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{64}$/;

function pdfResponse(pdf: Uint8Array<ArrayBuffer>, filename: string): Response {
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

async function quotePdf(
  supabase: SupabaseClient,
  quote: { id: string } | { token: string },
): Promise<Response> {
  const { data, error } =
    "token" in quote
      ? await supabase.rpc("client_quote_document", { p_token: quote.token })
      : await supabase.rpc("quote_document", { p_quote_id: quote.id });
  if (error) {
    console.error("generate-pdf : quote_document en échec", error.code);
    return json({ status: "error" }, 500);
  }
  if (!data) return json({ status: "not_found" }, 404);

  const doc = data as QuoteDocument;
  const document = quotePdfData(doc);
  const filename = quotePdfFilename(document);
  // Accès vérifié ci-dessus : fichiers (logo compris) lus avec la clé serveur.
  const admin = adminClient();
  if (document.preview) {
    const logo = await documentLogo(admin, doc.issuer.logo_path);
    return pdfResponse(new Uint8Array(await renderQuotePdf(document, { logo })), filename);
  }
  if (doc.quote.status === "signe" && doc.quote.signed_pdf_path) {
    const { data: signed } = await admin.storage
      .from("quote-signatures")
      .download(doc.quote.signed_pdf_path);
    if (signed) {
      return pdfResponse(
        new Uint8Array(await signed.arrayBuffer()),
        filename.replace(/\.pdf$/, "-signe.pdf"),
      );
    }
  }
  return pdfResponse(await sentQuotePdf(admin, doc), filename);
}

async function invoicePdf(
  supabase: SupabaseClient,
  invoiceId: string,
  token: string | null = null,
): Promise<Response> {
  // Client du carnet (lot 113) : facture de son chantier, avec le jeton du lien du devis.
  const { data, error } = token
    ? await supabase.rpc("client_invoice_document", { p_token: token, p_invoice_id: invoiceId })
    : await supabase.rpc("invoice_document", { p_invoice_id: invoiceId });
  if (error) {
    console.error("generate-pdf : invoice_document en échec", error.code);
    return json({ status: "error" }, 500);
  }
  if (!data) return json({ status: "not_found" }, 404);

  const doc = data as InvoiceDocument;
  const filename = invoicePdfFilename(invoicePdfData(doc));
  // Accès vérifié ci-dessus : facture lue et conservée avec la clé serveur.
  return pdfResponse(await invoicePdfBytes(adminClient(), doc), filename);
}

async function receptionPdf(supabase: SupabaseClient, receptionId: string): Promise<Response> {
  const { data, error } = await supabase.rpc("reception_document", {
    p_reception_id: receptionId,
  });
  if (error) {
    console.error("generate-pdf : reception_document en échec", error.code);
    return json({ status: "error" }, 500);
  }
  if (!data) return json({ status: "not_found" }, 404);
  const doc = data as ReceptionDocument;
  const filename = receptionPdfFilename(receptionPdfData(doc));
  // Accès vérifié ci-dessus : PV signé et logo lus avec la clé serveur.
  const admin = adminClient();
  if (doc.reception.status === "signe" && doc.reception.signed_pdf_path) {
    const { data: signed } = await admin.storage
      .from("reception-signatures")
      .download(doc.reception.signed_pdf_path);
    if (signed) {
      return pdfResponse(
        new Uint8Array(await signed.arrayBuffer()),
        filename.replace(/\.pdf$/, "-signe.pdf"),
      );
    }
  }
  const logo = await documentLogo(admin, doc.issuer.logo_path);
  return pdfResponse(
    new Uint8Array(await renderReceptionPdf(receptionPdfData(doc, true), { logo })),
    filename,
  );
}

/** Courrier à en-tête (F-489) : au patron de l'entreprise seul, décidé par la fonction SQL. */
async function letterPdf(supabase: SupabaseClient, letterId: string): Promise<Response> {
  const { data, error } = await supabase.rpc("letter_document", { p_letter_id: letterId });
  if (error) {
    console.error("generate-pdf : letter_document en échec", error.code);
    return json({ status: "error" }, 500);
  }
  if (!data) return json({ status: "not_found" }, 404);
  const doc = data as LetterDocument;
  const logo = await documentLogo(adminClient(), doc.issuer.logo_path);
  return pdfResponse(new Uint8Array(await renderLetterPdf(doc, { logo })), letterPdfFilename(doc));
}

/** Avenant : le PDF signé s'il existe, sinon produit depuis ses données (figées à l'envoi). */
async function amendmentPdf(
  supabase: SupabaseClient,
  amendmentId: string,
  token: string | null,
): Promise<Response> {
  const { data, error } = token
    ? await supabase.rpc("client_amendment_document", {
        p_token: token,
        p_amendment_id: amendmentId,
      })
    : await supabase.rpc("amendment_document", { p_amendment_id: amendmentId });
  if (error) {
    console.error("generate-pdf : amendment_document en échec", error.code);
    return json({ status: "error" }, 500);
  }
  if (!data) return json({ status: "not_found" }, 404);
  const doc = data as AmendmentDocument;
  const document = amendmentPdfData(doc);
  const filename = amendmentPdfFilename(document);
  // Accès vérifié ci-dessus : PDF signé et logo lus avec la clé serveur.
  const admin = adminClient();
  if (doc.state?.status === "signe" && doc.state.signed_pdf_path) {
    const { data: signed } = await admin.storage
      .from("quote-signatures")
      .download(doc.state.signed_pdf_path);
    if (signed) {
      return pdfResponse(
        new Uint8Array(await signed.arrayBuffer()),
        filename.replace(/\.pdf$/, "-signe.pdf"),
      );
    }
  }
  const logo = await documentLogo(admin, doc.issuer.logo_path);
  return pdfResponse(new Uint8Array(await renderAmendmentPdf(document, { logo })), filename);
}

/** DPGF chiffré d'un appel d'offres (F-136, ADR 0287) : produit à la demande, jamais conservé. */
async function tenderPdf(supabase: SupabaseClient, tenderId: string): Promise<Response> {
  const { data, error } = await supabase.rpc("tender_document", { p_tender_id: tenderId });
  if (error) {
    console.error("generate-pdf : tender_document en échec", error.code);
    return json({ status: "error" }, 500);
  }
  if (!data) return json({ status: "not_found" }, 404);
  const doc = data as TenderDocument;
  const document = tenderPdfData(doc);
  const logo = await documentLogo(adminClient(), doc.issuer.logo_path);
  return pdfResponse(new Uint8Array(await renderTenderPdf(document, { logo })), document.filename);
}

/** Logo de l'artisan pour la page du lien (ADR 0480) : le visiteur n'a pas accès au stockage. */
async function linkLogo(supabase: SupabaseClient, token: string): Promise<Response> {
  const { data } = await supabase.rpc("client_quote_document", { p_token: token });
  const path = (data as QuoteDocument | null)?.issuer.logo_path;
  // Accès vérifié par client_quote_document : logo lu avec la clé serveur.
  const logo = path ? await documentLogo(adminClient(), path) : null;
  if (!logo) return json({ status: "not_found" }, 404);
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.type === "png" ? "image/png" : "image/jpeg",
      "Cache-Control": "private, max-age=3600",
    },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const authorization = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return json({ status: "forbidden" }, 401);

  const body = (await req.json().catch(() => null)) as {
    quoteId?: unknown;
    invoiceId?: unknown;
    receptionId?: unknown;
    letterId?: unknown;
    tenderId?: unknown;
    amendmentId?: unknown;
    token?: unknown;
    logo?: unknown;
  } | null;
  const quoteId = typeof body?.quoteId === "string" ? body.quoteId : "";
  const invoiceId = typeof body?.invoiceId === "string" ? body.invoiceId : "";
  const receptionId = typeof body?.receptionId === "string" ? body.receptionId : "";
  const letterId = typeof body?.letterId === "string" ? body.letterId : "";
  const tenderId = typeof body?.tenderId === "string" ? body.tenderId : "";
  const amendmentId = typeof body?.amendmentId === "string" ? body.amendmentId : "";
  const token = typeof body?.token === "string" ? body.token : "";
  if (
    !TOKEN.test(token) &&
    ![quoteId, invoiceId, receptionId, letterId, tenderId, amendmentId].some((id) => UUID.test(id))
  ) {
    return json({ status: "invalid" }, 400);
  }

  // Client au nom de l'utilisateur : auth.uid() et ses droits s'appliquent en base.
  const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Avenant : avec le jeton du lien du devis signé (client du carnet), sinon au nom de l'utilisateur.
  if (UUID.test(amendmentId)) {
    return amendmentPdf(supabase, amendmentId, TOKEN.test(token) ? token : null);
  }
  if (TOKEN.test(token) && UUID.test(invoiceId)) return invoicePdf(supabase, invoiceId, token);
  if (TOKEN.test(token)) {
    return body?.logo === true ? linkLogo(supabase, token) : quotePdf(supabase, { token });
  }
  if (UUID.test(tenderId)) return tenderPdf(supabase, tenderId);
  if (UUID.test(letterId)) return letterPdf(supabase, letterId);
  if (UUID.test(receptionId)) return receptionPdf(supabase, receptionId);
  return UUID.test(invoiceId)
    ? invoicePdf(supabase, invoiceId)
    : quotePdf(supabase, { id: quoteId });
});
