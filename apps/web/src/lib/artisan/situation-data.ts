import {
  parseAiAgents,
  quoteRetentionFrom,
  type SituationAmendment,
  type VatPart,
} from "@menao/core";
import type { SituationPost } from "@/components/pro/situation-parts";
import { fr } from "@/i18n/fr";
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
  /** Lignes du devis signé, dans leur ordre. */
  lines: SituationPost[];
  /** La base accepte un avancement poste par poste (F-416, ADR 0585). */
  byLine: boolean;
  quoteVat: VatPart[];
  quoteTotalTtcCents: number;
  depositsTtcCents: number;
  previousProgress: Record<string, number>;
  previousVat: VatPart[];
  /**
   * Avenants signés (lot 112 F2, F-296) : une partie chacun (clé `avenant:<id>`), avec leur numéro ;
   * l'acompte payé de chacun est repris sur sa partie.
   */
  amendments: (SituationAmendment & { number: number | null })[];
  /**
   * Retenue de garantie du devis (lot 114 ; aperçu F-308) : taux, retenues déjà prises sur les
   * situations et le solde, avoirs déduits ; la base refait le même calcul à l'émission.
   */
  retention:
    | { mode: "retenue"; percent: number; previousCents: number; creditsCents: number }
    | { mode: "caution" }
    | null;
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
  const [{ data: quote, error }, { data: agents }, byLine] = await Promise.all([
    supabase
      .from("quotes")
      .select("id, total_ttc_cents, vat_breakdown, retention_mode, retention_percent")
      .eq("chantier_id", chantierId)
      .eq("status", "signe")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.rpc("my_ai_agents"),
    // Absente tant que la migration n'est pas installée : on reste par partie.
    supabase.rpc("situation_by_line"),
  ]);
  if (error || !quote) throw new Error(error?.message ?? "devis signé introuvable");
  const [lines, situations, payments, amendments, amendmentPayments, retained] = await Promise.all([
    supabase
      .from("quote_lines")
      .select("position, section, designation, total_ht_cents, vat_rate_bp, is_option")
      .eq("quote_id", quote.id)
      .order("position"),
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
    // Seuls les avenants signés comptent (comme artisan_issue_situation).
    supabase
      .from("quote_amendments")
      .select(
        "id, number, signed_at, quote_amendment_lines(direction, vat_rate_bp, total_ht_cents)",
      )
      .eq("quote_id", quote.id)
      .eq("status", "signe")
      .order("number"),
    supabase
      .from("payments")
      .select("amendment_id, amount_cents")
      .eq("quote_id", quote.id)
      .eq("status", "paye")
      .eq("kind", "acompte_avenant"),
    supabase
      .from("invoices")
      .select("kind, retention_cents, total_ttc_cents, amendment_id")
      .eq("quote_id", quote.id)
      .in("kind", ["situation", "solde", "avoir"]),
  ]);
  const failed =
    lines.error ??
    situations.error ??
    payments.error ??
    amendments.error ??
    amendmentPayments.error ??
    retained.error;
  if (failed) throw new Error(failed.message);
  const previous = (situations.data ?? [])
    .map((s) => ({
      vat: vatParts(s.vat_breakdown),
      situation: (s.situation ?? {}) as { number?: number; progress?: Record<string, unknown> },
    }))
    .sort((a, b) => num(b.situation.number) - num(a.situation.number));
  const last = previous[0]?.situation.progress ?? {};
  const option = quoteRetentionFrom(quote.retention_mode, quote.retention_percent);
  const invoices = retained.data ?? [];
  return {
    allowed: parseAiAgents(agents).agents.situations,
    number: previous.length + 1,
    byLine: byLine.data === true,
    lines: (lines.data ?? []).map((l) => ({
      position: l.position,
      section: l.section,
      designation: l.designation,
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
    amendments: (amendments.data ?? []).map((a) => {
      const all = (a.quote_amendment_lines ?? []).map((l) => ({
        direction: l.direction,
        vatRateBp: l.vat_rate_bp,
        totalHtCents: l.total_ht_cents,
      }));
      const part = (direction: string) =>
        all
          .filter((l) => l.direction === direction)
          .map(({ vatRateBp, totalHtCents }) => ({ vatRateBp, totalHtCents }));
      return {
        key: `avenant:${a.id}`,
        label: fr.pro.situation.amendmentPart(a.number),
        number: a.number,
        plusLines: part("plus"),
        moinsLines: part("moins"),
        depositsTtcCents: (amendmentPayments.data ?? [])
          .filter((p) => p.amendment_id === a.id)
          .reduce((sum, p) => sum + p.amount_cents, 0),
      };
    }),
    retention:
      option?.mode === "retenue"
        ? {
            mode: "retenue",
            percent: option.percent,
            previousCents: invoices
              .filter((i) => i.kind !== "avoir")
              .reduce((sum, i) => sum + i.retention_cents, 0),
            creditsCents: invoices
              .filter((i) => i.kind === "avoir" && i.amendment_id === null)
              .reduce((sum, i) => sum + i.total_ttc_cents, 0),
          }
        : option,
  };
}
