// Réception d'une facture électronique (lot 119 F-312, réutilisée par la relève SUPER PDP du lot
// 120 F-313) : lecture du fichier, dépôt du fichier d'origine et de la copie lisible, puis
// add_received_einvoice. Journaux : codes courts seulement (CLAUDE.md règle 11).
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EInvoiceError,
  einvoicePieceColumns,
  einvoiceRecord,
  parseEInvoiceXml,
  type EInvoice,
  type EInvoiceFormat,
} from "../../../packages/core/src/einvoice.ts";
import { detectFileType } from "../../../packages/core/src/files.ts";
import { extractFacturXml, renderEInvoicePdf } from "./einvoice.ts";

export const EINVOICE_MAX_BYTES = 10 * 1024 * 1024;

type Received = {
  format: EInvoiceFormat;
  invoice: EInvoice;
  readablePdf: Uint8Array;
  mime: string;
};

/** Lit le fichier reçu ; lève EInvoiceError (code court) s'il n'est pas une facture lisible. */
export async function readEInvoiceFile(bytes: Uint8Array): Promise<Received> {
  if (detectFileType(bytes) === "pdf") {
    let xml: string | null;
    try {
      xml = await extractFacturXml(bytes);
    } catch {
      throw new EInvoiceError("illisible");
    }
    if (!xml) throw new EInvoiceError("format");
    return {
      format: "facturx",
      invoice: parseEInvoiceXml(xml),
      readablePdf: bytes,
      mime: "application/pdf",
    };
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!/^﻿?\s*</.test(text)) throw new EInvoiceError("format");
  const invoice = parseEInvoiceXml(text);
  return {
    format: invoice.syntax,
    invoice,
    readablePdf: await renderEInvoicePdf(invoice),
    mime: "application/xml",
  };
}

/**
 * Résultat : « nouvelle » (avec le montant signé et le fournisseur, pour la notification),
 * « deja », « autre_destinataire », « fermee », « refusee » (fichier illisible ou hors format,
 * code), « trop_lourde », « boite_pleine » ou « erreur » (à retenter).
 */
export type IngestOutcome =
  | { status: "nouvelle"; format: EInvoiceFormat; signedTotalCents: number; supplier: string }
  | { status: "deja" | "autre_destinataire" | "fermee" | "trop_lourde" | "boite_pleine" | "erreur" }
  | { status: "refusee"; code: string };

export async function ingestEInvoice(
  admin: SupabaseClient,
  input: {
    artisanId: string;
    platform: "test" | "superpdp";
    platformInvoiceId: string;
    bytes: Uint8Array;
  },
): Promise<IngestOutcome> {
  const { artisanId, platform, platformInvoiceId, bytes } = input;
  if (bytes.length > EINVOICE_MAX_BYTES) return { status: "trop_lourde" };
  let received: Received;
  try {
    received = await readEInvoiceFile(bytes);
  } catch (error) {
    const code = error instanceof EInvoiceError ? error.code : "illisible";
    console.warn(`einvoice : facture refusée (${code})`);
    return { status: "refusee", code };
  }

  const folder = crypto.randomUUID();
  const originalPath = `${artisanId}/${folder}/original.${received.mime === "application/pdf" ? "pdf" : "xml"}`;
  const pdfPath = `${artisanId}/a-verifier/${folder}/facture.pdf`;
  const originals = admin.storage.from("einvoice-originals");
  const documents = admin.storage.from("expense-documents");
  const cleanUp = async () => {
    await Promise.allSettled([originals.remove([originalPath]), documents.remove([pdfPath])]);
  };

  const [original, readable] = await Promise.all([
    originals.upload(originalPath, bytes, { contentType: received.mime, upsert: false }),
    documents.upload(pdfPath, received.readablePdf, {
      contentType: "application/pdf",
      upsert: false,
    }),
  ]);
  if (original.error || readable.error) {
    await cleanUp();
    console.error("einvoice : dépôt des fichiers impossible");
    return { status: "erreur" };
  }

  const { data: outcome, error } = await admin.rpc("add_received_einvoice", {
    p_artisan_id: artisanId,
    p_platform: platform,
    p_platform_invoice_id: platformInvoiceId,
    p_format: received.format,
    p_original_path: originalPath,
    p_original_mime: received.mime,
    p_pdf_path: pdfPath,
    p_record: einvoiceRecord(received.invoice),
    p_columns: einvoicePieceColumns(received.invoice),
  });
  if (error || outcome !== "nouvelle") {
    await cleanUp();
    if (error) {
      console.error(`einvoice : enregistrement impossible (${error.code ?? "?"})`);
      return { status: error.code === "54000" ? "boite_pleine" : "erreur" };
    }
    if (outcome === "deja" || outcome === "autre_destinataire" || outcome === "fermee") {
      return { status: outcome };
    }
    return { status: "erreur" };
  }
  return {
    status: "nouvelle",
    format: received.format,
    signedTotalCents: received.invoice.totalTtcCents * (received.invoice.isCreditNote ? -1 : 1),
    supplier: received.invoice.seller.name,
  };
}

/** Prévient le patron une fois pour un lot de factures (jamais par e-mail). */
export async function notifyReceived(
  admin: SupabaseClient,
  artisanId: string,
  received: { signedTotalCents: number; supplier: string }[],
): Promise<void> {
  if (received.length === 0) return;
  const { error } = await admin.rpc("notify_received_einvoices", {
    p_artisan_id: artisanId,
    p_count: received.length,
    p_total_cents: received.reduce((sum, r) => sum + r.signedTotalCents, 0),
    p_suppliers: received.map((r) => r.supplier),
  });
  if (error) console.error("einvoice : notification impossible");
}
