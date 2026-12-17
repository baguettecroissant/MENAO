/**
 * « Paiements du chantier » (F-297) : lecture de `chantier_money_summary` (une seule source, la
 * base), lignes calculées par @menao/core, textes de chaque ligne (fr.ts).
 */
import {
  chantierPayments,
  parseChantierMoneySummary,
  parisToday,
  type ChantierPaymentLine,
  type ChantierPayments,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { formatDayMonthAbbr } from "./format";
import { supabase } from "./supabase";

const t = fr.proChantierPayments;

export type ChantierPaymentsScreen = { title: string; payments: ChantierPayments } | null;

/** Titre du chantier et ses paiements ; null sans devis signé ou sans droit « argent ». */
export async function loadChantierPayments(chantierId: string): Promise<ChantierPaymentsScreen> {
  const [{ data: chantier }, { data, error }] = await Promise.all([
    supabase.from("chantiers").select("title").eq("id", chantierId).maybeSingle(),
    supabase.rpc("chantier_money_summary", { p_chantier_id: chantierId }),
  ]);
  const summary = error ? null : parseChantierMoneySummary(data);
  return summary ? { title: chantier?.title ?? "", payments: chantierPayments(summary) } : null;
}

/** Libellé d'une ligne (« Acompte du devis », « Situation n° 1 », « Acompte avenant n° 2 »). */
export function paymentLineLabel(line: ChantierPaymentLine): string {
  switch (line.kind) {
    case "situation":
      return t.situation(line.situationNumber ?? null);
    case "acompte_avenant":
      return t.acompte_avenant(line.amendmentNumber ?? null);
    default:
      return t[line.kind];
  }
}

/**
 * « Payé le 2 déc. · FAC-2026-0040 », « Demandé aujourd'hui », « À la réception · avenants… ».
 * Le client lit sa propre réserve sur la retenue comme « Réserve en cours », comme sur le site.
 */
export function paymentLineDetail(
  line: ChantierPaymentLine,
  today: string = parisToday(),
  audience: "artisan" | "client" = "artisan",
): string {
  const feminine = line.kind === "situation" || line.kind === "retenue";
  const parts: string[] = [];
  if (line.state === "paye") {
    parts.push(line.date ? t.paidOn(formatDayMonthAbbr(line.date), feminine) : t.paid(feminine));
  } else if (line.state === "demande") {
    parts.push(
      !line.date
        ? t.asked(feminine)
        : parisToday(new Date(line.date)) === today
          ? t.askedToday(feminine)
          : t.askedOn(formatDayMonthAbbr(line.date), feminine),
    );
  } else if (line.kind === "retenue") {
    // Retenue de garantie (lot 114) : à part, jamais un impayé.
    parts.push(
      line.blocked
        ? audience === "client"
          ? t.reserveOngoing
          : t.reserveBlocked
        : line.releaseOn
          ? t.releaseOn(formatDayMonthAbbr(line.releaseOn))
          : t.releaseAfterReception,
    );
  } else {
    parts.push(line.kind === "demarrage" ? t.atStart : t.atReception);
  }
  if (line.invoiceNumero) parts.push(line.invoiceNumero);
  if (line.kind === "solde" && line.amendmentNumbers && line.amendmentNumbers.length > 0) {
    parts.push(t.included(line.amendmentNumbers));
  }
  return parts.join(" · ");
}
