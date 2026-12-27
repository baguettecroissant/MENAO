import "server-only";
import { unstable_cache } from "next/cache";
import { mustRead } from "@/lib/supabase/must-read";
import { createPublicClient } from "@/lib/supabase/public";
import { onceWhileBuilding } from "./once-while-building";

const HOUR = { revalidate: 3600 };

const readCatalog = onceWhileBuilding(async () => {
  const supabase = createPublicClient();
  const [trades, communes, workTypes] = await Promise.all([
    mustRead(() =>
      supabase.from("trades").select("code, label").eq("active", true).order("sort_order"),
    ),
    mustRead(() =>
      supabase
        .from("communes")
        .select("code_insee, slug, nom, departement")
        .eq("pilote", true)
        .order("ordre"),
    ),
    mustRead(() =>
      supabase
        .from("work_types")
        .select("code, label, trade_code")
        .eq("active", true)
        .order("sort_order"),
    ),
  ]);
  return { trades: trades ?? [], communes: communes ?? [], workTypes: workTypes ?? [] };
});

/**
 * Métiers actifs, types de travaux et communes pilotes (pages SEO F-02, pied de page), lus sans session et mis en
 * cache une heure : aucune requête à la base par visite (spec §4.4).
 * Une panne ne remplace jamais le catalogue par du vide (F-417, ADR 0586) : l'erreur remonte, et la
 * version précédente reste en place.
 */
export const seoCatalog = unstable_cache(readCatalog, ["seo-catalog"], HOUR);

type PublicClient = ReturnType<typeof createPublicClient>;

/** Artisans affichés par commune, et communes lues en même temps quand la base n'a pas la lecture groupée. */
const PER_CITY = 12;
const CITIES_AT_ONCE = 5;

/** Commune par commune : seulement tant que la base n'a pas `public_artisans_for_trade` (F-419). */
async function artisansCityByCity(supabase: PublicClient, tradeCode: string) {
  const { communes } = await readCatalog();
  const found = [];
  for (let i = 0; i < communes.length; i += CITIES_AT_ONCE) {
    const batch = await Promise.all(
      communes.slice(i, i + CITIES_AT_ONCE).map(async ({ code_insee }) => {
        const rows = await mustRead(() =>
          supabase.rpc("public_artisans_for_commune", {
            p_trade_code: tradeCode,
            p_code_insee: code_insee,
            p_limit: PER_CITY,
          }),
        );
        return (rows ?? []).map((row) => ({ ...row, code_insee }));
      }),
    );
    found.push(...batch.flat());
  }
  // Métier affiché au féminin, au choix de l'artisan (F-270).
  const { data: feminine } = found.length
    ? await supabase.rpc("artisans_feminine_trades", {
        p_artisan_ids: [...new Set(found.map((r) => r.artisan_id))],
      })
    : { data: [] as string[] };
  const women = new Set(feminine ?? []);
  return found.map((r) => ({ ...r, feminine: women.has(r.artisan_id) }));
}

const readTradeArtisans = onceWhileBuilding(async (tradeCode: string) => {
  const supabase = createPublicClient();
  const grouped = await mustRead(() =>
    supabase.rpc("public_artisans_for_trade", { p_trade_code: tradeCode, p_limit: PER_CITY }),
  );
  return grouped ?? (await artisansCityByCity(supabase, tradeCode));
});

/**
 * Artisans visibles d'un métier, dans toutes les communes pilotes, mis en cache une heure : une
 * lecture par métier, partagée par ses pages (F-419, ADR 0587). Avant, chaque page et chaque
 * commune posait sa question : première charge de la base.
 */
const tradeArtisans = unstable_cache(readTradeArtisans, ["trade-artisans"], HOUR);

/** Artisans visibles d'un métier dans une commune (page métier × ville, F-02). */
export async function cityArtisans(tradeCode: string, codeInsee: string) {
  return (await tradeArtisans(tradeCode)).filter((r) => r.code_insee === codeInsee);
}

/**
 * Nombre d'artisans visibles par métier et par commune (`plombier/06088`), 12 au plus : liens des
 * pages métier × ville, page des villes et plan du site. Une page sans artisan n'est pas indexée
 * (ADR 0134). Next ne relit jamais un cache depuis un autre cache : on part donc des lectures.
 */
export const cityCounts = unstable_cache(
  async () => {
    const { trades } = await readCatalog();
    const counts: Record<string, number> = {};
    // Un métier après l'autre : la base n'est jamais prise d'assaut.
    for (const { code } of trades)
      for (const { code_insee } of await readTradeArtisans(code)) {
        const key = `${code}/${code_insee}`;
        counts[key] = (counts[key] ?? 0) + 1;
      }
    return counts;
  },
  ["city-counts"],
  HOUR,
);

/**
 * Remplit les caches ci-dessus avant que la construction ne prépare les pages métier × ville :
 * elles démarrent par dizaines en même temps, et chacune referait la lecture.
 */
export async function warmCityArtisans() {
  await cityCounts();
  const { trades } = await seoCatalog();
  for (const { code } of trades) await tradeArtisans(code);
}
