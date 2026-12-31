import {
  LEGAL_DOCUMENT_VERSIONS,
  scheduleWithRetention,
  type QuoteRefusalReason,
  type SignatureConsent,
} from "@menao/core";
import {
  quoteDocumentModel,
  quotePdfData,
  type QuoteDocument,
  type QuoteDocumentModel,
  type QuotePdfData,
  withdrawalDataFromQuote,
  withdrawalModel,
  type WithdrawalModel,
} from "@menao/documents";
import type { Database } from "@menao/db";
import { fr } from "@/i18n/fr";
import { env } from "./env";
import { formatCents } from "./format";
import { functionError, sqlError, type Opened } from "./functions";
import { canPayInstallments } from "./installments";
import { supabase } from "./supabase";

type Tables = Database["public"]["Tables"];
export type QuoteStatus = Tables["quotes"]["Row"]["status"];
type PaymentStatus = Tables["payments"]["Row"]["status"];

export type ClientQuote = {
  id: string;
  /** Chantier du devis : sa conversation avec l'artisan (F-265, P2-26). */
  chantierId: string;
  /** Attestation décennale vérifiée, consultable dès le devis (F-270, ADR 0466). */
  decennaleAttestation?: boolean;
  status: QuoteStatus;
  validUntil: string | null;
  clientMessage: string | null;
  signedAt: string | null;
  data: QuotePdfData;
  model: QuoteDocumentModel;
  /** Nom commercial de l'artisan, sinon sa raison sociale. */
  artisan: string;
  logoUrl: string | null;
  deposit: { status: PaymentStatus; amountCents: number; paidAt: string | null } | null;
  depositInvoice: { id: string; numero: string } | null;
  /** Acompte payable en 2, 3 ou 4 fois avec Alma (F-447). */
  installments?: boolean;
  /** Nouvelle version, si ce devis a été remplacé. */
  newerId: string | null;
};

/**
 * Devis reçu par le client (F-21), comme sur le site : contenu figé à l'envoi, acompte et facture
 * d'acompte. quote_document ne renvoie rien aux autres comptes.
 */
export async function loadQuote(id: string): Promise<ClientQuote | null> {
  const [{ data: document }, { data: quote }, { data: deposit }, { data: invoice }] =
    await Promise.all([
      supabase.rpc("quote_document", { p_quote_id: id }),
      supabase
        .from("quotes")
        .select("id, chantier_id, status, valid_until, client_message, signed_at")
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("payments")
        .select("status, amount_cents, paid_at")
        .eq("quote_id", id)
        .eq("kind", "acompte")
        .in("status", ["en_attente", "en_cours", "paye"])
        .maybeSingle(),
      supabase
        .from("invoices")
        .select("id, numero")
        .eq("quote_id", id)
        .eq("kind", "acompte")
        .maybeSingle(),
    ]);
  if (!document || !quote || quote.status === "brouillon") return null;
  const doc = document as unknown as QuoteDocument;
  const data = quotePdfData(doc);
  // Acompte encore à payer : peut-être en plusieurs fois (F-447).
  const depositDue = quote.status === "signe" && deposit?.status !== "paye";
  const depositCents = data.schedule.find((s) => s.trigger === "signature")?.amountCents ?? 0;
  const [{ data: newer }, logo, { data: attestation }, installments] = await Promise.all([
    quote.status === "remplace"
      ? supabase
          .from("quotes")
          .select("id")
          .eq("supersedes_id", id)
          .neq("status", "brouillon")
          .maybeSingle()
      : Promise.resolve({ data: null }),
    // Logo de l'entreprise (ADR 0038) : le bucket décide de l'accès.
    doc.issuer.logo_path
      ? supabase.storage.from("artisan-logos").createSignedUrl(doc.issuer.logo_path, 3600)
      : Promise.resolve({ data: null }),
    supabase.rpc("chantier_decennale_attestation", { p_chantier_id: quote.chantier_id }),
    canPayInstallments(depositDue ? quote.chantier_id : null, depositCents),
  ]);
  return {
    id: quote.id,
    chantierId: quote.chantier_id,
    decennaleAttestation: (attestation ?? []).length > 0,
    status: quote.status,
    validUntil: quote.valid_until,
    clientMessage: quote.client_message,
    signedAt: quote.signed_at,
    data,
    model: quoteDocumentModel(data),
    artisan: data.issuer.tradeName ?? data.issuer.name,
    logoUrl: logo.data?.signedUrl ?? null,
    deposit: deposit
      ? { status: deposit.status, amountCents: deposit.amount_cents, paidAt: deposit.paid_at }
      : null,
    depositInvoice: invoice,
    installments,
    newerId: newer?.id ?? null,
  };
}

/**
 * Ouverture du devis par le particulier, dans son espace (F-306, ADR 0498) : une fois l'écran
 * affiché. La base ne compte que le particulier du chantier, pour un devis envoyé.
 */
export async function markQuoteOpened(id: string): Promise<void> {
  await supabase.rpc("particulier_quote_opened", { p_quote_id: id });
}

/**
 * F-13 « Signer le devis » : cases cochées (horodatées en base avec les versions des conditions),
 * puis signature chez le prestataire, avec retour dans l'application (ADR 0060).
 */
export async function startQuoteSignature(
  quoteId: string,
  consents: Record<SignatureConsent, true>,
): Promise<Opened> {
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "signature-create",
    {
      body: {
        quoteId,
        consents: {
          ...consents,
          versions: {
            cgu: LEGAL_DOCUMENT_VERSIONS.cgu,
            confidentialite: LEGAL_DOCUMENT_VERSIONS.confidentialite,
          },
        },
        app: true,
      },
    },
  );
  if (error || !data?.url) {
    return { error: await functionError(error, fr.quote.signature.unavailable) };
  }
  return { url: data.url };
}

/**
 * F-31 « Payer l'acompte » : Stripe Checkout ouvert directement sur le compte de l'artisan (aucune
 * commission MENAO), avec retour dans l'application (ADR 0060).
 */
export async function startDepositPayment(quoteId: string, installments = false): Promise<Opened> {
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "deposit-checkout",
    { body: { quoteId, origin: env.siteUrl, app: true, ...(installments && { installments }) } },
  );
  if (error || !data?.url) {
    return { error: await functionError(error, fr.quote.deposit.unavailable) };
  }
  return { url: data.url };
}

/** F-21 : refus du devis (motif de la liste, message facultatif pour l'artisan). */
export async function refuseQuote(
  quoteId: string,
  reason: QuoteRefusalReason,
  comment: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("particulier_refuse_quote", {
    p_quote_id: quoteId,
    p_reason: reason,
    p_comment: comment,
  });
  return error ? sqlError(error) : null;
}

/** F-21 : demande de modification ; l'artisan prépare une nouvelle version. */
export async function requestQuoteRevision(
  quoteId: string,
  message: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("particulier_request_quote_revision", {
    p_quote_id: quoteId,
    p_message: message,
  });
  return error ? sqlError(error) : null;
}

/** Signature du devis sur place, sur le téléphone de l'artisan (lot 111 D, ADR 0484). */
export type OnsiteSignatureSetup = {
  quoteId: string;
  chantierId: string;
  numero: string | null;
  totalTtcCents: number;
  clientName: string;
  schedule: string;
  menao: boolean;
  withdrawal: WithdrawalModel | null;
  needEmail: boolean;
};

export async function loadOnsiteSignature(quoteId: string): Promise<OnsiteSignatureSetup | null> {
  const [{ data: document }, { data: quote }] = await Promise.all([
    supabase.rpc("quote_document", { p_quote_id: quoteId }),
    supabase
      .from("quotes")
      .select(
        "chantier_id, chantiers(origin, clients(kind, email, first_name, last_name, company_name))",
      )
      .eq("id", quoteId)
      .maybeSingle(),
  ]);
  const chantier = quote?.chantiers as {
    origin: string;
    clients: {
      kind: string;
      email: string | null;
      first_name: string | null;
      last_name: string | null;
      company_name: string | null;
    } | null;
  } | null;
  if (!document || !quote || !chantier) return null;
  const doc = document as unknown as QuoteDocument;
  const carnet = chantier.clients;
  const menao = chantier.origin !== "client";
  const data = quotePdfData(doc);
  const parts = fr.quote.signature.scheduleParts;
  const hasDeposit = data.schedule.some((s) => s.trigger === "signature" && s.amountCents > 0);
  return {
    quoteId,
    chantierId: quote.chantier_id,
    numero: doc.quote.numero,
    totalTtcCents: doc.quote.total_ttc_cents,
    clientName:
      [carnet?.first_name ?? doc.client.first_name, carnet?.last_name ?? doc.client.last_name]
        .filter(Boolean)
        .join(" ") ||
      carnet?.company_name ||
      fr.proOnsiteSignature.yourClient,
    schedule: [
      // Retenue de garantie : retirée du solde et nommée, comme sur le site.
      ...scheduleWithRetention(
        data.schedule,
        data.retention?.mode === "retenue" ? data.retention.amountCents : 0,
      ).map((s) => parts[s.trigger](formatCents(s.amountCents))),
      ...(hasDeposit ? [] : [parts.noDeposit]),
    ].join(", "),
    menao,
    withdrawal: carnet?.kind === "pro" ? null : withdrawalModel(withdrawalDataFromQuote(doc)),
    needEmail: !menao && !carnet?.email,
  };
}

export async function startOnsiteSignature(input: {
  quoteId: string;
  consents: string[];
  email: string | null;
  menao: boolean;
}): Promise<Opened> {
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "signature-create",
    {
      body: {
        quoteId: input.quoteId,
        onsite: true,
        app: true,
        email: input.email ?? undefined,
        consents: {
          ...Object.fromEntries(input.consents.map((c) => [c, true])),
          versions: {
            ...(input.menao ? { cgu: LEGAL_DOCUMENT_VERSIONS.cgu } : {}),
            confidentialite: LEGAL_DOCUMENT_VERSIONS.confidentialite,
          },
        },
      },
    },
  );
  if (error || !data?.url) {
    return { error: await functionError(error, fr.quote.signature.unavailable) };
  }
  return { url: data.url };
}
