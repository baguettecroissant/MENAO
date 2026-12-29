// Ce que la base sait au moment d'écrire un devis, une facture ou un réglage (F-458, ADR 0620). Tout
// est relu juste avant chaque geste : un devis changé dans l'éditeur, un prix de l'heure donné à la
// question d'avant ou un chantier ouvert à l'instant comptent aussitôt.
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseAiAgents } from "../../../packages/core/src/ai-agents.ts";
import {
  type AgentAmendmentLine,
  type AgentQuoteDraft,
  type AgentQuoteLine,
  type AgentQuoteWork,
  agentEuros,
  emptyAgentQuote,
  HOUR_CODE,
} from "../../../packages/core/src/agent-quote.ts";
import { workPricing } from "../../../packages/core/src/library.ts";
import type { LibrarySupply, PricePick } from "../../../packages/core/src/library.ts";
import { QUOTE_LINE_TYPES } from "../../../packages/core/src/quote.ts";
import { parseDraftLines, parseLineOrigin } from "../../../packages/core/src/quote-draft.ts";
import type { VatPart } from "../../../packages/core/src/invoice.ts";
import type { AgentBook, AgentChantier } from "../../../packages/core/src/space-agent-actions.ts";
import type { AgentInvoice, AgentSigned } from "../../../packages/core/src/space-agent-money.ts";
import type { AgentCall, AgentRefs } from "../../../packages/core/src/space-agent-tools.ts";
import { pricingSettings } from "../_shared/menao-catalogue.ts";
import type { LibraryData } from "../plan-chat/library.ts";

type Row = Record<string, unknown>;
/** Geste fait, tel qu'enregistré. */
export type Learned = { kind: string; args: Row };
const n = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;
const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const s = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const list = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);

const LINE =
  "position, section, type, designation, description, quantity_milli, unit, unit_label, unit_price_ht_cents, vat_rate_bp, total_ht_cents, is_option";
/** Devis entier : de quoi le relire et le réécrire. */
export const QUOTE_COLUMNS = `id, status, updated_at, note, discount_percent_bp, discount_amount_cents, quote_lines(id, ${LINE}), quote_line_costs(position, unit_cost_cents, work_id, origin)`;
export const INVOICE_COLUMNS =
  "id, numero, kind, total_ttc_cents, issued_on, due_on, paid_on, payment_id, chantier_id, client_id";

/** États où l'artisan prépare encore son devis. */
const WRITING = new Set(["rdv_planifie", "devis_en_revision"]);

const vatParts = (value: unknown): VatPart[] =>
  list(value).map((v) => ({
    rateBp: n(v.rateBp),
    baseHtCents: n(v.baseHtCents),
    tvaCents: n(v.tvaCents),
  }));

const inOrder = (value: unknown) => list(value).sort((a, b) => n(a.position) - n(b.position));

function lineOf(l: Row, cost?: Row): AgentQuoteLine {
  return {
    type: l.type as AgentQuoteLine["type"],
    designation: String(l.designation),
    description: String(l.description ?? ""),
    quantityMilli: n(l.quantity_milli),
    unit: l.unit as AgentQuoteLine["unit"],
    unitLabel: s(l.unit_label),
    unitPriceHtCents: n(l.unit_price_ht_cents),
    vatRateBp: n(l.vat_rate_bp),
    section: s(l.section),
    isOption: l.is_option === true,
    unitCostCents: num(cost?.unit_cost_cents),
    workId: s(cost?.work_id),
    origin: parseLineOrigin(cost?.origin),
  };
}

/** Ligne d'un avenant en préparation ; sans prix, elle reste à chiffrer. */
function amendmentLineOf(l: Row): AgentAmendmentLine {
  const line = lineOf(l);
  return {
    ...line,
    origin: line.unitPriceHtCents === 0 ? parseLineOrigin({ source: "a_chiffrer" }) : null,
    direction: l.direction === "moins" ? "moins" : "plus",
    quoteLineId: s(l.quote_line_id),
  };
}

/** Devis lu en base avec `QUOTE_COLUMNS`. */
export function quoteOf(row: Row): AgentQuoteDraft {
  const costs = new Map(list(row.quote_line_costs).map((c) => [n(c.position), c]));
  return {
    id: String(row.id),
    updatedAt: String(row.updated_at),
    lines: inOrder(row.quote_lines).map((l) => lineOf(l, costs.get(n(l.position)))),
    discountPercentBp: num(row.discount_percent_bp),
    discountAmountCents: num(row.discount_amount_cents),
    note: s(row.note),
  };
}

/** Ce que des avoirs ont déjà annulé de ces factures : à lire avant `invoiceLine`. */
export async function readCredits(
  asUser: SupabaseClient,
  book: AgentBook,
  invoices: readonly Row[],
): Promise<void> {
  const ids = invoices.filter((i) => i.kind !== "avoir").map((i) => String(i.id));
  if (ids.length === 0) return;
  const { data, error } = await asUser
    .from("invoices")
    .select("credited_invoice_id, total_ttc_cents")
    .in("credited_invoice_id", ids);
  if (error) throw new Error("avoirs illisibles");
  for (const id of ids) book.avoirs.set(id, 0);
  for (const credit of list(data)) {
    const id = String(credit.credited_invoice_id);
    book.avoirs.set(id, (book.avoirs.get(id) ?? 0) + n(credit.total_ttc_cents));
  }
}

/** Inscrit une facture au carnet et rend sa ligne, avec son repère. */
export function invoiceLine(row: Row, book: AgentBook, refs: AgentRefs): string {
  const id = String(row.id);
  const site = book.chantiers.get(String(row.chantier_id));
  const settled = Boolean(s(row.paid_on) ?? s(row.payment_id));
  const total = n(row.total_ttc_cents);
  const credited = book.avoirs.get(id) ?? 0;
  const left = total - credited;
  const cancelled = credited > 0 && left <= 0;
  const payable = !settled && !cancelled && (row.kind === "libre" || row.kind === "situation");
  const invoice: AgentInvoice = {
    id,
    numero: String(row.numero),
    kind: String(row.kind),
    client: site?.client ?? book.clients.get(String(row.client_id))?.name ?? null,
    totalTtcCents: total,
    dueCents: payable ? left : null,
    creditedCents: credited,
  };
  book.factures.set(id, invoice);
  return [
    `- [${refs.ref("facture", id)}] ${invoice.numero} (${KINDS[invoice.kind] ?? invoice.kind})`,
    `${agentEuros(invoice.totalTtcCents)} TTC`,
    `du ${String(row.issued_on)}`,
    cancelled
      ? "entièrement annulée par un avoir"
      : credited > 0
        ? `${agentEuros(credited)} annulés par un avoir, reste ${agentEuros(left)}`
        : null,
    s(row.paid_on)
      ? `réglée le ${String(row.paid_on)}`
      : settled
        ? "réglée"
        : invoice.dueCents !== null
          ? `à régler${s(row.due_on) ? ` avant le ${String(row.due_on)}` : ""}`
          : null,
    invoice.client,
    site?.title,
  ]
    .filter(Boolean)
    .join(" | ");
}
const KINDS: Record<string, string> = {
  acompte: "acompte",
  demarrage: "paiement au démarrage",
  solde: "solde",
  libre: "facture directe",
  situation: "avancement",
  avoir: "avoir",
  retenue: "retenue de garantie",
};

/** Codes d'ouvrages cités par un appel. */
function codesOf(call: AgentCall): string[] {
  const { ajouter, modifier, lignes, en_plus } = call.input;
  return [
    ...new Set(
      [ajouter, modifier, lignes, en_plus].flatMap((rows) =>
        list(rows).flatMap((r) =>
          typeof r?.code === "string" && r.code.trim() ? [r.code.trim()] : [],
        ),
      ),
    ),
  ].slice(0, 80);
}

export function moneyDesk(input: {
  asUser: SupabaseClient;
  artisanId: string;
  book: AgentBook;
  refs: AgentRefs;
  library(): Promise<LibraryData>;
}) {
  const { asUser, artisanId, book, refs } = input;

  async function settings(): Promise<void> {
    const [{ data: artisan }, { data: pricing, error }] = await Promise.all([
      asUser
        .from("artisans")
        .select("assujetti_tva, default_deposit_percent, default_start_percent")
        .eq("id", artisanId)
        .maybeSingle(),
      asUser
        .from("artisan_pricing_settings")
        .select(
          "default_vat_bp, validity_days, quote_note, quote_reminder_days, quote_reminder_before_end, quote_reminder_message, hour_price_cents, hour_cost_cents, supply_coef_bp",
        )
        .eq("artisan_id", artisanId)
        .maybeSingle(),
    ]);
    book.reglages =
      !artisan || error
        ? null
        : {
            vatLiable: artisan.assujetti_tva !== false,
            vatBp: num(pricing?.default_vat_bp),
            depositPercent: num(artisan.default_deposit_percent) ?? 30,
            startPercent: n(artisan.default_start_percent),
            validityDays: num(pricing?.validity_days) ?? 30,
            note: s(pricing?.quote_note),
            reminderDays: num(pricing?.quote_reminder_days) ?? 3,
            reminderBeforeEnd: pricing?.quote_reminder_before_end !== false,
            reminderMessage: s(pricing?.quote_reminder_message),
            hourPriceCents: num(pricing?.hour_price_cents),
            hourCostCents: num(pricing?.hour_cost_cents),
            supplyCoefBp: num(pricing?.supply_coef_bp) ?? 10_000,
          };
  }

  /** Ouvrages cités par leur code, avec leur prix d'aujourd'hui. */
  async function works(call: AgentCall): Promise<void> {
    const codes = codesOf(call);
    if (codes.length === 0) return;
    const library = await input.library();
    await Promise.all(
      codes.map(async (code) => {
        if (code === HOUR_CODE) {
          const { hourPriceCents, hourCostCents } = library.settings;
          book.ouvrages.set(code, {
            designation: "Main-d'œuvre",
            description: null,
            unit: "h",
            type: "main_oeuvre",
            unitPriceCents: hourPriceCents,
            unitCostCents: hourCostCents,
            workId: null,
            origin: "reglages",
          });
          return;
        }
        const work = await library.forQuote(code);
        if (!work) return void book.ouvrages.delete(code);
        const { lineType, ...rest } = work;
        const quoted: AgentQuoteWork = {
          ...rest,
          type: QUOTE_LINE_TYPES.find((t) => t === lineType) ?? null,
        };
        book.ouvrages.set(code, quoted);
      }),
    );
  }

  /** Devis en cours, tel qu'il est en base ; sinon le brouillon préparé à l'acceptation. */
  async function draft(c: AgentChantier): Promise<void> {
    const [{ data: site }, { data: quote, error }] = await Promise.all([
      asUser.from("chantiers").select("status, request_id").eq("id", c.id).maybeSingle(),
      asUser
        .from("quotes")
        .select(QUOTE_COLUMNS)
        .eq("chantier_id", c.id)
        .eq("status", "brouillon")
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (error) throw new Error("devis illisible");
    c.status = s(site?.status) ?? c.status;
    book.brouillons.delete(c.id);
    if (!WRITING.has(c.status)) return;
    if (quote) return void book.brouillons.set(c.id, quoteOf(quote as Row));
    const start = emptyAgentQuote();
    const requestId = s(site?.request_id);
    if (requestId) {
      const { data: ready } = await asUser
        .from("quote_auto_drafts")
        .select("status, lines, settled_at")
        .eq("request_id", requestId)
        .maybeSingle();
      if (ready?.status === "pret" && !ready.settled_at) {
        const lines = parseDraftLines(ready.lines);
        if (lines.length) {
          book.brouillons.set(c.id, {
            ...start,
            lines: lines.map((l) => ({ ...l, unitLabel: null, section: null, isOption: false })),
            requestId,
          });
          return;
        }
      }
    }
    book.brouillons.set(c.id, start);
  }

  /** Devis envoyé : jusqu'à quand il se signe. */
  async function sent(c: AgentChantier): Promise<void> {
    const { data } = await asUser
      .from("quotes")
      .select("id, status, updated_at, valid_until")
      .eq("chantier_id", c.id)
      .eq("status", "envoye")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    for (const q of book.devis.values()) if (q.chantierId === c.id) book.devis.delete(q.id);
    if (!data) return;
    book.devis.set(String(data.id), {
      id: String(data.id),
      chantierId: c.id,
      status: "envoye",
      updatedAt: String(data.updated_at),
      validUntil: s(data.valid_until),
    });
  }

  /** Devis signé, avenants et factures d'avancement : mêmes règles que le site (situation-data.ts). */
  async function signed(c: AgentChantier): Promise<void> {
    book.signes.delete(c.id);
    const [{ data: quote }, { data: agents }] = await Promise.all([
      asUser
        .from("quotes")
        .select(`id, total_ttc_cents, vat_breakdown, quote_lines(id, ${LINE})`)
        .eq("chantier_id", c.id)
        .eq("status", "signe")
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle(),
      asUser.rpc("my_ai_agents"),
    ]);
    if (!quote) return;
    const [invoices, payments, amendments] = await Promise.all([
      asUser
        .from("invoices")
        .select("vat_breakdown, situation:document->situation")
        .eq("quote_id", quote.id)
        .eq("kind", "situation"),
      asUser
        .from("payments")
        .select("kind, amount_cents, amendment_id")
        .eq("quote_id", quote.id)
        .eq("status", "paye"),
      asUser
        .from("quote_amendments")
        .select(
          "id, number, status, updated_at, extra_days, payment_mode, deposit_percent, quote_amendment_lines(position, direction, type, designation, description, quantity_milli, unit, vat_rate_bp, total_ht_cents, unit_price_ht_cents, quote_line_id)",
        )
        .eq("quote_id", quote.id)
        .in("status", ["signe", "brouillon"])
        .order("created_at"),
    ]);
    if (invoices.error || payments.error || amendments.error) throw new Error("devis illisible");
    const lines = inOrder((quote as Row).quote_lines);
    const total = n(quote.total_ttc_cents);
    const paid = (kinds: readonly string[], amendment: string | null = null) =>
      list(payments.data)
        .filter(
          (p) => kinds.includes(String(p.kind)) && (!amendment || p.amendment_id === amendment),
        )
        .reduce((sum, p) => sum + n(p.amount_cents), 0);
    const past = list(invoices.data)
      .map((i) => ({ vat: vatParts(i.vat_breakdown), of: (i.situation ?? {}) as Row }))
      .sort((a, b) => n(b.of.number) - n(a.of.number));
    const all = list(amendments.data);
    // Deux avenants en préparation : le dernier commencé.
    const writing = all.findLast((a) => a.status === "brouillon");
    const value: AgentSigned = {
      lines: lines.map((l) => ({ ...lineOf(l), id: String(l.id) })),
      situation: {
        number: past.length + 1,
        previousProgress: Object.fromEntries(
          Object.entries((past[0]?.of.progress ?? {}) as Row).map(([key, v]) => [key, n(v)]),
        ),
        lines: lines.map((l) => ({
          position: n(l.position),
          section: s(l.section),
          totalHtCents: n(l.total_ht_cents),
          vatRateBp: n(l.vat_rate_bp),
          isOption: l.is_option === true,
        })),
        quoteVat: vatParts(quote.vat_breakdown),
        quoteTotalTtcCents: total,
        depositsTtcCents: Math.min(paid(["acompte", "demarrage"]), total),
        previous: past.flatMap((p) => p.vat),
        amendments: all
          .filter((a) => a.status === "signe")
          .map((a) => {
            const part = (direction: string) =>
              list(a.quote_amendment_lines)
                .filter((l) => l.direction === direction)
                .map((l) => ({ vatRateBp: n(l.vat_rate_bp), totalHtCents: n(l.total_ht_cents) }));
            return {
              key: `avenant:${String(a.id)}`,
              label: `Avenant ${String(a.number ?? "")}`.trim(),
              plusLines: part("plus"),
              moinsLines: part("moins"),
              depositsTtcCents: paid(["acompte_avenant"], String(a.id)),
            };
          }),
      },
      situations: parseAiAgents(agents).agents.situations,
      draft: writing
        ? {
            id: String(writing.id),
            updatedAt: String(writing.updated_at),
            lines: inOrder(writing.quote_amendment_lines).map(amendmentLineOf),
            extraDays: n(writing.extra_days),
            depositPercent:
              writing.payment_mode === "acompte" ? num(writing.deposit_percent) : null,
          }
        : null,
    };
    book.signes.set(c.id, value);
  }

  async function invoice(ref: unknown): Promise<void> {
    const id = typeof ref === "string" ? refs.id("facture", ref) : null;
    if (!id) return;
    const { data } = await asUser
      .from("invoices")
      .select(INVOICE_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (!data) return;
    await readCredits(asUser, book, [data as Row]);
    invoiceLine(data as Row, book, refs);
  }

  async function card(clientId: string | null | undefined): Promise<void> {
    if (!clientId) return;
    const { data } = await asUser.from("clients").select("*").eq("id", clientId).maybeSingle();
    if (data) book.fiches.set(clientId, data as Record<string, string | null>);
  }

  async function hours(): Promise<void> {
    const { data, error } = await asUser
      .from("artisan_hours")
      .select("weekday, start_time, end_time")
      .eq("artisan_id", artisanId);
    if (error) throw new Error("horaires illisibles");
    book.horaires = list(data).map((h) => ({
      weekday: n(h.weekday),
      start: String(h.start_time).slice(0, 5),
      end: String(h.end_time).slice(0, 5),
    }));
  }

  /** Relit ce dont ce geste a besoin, juste avant de le préparer. */
  async function ready(call: AgentCall): Promise<void> {
    const ref = (kind: "chantier" | "client") =>
      typeof call.input[kind] === "string" ? refs.id(kind, call.input[kind] as string) : null;
    const site = book.chantiers.get(ref("chantier") ?? "") ?? null;
    switch (call.tool) {
      case "ecrire_devis":
        await Promise.all([settings(), works(call), site ? draft(site) : null]);
        break;
      case "envoyer_devis":
        await Promise.all([settings(), site ? draft(site) : null]);
        break;
      case "refaire_devis":
      case "relancer":
        if (site) await sent(site);
        break;
      case "creer_facture":
        await Promise.all([settings(), works(call)]);
        break;
      case "noter_reglement":
      case "faire_avoir":
        await invoice(call.input.facture);
        break;
      case "facturer_avancement":
      case "envoyer_avenant":
        if (site) await signed(site);
        break;
      case "ecrire_avenant":
        await Promise.all([settings(), works(call), site ? signed(site) : null]);
        break;
      case "regler_devis":
      case "enregistrer_prix":
        await settings();
        break;
      case "modifier_client":
        await card(site ? site.clientId : ref("client"));
        break;
      case "changer_horaires":
        await hours();
        break;
    }
  }

  /** Ce qu'un geste vient de créer entre au carnet ; rend son repère, pour enchaîner dessus. */
  function learn(action: Learned, made: Row | null): string | null {
    const chantierId = s(made?.chantier_id);
    const clientId = s(made?.client_id);
    const given = (action.args.client ?? {}) as Row;
    const said: string[] = [];
    if (clientId && !book.clients.has(clientId)) {
      const name =
        s(given.company_name) ??
        ([s(given.first_name), s(given.last_name)].filter(Boolean).join(" ") || "Client");
      book.clients.set(clientId, { id: clientId, name });
      said.push(`client [${refs.ref("client", clientId)}]`);
    }
    if (action.kind === "nouveau_chantier" && chantierId) {
      book.chantiers.set(chantierId, {
        id: chantierId,
        title: s(action.args.titre) ?? "Chantier",
        client: clientId ? (book.clients.get(clientId)?.name ?? null) : null,
        clientId,
        origin: "client",
        status: "rdv_planifie",
        phone: s(given.phone),
        email: s(given.email),
        place: [s(action.args.code_postal), s(action.args.ville)].filter(Boolean).join(" ") || null,
        address: s(action.args.adresse),
        visit: null,
      });
      said.push(`chantier [${refs.ref("chantier", chantierId)}]`);
    }
    if (s(made?.numero)) said.push(`n° ${String(made?.numero)}`);
    return said.length ? said.join(", ") : null;
  }

  return { ready, learn };
}

const PAGE = 1000;
/** Toutes les lignes, page par page : une composition tronquée donnerait un prix faux. */
async function everyRow(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<Row[] | null> {
  const all: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return null;
    all.push(...list(data));
    if (list(data).length < PAGE) return all;
  }
}

/**
 * Prix des ouvrages de l'entreprise après un changement du prix de l'heure, comme sur le site et dans
 * l'application (`refreshWorkPrices`) : les prochains devis et appels d'offres les reprennent.
 */
export async function refreshWorkPrices(asUser: SupabaseClient, artisanId: string): Promise<void> {
  const [settings, supplies, works, components] = await Promise.all([
    asUser
      .from("artisan_pricing_settings")
      .select(
        "hour_cost_cents, hour_price_cents, supply_coef_bp, margin_alert_bp, price_max_age_months",
      )
      .eq("artisan_id", artisanId)
      .maybeSingle(),
    everyRow((from, to) =>
      asUser
        .from("artisan_supplies")
        .select(
          "id, purchase_price_cents, waste_bp, menao_supplies(price_min_cents, price_max_cents)",
        )
        .eq("artisan_id", artisanId)
        .order("id")
        .range(from, to),
    ),
    everyRow((from, to) =>
      asUser
        .from("artisan_works")
        .select("id, manual_price_cents, price_cents, price_pick")
        .eq("artisan_id", artisanId)
        .order("id")
        .range(from, to),
    ),
    everyRow((from, to) =>
      asUser
        .from("artisan_work_components")
        .select("work_id, kind, supply_id, quantity_milli, cost_cents")
        .order("id")
        .range(from, to),
    ),
  ]);
  if (settings.error || !supplies || !works || !components) return;
  const known = new Map(
    supplies.map((x): [string, LibrarySupply] => {
      const range = x.menao_supplies as Row | null;
      const min = num(range?.price_min_cents);
      const max = num(range?.price_max_cents);
      return [
        String(x.id),
        {
          id: String(x.id),
          purchasePriceCents: num(x.purchase_price_cents),
          wasteBp: n(x.waste_bp),
          publicRange: min === null || max === null ? null : { minCents: min, maxCents: max },
        },
      ];
    }),
  );
  const parts = Map.groupBy(components, (c) => String(c.work_id));
  const own = pricingSettings(settings.data);
  const changed = works.flatMap((w) => {
    const { priceCents } = workPricing(
      num(w.manual_price_cents),
      (parts.get(String(w.id)) ?? []).map((c) => ({
        kind: c.kind as "fourniture" | "heures" | "frais",
        supplyId: s(c.supply_id),
        quantityMilli: n(c.quantity_milli),
        costCents: num(c.cost_cents),
      })),
      own,
      known,
      (s(w.price_pick) ?? "milieu") as PricePick,
    );
    return priceCents === num(w.price_cents) ? [] : [{ id: String(w.id), priceCents }];
  });
  if (changed.length) await asUser.rpc("artisan_set_work_prices", { p_prices: changed });
}
