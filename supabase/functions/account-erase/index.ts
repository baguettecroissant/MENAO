// Edge Function account-erase (F-261, ADR 0457) : un admin (session aal2) efface le compte d'un
// particulier qui l'a demandé. La base fait le travail au nom de l'admin (admin_erase_account :
// contrôle du rôle et de la demande, anonymisation, trace anonymisée, journal) et renvoie les
// fichiers à retirer ; la clé serveur les supprime du stockage (impossible en SQL).
// Aucune donnée personnelle dans les journaux.
import { createClient } from "@supabase/supabase-js";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Erased = { chantiers?: number; files?: { bucket: string; name: string }[] };

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const authorization = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+/i.test(authorization)) return json({ status: "forbidden" }, 401);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const userId = typeof body?.userId === "string" && UUID.test(body.userId) ? body.userId : null;
  if (!userId) return json({ status: "invalid" }, 400);

  // Client au nom de l'admin : la base vérifie son rôle et sa session aal2.
  const asAdmin = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Photos de ses chantiers montrées par son artisan (F-490) : relevées avant l'effacement, qui coupe
  // le lien avec lui.
  const { data: shown } = await adminClient()
    .from("chantier_showcases")
    .select("id, public_before, public_after, chantiers!inner(particulier_id)")
    .eq("chantiers.particulier_id", userId)
    .eq("status", "publiee");
  const { data, error } = await asAdmin.rpc("admin_erase_account", { p_user_id: userId });
  if (error) {
    if (error.code === "42501") return json({ status: "forbidden" }, 403);
    // Règle de la base (compte pro, déjà effacé, e-mail en cours…) : message affichable.
    if (error.code === "22023") return json({ status: "rule", message: error.message }, 422);
    console.error("account-erase : base", error.code ?? "");
    return json({ status: "unavailable" }, 503);
  }

  const erased = (data ?? {}) as Erased;
  const byBucket = new Map<string, string[]>();
  for (const file of erased.files ?? []) {
    byBucket.set(file.bucket, [...(byBucket.get(file.bucket) ?? []), file.name]);
  }
  if (shown && shown.length > 0) {
    const paths = shown.flatMap((s) => [s.public_before, s.public_after]).filter(Boolean);
    byBucket.set("portfolio", [...(byBucket.get("portfolio") ?? []), ...(paths as string[])]);
    await adminClient()
      .from("chantier_showcases")
      .update({ status: "retiree", published_at: null, public_before: null, public_after: null })
      .in(
        "id",
        shown.map((s) => s.id),
      );
  }
  const storage = adminClient().storage;
  let leftovers = 0;
  for (const [bucket, names] of byBucket) {
    for (let i = 0; i < names.length; i += 100) {
      const { error: removeError } = await storage.from(bucket).remove(names.slice(i, i + 100));
      if (removeError) leftovers += names.slice(i, i + 100).length;
    }
  }
  if (leftovers) console.error("account-erase : fichiers restants", leftovers);
  return json({ status: "ok", chantiers: erased.chantiers ?? 0, leftovers });
});
