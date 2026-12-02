// Edge Function ads-sync (F-225, ADR 0424) : relevé automatique des dépenses publicitaires chez
// Meta, pour la tour de contrôle des demandes (ADR 0420). Lecture seule : deux lectures de
// l'API Marketing (campagnes du compte, dépense et clics par campagne et par jour sur 7 jours),
// puis l'enregistrement en base (record_ad_sync). Rien n'est jamais écrit chez Meta.
//
// Appelée par la base toutes les trois heures (pg_cron + pg_net, secret partagé de notify) ou par
// un admin en session aal2 (« Relever maintenant »). Secrets : META_ADS_TOKEN (jeton d'un
// utilisateur système, permission ads_read), META_AD_ACCOUNT_ID ; META_APP_SECRET (facultatif,
// preuve du secret d'application) et META_API_VERSION (facultatif). Le jeton passe dans l'en-tête
// Authorization, jamais dans l'adresse ; les journaux ne gardent qu'un code d'erreur court.
import {
  AD_SYNC,
  type AdNetworkCampaign,
  adSyncWindow,
  linkAdCampaigns,
  metaErrorCode,
  parseMetaCampaigns,
  parseMetaInsights,
} from "../../../packages/core/src/ad-sync.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";

const GRAPH = "https://graph.facebook.com";
const DEFAULT_VERSION = "v26.0";
const MAX_PAGES = 20;
const MAX_MANUAL_PER_HOUR = 12;

/** Comparaison à temps constant du secret partagé. */
function sameSecret(received: string, expected: string): boolean {
  const a = new TextEncoder().encode(received);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** Niveau d'authentification du jeton (aal1 / aal2), lu sans vérification : le jeton l'a été. */
function tokenAal(token: string): string | null {
  try {
    const part = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
    return typeof payload?.aal === "string" ? payload.aal : null;
  } catch {
    return null;
  }
}

/** Preuve du secret d'application (HMAC-SHA256 du jeton), demandée par certaines applications. */
async function appSecretProof(token: string, appSecret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(token));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

class NetworkError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Lecture d'une liste paginée de l'API ; l'erreur ne porte qu'un code court. */
async function readAll(first: URL, token: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  let url: string | null = first.toString();
  for (let page = 0; url && page < MAX_PAGES; page++) {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new NetworkError("http:0");
    }
    const body = (await response.json().catch(() => null)) as {
      data?: unknown;
      paging?: { next?: unknown };
    } | null;
    if (!response.ok || !body) throw new NetworkError(metaErrorCode(body, response.status));
    if (Array.isArray(body.data)) rows.push(...body.data);
    const next = body.paging?.next;
    // La page suivante doit rester chez Meta : son adresse vient de la réponse.
    url = typeof next === "string" && next.startsWith(`${GRAPH}/`) ? next : null;
  }
  return rows;
}

/** Jour de Paris (AAAA-MM-JJ). */
const parisDay = (now: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const admin = adminClient();

  // Appel planifié (secret partagé) ou admin en double authentification.
  const secret = env("NOTIFY_SECRET");
  const scheduled = secret !== "" && sameSecret(req.headers.get("x-menao-secret") ?? "", secret);
  if (!scheduled) {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ status: "forbidden" }, 401);
    const { data: userData } = await admin.auth.getUser(token);
    const caller = userData?.user;
    if (!caller || caller.app_metadata?.role !== "admin" || tokenAal(token) !== "aal2") {
      return json({ status: "forbidden" }, 403);
    }
    const { data: allowed } = await admin.rpc("consume_rate_limit", {
      p_key: `ads-sync:${caller.id}`,
      p_max: MAX_MANUAL_PER_HOUR,
      p_window_seconds: 3600,
    });
    if (allowed !== true) return json({ status: "rate_limited" }, 429);
  }

  const record = async (status: "ok" | "erreur" | "non_configure", extra = {}) => {
    const { data, error } = await admin.rpc("record_ad_sync", {
      p_regie: "meta",
      p_statut: status,
      ...extra,
    });
    if (error) console.error("ads-sync : enregistrement du relevé impossible");
    return error ? null : (data as { liens: number; jours: number; campagnes: number });
  };

  const token = env("META_ADS_TOKEN");
  const account = env("META_AD_ACCOUNT_ID").replace(/^act_/, "");
  if (!token || !/^\d{5,25}$/.test(account)) {
    await record("non_configure");
    return json({ status: "non_configure" });
  }

  const version = /^v\d{1,3}\.\d$/.test(env("META_API_VERSION"))
    ? env("META_API_VERSION")
    : DEFAULT_VERSION;
  const appSecret = env("META_APP_SECRET");
  const proof = appSecret ? await appSecretProof(token, appSecret) : null;
  const endpoint = (path: string, params: Record<string, string>) => {
    const url = new URL(`${GRAPH}/${version}/act_${account}/${path}`);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    if (proof) url.searchParams.set("appsecret_proof", proof);
    return url;
  };

  const range = adSyncWindow(parisDay(new Date()));
  let network: AdNetworkCampaign[];
  let insights: ReturnType<typeof parseMetaInsights>;
  try {
    const [campaignRows, insightRows] = await Promise.all([
      readAll(endpoint("campaigns", { fields: "id,name", limit: "200" }), token),
      readAll(
        endpoint("insights", {
          level: "campaign",
          time_increment: "1",
          time_range: JSON.stringify(range),
          fields: "campaign_id,campaign_name,spend,inline_link_clicks,clicks,account_currency",
          limit: "500",
        }),
        token,
      ),
    ]);
    network = parseMetaCampaigns(campaignRows);
    insights = parseMetaInsights(insightRows);
  } catch (e) {
    const code = e instanceof NetworkError ? e.code : "http:0";
    console.error(`ads-sync : lecture de Meta impossible (${code})`);
    await record("erreur", { p_erreur: code });
    return json({ status: "erreur", erreur: code }, 502);
  }

  // Compte dans une autre devise : rien n'est enregistré plutôt que des euros faux.
  if (insights.currency !== null && insights.currency !== AD_SYNC.currency) {
    await record("erreur", { p_erreur: "devise" });
    return json({ status: "erreur", erreur: "devise" }, 502);
  }

  const { data: targets, error: targetsError } = await admin
    .from("ad_campaigns")
    .select("id, code, regie_id")
    .eq("canal", "meta");
  if (targetsError) {
    console.error("ads-sync : lecture des campagnes impossible");
    return json({ status: "error" }, 500);
  }

  // Une campagne qui a dépensé mais ne figure plus dans la liste (archivée) compte aussi.
  const known = new Set(network.map((c) => c.id));
  const all = [...network, ...insights.campaigns.filter((c) => !known.has(c.id))];
  const links = linkAdCampaigns(
    all,
    ((targets ?? []) as { id: string; code: string; regie_id: string | null }[]).map((t) => ({
      id: t.id,
      code: t.code,
      externalId: t.regie_id,
    })),
  );
  const spent = new Set(insights.days.filter((d) => d.spend > 0).map((d) => d.id));
  const unlinked = [...links.unlinked]
    .sort((a, b) => Number(spent.has(b.id)) - Number(spent.has(a.id)))
    .slice(0, AD_SYNC.maxUnlinked)
    .map((c) => ({ id: c.id, nom: c.name }));

  const result = await record("ok", {
    p_liens: links.discovered.map((l) => ({ campagne: l.campaign, regie_id: l.externalId })),
    p_jours: insights.days.flatMap((d) => {
      const campaign = links.byExternalId.get(d.id);
      return campaign
        ? [{ campagne: campaign, jour: d.day, depense: d.spend, clics: d.clicks }]
        : [];
    }),
    p_non_reliees: unlinked,
  });
  if (!result) return json({ status: "error" }, 500);
  return json({ status: "ok", ...result, non_reliees: unlinked.length });
});
