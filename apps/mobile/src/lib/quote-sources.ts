import { COMMON_TRADE } from "@menao/core";
import {
  type QuoteLineInput,
  type ReusableQuoteLine,
  quoteTemplateNameSchema,
  quoteTermsSchema,
  reusableQuoteLines,
} from "@menao/validation";
import { useCallback } from "react";
import { fr } from "@/i18n/fr";
import { examplesActive } from "./examples";
import { type AppWork, loadLibrary, loadMenaoTrades, loadQuoteCosts } from "./library";
import type { QuoteMenao } from "./menao-catalogue";
import { type ArtisanQuote, loadArtisanQuotes } from "./pro-documents";
import { editorLine } from "./pro-quotes";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";
import { useFocusData } from "./use-focus-data";

/** Modèle de devis de l'entreprise (lot 111, ADR 0466) : réservé au patron par la base. */
export type QuoteTemplate = {
  id: string;
  name: string;
  lines: ReusableQuoteLine[];
  discountPercentBp: number | null;
  note: string | null;
};

/** Devis déjà envoyé : ses lignes servent aux propositions, et il se reprend en entier. */
export type SentQuote = {
  id: string;
  chantierId: string;
  numero: string | null;
  title: string;
  totalTtcCents: number;
  /** Jour de l'envoi : « 2026-12-18 ». */
  sentOn: string;
  lines: QuoteLineInput[];
  /** Position de chaque ligne, pour retrouver son coût privé. */
  positions: number[];
};

export type QuoteSources = {
  works: AppWork[];
  quotes: SentQuote[];
  templates: QuoteTemplate[];
  /** Bibliothèque MENAO (F-378) ; rien tant que la base n'a pas le catalogue complet. */
  menao: QuoteMenao | null;
};

export const NO_SOURCES: QuoteSources = { works: [], quotes: [], templates: [], menao: null };

/** Devis envoyés relus pour les propositions, et ceux que l'on montre d'un coup à reprendre. */
const SENT_QUOTES = 30;
export const SHOWN_QUOTES = 12;

const LINE_COLUMNS =
  "position, type, designation, description, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, section, is_option, unit_label";

/**
 * Tout ce qui évite de retaper une ligne (F-377) : la bibliothèque, les derniers devis envoyés et
 * les modèles de l'entreprise. Lu une fois à l'ouverture de l'éditeur : les propositions pendant la
 * frappe viennent ensuite sans réseau. Null : lecture impossible, l'éditeur garde les précédentes.
 */
async function loadQuoteSources(): Promise<QuoteSources | null> {
  if (examplesActive()) return NO_SOURCES;
  const artisanId = await myArtisanKey();
  const [library, found, { data: quotes }, { data: templates }] = await Promise.all([
    loadLibrary(),
    loadMenaoTrades(),
    supabase
      .from("quotes")
      .select(
        `id, chantier_id, numero, status, total_ttc_cents, sent_at, chantiers(title), quote_lines(${LINE_COLUMNS})`,
      )
      .eq("artisan_id", artisanId)
      .neq("status", "brouillon")
      .not("sent_at", "is", null)
      .order("sent_at", { ascending: false })
      .limit(SENT_QUOTES),
    supabase
      .from("quote_templates")
      .select("id, name, lines, discount_percent_bp, note")
      .order("updated_at", { ascending: false }),
  ]);
  if (!library || !quotes) return null;
  const menao = found === "dossier" ? null : found;
  const trades = menao?.trades ?? [];
  return {
    menao: menao?.catalogue
      ? {
          trades: [
            ...trades.filter((tr) => tr.mine),
            { code: COMMON_TRADE, label: fr.proLibrary.catalogue.common, mine: true },
            ...trades.filter((tr) => !tr.mine),
          ].map(({ code, label, mine }) => ({ code, label, mine })),
          settings: library.settings,
          own: library.own,
          adapted: library.works.flatMap((work) => (work.menaoCode ? [work.menaoCode] : [])),
        }
      : null,
    // Un ouvrage sans prix n'a pas de ligne à proposer.
    works: library.works.filter((work) => work.lines.length > 0),
    quotes: quotes.map((q) => {
      const lines = [...q.quote_lines].sort((a, b) => a.position - b.position);
      return {
        id: q.id,
        chantierId: q.chantier_id,
        numero: q.numero,
        title: q.chantiers?.title ?? "",
        totalTtcCents: q.total_ttc_cents,
        sentOn: q.sent_at?.slice(0, 10) ?? "",
        lines: lines.map(editorLine),
        positions: lines.map((l) => l.position),
      };
    }),
    templates: (templates ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      lines: reusableQuoteLines(t.lines),
      discountPercentBp: t.discount_percent_bp,
      note: t.note,
    })),
  };
}

/** Sources de l'éditeur, gardées d'un devis à l'autre et relues au retour sur l'écran. */
export function useQuoteSources(active: boolean) {
  const load = useCallback(
    () => (active ? loadQuoteSources() : Promise.resolve(NO_SOURCES)),
    [active],
  );
  return useFocusData(load, undefined, active ? "devis:sources" : undefined);
}

/**
 * Anciens devis lus par les propositions et les « Oublis possibles », comme sur le site : un seul
 * par chantier (le dernier envoyé), sans le chantier en cours ni les options.
 */
export function pastQuotes(
  sources: QuoteSources,
  chantierId: string,
): { sentOn: string; lines: QuoteLineInput[] }[] {
  const seen = new Set([chantierId]);
  return sources.quotes.flatMap((quote) => {
    if (seen.has(quote.chantierId)) return [];
    seen.add(quote.chantierId);
    return [{ sentOn: quote.sentOn, lines: quote.lines.filter((l) => !l.isOption) }];
  });
}

/** Tous les devis envoyés, du plus récent au plus ancien : on cherche dedans (F-491). */
export async function loadSentQuotes(): Promise<ArtisanQuote[] | null> {
  if (examplesActive()) return [];
  const quotes = await loadArtisanQuotes();
  return quotes && quotes.filter((q) => q.status !== "brouillon" && q.sent_at);
}

/**
 * Lignes d'un ancien devis avec leur coût privé, à ajouter au brouillon : celles déjà lues pour les
 * propositions, sinon relues. Null si la lecture échoue.
 */
export async function reuseQuote(
  quoteId: string,
  known: readonly SentQuote[],
): Promise<ReusableQuoteLine[] | null> {
  let quote: Pick<SentQuote, "lines" | "positions"> | undefined = known.find(
    (q) => q.id === quoteId,
  );
  if (!quote) {
    const { data } = await supabase
      .from("quote_lines")
      .select(LINE_COLUMNS)
      .eq("quote_id", quoteId)
      .order("position");
    if (!data) return null;
    quote = { lines: data.map(editorLine), positions: data.map((l) => l.position) };
  }
  const { costs } = await loadQuoteCosts(quoteId, quote.positions);
  return quote.lines.map((line, i) => ({
    ...line,
    unitCostCents: costs[i]?.unitCostCents ?? null,
    workId: costs[i]?.workId ?? null,
  }));
}

/** « Enregistrer ce devis comme modèle » (patron) : même nom, modèle remplacé. */
export async function saveQuoteTemplate(input: {
  name: string;
  lines: readonly unknown[];
  discountPercentBp: number | null;
  note: string | null;
}): Promise<string | null> {
  const name = quoteTemplateNameSchema.safeParse(input.name);
  if (!name.success) return name.error.issues[0]?.message ?? fr.errors.generic;
  const lines = reusableQuoteLines(input.lines);
  if (lines.length === 0) return fr.proQuote.elite.templateEmpty;
  const terms = quoteTermsSchema.safeParse({
    discountPercentBp: input.discountPercentBp,
    discountAmountCents: null,
    note: input.note,
  });
  const { error } = await supabase.rpc("artisan_save_quote_template", {
    p_name: name.data,
    p_lines: lines,
    ...(terms.success && terms.data.discountPercentBp
      ? { p_discount_percent_bp: terms.data.discountPercentBp }
      : {}),
    ...(terms.success && terms.data.note ? { p_note: terms.data.note } : {}),
  });
  if (!error) return null;
  return error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;
}

export async function deleteQuoteTemplate(id: string): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_delete_quote_template", { p_id: id });
  return error ? fr.errors.generic : null;
}
