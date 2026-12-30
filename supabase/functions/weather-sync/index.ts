// Edge Function weather-sync (F-487, ADR 0648) : relève les prévisions des stations utiles.
// Appelée par la base trois fois par jour (pg_net, secret des notifications). Données ouvertes du
// Deutscher Wetterdienst (MOSMIX, CC BY 4.0), sans compte ni clé : seul un numéro de station
// publique est demandé, jamais une adresse ni un chantier.
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { parseMosmix, weatherPayload } from "../../../packages/core/src/weather.ts";
import { unzipFirst } from "./unzip.ts";

const AT_ONCE = 6;
const MAX_BYTES = 2_000_000;
const url = (station: string) =>
  `https://opendata.dwd.de/weather/local_forecasts/mos/MOSMIX_L/single_stations/${station}/kml/MOSMIX_L_LATEST_${station}.kmz`;

async function sync(admin: ReturnType<typeof adminClient>, station: string): Promise<boolean> {
  try {
    const response = await fetch(url(station), { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > MAX_BYTES) throw new Error("relevé trop lourd");
    const days = parseMosmix(new TextDecoder("iso-8859-1").decode(await unzipFirst(bytes)));
    if (days.length === 0) throw new Error("relevé vide");
    const { error } = await admin.rpc("weather_store", {
      p_station: station,
      p_days: weatherPayload(days),
    });
    if (error) throw new Error(error.code);
    return true;
  } catch (error) {
    // Les prévisions d'avant restent, puis se taisent au bout de 36 heures.
    console.error("weather-sync :", station, error instanceof Error ? error.message : "?");
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("NOTIFY_SECRET");
  if (!secret || req.headers.get("x-menao-secret") !== secret) {
    return json({ status: "forbidden" }, 401);
  }
  const admin = adminClient();
  const { data, error } = await admin.rpc("weather_wanted");
  if (error) return json({ status: "error" }, 500);
  const stations = (Array.isArray(data) ? data : []).filter(
    (s): s is string => typeof s === "string" && /^[0-9A-Z]{5}$/.test(s),
  );
  let ready = 0;
  for (let i = 0; i < stations.length; i += AT_ONCE) {
    const done = await Promise.all(stations.slice(i, i + AT_ONCE).map((s) => sync(admin, s)));
    ready += done.filter(Boolean).length;
  }
  const { data: told, error: failed } = await admin.rpc("weather_done");
  if (failed) console.error("weather-sync : avis", failed.code);
  return json({ stations: stations.length, ready, told: told ?? 0 });
});
