// Edge Function expense-email (F-304, ADR 0497, lot 115 C « Zéro saisie ») : webhook de réception
// de Resend (événement « email.received », signature Svix obligatoire, CLAUDE.md règle 9). Chaque
// entreprise a une adresse sur le domaine de réception ; les pièces jointes d'un message (PDF,
// JPEG, PNG) sont rangées dans son espace privé, lues par l'IA et posées dans « À vérifier »
// (expense_pieces, source « email »). Rien ne compte avant la validation du patron (ADR 0495).
//
//  - L'expéditeur n'est PAS authentifié : l'adresse est le secret. Un destinataire inconnu reçoit
//    la même réponse qu'un destinataire connu, et rien n'est fait.
//  - Le webhook ne porte ni le corps ni les pièces : elles sont listées puis téléchargées auprès
//    de Resend. Ni l'expéditeur, ni l'objet, ni le texte du message ne sont lus, gardés ou
//    journalisés (CLAUDE.md règle 11) ; seuls les identifiants techniques de Resend le sont.
//  - 20 pièces par message, 10 Mo chacune, type vérifié sur le contenu ; images de signature
//    ignorées (@menao/core, expense-inbound). Le reste est refusé : l'explication part au patron,
//    jamais à l'expéditeur.
//  - Idempotent : webhook_events (un événement par message) et expense_email_receipts (une pièce
//    par message et par pièce jointe).
//  - Réponse rapide : la liste des pièces est demandée avant de répondre (un échec renvoie 503),
//    puis le téléchargement et la lecture se font après la réponse (EdgeRuntime.waitUntil), trois
//    pièces à la fois. Chaque pièce est rangée et inscrite AVANT d'être lue : un traitement
//    interrompu laisse des pièces « non lues », jamais perdues.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EXPENSE_INBOUND_DEFAULT_DOMAIN,
  EXPENSE_INBOUND_MAX_BYTES,
  expenseInboundRecipients,
  sortExpenseInboundAttachments,
  verifySvixSignature,
  type ExpenseInboundAttachment,
} from "../../../packages/core/src/expense-inbound.ts";
import { expensePieceColumns } from "../../../packages/core/src/expense-reading.ts";
import {
  MIME_TYPES,
  detectFileType,
  stripImageMetadata,
  type DetectedFileType,
} from "../../../packages/core/src/files.ts";
import { webhookErrorCode } from "../../../packages/core/src/webhook.ts";
import { llmConfig, type LlmConfig } from "../_shared/ai.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import {
  EXPENSE_READS_PER_HOUR,
  expenseFileReadable,
  expenseReadLimitKey,
  readExpenseFile,
} from "../_shared/expense-reading.ts";

const RESEND_API = "https://api.resend.com";
const EXTENSIONS: Record<DetectedFileType, string> = { pdf: "pdf", jpeg: "jpg", png: "png" };
/** Messages par heure et par entreprise ; au-delà, le message est ignoré et le patron prévenu. */
const MESSAGES_PER_HOUR = 30;
/** Pièces traitées en même temps (mémoire de la fonction : une pièce pèse jusqu'à 10 Mo). */
const CONCURRENCY = 3;
/** Corps du webhook : des métadonnées seulement. */
const MAX_BODY_CHARS = 512 * 1024;
const ID = /^[A-Za-z0-9_-]{1,100}$/;

type Target = { artisanId: string; ownerId: string };
type Outcome = "created" | "duplicate" | "too_heavy" | "invalid_type" | "full" | "failed";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;
function afterResponse(task: Promise<unknown>): Promise<unknown> | undefined {
  if (typeof EdgeRuntime === "undefined") return task;
  EdgeRuntime.waitUntil(task);
}

/** Télécharge une pièce sans jamais garder plus de 10 Mo en mémoire. */
async function download(url: string): Promise<Uint8Array | "too_heavy" | null> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok || !response.body) return null;
  if (Number(response.headers.get("content-length") ?? "0") > EXPENSE_INBOUND_MAX_BYTES) {
    await response.body.cancel();
    return "too_heavy";
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > EXPENSE_INBOUND_MAX_BYTES) {
      await reader.cancel();
      return "too_heavy";
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Une pièce jointe : téléchargée, vérifiée, rangée, inscrite, puis lue. */
async function receive(
  admin: SupabaseClient,
  llm: LlmConfig | null,
  target: Target,
  emailId: string,
  attachment: ExpenseInboundAttachment,
  suppliers: string[],
): Promise<Outcome> {
  const downloaded = await download(attachment.downloadUrl);
  if (downloaded === "too_heavy") return "too_heavy";
  if (!downloaded) return "failed";
  let bytes: Uint8Array = downloaded;
  // Type réel, d'après les premiers octets : jamais le type ni le nom annoncés.
  const fileType = detectFileType(bytes);
  if (!fileType) return "invalid_type";
  if (fileType !== "pdf") {
    try {
      bytes = stripImageMetadata(bytes, fileType);
    } catch {
      return "invalid_type";
    }
  }

  const documentPath = `${target.artisanId}/a-verifier/${crypto.randomUUID()}/${crypto.randomUUID()}.${EXTENSIONS[fileType]}`;
  const { error: storeError } = await admin.storage
    .from("expense-documents")
    .upload(documentPath, bytes, { contentType: MIME_TYPES[fileType], upsert: false });
  if (storeError) return "failed";

  const { data: pieceId, error } = await admin.rpc("add_expense_email_piece", {
    p_artisan_id: target.artisanId,
    p_email_id: emailId,
    p_attachment_id: attachment.id,
    p_document_path: documentPath,
    p_document_mime: MIME_TYPES[fileType],
  });
  if (error || typeof pieceId !== "string") {
    await admin.storage.from("expense-documents").remove([documentPath]);
    if (error?.code === "54000") return "full";
    // Null : cette pièce jointe de ce message est déjà arrivée (événement rejoué).
    return error ? "failed" : "duplicate";
  }

  // Lecture : compteur horaire de l'entreprise, partagé avec read-expense et expense-inbox. Au-delà,
  // ou si la lecture échoue, la pièce reste dans la boîte, non lue (ADR 0495).
  if (llm && expenseFileReadable(bytes, fileType)) {
    const { data: readable } = await admin.rpc("consume_rate_limit", {
      p_key: expenseReadLimitKey(target.ownerId),
      p_max: EXPENSE_READS_PER_HOUR,
      p_window_seconds: 3600,
    });
    if (readable === true) {
      const result = await readExpenseFile(admin, llm, bytes, fileType, "expense-email");
      if (result.status === "ok") {
        const columns = expensePieceColumns(result.reading);
        const { data: set } = await admin.rpc("set_expense_email_piece_reading", {
          p_piece_id: pieceId,
          p_reading: columns,
        });
        if (set === true && columns.supplier_name) suppliers.push(columns.supplier_name);
      }
    }
  }
  return "created";
}

/** Les pièces d'un message pour une entreprise, puis la notification du patron. */
async function deliver(
  admin: SupabaseClient,
  llm: LlmConfig | null,
  target: Target,
  emailId: string,
  kept: ExpenseInboundAttachment[],
  refused: { tooMany: number; tooHeavy: number },
): Promise<number> {
  const counts: Record<Outcome, number> = {
    created: 0,
    duplicate: 0,
    too_heavy: 0,
    invalid_type: 0,
    full: 0,
    failed: 0,
  };
  const suppliers: string[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, kept.length) }, async () => {
      for (;;) {
        const attachment = kept[next++];
        if (!attachment) return;
        try {
          counts[await receive(admin, llm, target, emailId, attachment, suppliers)] += 1;
        } catch (error) {
          counts.failed += 1;
          console.error("expense-email : pièce en échec", error instanceof Error ? error.name : "");
        }
      }
    }),
  );

  if (counts.created > 0) {
    await admin.rpc("notify_expense_email", {
      p_artisan_id: target.artisanId,
      p_email_id: emailId,
      p_count: counts.created,
      p_suppliers: suppliers,
    });
  }
  const reasons = {
    trop_nombreuses: refused.tooMany,
    trop_lourdes: refused.tooHeavy + counts.too_heavy,
    type_refuse: counts.invalid_type,
    boite_pleine: counts.full,
  };
  if (Object.values(reasons).some((count) => count > 0)) {
    await admin.rpc("notify_expense_email_refusal", {
      p_artisan_id: target.artisanId,
      p_email_id: emailId,
      p_reasons: reasons,
    });
  }
  return counts.failed;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const payload = await req.text();
  const valid =
    payload.length <= MAX_BODY_CHARS &&
    (await verifySvixSignature(
      payload,
      {
        id: req.headers.get("svix-id"),
        timestamp: req.headers.get("svix-timestamp"),
        signature: req.headers.get("svix-signature"),
      },
      env("RESEND_INBOUND_WEBHOOK_SECRET"),
      Math.floor(Date.now() / 1000),
    ));
  if (!valid) return json({ error: "signature invalide" }, 401);

  let event: { type?: unknown; data?: Record<string, unknown> | null };
  try {
    event = JSON.parse(payload) as typeof event;
  } catch {
    return json({ error: "contenu invalide" }, 400);
  }
  // Même réponse pour tout message accepté, connu ou non : rien n'est révélé.
  const received = () => json({ received: true });
  const data = event.data;
  const emailId = typeof data?.email_id === "string" ? data.email_id : "";
  if (event.type !== "email.received" || !data || !ID.test(emailId)) return received();

  const localParts = expenseInboundRecipients(
    data,
    env("EXPENSE_INBOUND_DOMAIN") || EXPENSE_INBOUND_DEFAULT_DOMAIN,
  );
  if (localParts.length === 0) return received();

  const admin = adminClient();
  const eventId = `resend:email.received:${emailId}`;
  try {
    // À quelles entreprises ce message est-il adressé ? Adresse inconnue, réception fermée ou
    // espace pro fermé : rien.
    const targets: Target[] = [];
    for (const localPart of localParts) {
      const { data: rows, error } = await admin.rpc("expense_inbound_target", {
        p_local_part: localPart,
      });
      if (error) throw error;
      for (const row of (rows ?? []) as { artisan_id: string; owner_id: string }[]) {
        if (!targets.some((target) => target.artisanId === row.artisan_id)) {
          targets.push({ artisanId: row.artisan_id, ownerId: row.owner_id });
        }
      }
    }
    if (targets.length === 0) return received();

    // Un événement par message : déjà traité, rien de plus.
    const { error: insertError } = await admin
      .from("webhook_events")
      .insert({ id: eventId, source: "resend", type: "email.received" });
    if (insertError) {
      if (insertError.code !== "23505") throw insertError;
      const { data: seen } = await admin
        .from("webhook_events")
        .select("processed_at")
        .eq("id", eventId)
        .single();
      if (seen?.processed_at) return received();
    }

    // Plafond par entreprise et par heure : au-delà, le message est ignoré et le patron prévenu.
    const open: Target[] = [];
    for (const target of targets) {
      const { data: allowed } = await admin.rpc("consume_rate_limit", {
        p_key: `expense-email:artisan:${target.artisanId}`,
        p_max: MESSAGES_PER_HOUR,
        p_window_seconds: 3600,
      });
      if (allowed === true) open.push(target);
      else {
        await admin.rpc("notify_expense_email_refusal", {
          p_artisan_id: target.artisanId,
          p_email_id: emailId,
          p_reasons: { trop_de_messages: true },
        });
      }
    }

    // Pièces jointes annoncées par Resend (le webhook n'en porte que les métadonnées, sans taille).
    let sorting = sortExpenseInboundAttachments([]);
    if (open.length > 0) {
      const response = await fetch(
        `${RESEND_API}/emails/receiving/${emailId}/attachments?limit=100`,
        {
          headers: {
            Authorization: `Bearer ${env("RESEND_INBOUND_API_KEY") || env("RESEND_API_KEY")}`,
          },
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) throw Object.assign(new Error("resend"), { code: response.status });
      const list = (await response.json().catch(() => null)) as { data?: unknown } | null;
      sorting = sortExpenseInboundAttachments(list?.data);
    }

    const llm = llmConfig();
    const task = (async () => {
      try {
        let failed = 0;
        for (const target of open) {
          failed += await deliver(admin, llm, target, emailId, sorting.kept, sorting);
        }
        if (failed > 0) {
          // Visible dans le suivi des notifications du back-office ; l'événement reste à rejouer.
          await admin.rpc("record_webhook_failure", {
            p_event_id: eventId,
            p_error: `pieces_en_echec ${failed}`,
          });
        } else {
          await admin
            .from("webhook_events")
            .update({ processed_at: new Date().toISOString() })
            .eq("id", eventId);
        }
      } catch (error) {
        console.error("expense-email : traitement en échec", webhookErrorCode(error));
        await admin.rpc("record_webhook_failure", {
          p_event_id: eventId,
          p_error: webhookErrorCode(error),
        });
      }
    })();
    await afterResponse(task);
    return received();
  } catch (error) {
    // Jamais le message de l'erreur (il pourrait contenir une adresse) : son code seulement.
    console.error("expense-email : réception en échec", webhookErrorCode(error));
    await admin.rpc("record_webhook_failure", {
      p_event_id: eventId,
      p_error: webhookErrorCode(error),
    });
    return json({ error: "indisponible" }, 503);
  }
});
