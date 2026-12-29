// Note technique d'un devis (F-470, ADR 0633) : lit le devis, garde ce qui est déjà écrit, fait
// écrire le reste, enregistre la note et, à part, les montants du patron.
import type { SupabaseClient } from "@supabase/supabase-js";
import { lineCostCents, quoteMargin } from "../../../packages/core/src/library.ts";
import { lineTotalHtCents, quoteTotals } from "../../../packages/core/src/quote.ts";
import { parseLineOrigin } from "../../../packages/core/src/quote-draft.ts";
import {
  buildQuoteNote,
  estimatedHours,
  noteFingerprint,
  type NoteLine,
  type NoteMoney,
  notePlan,
  parseNoteMoney,
  parseQuoteNote,
  type QuoteNote,
} from "../../../packages/core/src/quote-note.ts";
import { llmConfig, logAiRuns, quoteModel } from "../_shared/ai.ts";
import { companyShelf } from "./works.ts";
import { writeNote } from "./writer.ts";

type Row = Record<string, unknown>;
export type NoteQuote = {
  id: string;
  chantierId: string;
  artisanId: string;
  status: string;
  title: string;
  city: string | null;
  about: string | null;
  rows: Row[];
  costs: Map<number, Row>;
  discount: { percentBp?: number; amountCents?: number };
};
export type StoredNote = {
  status: string;
  fingerprint: string | null;
  startedAt: string;
  note: QuoteNote | null;
  money: NoteMoney | null;
};

const n = (value: unknown) => (typeof value === "number" ? value : 0);
const s = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Dernier devis du chantier qui a des lignes ; `signed` : le devis signé seulement. */
export async function readQuote(
  admin: SupabaseClient,
  artisanId: string,
  chantierId: string,
  signed: boolean,
): Promise<NoteQuote | null> {
  const { data, error } = await admin
    .from("quotes")
    .select(
      "id, status, version, discount_percent_bp, discount_amount_cents, quote_lines(position, type, designation, description, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, section, is_option), quote_line_costs(position, unit_cost_cents, work_id, origin), chantiers!inner(title, ville_nom, projects(description, summary, ville_nom), clients(ville_nom))",
    )
    .eq("chantier_id", chantierId)
    .eq("artisan_id", artisanId)
    .order("version", { ascending: false })
    .limit(8);
  if (error) throw new Error(`devis illisible (${error.code})`);
  const quote = (data ?? []).find(
    (q) => (q.quote_lines as Row[]).length > 0 && (!signed || q.status === "signe"),
  );
  if (!quote) return null;
  const site = quote.chantiers as unknown as {
    title: string;
    ville_nom: string | null;
    projects: {
      description: string | null;
      summary: string | null;
      ville_nom: string | null;
    } | null;
    clients: { ville_nom: string | null } | null;
  };
  return {
    id: quote.id as string,
    chantierId,
    artisanId,
    status: quote.status as string,
    title: site.title,
    city: s(site.ville_nom) ?? s(site.projects?.ville_nom) ?? s(site.clients?.ville_nom),
    about: s(site.projects?.summary) ?? s(site.projects?.description)?.slice(0, 1500) ?? null,
    rows: [...(quote.quote_lines as Row[])].sort((a, b) => n(a.position) - n(b.position)),
    costs: new Map((quote.quote_line_costs as Row[]).map((c) => [n(c.position), c])),
    discount: {
      ...(quote.discount_percent_bp ? { percentBp: n(quote.discount_percent_bp) } : {}),
      ...(quote.discount_amount_cents ? { amountCents: n(quote.discount_amount_cents) } : {}),
    },
  };
}

const plainLine = (row: Row) => ({
  designation: String(row.designation),
  description: s(row.description),
  unit: String(row.unit),
  quantityMilli: n(row.quantity_milli),
  section: s(row.section),
  isOption: row.is_option === true,
});
export const fingerprintOf = (quote: NoteQuote) => noteFingerprint(quote.rows.map(plainLine));

export async function readNote(admin: SupabaseClient, quoteId: string): Promise<StoredNote | null> {
  const { data, error } = await admin
    .from("quote_technical_notes")
    .select("status, fingerprint, started_at, note, quote_technical_note_costs(money)")
    .eq("quote_id", quoteId)
    .maybeSingle();
  if (error) throw new Error(`note illisible (${error.code})`);
  if (!data) return null;
  const costs = data.quote_technical_note_costs as unknown;
  const money = (Array.isArray(costs) ? costs[0] : costs) as { money: unknown } | null;
  return {
    status: data.status,
    fingerprint: data.fingerprint,
    startedAt: data.started_at,
    note: parseQuoteNote(data.note),
    money: parseNoteMoney(money?.money),
  };
}

/** Note de la version précédente du devis : ses lignes reprises gardent leur poste. */
async function previousNote(admin: SupabaseClient, quote: NoteQuote): Promise<QuoteNote | null> {
  const { data } = await admin
    .from("quote_technical_notes")
    .select("note")
    .eq("chantier_id", quote.chantierId)
    .eq("artisan_id", quote.artisanId)
    .neq("quote_id", quote.id)
    .not("note", "is", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return parseQuoteNote(data?.note);
}

/** Montants d'après le devis tel qu'il est : un prix changé ne fait pas réécrire la note. */
export function moneyOf(quote: NoteQuote, prices: NoteMoney["prices"]): NoteMoney {
  const lines = quote.rows.map((row) => ({
    totalHtCents: lineTotalHtCents(n(row.quantity_milli), n(row.unit_price_ht_cents)),
    costCents: lineCostCents(
      (quote.costs.get(n(row.position))?.unit_cost_cents as number | null | undefined) ?? null,
      n(row.quantity_milli),
    ),
    isOption: row.is_option === true,
  }));
  const totals = quoteTotals(
    quote.rows.map((row) => ({
      quantityMilli: n(row.quantity_milli),
      unitPriceHtCents: n(row.unit_price_ht_cents),
      vatRateBp: n(row.vat_rate_bp),
      isOption: row.is_option === true,
    })),
    quote.discount,
  );
  const margin = quoteMargin(lines, totals.discountHtCents);
  const billed = lines.filter((l) => !l.isOption);
  return {
    prices,
    saleCents: totals.totalHtCents,
    costCents: billed.reduce((sum, l) => sum + (l.costCents ?? 0), 0),
    marginCents: margin.marginCents,
    costless: billed.filter((l) => l.costCents === null).length,
  };
}

async function save(
  admin: SupabaseClient,
  quote: NoteQuote,
  note: QuoteNote,
  money: NoteMoney,
  fingerprint: string | null,
): Promise<void> {
  const { error } = await admin
    .from("quote_technical_notes")
    .update({ status: "prete", note, fingerprint, updated_at: new Date().toISOString() })
    .eq("quote_id", quote.id);
  if (error) throw new Error(`note non enregistrée (${error.code})`);
  const { error: costs } = await admin
    .from("quote_technical_note_costs")
    .upsert({ quote_id: quote.id, artisan_id: quote.artisanId, money });
  if (costs) throw new Error(`montants non enregistrés (${costs.code})`);
}

/**
 * Prépare la note, une fois la place prise (`quote_note_claim`). En cas d'échec, l'ancienne note
 * reste lisible.
 */
export async function prepareNote(
  admin: SupabaseClient,
  quote: NoteQuote,
  stored: StoredNote | null,
): Promise<boolean> {
  try {
    const plain = quote.rows.map(plainLine);
    const asked = quote.rows.map((row, at) => {
      const cost = quote.costs.get(n(row.position));
      return {
        ...plain[at]!,
        workId: (cost?.work_id as string | null | undefined) ?? null,
        origin: parseLineOrigin(cost?.origin),
      };
    });
    const [shelf, previous] = await Promise.all([
      companyShelf(admin, quote.artisanId, asked),
      stored?.note ? stored.note : previousNote(admin, quote),
    ]);
    const lines = asked.map(({ workId: _work, origin, ...line }, at): NoteLine => ({
      ...line,
      quantityNote: origin?.quantityNote ?? null,
      hoursMilli: origin?.source === "estime" ? estimatedHours(origin.priceRef) : null,
      work: shelf.works[at] ?? null,
    }));
    const plan = notePlan(lines, previous);
    const llm = plan.ask.length ? llmConfig() : null;
    const written = llm
      ? await writeNote({
          client: llm.client,
          model: quoteModel(),
          title: quote.title,
          about: quote.about,
          lines,
          plan,
        })
      : { posts: [], order: null, partial: plan.ask.length > 0, runs: [] };
    await logAiRuns(admin, written.runs);
    if (plan.ask.length === lines.length && written.posts.every((p) => p === null)) {
      throw new Error("rien d'écrit");
    }
    const note = shelf.suppliers(
      buildQuoteNote({ lines, plan, posts: written.posts, order: written.order, before: previous }),
    );
    await save(
      admin,
      quote,
      note,
      moneyOf(quote, shelf.prices(note)),
      // Incomplète : l'empreinte absente la fera reprendre à la prochaine lecture.
      written.partial ? null : fingerprintOf(quote),
    );
    return true;
  } catch (error) {
    console.error("quote-note :", error instanceof Error ? error.message : "?");
    await admin
      .from("quote_technical_notes")
      .update({ status: "echec", updated_at: new Date().toISOString() })
      .eq("quote_id", quote.id);
    return false;
  }
}

/** Note corrigée par l'artisan : enregistrée aussitôt, prix des fournitures relus. */
export async function saveCorrected(
  admin: SupabaseClient,
  quote: NoteQuote,
  stored: StoredNote,
  note: QuoteNote,
): Promise<NoteMoney> {
  const shelf = await companyShelf(admin, quote.artisanId, []);
  const money = moneyOf(quote, { ...(stored.money?.prices ?? {}), ...shelf.prices(note) });
  await save(admin, quote, note, money, stored.fingerprint);
  return money;
}
