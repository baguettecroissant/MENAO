// Bibliothèques de « Demander à MENAO » (F-388, ADR 0557) : ouvrages de l'entreprise, anciens
// devis, bibliothèque MENAO de tous les métiers. Chaque ouvrage trouvé reçoit un code ; le modèle
// cite ce code pour chiffrer ou ajouter au DPGF, sans jamais retaper un prix. Un ouvrage a le même
// prix dans le chat et dans le DPGF (tender-prices.ts, ADR 0548 ; F-269, point 125).
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type Catalogue,
  type CatalogueEntry,
  cataloguePricer,
  catalogueParts,
  COMMON_TRADE,
  type OwnSupplyPrices,
} from "../../../packages/core/src/catalogue.ts";
import {
  closeWorks,
  indexWorks,
  mergeWorkIndexes,
  searchWorks,
  type WorkIndex,
} from "../../../packages/core/src/catalogue-search.ts";
import {
  type DpgfUnit,
  type PriceHistoryLine,
  rankTenderPrices,
} from "../../../packages/core/src/dpgf.ts";
import type { LibrarySettings } from "../../../packages/core/src/library.ts";
import type { ActionPrice } from "../../../packages/core/src/plan-chat-actions.ts";
import type { ChatWork, ChatWorkPart } from "../../../packages/core/src/plan-chat-price.ts";
import type { PostToPrice, TenderPrice } from "../../../packages/core/src/tender-prices.ts";
import { menaoCatalogues, PRICING_COLUMNS, pricingSettings } from "../_shared/menao-catalogue.ts";
import { loadTenderPricer, priceHistory } from "./prices.ts";

/** Ouvrages et fournitures rendus au modèle pour une recherche. */
const MAX_WORKS = 8;
const MAX_SUPPLIES = 4;
/** Unités d'un poste, dans l'ordre où le prix du DPGF est cherché. */
const UNITS: readonly DpgfUnit[] = ["m2", "ml", "u", "forfait", "m3"];

export type FoundSupply = {
  designation: string;
  unit: string;
  priceCents: number | null;
  /** Prix de l'entreprise, sinon milieu des prix publics. */
  own: boolean;
};

/** Ouvrage prêt pour une ligne de devis. */
export type QuoteReadyWork = Pick<
  ChatWork,
  "designation" | "unit" | "unitPriceCents" | "origin"
> & {
  description: string | null;
  lineType: string | null;
  /** Déboursé d'une unité ; null si un temps ou un prix d'achat manque. */
  unitCostCents: number | null;
  /** Ouvrage de sa bibliothèque, pour garder le lien. */
  workId: string | null;
};

/** Tout ce que le chat sait des prix d'une entreprise ; l'évaluation en donne un faux. */
export type LibraryData = {
  settings: Pick<LibrarySettings, "hourCostCents" | "hourPriceCents">;
  /** Prix que le DPGF reprend pour un poste. */
  priceOf: (posts: readonly PostToPrice[]) => Promise<(TenderPrice | null)[]>;
  /** Ouvrages qui répondent à une recherche, les plus proches d'abord. */
  find: (text: string, trade: string | null) => Promise<ChatWork[]>;
  /** Ouvrage d'une bibliothèque qui porte ce nom. */
  named: (designation: string, unit: DpgfUnit | null) => Promise<ChatWork | null>;
  /** Ouvrage par son code, quel que soit son métier. */
  byCode: (code: string) => Promise<ChatWork | null>;
  /** Le même, prêt pour une ligne de devis : texte lu par le client et coût privé. */
  forQuote: (code: string) => Promise<QuoteReadyWork | null>;
  supplies: (text: string) => Promise<FoundSupply[]>;
};

export type ChatLibrary = {
  search: (texts: readonly string[], trade: string | null) => Promise<unknown>;
  work: (code: string) => Promise<ChatWork | null>;
  /** Prix d'un ouvrage déjà rencontré dans la conversation. */
  priceOf: (code: string) => ActionPrice | null;
  hourCostCents: () => Promise<number | null>;
};

/** Provenance d'un prix, dite au modèle. */
export const ORIGINS = {
  menao: "bibliothèque MENAO",
  bibliotheque: "bibliothèque de l'artisan",
  devis: "devis de l'artisan",
} as const;

export function chatLibrary(load: () => Promise<LibraryData>): ChatLibrary {
  let loading: Promise<LibraryData> | null = null;
  const data = () => (loading ??= load());
  const known = new Map<string, ChatWork>();
  const keep = (work: ChatWork) => {
    const same = known.get(work.code);
    if (same) return same;
    known.set(work.code, work);
    return work;
  };
  /** Le prix du DPGF passe devant celui déjà lu pour le même ouvrage. */
  const replace = (work: ChatWork) => {
    known.set(work.code, work);
    return work;
  };

  async function one(source: LibraryData, text: string, trade: string | null) {
    const [quoted, found, supplies] = await Promise.all([
      source.priceOf(UNITS.map((unit) => ({ designation: text, unit, trade }))),
      source.find(text, trade),
      source.supplies(text),
    ]);
    const works: { work: ChatWork; dpgf: boolean }[] = [];
    for (const [at, price] of quoted.entries()) {
      const unit = UNITS[at] ?? null;
      // Un appareil posé seul se compte à l'unité ou au forfait : le même ouvrage, une seule fois.
      if (!price || quoted.slice(0, at).some((p) => p?.reference === price.reference)) continue;
      const work = await source.named(price.reference, unit);
      works.push({
        work: replace(
          work
            ? { ...work, unitPriceCents: price.unitPriceHtCents, origin: price.source }
            : quoteWork(price.reference, unit, price.unitPriceHtCents, price.source),
        ),
        dpgf: true,
      });
    }
    for (const work of found) {
      if (works.length >= MAX_WORKS) break;
      if (!works.some((w) => w.work.code === work.code)) {
        works.push({ work: keep(work), dpgf: false });
      }
    }
    return {
      recherche: text,
      ouvrages: works.map(({ work, dpgf }) => ({
        code: work.code,
        designation: work.designation,
        unite: work.unit,
        prix_vente_centimes: work.unitPriceCents,
        ...(work.hoursMilli === null ? {} : { heures_par_unite: work.hoursMilli / 1000 }),
        origine: ORIGINS[work.origin],
        ...(dpgf ? { dpgf: true } : {}),
      })),
      ...(supplies.length > 0
        ? {
            fournitures: supplies.map((s) => ({
              designation: s.designation,
              unite: s.unit,
              prix_achat_centimes: s.priceCents,
              origine: s.own ? "prix d'achat de l'artisan" : "prix public constaté",
            })),
          }
        : {}),
    };
  }

  return {
    search: async (texts, trade) => {
      const source = await data();
      const results = [];
      for (const text of texts) results.push(await one(source, text, trade));
      return {
        resultats: results,
        ...(source.settings.hourPriceCents === null
          ? {
              note: "L'artisan n'a pas donné son prix de l'heure (Mes tarifs) : les ouvrages MENAO n'ont pas de prix de vente. Dis-le-lui, ou demande-lui son prix.",
            }
          : {}),
      };
    },
    work: async (code) => {
      const work = known.get(code) ?? (await (await data()).byCode(code));
      return work ? keep(work) : null;
    },
    priceOf: (code) => {
      const work = known.get(code);
      return work && work.unitPriceCents !== null
        ? { cents: work.unitPriceCents, reference: work.designation, source: work.origin }
        : null;
    },
    hourCostCents: async () => (await data()).settings.hourCostCents,
  };
}

/** Ligne d'un ancien devis : un prix, sans temps ni fournitures connus. */
export function quoteWork(
  designation: string,
  unit: DpgfUnit | null,
  cents: number,
  origin: ChatWork["origin"] = "devis",
): ChatWork {
  let hash = 5381;
  for (const letter of `${designation}|${unit}`) {
    hash = ((hash * 33) ^ (letter.codePointAt(0) ?? 0)) >>> 0;
  }
  return {
    code: `d_${hash.toString(36)}`,
    designation,
    unit,
    unitPriceCents: cents,
    origin,
    hoursMilli: null,
    parts: [],
    trade: null,
  };
}

type OwnWork = {
  id: string;
  code: string;
  designation: string;
  description: string | null;
  unit: DpgfUnit;
  lineType: string;
  priceCents: number | null;
};

/** Une instance déjà lancée garde les ouvrages prêts à chercher : ils sont les mêmes pour tous. */
const indexes = new WeakMap<Catalogue, WorkIndex<CatalogueEntry>>();
const indexOf = (catalogue: Catalogue) => {
  const ready = indexes.get(catalogue) ?? indexWorks(catalogue.works);
  indexes.set(catalogue, ready);
  return ready;
};

/** Bibliothèques d'une entreprise, lues dans la base. `trades` : métiers de l'appel d'offres. */
export async function loadLibraryData(
  admin: SupabaseClient,
  asUser: SupabaseClient,
  artisanId: string,
  trades: readonly string[],
): Promise<LibraryData> {
  const [history, { data: pricing }, { data: own }, { data: supplies }, { data: mine }] =
    await Promise.all([
      priceHistory(asUser),
      admin
        .from("artisan_pricing_settings")
        .select(`${PRICING_COLUMNS}, library_trades`)
        .eq("artisan_id", artisanId)
        .maybeSingle(),
      asUser
        .from("artisan_works")
        .select(
          "id, designation, description, unit, line_type, price_cents, manual_price_cents, menao_works(code)",
        )
        .eq("artisan_id", artisanId)
        .order("updated_at", { ascending: false })
        .limit(1000),
      asUser
        .from("artisan_supplies")
        .select("id, designation, unit, purchase_price_cents, waste_bp, menao_supplies(code)")
        .eq("artisan_id", artisanId)
        .limit(1000),
      admin.from("artisan_trades").select("trade_code").eq("artisan_id", artisanId),
    ]);
  const settings = pricingSettings(pricing);
  const picked = (pricing?.library_trades as string[] | null) ?? [];
  const followed = picked.length ? picked : (mine ?? []).map((t) => t.trade_code as string);
  const priced = trades.length ? [...trades] : followed;
  const near = [...new Set([...priced, ...followed, COMMON_TRADE])];

  const menaoCode = (row: { menao_supplies: unknown }) =>
    (row.menao_supplies as { code: string } | null)?.code ?? null;
  const ownPrices: OwnSupplyPrices = new Map(
    (supplies ?? []).flatMap((s) => {
      const code = menaoCode(s);
      return code && s.purchase_price_cents !== null
        ? [[code, { priceCents: s.purchase_price_cents, wasteBp: s.waste_bp }] as const]
        : [];
    }),
  );
  const supplyById = new Map((supplies ?? []).map((s) => [s.id as string, s]));

  const adopted = new Set<string>();
  const ownWorks = (own ?? []).map((w): OwnWork => {
    const from = (w.menao_works as unknown as { code: string } | null)?.code;
    if (from) adopted.add(from);
    return {
      id: w.id,
      code: `b_${String(w.id).slice(0, 8)}`,
      designation: w.designation,
      description: w.description,
      unit: w.unit,
      lineType: w.line_type,
      priceCents: w.price_cents ?? w.manual_price_cents,
    };
  });
  const ownIndex = indexWorks(ownWorks);
  const supplyIndex = indexWorks(
    (supplies ?? []).map((s) => ({ designation: s.designation as string, row: s })),
  );

  /** Ouvrages de l'entreprise, avec leurs heures et leurs fournitures. */
  async function detailed(works: readonly OwnWork[]): Promise<ChatWork[]> {
    if (works.length === 0) return [];
    const { data: components } = await asUser
      .from("artisan_work_components")
      .select("id, work_id, kind, supply_id, label, quantity_milli, cost_cents")
      .in(
        "work_id",
        works.map((w) => w.id),
      )
      .order("position");
    return works.map((w) => {
      const parts: ChatWorkPart[] = [];
      let hours = 0;
      for (const c of (components ?? []).filter((x) => x.work_id === w.id)) {
        if (c.kind === "heures") hours += c.quantity_milli;
        else if (c.kind === "frais") {
          parts.push({
            code: `f_${c.id}`,
            designation: c.label ?? "Frais",
            unit: "",
            quantityMilli: c.quantity_milli,
            unitPriceCents: c.cost_cents,
          });
        } else {
          const supply = supplyById.get(c.supply_id ?? "");
          if (!supply) continue;
          parts.push({
            code: menaoCode(supply) ?? `s_${supply.id}`,
            designation: supply.designation,
            unit: supply.unit,
            quantityMilli: Math.round(c.quantity_milli * (1 + supply.waste_bp / 10_000)),
            unitPriceCents: supply.purchase_price_cents,
          });
        }
      }
      return {
        code: w.code,
        designation: w.designation,
        unit: w.unit,
        unitPriceCents: w.priceCents,
        origin: "bibliotheque",
        // Une fourniture seule ne demande pas de temps ; ailleurs, zéro veut dire « pas renseigné ».
        hoursMilli: hours > 0 ? hours : w.lineType === "fourniture" && parts.length ? 0 : null,
        parts,
        trade: null,
      };
    });
  }

  const pricers = new Map<Catalogue, ReturnType<typeof cataloguePricer>>();
  function menaoWork(catalogue: Catalogue, code: string): ChatWork | null {
    const pricer = pricers.get(catalogue) ?? cataloguePricer(catalogue, settings, ownPrices);
    pricers.set(catalogue, pricer);
    const work = pricer(code);
    if (!work) return null;
    return {
      code: work.code,
      designation: work.designation,
      unit: work.unit as DpgfUnit,
      unitPriceCents: settings.hourPriceCents === null ? null : work.pricing.priceCents,
      origin: "menao",
      hoursMilli: work.hoursMilli > 0 ? work.hoursMilli : null,
      parts: catalogueParts(catalogue, code, settings, ownPrices).map((p) => ({
        code: p.code,
        designation: p.designation,
        unit: p.unit,
        quantityMilli: Math.round(
          p.quantityMilli * (1 + (ownPrices.get(p.code)?.wasteBp ?? 0) / 10_000),
        ),
        unitPriceCents: p.unitPriceCents,
      })),
      trade: catalogue.trade,
    };
  }
  let tradeCodes: Promise<string[]> | null = null;
  const everyTrade = () =>
    (tradeCodes ??= Promise.resolve(
      admin.from("trades").select("code").eq("active", true).order("sort_order"),
    ).then(({ data }) => [...(data ?? []).map((t) => t.code as string), COMMON_TRADE]));

  async function byCode(code: string): Promise<ChatWork | null> {
    if (code.startsWith("d_")) {
      const line = history.find(
        (h) => quoteWork(h.designation, h.unit, h.unitPriceHtCents).code === code,
      );
      return line ? quoteWork(line.designation, line.unit, line.unitPriceHtCents) : null;
    }
    const own = ownWorks.find((w) => w.code === code);
    if (own) return (await detailed([own]))[0] ?? null;
    for (const catalogue of await menaoCatalogues(admin, await everyTrade())) {
      const work = menaoWork(catalogue, code);
      if (work) return work;
    }
    return null;
  }

  /** Déboursé d'une unité ; null si un temps ou un prix d'achat manque. */
  function costOf(work: ChatWork): number | null {
    const { hoursMilli, parts } = work;
    if (hoursMilli === null) return null;
    if (hoursMilli > 0 && settings.hourCostCents === null) return null;
    if (parts.some((p) => p.unitPriceCents === null)) return null;
    return Math.round(
      (hoursMilli * (settings.hourCostCents ?? 0) +
        parts.reduce((sum, p) => sum + p.quantityMilli * (p.unitPriceCents ?? 0), 0)) /
        1000,
    );
  }

  let openSupplies: Promise<WorkIndex<Catalogue["supplies"][number]>> | null = null;

  return {
    settings,
    priceOf: await loadTenderPricer(admin, artisanId, history, priced),
    find: async (text, trade) => {
      // Tous les métiers : un DPGF reçu a souvent des lots que l'entreprise ne suit pas.
      const everything = await menaoCatalogues(admin, await everyTrade());
      const search = (catalogues: readonly Catalogue[]) =>
        closeWorks(mergeWorkIndexes(catalogues.map(indexOf), adopted), text, MAX_WORKS);
      const asked = trade ? search(everything.filter((c) => c.trade === trade)) : [];
      const menao = asked.length > 0 ? asked : search(everything);
      const ownFound = closeWorks(ownIndex, text, 4);
      const quoted = rankTenderPrices({ designation: text, unit: null }, history, 3)
        .filter(
          (l) =>
            l.source === "devis" && !ownFound.some((w) => w.designation.trim() === l.reference),
        )
        .map((l) => quoteWork(l.reference, l.unit ?? null, l.unitPriceHtCents));
      return [
        ...(await detailed(ownFound)),
        ...quoted,
        ...menao.flatMap((w) => {
          const catalogue = everything.find((c) => c.works.includes(w));
          return (catalogue && menaoWork(catalogue, w.code)) ?? [];
        }),
      ];
    },
    named: async (designation, unit) => {
      const own = ownWorks.find(
        (w) => w.designation.trim() === designation && (unit === null || w.unit === unit),
      );
      if (own) return (await detailed([own]))[0] ?? null;
      for (const catalogue of await menaoCatalogues(admin, await everyTrade())) {
        const work = catalogue.works.find((w) => w.designation === designation);
        if (work) return menaoWork(catalogue, work.code);
      }
      return null;
    },
    byCode,
    forQuote: async (code) => {
      const work = await byCode(code);
      if (!work) return null;
      const own = ownWorks.find((w) => w.code === code);
      const menao = work.trade
        ? (await menaoCatalogues(admin, await everyTrade()))
            .flatMap((c) => c.works)
            .find((w) => w.code === code)
        : null;
      return {
        designation: work.designation,
        description: own?.description ?? menao?.description ?? null,
        unit: work.unit,
        lineType: own?.lineType ?? null,
        unitPriceCents: work.unitPriceCents,
        unitCostCents: costOf(work),
        workId: own?.id ?? null,
        origin: work.origin,
      };
    },
    supplies: async (text) => {
      const found = searchWorks(supplyIndex, text, MAX_SUPPLIES).map(({ row }) => ({
        designation: row.designation as string,
        unit: row.unit as string,
        priceCents: row.purchase_price_cents as number | null,
        own: row.purchase_price_cents !== null,
      }));
      if (found.length >= MAX_SUPPLIES) return found;
      openSupplies ??= menaoCatalogues(admin, near).then((all) => {
        const once = new Map(all.flatMap((c) => c.supplies).map((s) => [s.code, s]));
        return indexWorks([...once.values()]);
      });
      const more = searchWorks(await openSupplies, text, MAX_SUPPLIES).filter(
        (s) => !found.some((f) => f.designation === s.designation),
      );
      return [
        ...found,
        ...more.map((s) => ({
          designation: s.designation,
          unit: s.unit,
          priceCents:
            ownPrices.get(s.code)?.priceCents ??
            (s.min !== null && s.max !== null ? Math.round((s.min + s.max) / 2) : null),
          own: ownPrices.has(s.code),
        })),
      ].slice(0, MAX_SUPPLIES);
    },
  };
}
