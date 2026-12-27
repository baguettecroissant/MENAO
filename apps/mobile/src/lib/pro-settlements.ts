import {
  allowedVatRates,
  PAYMENT_KINDS,
  QUOTE_UNIT_LABEL_MAX_LENGTH,
  QUOTE_UNITS,
  SETTLEMENT_METHODS,
  SETTLEMENT_REFERENCE_MAX_LENGTH,
  parseAiAgents,
  quoteRetentionFrom,
  type PaymentKind,
  type QuoteRetention,
  type SettlementMethod,
  type SituationAmendment,
  type SituationLine,
  type VatPart,
} from "@menao/core";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import type { CarnetClient } from "@menao/validation";
import { loadCarnet } from "./pro-clients";
import { situationRetentionInputs } from "./retention-view";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/**
 * Règlements et réception notés par l'entreprise dans l'appli (lot 111 C1, ADR 0481) : mêmes
 * fonctions de la base que le site, qui vérifient l'entreprise, l'étape et le montant.
 */
type Result = { ok: true; numero: string | null } | { ok: false; error: string };

const message = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

const settlementSchema = z.object({
  id: z.uuid(),
  chantierId: z.uuid(),
  kind: z.enum(PAYMENT_KINDS),
  method: z.enum(SETTLEMENT_METHODS),
  receivedOn: z.iso.date(),
  reference: z.string().max(SETTLEMENT_REFERENCE_MAX_LENGTH),
  amendmentId: z.uuid().nullable().optional(),
});

export async function recordSettlement(input: {
  id: string;
  chantierId: string;
  kind: PaymentKind;
  method: SettlementMethod;
  receivedOn: string;
  reference: string;
  /** Acompte d'un avenant (lot 112 F2) : son avenant. */
  amendmentId?: string | null;
}): Promise<Result> {
  const parsed = settlementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const { data, error } = await supabase.rpc("artisan_record_settlement", {
    p_id: parsed.data.id,
    p_chantier_id: parsed.data.chantierId,
    p_kind: parsed.data.kind,
    p_method: parsed.data.method,
    p_received_on: parsed.data.receivedOn,
    p_reference: parsed.data.reference.trim() || undefined,
    ...(parsed.data.kind === "acompte_avenant" && parsed.data.amendmentId
      ? { p_amendment_id: parsed.data.amendmentId }
      : {}),
  });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, numero: (data as { numero?: string | null } | null)?.numero ?? null };
}

export async function recordReception(input: {
  chantierId: string;
  receivedOn: string;
  reserves: string;
}): Promise<Result> {
  const { error } = await supabase.rpc("artisan_record_reception", {
    p_chantier_id: input.chantierId,
    p_received_on: input.receivedOn,
    p_reserves: input.reserves.trim() || undefined,
  });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, numero: null };
}

// ---------------------------------------------------------------------------
// Facture libre, avoir et règlement d'une facture libre (lot 111 C2a, ADR 0482) : mêmes
// fonctions de la base que le site, qui recalculent les montants et numérotent.
// ---------------------------------------------------------------------------

/** Une facture libre compte 100 lignes au plus (contrôlé en base). */
export const FREE_INVOICE_MAX_LINES = 100;

const freeInvoiceSchema = z.object({
  id: z.uuid(),
  clientId: z.uuid(),
  title: z.string().trim().min(1).max(200),
  lines: z
    .array(
      z.object({
        designation: z.string().trim().min(1).max(200),
        quantityMilli: z.number().int().min(1).max(100_000_000),
        unit: z.enum(QUOTE_UNITS),
        /** Unité libre de l'artisan (« palette »), sinon celle de la liste. */
        unitLabel: z.string().trim().max(QUOTE_UNIT_LABEL_MAX_LENGTH).optional(),
        unitPriceHtCents: z.number().int().min(0).max(100_000_000),
        vatRateBp: z.number().int(),
      }),
    )
    .min(1)
    .max(FREE_INVOICE_MAX_LINES),
  dueOn: z.iso.date().nullable(),
  paid: z
    .object({
      method: z.enum(SETTLEMENT_METHODS),
      receivedOn: z.iso.date(),
      reference: z.string().max(SETTLEMENT_REFERENCE_MAX_LENGTH),
    })
    .nullable(),
});

export async function issueFreeInvoice(input: z.input<typeof freeInvoiceSchema>): Promise<Result> {
  const parsed = freeInvoiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const { id, clientId, title, lines, dueOn, paid } = parsed.data;
  const { data, error } = await supabase.rpc("artisan_issue_free_invoice", {
    p_id: id,
    p_client_id: clientId,
    p_title: title,
    p_lines: lines,
    p_due_on: dueOn ?? undefined,
    p_paid: paid
      ? {
          method: paid.method,
          receivedOn: paid.receivedOn,
          reference: paid.reference.trim() || undefined,
        }
      : undefined,
  });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, numero: (data as { numero?: string } | null)?.numero ?? null };
}

export async function issueCreditNote(input: {
  id: string;
  invoiceId: string;
  /** null : tout ce qui reste de la facture. */
  amountCents: number | null;
  reason: string;
}): Promise<Result> {
  const reason = input.reason.trim();
  if (!reason || (input.amountCents !== null && input.amountCents <= 0)) {
    return { ok: false, error: fr.errors.generic };
  }
  const { data, error } = await supabase.rpc("artisan_issue_credit_note", {
    p_id: input.id,
    p_invoice_id: input.invoiceId,
    p_amount_cents: input.amountCents as number,
    p_reason: reason,
  });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, numero: (data as { numero?: string } | null)?.numero ?? null };
}

export async function settleInvoice(input: {
  invoiceId: string;
  method: SettlementMethod;
  receivedOn: string;
  reference: string;
}): Promise<Result> {
  const { error } = await supabase.rpc("artisan_settle_invoice", {
    p_invoice_id: input.invoiceId,
    p_method: input.method,
    p_received_on: input.receivedOn,
    p_reference: input.reference.trim() || undefined,
  });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, numero: null };
}

export type FreeInvoiceSetup = {
  /** Clients du carnet saisis par l'entreprise, non archivés. */
  clients: CarnetClient[];
  /** Clients professionnels compris dans la formule. */
  clientsPro: boolean;
  /** Taux possibles selon le régime de TVA de l'entreprise. */
  vatRates: readonly number[];
  /** Taux habituel de l'entreprise (Mes réglages de devis), sinon 10 % comme sur un devis. */
  vatRateBp: number;
};

/** De quoi préparer une facture libre : le carnet de clients et la TVA de l'entreprise. */
export async function loadFreeInvoiceSetup(): Promise<FreeInvoiceSetup | null> {
  const artisanId = await myArtisanKey();
  const [carnet, { data: artisan }, { data: pricing }] = await Promise.all([
    loadCarnet(),
    supabase.from("artisans").select("assujetti_tva").eq("id", artisanId).maybeSingle(),
    supabase
      .from("artisan_pricing_settings")
      .select("default_vat_bp")
      .eq("artisan_id", artisanId)
      .maybeSingle(),
  ]);
  if (!carnet) return null;
  const vatRates = allowedVatRates(artisan?.assujetti_tva ?? true);
  return {
    clients: carnet.clients.filter((c) => c.origin === "client" && !c.archived),
    clientsPro: carnet.clientsPro,
    vatRates,
    vatRateBp:
      [pricing?.default_vat_bp, 1000].find((rate) => rate != null && vatRates.includes(rate)) ??
      vatRates[0] ??
      0,
  };
}

/** Données de l'écran « Facture de situation » (lot 111 C2b, ADR 0483), comme sur le site. */
export type SituationSetup = {
  /** Droit de la formule (Premium et Ultimate). */
  allowed: boolean;
  number: number;
  lines: SituationLine[];
  quoteVat: VatPart[];
  quoteTotalTtcCents: number;
  depositsTtcCents: number;
  previousProgress: Record<string, number>;
  previousVat: VatPart[];
  /**
   * Avenants signés (lot 112 F2), du plus ancien au plus récent : une partie par avenant (clé
   * `avenant:<id>`), avec son numéro et ses montants HT pour l'écran.
   */
  amendments: (SituationAmendment & {
    number: number | null;
    plusHtCents: number;
    moinsHtCents: number;
  })[];
  /**
   * Retenue de garantie du devis signé (lot 114, F-308) : option, retenues déjà prises (situations
   * et solde) et avoirs hors avenants, pour l'aperçu de la retenue (`app.invoice_retention`).
   */
  retention: QuoteRetention;
  previousRetentionCents: number;
  creditsCents: number;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const vatParts = (json: unknown): VatPart[] =>
  Array.isArray(json)
    ? json.map((v: Record<string, unknown>) => ({
        rateBp: num(v.rateBp),
        baseHtCents: num(v.baseHtCents),
        tvaCents: num(v.tvaCents),
      }))
    : [];

export async function loadSituationSetup(chantierId: string): Promise<SituationSetup | null> {
  const [{ data: quote }, { data: agents }] = await Promise.all([
    supabase
      .from("quotes")
      .select("id, total_ttc_cents, vat_breakdown, retention_mode, retention_percent")
      .eq("chantier_id", chantierId)
      .eq("status", "signe")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.rpc("my_ai_agents"),
  ]);
  if (!quote) return null;
  const [lines, situations, payments, amendments, amendmentDeposits, retentionInvoices] =
    await Promise.all([
      supabase
        .from("quote_lines")
        .select("position, section, total_ht_cents, vat_rate_bp, is_option")
        .eq("quote_id", quote.id),
      supabase
        .from("invoices")
        .select("vat_breakdown, situation:document->situation")
        .eq("quote_id", quote.id)
        .eq("kind", "situation"),
      supabase
        .from("payments")
        .select("amount_cents")
        .eq("quote_id", quote.id)
        .eq("status", "paye")
        .in("kind", ["acompte", "demarrage"]),
      // Avenants signés (lot 112 F2) et leurs acomptes payés, repris sur leur propre partie.
      supabase
        .from("quote_amendments")
        .select(
          "id, number, signed_at, plus_ht_cents, moins_ht_cents, quote_amendment_lines(direction, vat_rate_bp, total_ht_cents)",
        )
        .eq("quote_id", quote.id)
        .eq("status", "signe")
        .order("signed_at"),
      supabase
        .from("payments")
        .select("amendment_id, amount_cents")
        .eq("quote_id", quote.id)
        .eq("status", "paye")
        .eq("kind", "acompte_avenant"),
      // Retenues déjà prises et avoirs du devis : entrées de la retenue de cette situation.
      supabase
        .from("invoices")
        .select("kind, total_ttc_cents, retention_cents, amendment_id")
        .eq("quote_id", quote.id)
        .in("kind", ["situation", "solde", "avoir"]),
    ]);
  if (
    lines.error ||
    situations.error ||
    payments.error ||
    amendments.error ||
    amendmentDeposits.error ||
    retentionInvoices.error
  ) {
    return null;
  }
  const now = new Date().toISOString();
  const previous = (situations.data ?? [])
    .map((s) => ({
      vat: vatParts(s.vat_breakdown),
      situation: (s.situation ?? {}) as { number?: number; progress?: Record<string, unknown> },
    }))
    .sort((a, b) => num(b.situation.number) - num(a.situation.number));
  const last = previous[0]?.situation.progress ?? {};
  const retentionInputs = situationRetentionInputs(
    (retentionInvoices.data ?? []).map((i) => ({
      kind: i.kind,
      totalTtcCents: i.total_ttc_cents,
      retentionCents: i.retention_cents,
      amendmentId: i.amendment_id,
    })),
  );
  return {
    allowed: parseAiAgents(agents).agents.situations,
    number: previous.length + 1,
    lines: (lines.data ?? []).map((l) => ({
      position: l.position,
      section: l.section,
      totalHtCents: l.total_ht_cents,
      vatRateBp: l.vat_rate_bp,
      isOption: l.is_option,
    })),
    quoteVat: vatParts(quote.vat_breakdown),
    quoteTotalTtcCents: quote.total_ttc_cents,
    depositsTtcCents: Math.min(
      (payments.data ?? []).reduce((sum, p) => sum + p.amount_cents, 0),
      quote.total_ttc_cents,
    ),
    previousProgress: Object.fromEntries(Object.entries(last).map(([k, v]) => [k, num(v)])),
    previousVat: previous.flatMap((p) => p.vat),
    amendments: (amendments.data ?? [])
      .filter((a) => a.signed_at !== null && a.signed_at <= now)
      .map((a) => {
        const of = (direction: "plus" | "moins") =>
          (a.quote_amendment_lines ?? [])
            .filter((l) => l.direction === direction)
            .map((l) => ({ vatRateBp: l.vat_rate_bp, totalHtCents: l.total_ht_cents }));
        return {
          key: `avenant:${a.id}`,
          label: a.number ? fr.proAmendment.number(a.number) : fr.proAmendment.title,
          number: a.number,
          plusHtCents: a.plus_ht_cents,
          moinsHtCents: a.moins_ht_cents,
          plusLines: of("plus"),
          moinsLines: of("moins"),
          depositsTtcCents: (amendmentDeposits.data ?? [])
            .filter((p) => p.amendment_id === a.id)
            .reduce((sum, p) => sum + p.amount_cents, 0),
        };
      }),
    retention: quoteRetentionFrom(quote.retention_mode, quote.retention_percent),
    previousRetentionCents: retentionInputs.previousCents,
    creditsCents: retentionInputs.creditsCents,
  };
}

/** Travaux faits des avenants, HT : plus-values faites moins les moins-values (lot 112 F2). */
export const amendmentsWorkHtCents = (amounts: {
  amendments: readonly { workHtCents: number }[];
  moinsHtCents: number;
}) => amounts.amendments.reduce((sum, a) => sum + a.workHtCents, 0) - amounts.moinsHtCents;

export async function issueSituation(input: {
  id: string;
  chantierId: string;
  progress: Record<string, number>;
  dueOn: string;
}): Promise<Result> {
  const { data, error } = await supabase.rpc("artisan_issue_situation", {
    p_id: input.id,
    p_chantier_id: input.chantierId,
    p_progress: input.progress,
    p_due_on: input.dueOn,
  });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, numero: (data as { numero?: string } | null)?.numero ?? null };
}
