import "server-only";
import { COMMON_TRADE, type LibraryQuoteLine, workQuoteLines } from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { fr } from "@/i18n/fr";
import type { createClient } from "@/lib/supabase/server";
import { type Library, loadLibrary, loadMenaoTrades } from "./library";
import { ownMenaoPrices } from "./menao-catalogue";
import type { QuoteArticles, QuoteWork } from "./quote-articles-query";
import { EDITOR_LINE_COLUMNS, editorLine } from "./quote-lines";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Devis envoyés relus pour les propositions et les « Oublis possibles ». */
const PAST_QUOTES = 30;

const labels = {
  supplies: fr.pro.quote.library.suppliesSuffix,
  labor: fr.pro.quote.library.laborSuffix,
};

/** Lignes de devis d'un ouvrage de la bibliothèque, coût privé compris ; aucune sans prix. */
export function linesOfWork(w: Library["works"][number]): LibraryQuoteLine[] {
  return workQuoteLines(
    {
      id: w.id,
      designation: w.designation,
      description: w.description,
      unit: w.unit,
      lineType: w.line_type,
      vatRateBp: w.vat_rate_bp,
      detailed: w.detailed,
    },
    w.pricing,
    labels,
  );
}

/**
 * Lignes des derniers devis envoyés, un par chantier (la dernière version), sans les options ni le
 * chantier en cours.
 */
export async function pastQuoteLines(
  supabase: Client,
  artisanId: string,
  chantierId?: string,
): Promise<{ sentOn: string; lines: QuoteLineInput[] }[]> {
  let sent = supabase
    .from("quotes")
    .select(`chantier_id, sent_at, quote_lines(${EDITOR_LINE_COLUMNS})`)
    .eq("artisan_id", artisanId)
    .not("sent_at", "is", null)
    .order("sent_at", { ascending: false })
    .limit(PAST_QUOTES);
  if (chantierId) sent = sent.neq("chantier_id", chantierId);
  const { data } = await sent;
  return (data ?? [])
    .filter((q, i, all) => all.findIndex((o) => o.chantier_id === q.chantier_id) === i)
    .map((q) => ({
      sentOn: q.sent_at?.slice(0, 10) ?? "",
      lines: [...q.quote_lines]
        .sort((a, b) => a.position - b.position)
        .map(editorLine)
        .filter((l) => !l.isOption),
    }));
}

/**
 * Tout ce qui évite de retaper une ligne (F-377) : les ouvrages de la bibliothèque et les lignes
 * des derniers devis. Lu une fois, les propositions viennent ensuite pendant la frappe.
 */
export async function loadQuoteArticles(
  supabase: Client,
  artisanId: string,
): Promise<QuoteArticles> {
  const [library, past, { trades, catalogue }] = await Promise.all([
    loadLibrary(supabase, { seed: false }),
    pastQuoteLines(supabase, artisanId),
    loadMenaoTrades(supabase, artisanId),
  ]);
  return {
    works: library.works.flatMap((w): QuoteWork[] => {
      const lines = linesOfWork(w);
      const { priceCents } = w.pricing;
      return lines.length > 0 && priceCents !== null
        ? [{ id: w.id, designation: w.designation, unit: w.unit, priceCents, lines }]
        : [];
    }),
    past,
    menao: catalogue
      ? {
          trades: [
            ...trades.filter((tr) => tr.mine),
            { code: COMMON_TRADE, label: fr.pro.library.catalogue.common, mine: true },
            ...trades.filter((tr) => !tr.mine),
          ].map(({ code, label, mine }) => ({ code, label, mine })),
          settings: library.settings,
          own: ownMenaoPrices(library.supplies),
          adapted: library.works.flatMap((w) => (w.menao_code ? [w.menao_code] : [])),
        }
      : null,
  };
}
