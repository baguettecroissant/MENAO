import type { SupabaseClient } from "@supabase/supabase-js";

/** Efface les fichiers que la base a notés sans usage (discussion effacée, geste ou reprise annulés). */
export async function emptyTrash(admin: SupabaseClient): Promise<number> {
  const { data } = await admin
    .from("assistant_trash")
    .select("id, bucket, path")
    .order("id")
    .limit(200);
  const rows = (data ?? []) as { id: number; bucket: string; path: string }[];
  for (const bucket of new Set(rows.map((r) => r.bucket))) {
    const mine = rows.filter((r) => r.bucket === bucket);
    const { error } = await admin.storage.from(bucket).remove(mine.map((r) => r.path));
    if (!error) {
      await admin
        .from("assistant_trash")
        .delete()
        .in(
          "id",
          mine.map((r) => r.id),
        );
    }
  }
  return rows.length;
}
