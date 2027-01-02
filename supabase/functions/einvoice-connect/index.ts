// Edge Function einvoice-connect (lot 120, F-313, ADR 0504) : le patron relie son entreprise à
// SUPER PDP, la délie, demande une relève (ouverture de Dépenses) ou choisit de recevoir dans
// MENAO alors qu'il reçoit ailleurs. Le patron seul (vérification du dirigeant, décision 1).
//
//  - « start » : adresse d'autorisation SUPER PDP (état aléatoire, PKCE, e-mail et SIREN
//    pré-remplis en production, réception imposée) ; retour par superpdp-oauth.
//  - « disconnect » : MENAO rend l'accès (révocation) ; les factures déjà reçues restent.
//  - « sync » : relève tout de suite (au plus toutes les 2 minutes).
//  - « receive_here » : crée l'adresse de réception au SIREN (transfert : e-mail de SUPER PDP,
//    puis 5 jours pour l'ancienne plateforme).
import {
  EINVOICE_MANUAL_SYNC_MINUTES,
  einvoiceConnectionActive,
  einvoiceDirectoryEntry,
  einvoiceSyncDue,
  sirenOfSiret,
  superPdpAuthorizeUrl,
  type EInvoiceConnectionStatus,
} from "../../../packages/core/src/einvoice-connection.ts";
import { adminClient, json, isSalesDemo } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import {
  SuperPdpError,
  accessToken,
  createDirectoryEntry,
  pkcePair,
  refreshConnection,
  revokeTokens,
  seal,
  sha256Hex,
  superPdpConfigured,
  superPdpEnv,
  superPdpRedirectUri,
  syncConnection,
  base64Url,
} from "../_shared/superpdp.ts";

/** Origine de retour : uniquement parmi SITE_URLS (pas de redirection ouverte). */
function returnOrigin(requested: unknown): string {
  const allowed = env("SITE_URLS")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean);
  const origin = typeof requested === "string" ? requested.replace(/\/$/, "") : "";
  return allowed.includes(origin) ? origin : (allowed[0] ?? "");
}

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const admin = adminClient();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ status: "forbidden" }, 403);
    const { data: auth } = await admin.auth.getUser(token);
    const user = auth?.user;
    if (!user) return json({ status: "forbidden" }, 403);
    // Démonstration (ADR 0639) : aucune entreprise déclarée à la plateforme de facturation.
    if (isSalesDemo(user)) return json({ status: "closed" }, 403);
    // Le patron seul : jamais un membre de l'équipe.
    const { data: artisan } = await admin
      .from("artisans")
      .select("id, status, siret, logiciel")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!artisan) return json({ status: "forbidden" }, 403);

    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      origin?: unknown;
      app?: unknown;
    };
    const { data: allowed } = await admin.rpc("consume_rate_limit", {
      p_key: `einvoice-connect:${user.id}`,
      p_max: 30,
      p_window_seconds: 3600,
    });
    if (allowed !== true) return json({ status: "rate_limited" }, 429);

    const { data: open } = await admin
      .from("platform_settings")
      .select("value")
      .eq("key", "factures_electroniques_actives")
      .maybeSingle();
    const switchOpen = open?.value === true;
    const { data: connection } = await admin
      .from("einvoice_connections")
      .select("artisan_id, status, last_sync_at, last_invoice_id, company_number")
      .eq("artisan_id", artisan.id)
      .maybeSingle();

    if (body.action === "disconnect") {
      if (!connection) return json({ status: "ok" });
      await revokeTokens(admin, artisan.id);
      await admin
        .from("einvoice_connections")
        .update({
          status: "deliee",
          disconnected_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("artisan_id", artisan.id);
      return json({ status: "ok" });
    }

    if (!switchOpen) return json({ status: "closed" }, 403);
    if (!superPdpConfigured()) return json({ status: "unavailable" }, 503);
    if (!artisan.logiciel && !["valide", "suspendu"].includes(artisan.status))
      return json({ status: "not_validated" }, 403);

    if (body.action === "start") {
      const { verifier, challenge } = await pkcePair();
      const state = base64Url(crypto.getRandomValues(new Uint8Array(32)));
      const { error } = await admin.from("einvoice_oauth_states").insert({
        state_hash: await sha256Hex(state),
        artisan_id: artisan.id,
        user_id: user.id,
        code_verifier_enc: await seal(verifier),
        return_origin: returnOrigin(body.origin),
        from_app: body.app === true,
      });
      if (error) return json({ status: "unavailable" }, 503);
      const url = superPdpAuthorizeUrl({
        clientId: env("SUPERPDP_CLIENT_ID"),
        redirectUri: superPdpRedirectUri(),
        state,
        codeChallenge: challenge,
        env: superPdpEnv(),
        email: user.email,
        siren: sirenOfSiret(artisan.siret),
      });
      return json({ status: "ok", url });
    }

    if (!connection || !einvoiceConnectionActive(connection.status as EInvoiceConnectionStatus)) {
      return json({ status: "not_connected" }, 409);
    }

    if (body.action === "sync") {
      if (!einvoiceSyncDue(connection.last_sync_at, new Date(), true)) {
        return json({ status: "recent", minutes: EINVOICE_MANUAL_SYNC_MINUTES });
      }
      const result = await syncConnection(admin, connection);
      return json({ status: result.status, received: result.received });
    }

    if (body.action === "receive_here") {
      const entry = einvoiceDirectoryEntry(superPdpEnv(), connection.company_number ?? "");
      if (!entry) return json({ status: "invalid" }, 400);
      try {
        const access = await accessToken(admin, artisan.id);
        await createDirectoryEntry(access, entry);
        await admin
          .from("einvoice_connections")
          .update({ keep_elsewhere: false })
          .eq("artisan_id", artisan.id);
        const status = await refreshConnection(admin, artisan.id, access);
        return json({ status });
      } catch (error) {
        const code = error instanceof SuperPdpError ? error.code : "erreur";
        console.warn(`einvoice-connect : adresse impossible (${code})`);
        return json({ status: "unavailable", code }, 502);
      }
    }

    return json({ status: "invalid" }, 400);
  }),
);
