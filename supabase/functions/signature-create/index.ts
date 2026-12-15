// Edge Function signature-create (F-13, F-25) : ouvre la signature du devis, ou du PV de réception,
// chez le prestataire. particulier_start_signature / particulier_start_reception et les fonctions
// de données, appelées au nom du client, décident de l'accès ; le PDF du devis envoyé est transmis
// tel quel, le PV est produit à partir de ses données figées. Depuis l'application (`app: true`),
// la fin de la signature passe par la page de retour du site, qui rouvre l'application (ADR 0060).
// Client de l'artisan sans compte (ADR 0480) : le jeton du lien reçu remplace la session, et
// client_start_signature / client_quote_document en vérifient la validité.
// Signature sur place (lot 111 D, ADR 0484) : le patron ouvre la signature pour son client sur son
// propre téléphone (artisan_start_onsite_signature) ; code de confirmation par e-mail, et pour un
// particulier, information et formulaire de rétractation joints au PDF.
// Avenant (lot 112 F1, ADR 0488) : `amendmentId`, par le particulier (particulier_start_amendment_
// signature), par le lien du devis signé (client_start_amendment_signature) ou sur place
// (artisan_start_onsite_amendment_signature, annexe de rétractation pour un particulier) ; PDF
// produit depuis les données figées à l'envoi.
// Aucune donnée personnelle dans les journaux. ADR 0022, 0027.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { appReturnUrl } from "../../../packages/core/src/app-return.ts";
import { parisLocalToDate } from "../../../packages/core/src/appointment.ts";
import {
  amendmentPdfData,
  amendmentPdfFilename,
  withdrawalDataFromAmendment,
  type AmendmentDocument,
} from "../../../packages/documents/src/amendment-data.ts";
import { renderAmendmentPdf } from "../../../packages/documents/src/amendment-pdf.ts";
import type { QuoteDocument } from "../../../packages/documents/src/quote-data.ts";
import {
  receptionPdfData,
  type ReceptionDocument,
} from "../../../packages/documents/src/reception-data.ts";
import { renderReceptionPdf } from "../../../packages/documents/src/reception-pdf.ts";
import {
  withdrawalDataFromQuote,
  withdrawalModel,
} from "../../../packages/documents/src/withdrawal-model.ts";
import { appendWithdrawalAnnex } from "../../../packages/documents/src/withdrawal-pdf.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { docuseal } from "../_shared/docuseal.ts";
import { env } from "../_shared/env.ts";
import { documentLogo } from "../_shared/logo.ts";
import { sentQuotePdf } from "../_shared/quote-pdf.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{64}$/;

type Started = {
  request_id: string;
  quote_id?: string;
  /** Signature sur place : chantier de retour et rétractation (particulier). */
  chantier_id?: string;
  retractation?: boolean;
  signing_url: string | null;
  valid_until: string;
  signer: { name: string | null; email: string; phone: string | null };
};

type StartedReception = {
  reception_id: string;
  request_id: string;
  signing_url: string | null;
  numero: string;
  signer: { name: string | null; email: string; phone: string | null };
};

type StartedAmendment = {
  request_id: string;
  amendment_id: string;
  quote_id: string;
  chantier_id: string;
  signing_url?: string | null;
  /** Absente aujourd'hui : 30 jours de signature (AMENDMENT_SIGNING_DAYS). */
  valid_until?: string | null;
  /** Signature sur place d'un particulier : annexe de rétractation. */
  retractation?: boolean;
  signer: { name: string | null; email: string; phone: string | null };
};

/** Signature ouverte chez le prestataire pendant 30 jours au plus. */
const RECEPTION_SIGNING_DAYS = 30;
const AMENDMENT_SIGNING_DAYS = 30;

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

const siteUrl = () => (env("SITE_URLS").split(",")[0] ?? "").trim().replace(/\/+$/, "");

/** Erreur de la base : règle métier (409, message affichable) ou accès refusé. */
const refused = (error: { code?: string; message: string }) =>
  error.code === "22023"
    ? json({ status: "refused", message: error.message }, 409)
    : json({ status: "forbidden" }, 403);

/** F-25, F-26 : PV de réception, sans ou avec réserves, signé par le client. */
async function receptionSignature(
  supabase: SupabaseClient,
  chantierId: string,
  reserves: string | null,
  consents: unknown,
  fromApp: boolean,
): Promise<Response> {
  const { data: start, error } = await supabase.rpc("particulier_start_reception", {
    p_chantier_id: chantierId,
    p_reserves: reserves,
    p_consents: consents ?? {},
  });
  if (error) return refused(error);
  const started = start as StartedReception;
  if (started.signing_url) return json({ status: "ok", url: started.signing_url });

  const { data: document } = await supabase.rpc("reception_document", {
    p_reception_id: started.reception_id,
  });
  if (!document) return json({ status: "not_found" }, 404);
  try {
    const doc = document as ReceptionDocument;
    // Accès vérifié par reception_document : logo lu avec la clé serveur.
    const logo = await documentLogo(adminClient(), doc.issuer.logo_path);
    const pdf = new Uint8Array(await renderReceptionPdf(receptionPdfData(doc), { logo }));
    const request = await docuseal.createSigningRequest({
      pdfBase64: base64(pdf),
      filename: `${started.numero}.pdf`,
      signer: {
        name: started.signer.name ?? started.signer.email,
        email: started.signer.email,
        phone: started.signer.phone,
      },
      externalId: started.reception_id,
      completedRedirectUrl: fromApp
        ? appReturnUrl(siteUrl(), { screen: "chantier", id: chantierId, state: "reception" })
        : `${siteUrl()}/mon-espace/chantiers/${chantierId}?reception=signee`,
      expireAt: new Date(Date.now() + RECEPTION_SIGNING_DAYS * 86_400_000).toISOString(),
    });
    const { error: updateError } = await adminClient()
      .from("signature_requests")
      .update({
        external_submission_id: request.submissionId,
        external_submitter_id: request.submitterId,
        signing_url: request.signingUrl,
      })
      .eq("id", started.request_id)
      .eq("status", "en_attente");
    if (updateError) throw new Error(updateError.message);
    return json({ status: "ok", url: request.signingUrl });
  } catch (e) {
    console.error(
      "signature-create : PV, demande chez le prestataire en échec",
      e instanceof Error ? e.message : "erreur inconnue",
    );
    return json({ status: "unavailable" }, 502);
  }
}

/** Lot 112 F1 : avenant signé par le particulier, par le lien du devis signé ou sur place. */
async function amendmentSignature(
  supabase: SupabaseClient,
  amendmentId: string,
  options: {
    token: string | null;
    onsite: boolean;
    consents: unknown;
    email: string | undefined;
    fromApp: boolean;
  },
): Promise<Response> {
  const { token, onsite, fromApp } = options;
  const consents = options.consents ?? {};
  const { data: start, error } = token
    ? await supabase.rpc("client_start_amendment_signature", {
        p_token: token,
        p_amendment_id: amendmentId,
        p_consents: consents,
        p_email: options.email,
      })
    : onsite
      ? await supabase.rpc("artisan_start_onsite_amendment_signature", {
          p_amendment_id: amendmentId,
          p_consents: consents,
          p_email: options.email,
        })
      : await supabase.rpc("particulier_start_amendment_signature", {
          p_amendment_id: amendmentId,
          p_consents: consents,
        });
  if (error) return refused(error);
  const started = start as StartedAmendment;
  // Sur place : toujours une nouvelle demande (la précédente est abandonnée en base).
  if (started.signing_url && !onsite) return json({ status: "ok", url: started.signing_url });

  const { data: document } = token
    ? await supabase.rpc("client_amendment_document", {
        p_token: token,
        p_amendment_id: amendmentId,
      })
    : await supabase.rpc("amendment_document", { p_amendment_id: amendmentId });
  if (!document) return json({ status: "not_found" }, 404);
  const doc = document as AmendmentDocument;
  const admin = adminClient();
  try {
    const data = amendmentPdfData(doc);
    // Accès vérifié par amendment_document : logo lu avec la clé serveur.
    const logo = await documentLogo(admin, doc.issuer.logo_path);
    const rendered = await renderAmendmentPdf(data, { logo });
    // Contrat hors établissement avec un particulier : information et formulaire de rétractation.
    // TODO(legal) : délai de rétractation d'un avenant signé hors établissement, à faire valider.
    const pdf =
      onsite && started.retractation
        ? await appendWithdrawalAnnex(rendered, withdrawalModel(withdrawalDataFromAmendment(doc)))
        : rendered;
    const site = siteUrl();
    const chantierId = started.chantier_id;
    const request = await docuseal.createSigningRequest({
      pdfBase64: base64(pdf),
      filename: amendmentPdfFilename(data),
      signer: {
        name: started.signer.name ?? started.signer.email,
        email: started.signer.email,
        phone: started.signer.phone,
      },
      externalId: amendmentId,
      completedRedirectUrl: onsite
        ? fromApp
          ? appReturnUrl(site, { screen: "pro-chantier", id: chantierId, state: "signature" })
          : `${site}/pro/chantiers/${chantierId}?avenant=signe`
        : token
          ? `${site}/devis/${token}?avenant=signe`
          : fromApp
            ? appReturnUrl(site, { screen: "chantier", id: chantierId, state: "signature" })
            : `${site}/mon-espace/chantiers/${chantierId}?avenant=signe`,
      expireAt: (started.valid_until
        ? parisLocalToDate(started.valid_until, "23:59")
        : new Date(Date.now() + AMENDMENT_SIGNING_DAYS * 86_400_000)
      ).toISOString(),
      ...(onsite ? { verification: "email" as const } : {}),
    });
    const { error: updateError } = await admin
      .from("signature_requests")
      .update({
        external_submission_id: request.submissionId,
        external_submitter_id: request.submitterId,
        signing_url: request.signingUrl,
      })
      .eq("id", started.request_id)
      .eq("status", "en_attente");
    if (updateError) throw new Error(updateError.message);
    return json({ status: "ok", url: request.signingUrl });
  } catch (e) {
    console.error(
      "signature-create : avenant, demande chez le prestataire en échec",
      e instanceof Error ? e.message : "erreur inconnue",
    );
    return json({ status: "unavailable" }, 502);
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const authorization = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return json({ status: "forbidden" }, 401);

  const body = (await req.json().catch(() => null)) as {
    quoteId?: unknown;
    amendmentId?: unknown;
    chantierId?: unknown;
    reserves?: unknown;
    consents?: unknown;
    app?: unknown;
    token?: unknown;
    email?: unknown;
    onsite?: unknown;
  } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  const chantierId = typeof body?.chantierId === "string" ? body.chantierId : "";
  let quoteId = typeof body?.quoteId === "string" ? body.quoteId : "";
  const amendmentId = typeof body?.amendmentId === "string" ? body.amendmentId : "";
  if (
    !TOKEN.test(token) &&
    !UUID.test(quoteId) &&
    !UUID.test(chantierId) &&
    !UUID.test(amendmentId)
  ) {
    return json({ status: "invalid" }, 400);
  }
  // Une signature déjà ouverte est reprise avec son lien, donc avec son adresse de fin d'origine.
  const fromApp = body?.app === true;

  // Client au nom de l'utilisateur : auth.uid() et ses droits s'appliquent en base.
  const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const byLink = TOKEN.test(token);
  if (UUID.test(amendmentId)) {
    return amendmentSignature(supabase, amendmentId, {
      token: byLink ? token : null,
      onsite: !byLink && body?.onsite === true,
      consents: body?.consents,
      email: typeof body?.email === "string" ? body.email : undefined,
      fromApp,
    });
  }
  const onsite = !byLink && body?.onsite === true && UUID.test(quoteId);
  if (!byLink && !onsite && UUID.test(chantierId)) {
    const reserves = typeof body?.reserves === "string" ? body.reserves : null;
    return receptionSignature(supabase, chantierId, reserves, body?.consents, fromApp);
  }
  const email = typeof body?.email === "string" ? body.email : undefined;
  const { data: start, error } = byLink
    ? await supabase.rpc("client_start_signature", {
        p_token: token,
        p_consents: body?.consents ?? {},
        p_email: email,
      })
    : onsite
      ? await supabase.rpc("artisan_start_onsite_signature", {
          p_quote_id: quoteId,
          p_consents: body?.consents ?? {},
          p_email: email,
        })
      : await supabase.rpc("particulier_start_signature", {
          p_quote_id: quoteId,
          p_consents: body?.consents ?? {},
        });
  if (error) return refused(error);
  const started = start as Started;
  // Sur place : toujours une nouvelle demande (la précédente est abandonnée en base).
  if (started.signing_url && !onsite) return json({ status: "ok", url: started.signing_url });
  if (byLink) quoteId = started.quote_id ?? "";
  if (!UUID.test(quoteId)) return json({ status: "not_found" }, 404);

  const { data: document } = byLink
    ? await supabase.rpc("client_quote_document", { p_token: token })
    : await supabase.rpc("quote_document", { p_quote_id: quoteId });
  if (!document) return json({ status: "not_found" }, 404);
  const doc = document as QuoteDocument;
  const admin = adminClient();
  try {
    const sent = await sentQuotePdf(admin, doc);
    // Contrat hors établissement avec un particulier : information et formulaire de rétractation.
    const pdf =
      onsite && started.retractation
        ? await appendWithdrawalAnnex(sent, withdrawalModel(withdrawalDataFromQuote(doc)))
        : sent;
    const site = siteUrl();
    const onsiteChantier = started.chantier_id ?? "";
    const request = await docuseal.createSigningRequest({
      pdfBase64: base64(pdf),
      filename: `${doc.quote.numero ?? "devis"}.pdf`,
      signer: {
        name: started.signer.name ?? started.signer.email,
        email: started.signer.email,
        phone: started.signer.phone,
      },
      externalId: quoteId,
      completedRedirectUrl: onsite
        ? fromApp
          ? appReturnUrl(site, {
              screen: "pro-chantier",
              id: onsiteChantier,
              state: "signature",
            })
          : `${site}/pro/chantiers/${onsiteChantier}?signature=sur-place`
        : byLink
          ? `${site}/devis/${token}?signature=terminee`
          : fromApp
            ? appReturnUrl(site, {
                screen: "devis",
                id: quoteId,
                state: "signature",
              })
            : `${site}/mon-espace/devis/${quoteId}?signature=terminee`,
      // Plus de signature possible après la fin de validité du devis (heure de Paris).
      expireAt: parisLocalToDate(started.valid_until, "23:59").toISOString(),
      ...(onsite ? { verification: "email" as const } : {}),
    });
    const { error: updateError } = await admin
      .from("signature_requests")
      .update({
        external_submission_id: request.submissionId,
        external_submitter_id: request.submitterId,
        signing_url: request.signingUrl,
      })
      .eq("id", started.request_id)
      .eq("status", "en_attente");
    if (updateError) throw new Error(updateError.message);
    return json({ status: "ok", url: request.signingUrl });
  } catch (e) {
    console.error(
      "signature-create : demande chez le prestataire en échec",
      e instanceof Error ? e.message : "erreur inconnue",
    );
    return json({ status: "unavailable" }, 502);
  }
});
