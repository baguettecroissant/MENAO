// Edge Function purge-uploads (F-43, ADR 0528) : retire du bucket privé « uploads » les fichiers
// bruts déposés il y a plus de 24 heures et jamais envoyés (onglet ou application fermés après la
// lecture automatique d'un document, ADR 0176). Supabase bloque leur suppression en SQL : la base
// les liste (stale_uploads), cette fonction les retire par l'API Storage.
// Appelée chaque nuit par la base (app.dispatch_uploads_purge : pg_cron et pg_net, secret partagé
// de notify). Journaux et réponse : le nombre de fichiers retirés, jamais leur nom, qui contient
// l'identifiant du compte (CLAUDE.md règle 11).
import { sameSecret } from "../../../packages/core/src/voice-assistant.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";

/** Fichiers retirés par appel de l'API Storage. */
const BATCH_SIZE = 100;
/** Temps de travail au plus (la fonction est coupée vers 150 s) ; le reste la nuit suivante. */
const BUDGET_MS = 110_000;

type Purge = { ok: boolean; removed: number };

/** Retire les fichiers abandonnés, lot par lot. Un échec arrête la purge, reprise le lendemain. */
async function purge(admin: ReturnType<typeof adminClient>): Promise<Purge> {
  const deadline = Date.now() + BUDGET_MS;
  let removed = 0;
  while (Date.now() < deadline) {
    const { data, error } = await admin.rpc("stale_uploads", { p_limit: BATCH_SIZE });
    if (error) {
      console.error("purge-uploads : liste impossible", error.code);
      return { ok: false, removed };
    }
    const names = ((data ?? []) as { name: string }[]).map((file) => file.name);
    if (names.length === 0) break;
    const { data: deleted, error: removeError } = await admin.storage.from("uploads").remove(names);
    // Aucun fichier retiré : la même liste reviendrait sans fin.
    if (removeError || deleted.length === 0) {
      console.error("purge-uploads : suppression impossible", removeError?.status ?? "");
      return { ok: false, removed };
    }
    removed += deleted.length;
  }
  return { ok: true, removed };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("NOTIFY_SECRET");
  if (!secret || !sameSecret(req.headers.get("x-menao-secret") ?? "", secret)) {
    return json({ status: "forbidden" }, 403);
  }
  const { ok, removed } = await purge(adminClient());
  console.log(JSON.stringify({ removed }));
  return json({ status: ok ? "ok" : "unavailable", removed }, ok ? 200 : 503);
});
