// Bibliothèque d'ouvrages MENAO (F-378, ADR 0548) pour les fonctions qui préparent un devis ou un
// appel d'offres : le catalogue des métiers demandés, chiffré avec les réglages de l'entreprise.
// Aucune donnée personnelle.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type Catalogue,
  COMMON_TRADE,
  type OwnSupplyPrices,
  parseCatalogue,
  type PricedCatalogueWork,
  priceCatalogue,
} from "../../../packages/core/src/catalogue.ts";
import { indexWorks, relevantWorks } from "../../../packages/core/src/catalogue-search.ts";
import {
  DEFAULT_LIBRARY_SETTINGS,
  type LibrarySettings,
} from "../../../packages/core/src/library.ts";

/** Le catalogue est le même pour tous : une instance déjà lancée ne le relit pas à chaque appel. */
const KEEP_MS = 30 * 60_000;
const kept = new Map<string, { at: number; catalogue: Catalogue }>();

/** Réglages de chiffrage, à lire dans `artisan_pricing_settings`. */
export const PRICING_COLUMNS =
  "hour_cost_cents, hour_price_cents, supply_coef_bp, margin_alert_bp, price_max_age_months";

type PricingRow = {
  hour_cost_cents: number | null;
  hour_price_cents: number | null;
  supply_coef_bp: number;
  margin_alert_bp: number | null;
  price_max_age_months: number;
};

export const pricingSettings = (row: PricingRow | null): LibrarySettings =>
  row
    ? {
        hourCostCents: row.hour_cost_cents,
        hourPriceCents: row.hour_price_cents,
        supplyCoefBp: row.supply_coef_bp,
        marginAlertBp: row.margin_alert_bp,
        priceMaxAgeMonths: row.price_max_age_months,
      }
    : DEFAULT_LIBRARY_SETTINGS;

/** Catalogues des métiers demandés ; vide si la lecture échoue. */
export async function menaoCatalogues(
  admin: SupabaseClient,
  trades: readonly string[],
): Promise<Catalogue[]> {
  const asked = [...new Set(trades)];
  const now = Date.now();
  const missing = asked.filter((t) => now - (kept.get(t)?.at ?? 0) > KEEP_MS);
  if (missing.length) {
    const { data, error } = await admin.rpc("menao_catalogue_for", { p_trade_codes: missing });
    if (error) console.error("bibliothèque MENAO : lecture impossible", error.code);
    for (const raw of Array.isArray(data) ? data : []) {
      const catalogue = parseCatalogue(raw);
      kept.set(catalogue.trade, { at: now, catalogue });
    }
  }
  return asked.flatMap((t) => kept.get(t)?.catalogue ?? []);
}

/**
 * Ouvrages utiles au texte, déjà chiffrés, les plus proches d'abord puis les plus courants. Sans
 * prix de l'heure, aucun ouvrage n'a de prix : la liste est vide.
 */
export async function relevantMenaoWorks(
  admin: SupabaseClient,
  options: {
    trades: readonly string[];
    text: string;
    settings: LibrarySettings;
    own: OwnSupplyPrices;
    /** Codes des ouvrages que l'entreprise a repris : les siens passent avant. */
    adopted: ReadonlySet<string>;
    max: number;
  },
): Promise<PricedCatalogueWork[]> {
  if (!options.settings.hourPriceCents) return [];
  const works = (await menaoCatalogues(admin, [...options.trades, COMMON_TRADE]))
    .flatMap((catalogue) => priceCatalogue(catalogue, options.settings, options.own))
    .filter((w) => !options.adopted.has(w.code) && (w.pricing.priceCents ?? 0) > 0);
  return relevantWorks(indexWorks(works), options.text, options.max);
}
