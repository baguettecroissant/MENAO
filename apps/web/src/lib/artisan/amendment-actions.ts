"use server";

import {
  AMENDMENT_DIRECTIONS,
  AMENDMENT_MAX_EXTRA_DAYS,
  AMENDMENT_MAX_LINES,
  LEGAL_DOCUMENT_VERSIONS,
  QUOTE_LINE_TYPES,
  QUOTE_UNITS,
} from "@menao/core";
import { withdrawalDataFromQuote, withdrawalModel, type QuoteDocument } from "@menao/documents";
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
});

/** Brouillon créé (id null) ou remplacé ; renvoie son identifiant. */
export async function saveAmendment(
  input: z.input<typeof saveSchema>,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.pro.amendment.invalid };
  const { supabase } = await requireArtisan();
  const d = parsed.data;
  const { data, error } = await supabase.rpc("artisan_save_amendment", {
    p_id: d.id as string,
    p_chantier_id: d.chantierId,
    p_lines: d.lines.map((l) => ({ ...l, description: l.description ?? null })),
    p_extra_days: d.extraDays,
    ...(d.transcript ? { p_transcript: d.transcript } : {}),
    ...(d.language ? { p_language: d.language } : {}),
  });
  if (error || !data) return { ok: false, error: error ? rpcError(error) : fr.errors.generic };
  return { ok: true, id: data };
}

async function run(
  fn: "artisan_delete_amendment" | "artisan_cancel_amendment" | "artisan_send_amendment",
  id: string,
  chantierId: string,
): Promise<Result> {
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(chantierId).success)
    return { ok: false, error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc(fn, { p_id: id });
  if (error) return { ok: false, error: rpcError(error) };
  revalidatePath(`/pro/chantiers/${chantierId}`, "layout");
  return { ok: true };
}

export async function deleteAmendment(id: string, chantierId: string) {
  return run("artisan_delete_amendment", id, chantierId);
}

/** Patron seul (la base le vérifie) : numéro donné, document figé, client prévenu. */
export async function sendAmendment(id: string, chantierId: string) {
  return run("artisan_send_amendment", id, chantierId);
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
