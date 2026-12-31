// Entreprise vue par l'assistante (F-429, ADR 0597) : appels d'offres, prix des bibliothèques,
// rentabilité et dossier. Tout passe par la session de la personne ; seule la bibliothèque MENAO,
// commune à tous et sans donnée personnelle, se lit avec les droits du serveur.
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseChantierProfits } from "../../../packages/core/src/chantier-profit.ts";
import {
  AGENT_NO_HOUR_PRICE,
  type AgentCompany,
  agentCompanyText,
  agentPriceText,
  agentProfitText,
  type AgentTender,
  type AgentTenderLine,
  agentTenderText,
} from "../../../packages/core/src/space-agent-company.ts";
import { agentFlat, agentMatches } from "../../../packages/core/src/space-agent-context.ts";
import type { AgentBook } from "../../../packages/core/src/space-agent-actions.ts";
import type { AgentRefs } from "../../../packages/core/src/space-agent-tools.ts";
import type { ZoneMode } from "../../../packages/core/src/zone-territories.ts";
import { type LibraryData, ORIGINS } from "../plan-chat/library.ts";

type Row = Record<string, unknown>;
const LINES_PAGE = 1000;
const MAX_PRICES = 8;

const s = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? agentFlat(value) : null;
const n = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const rows = (result: { data: unknown }) =>
  Array.isArray(result.data) ? (result.data as Row[]) : [];
const record = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : {};

/** Dossiers de l'entreprise ; le relevé de plans joint à un DPGF s'ouvre depuis ce DPGF. */
export async function readTenders(asUser: SupabaseClient): Promise<AgentTender[]> {
  const { data } = await asUser
    .from("tenders")
    .select("id, name, client_name, due_on, status, vat_rate_bp, plan_tender_id")
    .order("created_at", { ascending: false })
    .limit(100);
  const attached = new Set(rows({ data }).map((t) => t.plan_tender_id));
  return rows({ data })
    .filter((t) => !attached.has(t.id))
    .map((t) => ({
      id: String(t.id),
      name: s(t.name) ?? "Sans nom",
      client: s(t.client_name),
      dueOn: s(t.due_on),
      status: String(t.status),
      vatRateBp: n(t.vat_rate_bp) ?? 2000,
    }));
}

/** Un dossier en entier ; `query` : seulement les postes qui portent ces mots. */
export async function readTender(
  asUser: SupabaseClient,
  tender: AgentTender,
  query: string | null,
  refs: AgentRefs,
  now: Date,
  /** Postes connus, pour y poser un prix (F-472). */
  posts: AgentBook["postes"],
): Promise<string | null> {
  const page = (from: number) =>
    asUser
      .from("tender_lines")
      .select(
        "id, kind, lot, code, designation, unit, unit_label, architect_quantity_milli, quantity_milli, unit_price_ht_cents, added, option",
      )
      .eq("tender_id", tender.id)
      .order("position")
      .range(from, from + LINES_PAGE - 1);
  const [first, documents] = await Promise.all([
    page(0),
    asUser.from("tender_documents").select("name").eq("tender_id", tender.id).limit(30),
  ]);
  if (first.error) return null;
  const lines = rows(first).map((l): AgentTenderLine & { added: boolean } => ({
    id: String(l.id),
    kind: l.kind === "titre" ? "titre" : "poste",
    lot: s(l.lot),
    code: s(l.code),
    designation: s(l.designation) ?? "",
    unit: s(l.unit_label) ?? s(l.unit),
    architectQuantityMilli: n(l.architect_quantity_milli),
    quantityMilli: n(l.quantity_milli),
    unitPriceHtCents: n(l.unit_price_ht_cents),
    added: l.added === true,
    option: typeof l.option === "boolean" ? l.option : null,
  }));
  for (const l of lines) {
    if (l.kind === "poste" && l.id) {
      posts.set(l.id, {
        id: l.id,
        tenderId: tender.id,
        designation: l.designation,
        unit: l.unit,
      });
    }
  }
  return agentTenderText({
    tender,
    lines,
    documents: rows(documents).flatMap((d) => s(d.name) ?? []),
    found: query
      ? agentMatches(
          lines.filter((l) => l.kind === "poste"),
          query,
          (l) => [l.designation, l.code, l.lot],
        )
      : null,
    refs,
    now,
  });
}

/** Recherches d'un même appel, et ouvrages rendus pour chacune. */
const MAX_SEARCHES = 30;
const MAX_PRICES_EACH = 3;
/** Prix d'un ouvrage : les siens d'abord, puis ses anciens devis et la bibliothèque MENAO. */
export function priceReader(load: () => Promise<LibraryData>) {
  const count = (value: unknown) => {
    const quantity = n(value);
    return quantity !== null && quantity > 0 && quantity < 1_000_000
      ? Math.round(quantity * 1000)
      : null;
  };
  async function one(
    library: LibraryData,
    { text, quantityMilli }: { text: string; quantityMilli: number | null },
    max: { works: number; supplies: number },
    noHourPrice: boolean,
  ): Promise<string> {
    const [works, supplies] = await Promise.all([library.find(text, null), library.supplies(text)]);
    return agentPriceText({
      prices: works.slice(0, max.works).map((w) => ({
        designation: agentFlat(w.designation),
        unit: w.unit,
        unitPriceCents: w.unitPriceCents,
        hours: w.hoursMilli === null ? null : w.hoursMilli / 1000,
        origin: ORIGINS[w.origin],
        code: w.code,
      })),
      supplies: supplies.slice(0, max.supplies).map((x) => ({
        designation: agentFlat(x.designation),
        unit: x.unit,
        priceCents: x.priceCents,
        origin: x.own ? "prix d'achat de l'artisan" : "prix public constaté",
      })),
      quantityMilli,
      noHourPrice,
    });
  }
  /** Un ouvrage, ou tous ceux d'un devis d'un coup (`recherches`). */
  return async (
    input: Readonly<Record<string, unknown>>,
  ): Promise<{ result: string; step: string | null; failed?: boolean }> => {
    const asked = [
      { texte: input.texte, quantite: input.quantite },
      ...(Array.isArray(input.recherches) ? input.recherches : []).map(record),
    ].flatMap((r) => {
      const text = s(r.texte)?.slice(0, 120);
      return text ? [{ text, quantityMilli: count(r.quantite) }] : [];
    });
    const [first] = asked;
    if (!first) {
      return {
        result: "Donne texte, ou recherches avec un texte chacune.",
        step: null,
        failed: true,
      };
    }
    const library = await load();
    const noHourPrice = library.settings.hourPriceCents === null;
    if (asked.length === 1) {
      return {
        result: await one(library, first, { works: MAX_PRICES, supplies: 99 }, noHourPrice),
        step: first.text,
      };
    }
    const found = await Promise.all(
      asked
        .slice(0, MAX_SEARCHES)
        .map((q) => one(library, q, { works: MAX_PRICES_EACH, supplies: 1 }, false)),
    );
    return {
      result: [
        ...found.map((text, at) => `## ${asked[at]?.text}\n${text}`),
        asked.length > MAX_SEARCHES
          ? `(${asked.length - MAX_SEARCHES} recherches de trop : refais-les dans un autre appel)`
          : null,
        noHourPrice ? AGENT_NO_HOUR_PRICE : null,
      ]
        .filter(Boolean)
        .join("\n"),
      step: `${asked.length} ouvrages`,
    };
  };
}

/** Marge des chantiers signés, par chantier ; vide si rien n'est rattaché. */
export async function readProfits(
  asUser: SupabaseClient,
  chantierId: string | null,
): Promise<{ chantierId: string; text: string }[]> {
  const { data } = await asUser.rpc(
    "artisan_chantier_profits",
    chantierId ? { p_chantier_id: chantierId } : {},
  );
  return parseChantierProfits(data).flatMap((row) => {
    const text = agentProfitText(row);
    return text ? [{ chantierId: row.chantierId, text }] : [];
  });
}

export async function readCompany(
  asUser: SupabaseClient,
  artisanId: string,
  now: Date,
): Promise<string | null> {
  const [artisan, documents, trades, communes, territories, pricing, team, usage, photos] =
    await Promise.all([
      asUser
        .from("artisans")
        .select(
          "raison_sociale, nom_commercial, siret, adresse_ligne, adresse_code_postal, adresse_commune, tva_intracom, experience_years, zone_mode, base_label, radius_km, job_min_cents, job_max_cents, default_deposit_percent, logo_path, presentation, connect_charges_enabled",
        )
        .eq("id", artisanId)
        .maybeSingle(),
      asUser
        .from("artisan_documents")
        .select("type, status, date_fin, assureur, numero, refusal_reason, created_at")
        .eq("artisan_id", artisanId)
        .neq("status", "remplace")
        .order("created_at", { ascending: false }),
      asUser.from("artisan_trades").select("trades(label)").eq("artisan_id", artisanId),
      asUser.from("artisan_zones").select("nom").eq("artisan_id", artisanId).order("nom"),
      asUser
        .from("artisan_territories")
        .select("departement_code, region_code")
        .eq("artisan_id", artisanId),
      asUser
        .from("artisan_pricing_settings")
        .select("hour_price_cents, hour_cost_cents, supply_coef_bp")
        .eq("artisan_id", artisanId)
        .maybeSingle(),
      asUser.rpc("my_team"),
      asUser.rpc("my_plan_usage"),
      asUser.from("artisan_photos").select("id").eq("artisan_id", artisanId).limit(50),
    ]);
  const a = artisan.data as Row | null;
  if (!a) return null;
  const price = record(pricing.data);
  const group = record(team.data);
  const used = record(usage.data);
  const asks = record(used.demandes);
  const jobs = record(used.metiers);
  const company: AgentCompany = {
    name: s(a.nom_commercial),
    legalName: s(a.raison_sociale),
    siret: s(a.siret),
    address:
      [
        s(a.adresse_ligne),
        [s(a.adresse_code_postal), s(a.adresse_commune)].filter(Boolean).join(" "),
      ]
        .filter(Boolean)
        .join(", ") || null,
    vatNumber: s(a.tva_intracom),
    experienceYears: n(a.experience_years),
    trades: rows(trades).flatMap((t) => s(record(t.trades).label) ?? []),
    zone: {
      mode: (s(a.zone_mode) as ZoneMode | null) ?? null,
      base: s(a.base_label),
      radiusKm: n(a.radius_km),
      communes: rows(communes).flatMap((c) => s(c.nom) ?? []),
      territories: rows(territories).flatMap(
        (t) => s(a.zone_mode === "regions" ? t.region_code : t.departement_code) ?? [],
      ),
    },
    jobRange: { minCents: n(a.job_min_cents), maxCents: n(a.job_max_cents) },
    depositPercent: n(a.default_deposit_percent),
    pricing: {
      hourPriceCents: n(price.hour_price_cents),
      hourCostCents: n(price.hour_cost_cents),
      supplyCoefBp: n(price.supply_coef_bp),
    },
    setup: {
      logo: s(a.logo_path) !== null,
      presentation: s(a.presentation) !== null,
      photos: rows(photos).length,
      onlinePayments: a.connect_charges_enabled === true,
    },
    documents: rows(documents).map((d) => ({
      type: String(d.type),
      status: String(d.status),
      endsOn: s(d.date_fin),
      insurer: s(d.assureur),
      number: s(d.numero),
      refusal: d.status === "refuse" ? s(d.refusal_reason) : null,
    })),
    team: team.data
      ? {
          seats: n(group.places) ?? 1,
          used: n(group.utilisees) ?? 1,
          members: rows({ data: group.membres }).map((m) => ({
            name: [s(m.prenom), s(m.nom)].filter(Boolean).join(" ") || "Sans nom",
            role: String(m.role),
            pending: m.en_attente === true,
            suspended: s(m.suspension) !== null,
          })),
        }
      : null,
    usage: usage.data
      ? {
          requests: n(asks.recues) ?? 0,
          requestLimit: n(asks.limite),
          trades: n(jobs.nombre) ?? 0,
          tradeLimit: n(jobs.limite),
        }
      : null,
  };
  return agentCompanyText(company, now);
}
