import { parseAiAgents, type SituationLine, type VatPart } from "@menao/core";
import type { AgendaClient } from "./agenda-data";
import { MONEY_KEY } from "./money-data";

/** Données du tiroir « Facture de situation » (lot 111 C2b, ADR 0483). */
export const situationSetupKey = (chantierId: string) =>
  [...MONEY_KEY, "situation", chantierId] as const;

export type SituationSetup = {
  /** Droit de la formule (Premium et Ultimate). */
  allowed: boolean;
  /** Numéro de la prochaine situation. */
  number: number;
  lines: SituationLine[];
  quoteVat: VatPart[];
  quoteTotalTtcCents: number;
  depositsTtcCents: number;
  previousProgress: Record<string, number>;
  previousVat: VatPart[];
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function vatParts(json: unknown): VatPart[] {
  if (!Array.isArray(json)) return [];
  return json.map((v: Record<string, unknown>) => ({
    rateBp: num(v.rateBp),
    baseHtCents: num(v.baseHtCents),
    tvaCents: num(v.tvaCents),
  }));
}

export async function fetchSituationSetup(
  supabase: AgendaClient,
  chantierId: string,
): Promise<SituationSetup> {
  const [{ data: quote, error }, { data: agents }] = await Promise.all([
    supabase
      .from("quotes")
      .select("id, total_ttc_cents, vat_breakdown")
      .eq("chantier_id", chantierId)
      .eq("status", "signe")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.rpc("my_ai_agents"),
  ]);
  if (error || !quote) throw new Error(error?.message ?? "devis signé introuvable");
  const [lines, situations, payments] = await Promise.all([
    supabase
      .from("quote_lines")
      .select("section, total_ht_cents, vat_rate_bp, is_option")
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
  ]);
  if (lines.error || situations.error || payments.error) {
    throw new Error((lines.error ?? situations.error ?? payments.error)?.message);
  }
  const previous = (situations.data ?? [])
    .map((s) => ({
      vat: vatParts(s.vat_breakdown),
      situation: (s.situation ?? {}) as { number?: number; progress?: Record<string, unknown> },
    }))
    .sort((a, b) => num(b.situation.number) - num(a.situation.number));
  const last = previous[0]?.situation.progress ?? {};
  return {
    allowed: parseAiAgents(agents).agents.situations,
    number: previous.length + 1,
    lines: (lines.data ?? []).map((l) => ({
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
    previousProgress: Object.fromEntries(
      Object.entries(last).map(([key, value]) => [key, num(value)]),
    ),
    previousVat: previous.flatMap((p) => p.vat),
  };
}
