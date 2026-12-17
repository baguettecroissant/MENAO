// Edge Function einvoice-receive (lot 119, F-312, ADR 0503) : réception d'une facture
// électronique d'un fournisseur. Appel serveur seulement (secret partagé) : la plateforme d'essai
// aujourd'hui (« test »), la plateforme agréée au lot B. Rien n'est exposé au navigateur.
//
//  - Fichier accepté : PDF Factur-X (XML embarqué) ou XML seul (CII ou UBL), 10 Mo au plus.
//    Un PDF sans XML n'est pas une facture électronique : refusé (code « format »).
//  - Le fichier d'origine est gardé tel quel dans einvoice-originals (privé, jamais effacé par
//    l'artisan) ; une copie PDF lisible part dans « À vérifier » (expense-documents) : le PDF
//    Factur-X lui-même, ou un PDF rendu depuis le XML seul.
//  - add_received_einvoice décide (interrupteur, doublon, destinataire, boîte pleine) ; si rien
//    n'est créé, les fichiers déposés sont retirés. Idempotent sur (plateforme, identifiant).
//  - Le patron est prévenu (notification « factures_electroniques_recues », jamais par e-mail).
//  - Journaux : codes courts seulement, ni fournisseur ni montant (CLAUDE.md règle 11).
import {
  EInvoiceError,
  einvoicePieceColumns,
  einvoiceRecord,
  parseEInvoiceXml,
  type EInvoice,
  type EInvoiceFormat,
} from "../../../packages/core/src/einvoice.ts";
import { detectFileType } from "../../../packages/core/src/files.ts";
import { sameSecret } from "../../../packages/core/src/voice-assistant.ts";
import { extractFacturXml, renderEInvoicePdf } from "../_shared/einvoice.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";

const MAX_BYTES = 10 * 1024 * 1024;
/** Corps JSON : le fichier en base64 (4/3) et quelques champs. */
const MAX_BODY_CHARS = Math.ceil((MAX_BYTES * 4) / 3) + 4096;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PLATFORM_ID = /^[A-Za-z0-9._:-]{1,120}$/;
/** Plateformes branchées : l'essai seulement tant que le contrat n'est pas signé (lot B). */
const PLATFORMS = ["test"] as const;

type Received = {
  format: EInvoiceFormat;
  invoice: EInvoice;
  readablePdf: Uint8Array;
  mime: string;
};

function decodeBase64(value: string): Uint8Array | null {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** Lit le fichier reçu ; lève EInvoiceError (code court) s'il n'est pas une facture lisible. */
async function readFile(bytes: Uint8Array): Promise<Received> {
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

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("NOTIFY_SECRET");
  if (!secret || !sameSecret(req.headers.get("x-menao-secret") ?? "", secret)) {
    return json({ status: "forbidden" }, 403);
  }
  const raw = await req.text();
  if (raw.length > MAX_BODY_CHARS) return json({ status: "trop_lourde" }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ status: "invalid" }, 400);
  }
  const artisanId = typeof body.artisan_id === "string" ? body.artisan_id : "";
  const platform = PLATFORMS.find((value) => value === body.platform);
  const platformInvoiceId =
    typeof body.platform_invoice_id === "string" ? body.platform_invoice_id : "";
  const content = typeof body.content_base64 === "string" ? body.content_base64 : "";
  if (!UUID.test(artisanId) || !platform || !PLATFORM_ID.test(platformInvoiceId) || !content) {
    return json({ status: "invalid" }, 400);
  }
  const bytes = decodeBase64(content);
  if (!bytes || bytes.length === 0) return json({ status: "invalid" }, 400);
  if (bytes.length > MAX_BYTES) return json({ status: "trop_lourde" }, 413);

  let received: Received;
  try {
    received = await readFile(bytes);
  } catch (error) {
    const code = error instanceof EInvoiceError ? error.code : "illisible";
    console.warn(`einvoice-receive : facture refusée (${code})`);
    return json({ status: "refusee", code }, 422);
  }

  const admin = adminClient();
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
    console.error("einvoice-receive : dépôt des fichiers impossible");
    return json({ status: "erreur" }, 503);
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
      const full = error.code === "54000";
      console.error(`einvoice-receive : enregistrement impossible (${error.code ?? "?"})`);
      return json({ status: full ? "boite_pleine" : "erreur" }, full ? 409 : 500);
    }
    return json({ status: outcome });
  }

  const { error: notifyError } = await admin.rpc("notify_received_einvoices", {
    p_artisan_id: artisanId,
    p_count: 1,
    p_total_cents: received.invoice.totalTtcCents * (received.invoice.isCreditNote ? -1 : 1),
    p_suppliers: [received.invoice.seller.name],
  });
  if (notifyError) console.error("einvoice-receive : notification impossible");
  return json({ status: "nouvelle", format: received.format });
});
