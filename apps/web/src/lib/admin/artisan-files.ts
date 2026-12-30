import "server-only";
import type { createClient } from "@/lib/supabase/server";
import {
  ARTISAN_FILE_STATUSES,
  artisanFileFilter,
  type ArtisanFileStatus,
} from "./artisan-file-statuses";

type Client = Awaited<ReturnType<typeof createClient>>;

export { ARTISAN_FILE_STATUSES, artisanFileFilter, type ArtisanFileStatus };

/** Nombre de dossiers par statut et d'inscriptions en cours, pour les onglets et les chiffres. */
export async function getArtisanFileCounts(supabase: Client) {
  const [statusCounts, { data: stalled }] = await Promise.all([
    Promise.all(
      ARTISAN_FILE_STATUSES.map(async (s) => {
        const { count } = await supabase
          .from("artisans")
          .select("id", { count: "exact", head: true })
          .eq("status", s);
        return [s, count ?? 0] as const;
      }),
    ),
    supabase.rpc("admin_stalled_signups"),
  ]);
  return {
    byStatus: new Map<ArtisanFileStatus, number>(statusCounts),
    stalled: stalled?.length ?? 0,
  };
}
