// Edge Function einvoice-sync (lot 120, F-313, ADR 0504) : relève programmée des factures reçues
// chez SUPER PDP (toutes les 15 minutes, app.dispatch_einvoice_sync). Appel serveur seulement
// (secret partagé). Chaque entreprise reliée dont la relève est due est traitée, les plus
// anciennes d'abord, dans la limite du temps de la fonction ; le reste à la relève suivante.
// Lot F (lot 123, F-319, ADR 0507) : les factures de MENAO lui-même passent d'abord, si leur
// interrupteur est ouvert.
import { sameSecret } from "../../../packages/core/src/voice-assistant.ts";
import { einvoiceSyncDue } from "../../../packages/core/src/einvoice-connection.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { syncMenao } from "../_shared/menao-einvoice.ts";
import { superPdpConfigured, syncConnection } from "../_shared/superpdp.ts";

/** Temps de travail au plus (la fonction est coupée vers 150 s). */
const BUDGET_MS = 110_000;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("NOTIFY_SECRET");
  if (!secret || !sameSecret(req.headers.get("x-menao-secret") ?? "", secret)) {
    return json({ status: "forbidden" }, 403);
  }
  if (!superPdpConfigured()) return json({ status: "unavailable" }, 503);
  const admin = adminClient();
  const { data: settings } = await admin
    .from("platform_settings")
    .select("key, value")
    .in("key", ["factures_electroniques_actives", "factures_menao_actives"]);
  const isOpen = (key: string) => settings?.some((s) => s.key === key && s.value === true) ?? false;
  const menao = isOpen("factures_menao_actives") ? await syncMenao(admin) : null;
  if (!isOpen("factures_electroniques_actives")) {
    return json({ status: menao ? "ok" : "closed", menao });
  }

  const started = Date.now();
  const { data } = await admin
    .from("einvoice_connections")
    .select("artisan_id, last_invoice_id, last_sync_at")
    .in("status", ["en_cours", "transfert", "reliee", "ailleurs"])
    .order("last_sync_at", { ascending: true, nullsFirst: true })
    .limit(200);
  let done = 0;
  let received = 0;
  for (const connection of data ?? []) {
    if (Date.now() - started > BUDGET_MS) break;
    if (!einvoiceSyncDue(connection.last_sync_at, new Date())) continue;
    const result = await syncConnection(admin, connection);
    done++;
    received += result.received;
  }
  return json({ status: "ok", synced: done, received, menao });
});
