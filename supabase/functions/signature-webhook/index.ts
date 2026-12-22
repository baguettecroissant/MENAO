// Edge Function signature-webhook (F-13, F-25) : événements du prestataire de signature, signés en
// HMAC (X-Docuseal-Signature) et traités une seule fois (webhook_events, CLAUDE.md règle 9).
// Signature terminée : document signé et fichier de preuve téléchargés aussitôt (liens
// temporaires), conservés dans un bucket privé (quote-signatures pour les devis,
// reception-signatures pour les PV), puis document et chantier mis à jour. Avenant (lot 112 F1,
// ADR 0488) : bucket quote-signatures, dossier du devis, avenant-<n>-signe.pdf, puis
// record_amendment_signature. Contrat d'abonnement de l'artisan : completeContractSignature (ADR 0520).
// ADR 0022, 0027, 0488.
import type { SupabaseClient } from "@supabase/supabase-js";
import { verifyDocusealSignature } from "../../../packages/core/src/signature.ts";
import { webhookErrorCode } from "../../../packages/core/src/webhook.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { docuseal } from "../_shared/docuseal.ts";
import { env } from "../_shared/env.ts";
import { completeContractSignature } from "../_shared/subscription-contract.ts";

const HANDLED = new Set(["form.completed", "form.declined"]);

type WebhookEvent = {
  event_type?: string;
  data?: { id?: number | string; completed_at?: string | null };
};

async function keep(
  admin: SupabaseClient,
  bucket: string,
  path: string,
  url: string,
): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`téléchargement : HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const { error } = await admin.storage
    .from(bucket)
    .upload(path, bytes, { contentType: "application/pdf", upsert: true });
  if (error) throw new Error(`conservation : ${error.message}`);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const payload = await req.text();
  const valid = await verifyDocusealSignature(
    payload,
    req.headers.get("X-Docuseal-Signature"),
    env("DOCUSEAL_WEBHOOK_SECRET"),
    Math.floor(Date.now() / 1000),
  );
  if (!valid) return json({ error: "signature invalide" }, 400);

  let event: WebhookEvent;
  try {
    event = JSON.parse(payload) as WebhookEvent;
  } catch {
    return json({ error: "contenu invalide" }, 400);
  }
  const type = event.event_type ?? "";
  const submitterId = event.data?.id == null ? "" : String(event.data.id);
  if (!HANDLED.has(type) || !submitterId) return json({ received: true, ignored: true });

  const admin = adminClient();
  const eventId = `docuseal:${type}:${submitterId}`;
  const { error: insertError } = await admin
    .from("webhook_events")
    .insert({ id: eventId, source: "docuseal", type });
  if (insertError) {
    if (insertError.code !== "23505") return json({ error: "indisponible" }, 503);
    const { data: seen } = await admin
      .from("webhook_events")
      .select("processed_at")
      .eq("id", eventId)
      .single();
    if (seen?.processed_at) return json({ received: true, duplicate: true });
  }
  const processed = () =>
    admin
      .from("webhook_events")
      .update({ processed_at: new Date().toISOString() })
      .eq("id", eventId);

  const { data: request } = await admin
    .from("signature_requests")
    .select(
      "id, quote_id, reception_id, amendment_id, status, external_submission_id, quotes(artisan_id), receptions(artisan_id), quote_amendments(artisan_id, quote_id, number)",
    )
    .eq("external_submitter_id", submitterId)
    .maybeSingle();
  // Contrat d'abonnement de l'artisan (F-337, ADR 0520) : pas une signature de chantier.
  const { data: contract } = request
    ? { data: null }
    : await admin
        .from("subscription_contracts")
        .select("id, artisan_id, status, external_submission_id")
        .eq("external_submitter_id", submitterId)
        .maybeSingle();
  if (!request && !contract) {
    await processed();
    return json({ received: true, unknown: true });
  }

  try {
    if (contract) {
      // Refus : l'artisan peut toujours relire et signer, le contrat reste en attente.
      if (type === "form.completed" && contract.status === "en_attente") {
        if (!(await completeContractSignature(admin, contract))) {
          throw new Error("contrat non terminé");
        }
      }
      await processed();
      return json({ received: true });
    }
    if (!request) throw new Error("demande absente");
    if (type === "form.declined") {
      if (request.status === "en_attente") {
        await admin
          .from("signature_requests")
          .update({ status: "abandonnee" })
          .eq("id", request.id);
      }
    } else if (request.status === "en_attente") {
      const signed = await docuseal.getCompletedSignature(request.external_submission_id ?? "");
      if (!signed.documentUrl) throw new Error("document signé absent");
      // PV de réception (F-25), devis (F-13) ou avenant (lot 112 F1) : même conservation, dossiers
      // distincts ; l'avenant dans le dossier de son devis.
      const reception = Boolean(request.reception_id);
      const amendment = request.amendment_id
        ? (request.quote_amendments as unknown as {
            artisan_id: string;
            quote_id: string;
            number: number | null;
          } | null)
        : null;
      if (request.amendment_id && !amendment?.number) throw new Error("avenant introuvable");
      const owner = (reception ? request.receptions : request.quotes) as unknown as {
        artisan_id: string;
      } | null;
      const bucket = reception ? "reception-signatures" : "quote-signatures";
      const folder = amendment
        ? `${amendment.artisan_id}/${amendment.quote_id}`
        : `${owner?.artisan_id}/${reception ? request.reception_id : request.quote_id}`;
      const signedPath = amendment
        ? `${folder}/avenant-${amendment.number}-signe.pdf`
        : `${folder}/${reception ? "pv-signe" : "devis-signe"}.pdf`;
      await keep(admin, bucket, signedPath, signed.documentUrl);
      const proofPath = signed.auditLogUrl
        ? amendment
          ? `${folder}/avenant-${amendment.number}-preuve-signature.pdf`
          : `${folder}/preuve-signature.pdf`
        : null;
      if (proofPath && signed.auditLogUrl) await keep(admin, bucket, proofPath, signed.auditLogUrl);
      const { data: outcome, error } = await admin.rpc(
        amendment
          ? "record_amendment_signature"
          : reception
            ? "record_reception_signature"
            : "record_quote_signature",
        {
          p_request_id: request.id,
          p_signed_at: signed.completedAt ?? event.data?.completed_at ?? new Date().toISOString(),
          p_signed_pdf_path: signedPath,
          p_proof_path: proofPath,
        },
      );
      if (error) throw new Error(error.message);
      if (outcome === "non_signable" || outcome === "remplace") {
        console.warn(
          "signature-webhook : document plus signable, signature non enregistrée",
          request.amendment_id ?? request.reception_id ?? request.quote_id,
        );
      }
    }
    await processed();
    return json({ received: true });
  } catch (e) {
    // Le prestataire renvoie l'événement plus tard (nouvelles tentatives pendant 48 h) ; l'échec
    // reste visible dans le back-office, avec un code technique seulement (ADR 0051).
    const code = webhookErrorCode(e);
    await admin.rpc("record_webhook_failure", { p_event_id: eventId, p_error: code });
    console.error("signature-webhook : traitement en échec", code);
    return json({ error: "traitement en échec" }, 500);
  }
});
