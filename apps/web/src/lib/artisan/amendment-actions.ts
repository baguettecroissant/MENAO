"use server";

import {
  AMENDMENT_DIRECTIONS,
  AMENDMENT_PAYMENT_MODES,
  AMENDMENT_MAX_EXTRA_DAYS,
  AMENDMENT_MAX_LINES,
  LEGAL_DOCUMENT_VERSIONS,
  QUOTE_LINE_TYPES,
  QUOTE_UNITS,
  SETTLEMENT_METHODS,
  settlementDateError,
} from "@menao/core";
import { withdrawalDataFromQuote, withdrawalModel, type QuoteDocument } from "@menao/documents";
import { messages } from "@menao/validation";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { amendmentSignatureConsents, parseAmendmentDocument } from "@/lib/amendments/view";
import type { OnsiteSignatureSetup } from "./onsite-signature-actions";
import { requireArtisan } from "./requests";

/**
 * Avenants côté entreprise (lot 112 F1, F-295, ADR 0488). La base décide de tout : brouillon par
 * le patron ou le chef d'équipe (artisan_save_amendment), envoi, signature sur place et
 * annulation par le patron seul ; ses messages métier (22023) s'affichent tels quels.
 */
type Result = { ok: true } | { ok: false; error: string };

const rpcError = (error: { code?: string; message: string }) =>
  error.code === "22023" ? error.message : fr.errors.generic;

const lineSchema = z.object({
  direction: z.enum(AMENDMENT_DIRECTIONS),
  type: z.enum(QUOTE_LINE_TYPES),
  designation: z.string().trim().min(1).max(200),
  description: z.string().max(1000).nullish(),
  quantityMilli: z.number().int().min(1).max(100_000_000),
  unit: z.enum(QUOTE_UNITS),
  unitPriceHtCents: z.number().int().min(0).max(100_000_000),
  vatRateBp: z.number().int(),
  quoteLineId: z.uuid().nullish(),
});

const saveSchema = z.object({
  id: z.uuid().nullable(),
  chantierId: z.uuid(),
  lines: z.array(lineSchema).max(AMENDMENT_MAX_LINES),
  extraDays: z.number().int().min(-AMENDMENT_MAX_EXTRA_DAYS).max(AMENDMENT_MAX_EXTRA_DAYS),
  transcript: z.string().max(5000).nullish(),
  language: z.string().max(5).nullish(),
  // Paiement de l'avenant (lot 112 F2) : ajouté au solde, ou acompte de 1 à 99 % à la signature.
  paymentMode: z.enum(AMENDMENT_PAYMENT_MODES).optional(),
  depositPercent: z.number().int().min(1).max(99).nullish(),
  /** Nouvel avenant déjà envoyé une fois, sans réponse : brouillons connus à l'ouverture. */
  otherDrafts: z.array(z.uuid()).max(30).optional(),
});

/**
 * Brouillon créé par un premier envoi dont la réponse s'est perdue en route (F-377) : le dernier
 * de cette personne qui n'existait pas à l'ouverture. Sans lui, chaque essai en créerait un autre.
 */
async function lostDraft(
  supabase: Awaited<ReturnType<typeof requireArtisan>>["supabase"],
  chantierId: string,
  known: readonly string[],
): Promise<string | null> {
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) return null;
  const { data } = await supabase
    .from("quote_amendments")
    .select("id")
    .eq("chantier_id", chantierId)
    .eq("status", "brouillon")
    .eq("created_by", auth.claims.sub)
    .order("created_at", { ascending: false })
    .limit(30);
  return data?.find((a) => !known.includes(a.id))?.id ?? null;
}

/** Brouillon créé (id null) ou remplacé ; renvoie son identifiant. */
export async function saveAmendment(
  input: z.input<typeof saveSchema>,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.pro.amendment.invalid };
  const { supabase } = await requireArtisan();
  const d = parsed.data;
  const id =
    d.id ?? (d.otherDrafts ? await lostDraft(supabase, d.chantierId, d.otherDrafts) : null);
  const { data, error } = await supabase.rpc("artisan_save_amendment", {
    p_id: id as string,
    p_chantier_id: d.chantierId,
    p_lines: d.lines.map((l) => ({ ...l, description: l.description ?? null })),
    p_extra_days: d.extraDays,
    ...(d.transcript ? { p_transcript: d.transcript } : {}),
    ...(d.language ? { p_language: d.language } : {}),
    ...(d.paymentMode
      ? {
          p_payment_mode: d.paymentMode,
          ...(d.paymentMode === "acompte" && d.depositPercent
            ? { p_deposit_percent: d.depositPercent }
            : {}),
        }
      : {}),
  });
  if (error || !data) return { ok: false, error: error ? rpcError(error) : fr.errors.generic };
  return { ok: true, id: data };
}

async function run(
  fn: "artisan_delete_amendment" | "artisan_cancel_amendment" | "artisan_send_amendment",
  id: string,
  chantierId: string,
  verified?: true,
): Promise<Result> {
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(chantierId).success)
    return { ok: false, error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc(fn, {
    p_id: id,
    ...(verified ? { p_verified: true } : {}),
  });
  if (error) return { ok: false, error: rpcError(error) };
  revalidatePath(`/pro/chantiers/${chantierId}`, "layout");
  return { ok: true };
}

export async function deleteAmendment(id: string, chantierId: string) {
  return run("artisan_delete_amendment", id, chantierId);
}

/**
 * Patron seul (la base le vérifie) : numéro donné, document figé, client prévenu. `verified` : la case
 * « J'ai vérifié cet avenant », exigée à chaque envoi et datée par la base (F-504).
 */
export async function sendAmendment(id: string, chantierId: string, verified: boolean) {
  if (verified !== true) return { ok: false as const, error: messages.amendmentNotVerified };
  return run("artisan_send_amendment", id, chantierId, true);
}

export async function cancelAmendment(id: string, chantierId: string) {
  return run("artisan_cancel_amendment", id, chantierId);
}

/** Signature sur place de l'avenant envoyé, comme celle du devis (ADR 0484). */
export async function loadOnsiteAmendmentSignature(
  amendmentId: string,
): Promise<{ ok: true; setup: OnsiteSignatureSetup } | { ok: false; error: string }> {
  if (!z.uuid().safeParse(amendmentId).success) return { ok: false, error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const [{ data: document }, { data: row }] = await Promise.all([
    supabase.rpc("amendment_document", { p_amendment_id: amendmentId }),
    supabase
      .from("quote_amendments")
      .select("chantiers(origin, clients(kind, email, first_name, last_name, company_name))")
      .eq("id", amendmentId)
      .maybeSingle(),
  ]);
  const view = parseAmendmentDocument(document);
  const chantier = row?.chantiers as { origin: string; clients: unknown } | null | undefined;
  if (!view || !chantier) return { ok: false, error: fr.errors.generic };
  const carnet = chantier.clients as {
    kind: string;
    email: string | null;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
  } | null;
  const doc = document as unknown as Pick<QuoteDocument, "issuer" | "client" | "quote">;
  const menao = chantier.origin !== "client";
  const retractation = !(carnet && carnet.kind === "pro");
  const clientName =
    [carnet?.first_name ?? doc.client.first_name, carnet?.last_name ?? doc.client.last_name]
      .filter(Boolean)
      .join(" ") ||
    carnet?.company_name ||
    fr.pro.onsiteSignature.yourClient;
  return {
    ok: true,
    setup: {
      quoteId: view.quote.id,
      numero: view.quote.numero,
      totalTtcCents: view.totals.totalTtcCents,
      clientName,
      schedule: "",
      menao,
      // Même information de rétractation que le devis signé (émetteur et numéro du devis).
      // TODO(legal) : délai de rétractation d'un avenant signé hors établissement, à valider.
      withdrawal: retractation
        ? withdrawalModel(withdrawalDataFromQuote(doc as unknown as QuoteDocument))
        : null,
      needEmail: !menao && !carnet?.email,
      amendment: { id: view.id, number: view.number },
    },
  };
}

const startSchema = z.object({
  amendmentId: z.uuid(),
  consents: z.record(z.string().max(40), z.literal(true)),
  email: z.email().max(254).optional(),
  retractation: z.boolean(),
});

export async function startOnsiteAmendmentSignature(
  input: z.input<typeof startSchema>,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const t = fr.pro.onsiteSignature;
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.checkAll };
  const required = amendmentSignatureConsents(parsed.data.retractation);
  if (required.some((c) => parsed.data.consents[c] !== true))
    return { ok: false, error: t.checkAll };
  const { supabase } = await requireArtisan();
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "signature-create",
    {
      body: {
        amendmentId: parsed.data.amendmentId,
        onsite: true,
        email: parsed.data.email,
        consents: {
          ...parsed.data.consents,
          versions: { confidentialite: LEGAL_DOCUMENT_VERSIONS.confidentialite },
        },
      },
    },
  );
  if (error || !data?.url) {
    const body =
      error instanceof FunctionsHttpError && error.context.status === 409
        ? ((await error.context.json().catch(() => null)) as { message?: string } | null)
        : null;
    return { ok: false, error: body?.message ?? fr.clientQuote.signature.unavailable };
  }
  return { ok: true, url: data.url };
}

// ---------------------------------------------------------------------------
// Trop-perçu (lot 112 F2, F-296, ADR 0489) : avoir émis à la signature, remboursé par le patron.
// MENAO ne touche jamais l'argent (règle 12) : carte via le compte Stripe de l'artisan, ou noté.
// ---------------------------------------------------------------------------

/** Aujourd'hui, heure de Paris (AAAA-MM-JJ). */
const parisDay = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const refundSchema = z.object({
  invoiceId: z.uuid(),
  chantierId: z.uuid(),
  method: z.enum(SETTLEMENT_METHODS),
  refundedOn: z.iso.date(),
});

/** « Noter le remboursement » : virement, chèque, espèces ou carte hors MENAO (patron). */
export async function recordAmendmentRefund(input: z.input<typeof refundSchema>): Promise<Result> {
  const parsed = refundSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const dateError = settlementDateError(parsed.data.refundedOn, parisDay());
  if (dateError) {
    return { ok: false, error: fr.pro.settlement.dateErrors[dateError] ?? fr.errors.generic };
  }
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_record_refund", {
    p_invoice_id: parsed.data.invoiceId,
    p_method: parsed.data.method,
    p_refunded_on: parsed.data.refundedOn,
  });
  if (error) return { ok: false, error: rpcError(error) };
  revalidatePath(`/pro/chantiers/${parsed.data.chantierId}`, "layout");
  revalidatePath("/pro/argent");
  return { ok: true };
}

/**
 * « Rembourser par carte » : remboursement Stripe sur le compte connecté de l'artisan, réparti sur
 * les paiements par carte du chantier (Edge Function refund-create, la base vérifie tout).
 */
export async function refundAmendmentByCard(
  invoiceId: string,
  chantierId: string,
): Promise<Result> {
  if (!z.uuid().safeParse(invoiceId).success || !z.uuid().safeParse(chantierId).success)
    return { ok: false, error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { data, error } = await supabase.functions.invoke<{ status: string; message?: string }>(
    "refund-create",
    { body: { invoiceId } },
  );
  if (error || (data?.status !== "rembourse" && data?.status !== "deja_rembourse")) {
    const body =
      error instanceof FunctionsHttpError
        ? ((await error.context.json().catch(() => null)) as { message?: string } | null)
        : null;
    const status = error instanceof FunctionsHttpError ? error.context.status : null;
    return {
      ok: false,
      error:
        (status === 409 || status === 422) && body?.message
          ? body.message
          : fr.pro.amendment.refund.error,
    };
  }
  revalidatePath(`/pro/chantiers/${chantierId}`, "layout");
  revalidatePath("/pro/argent");
  return { ok: true };
}
