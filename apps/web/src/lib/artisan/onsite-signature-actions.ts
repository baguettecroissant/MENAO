"use server";

import {
  LEGAL_DOCUMENT_VERSIONS,
  onsiteSignatureConsents,
  scheduleWithRetention,
} from "@menao/core";
import {
  quotePdfData,
  withdrawalDataFromQuote,
  withdrawalModel,
  type QuoteDocument,
  type WithdrawalModel,
} from "@menao/documents";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/server";

/**
 * Signature du devis sur place, sur le téléphone de l'artisan (lot 111 D, F-289, ADR 0484). La base
 * (artisan_start_onsite_signature) vérifie le patron, le devis et les cases ; signature-create
 * ouvre la signature chez le prestataire, code par e-mail.
 */
const t = fr.pro.onsiteSignature;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export type OnsiteSignatureSetup = {
  quoteId: string;
  numero: string | null;
  totalTtcCents: number;
  clientName: string;
  schedule: string;
  /** Client venu par MENAO : il accepte aussi les conditions de MENAO. */
  menao: boolean;
  /** Particulier : contrat hors établissement, information et formulaire de rétractation. */
  withdrawal: WithdrawalModel | null;
  /** Le carnet n'a pas l'adresse e-mail du client : elle est demandée. */
  needEmail: boolean;
  /** Avenant à signer (lot 112 F1, ADR 0488) au lieu du devis. */
  amendment?: { id: string; number: number | null };
};

export async function loadOnsiteSignature(
  quoteId: string,
): Promise<{ ok: true; setup: OnsiteSignatureSetup } | { ok: false; error: string }> {
  if (!z.uuid().safeParse(quoteId).success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { data: document } = await supabase.rpc("quote_document", { p_quote_id: quoteId });
  if (!document) return { ok: false, error: fr.errors.generic };
  const doc = document as unknown as QuoteDocument;
  const { data: quote } = await supabase
    .from("quotes")
    .select("chantiers(origin, clients(kind, email, first_name, last_name, company_name))")
    .eq("id", quoteId)
    .maybeSingle();
  const chantier = quote?.chantiers as { origin: string; clients: unknown } | null | undefined;
  if (!chantier) return { ok: false, error: fr.errors.generic };
  const carnet = chantier.clients as {
    kind: string;
    email: string | null;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
  } | null;
  const menao = chantier.origin !== "client";
  const retractation = !(carnet && carnet.kind === "pro");
  const data = quotePdfData(doc);
  const parts = fr.clientQuote.scheduleParts;
  const hasDeposit = data.schedule.some((s) => s.trigger === "signature" && s.amountCents > 0);
  const schedule = [
    // Retenue de garantie (lot 114) : solde net à la réception, retenue un an après.
    ...scheduleWithRetention(
      data.schedule,
      data.retention?.mode === "retenue" ? data.retention.amountCents : 0,
    ).map((s) => parts[s.trigger](euros.format(s.amountCents / 100))),
    ...(hasDeposit ? [] : [parts.noDeposit]),
  ].join(", ");
  const clientName =
    [carnet?.first_name ?? doc.client.first_name, carnet?.last_name ?? doc.client.last_name]
      .filter(Boolean)
      .join(" ") ||
    carnet?.company_name ||
    t.yourClient;
  return {
    ok: true,
    setup: {
      quoteId,
      numero: doc.quote.numero,
      totalTtcCents: doc.quote.total_ttc_cents,
      clientName,
      schedule,
      menao,
      withdrawal: retractation ? withdrawalModel(withdrawalDataFromQuote(doc)) : null,
      needEmail: !menao && !carnet?.email,
    },
  };
}

const startSchema = z.object({
  quoteId: z.uuid(),
  consents: z.record(z.string().max(40), z.literal(true)),
  email: z.email().max(254).optional(),
  menao: z.boolean(),
  retractation: z.boolean(),
});

export async function startOnsiteSignature(
  input: z.input<typeof startSchema>,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.checkAll };
  const required = onsiteSignatureConsents(parsed.data);
  if (required.some((c) => parsed.data.consents[c] !== true))
    return { ok: false, error: t.checkAll };
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "signature-create",
    {
      body: {
        quoteId: parsed.data.quoteId,
        onsite: true,
        email: parsed.data.email,
        consents: {
          ...parsed.data.consents,
          versions: {
            ...(parsed.data.menao ? { cgu: LEGAL_DOCUMENT_VERSIONS.cgu } : {}),
            confidentialite: LEGAL_DOCUMENT_VERSIONS.confidentialite,
          },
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
