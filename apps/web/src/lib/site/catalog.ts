import "server-only";
import { unstable_cache } from "next/cache";
import { mustRead } from "@/lib/supabase/must-read";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Métiers actifs, types de travaux et communes pilotes (pages SEO F-02, pied de page), lus sans session et mis en
 * cache une heure : aucune requête à la base par visite (spec §4.4).
 * Une panne ne remplace jamais le catalogue par du vide (F-417, ADR 0586) : l'erreur remonte, et la
 * version précédente reste en place.
 */
export const seoCatalog = unstable_cache(
  async () => {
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
  },
  ["seo-catalog"],
  { revalidate: 3600 },
);

/**
 * Artisans visibles d'un métier dans une commune (page métier × ville, F-02), mis en cache une
 * heure : partagés entre la page, ses métadonnées et le sitemap. Une page sans artisan n'est pas
 * indexée (ADR 0134).
 */
export const cityArtisans = unstable_cache(
  async (tradeCode: string, codeInsee: string) => {
    const supabase = createPublicClient();
    const data = await mustRead(() =>
      supabase.rpc("public_artisans_for_commune", {
        p_trade_code: tradeCode,
        p_code_insee: codeInsee,
        p_limit: 12,
      }),
    );
    const rows = data ?? [];
    // Métier affiché au féminin, au choix de l'artisan (F-270).
    const { data: feminine } = rows.length
      ? await supabase.rpc("artisans_feminine_trades", {
          p_artisan_ids: rows.map((r) => r.artisan_id),
        })
      : { data: [] as string[] };
    const women = new Set(feminine ?? []);
    return rows.map((r) => ({ ...r, feminine: women.has(r.artisan_id) }));
  },
  ["city-artisans"],
  { revalidate: 3600 },
);
