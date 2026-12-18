// Edge Function superpdp-oauth (lot 120, F-313, ADR 0504) : retour de SUPER PDP après
// l'autorisation (adresse enregistrée chez SUPER PDP). Échange le code (PKCE), garde les jetons
// chiffrés, relit l'état chez SUPER PDP, puis renvoie le patron vers Mon entreprise (site ou appli).
// Appel du navigateur sans session MENAO : l'état aléatoire (30 minutes, à usage unique) fait foi.
import { appReturnUrl } from "../../../packages/core/src/app-return.ts";
import {
  EINVOICE_OAUTH_STATE_MINUTES,
  einvoiceCompanyMatches,
} from "../../../packages/core/src/einvoice-connection.ts";
import { adminClient } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import {
  SuperPdpError,
  exchangeCode,
  fetchCompany,
  refreshConnection,
  revokeRefreshToken,
  saveTokens,
  sha256Hex,
  superPdpEnv,
  syncConnection,
  unseal,
} from "../_shared/superpdp.ts";

function redirect(url: string): Response {
  return new Response(null, {
    status: 302,
    headers: { Location: url, "Cache-Control": "no-store" },
  });
}

function fallbackOrigin(): string {
  return (env("SITE_URLS").split(",")[0] ?? "").trim().replace(/\/$/, "");
}

Deno.serve(async (req) => {
  if (req.method !== "GET") return new Response(null, { status: 405 });
  const params = new URL(req.url).searchParams;
  const state = params.get("state") ?? "";
  const code = params.get("code") ?? "";
  const admin = adminClient();

  if (!/^[A-Za-z0-9_-]{20,100}$/.test(state))
    return redirect(`${fallbackOrigin()}/pro/entreprise?fe=erreur`);
  // Usage unique : la demande est retirée aussitôt lue.
  const { data: pending } = await admin
    .from("einvoice_oauth_states")
    .delete()
    .eq("state_hash", await sha256Hex(state))
    .select("artisan_id, user_id, code_verifier_enc, return_origin, from_app, created_at")
    .maybeSingle();
  if (!pending) return redirect(`${fallbackOrigin()}/pro/entreprise?fe=expire`);

  const back = (outcome: "retour" | "annule" | "erreur" | "expire" | "autre_siren") =>
    redirect(
      pending.from_app
        ? appReturnUrl(pending.return_origin, {
            screen: "pro-mon-entreprise",
            id: pending.artisan_id,
            state:
              outcome === "autre_siren" ? "facture_electronique_siren" : "facture_electronique",
          })
        : `${pending.return_origin}/pro/entreprise?fe=${outcome}`,
    );

  const age = Date.now() - new Date(pending.created_at).getTime();
  if (age > EINVOICE_OAUTH_STATE_MINUTES * 60_000) return back("expire");
  if (params.get("error") || !/^[A-Za-z0-9._~+/=-]{1,2000}$/.test(code)) return back("annule");

  try {
    const tokens = await exchangeCode(code, await unseal(pending.code_verifier_enc));
    // L'entreprise autorisée doit être celle de la fiche (SIREN du SIRET vérifié) : sinon l'accès
    // est rendu aussitôt et rien n'est enregistré (un raccordement existant reste tel quel).
    const [company, { data: artisan }] = await Promise.all([
      fetchCompany(tokens.access_token),
      admin.from("artisans").select("siret").eq("id", pending.artisan_id).maybeSingle(),
    ]);
    if (!einvoiceCompanyMatches(superPdpEnv(), company.number, artisan?.siret)) {
      if (tokens.refresh_token) await revokeRefreshToken(tokens.refresh_token);
      console.warn("superpdp-oauth : entreprise différente de la fiche, raccordement refusé");
      return back("autre_siren");
    }
    const now = new Date().toISOString();
    // Une seule entreprise par raccordement ; un nouveau raccordement repart de zéro chez SUPER PDP.
    const { data: previous } = await admin
      .from("einvoice_connections")
      .select("company_id")
      .eq("artisan_id", pending.artisan_id)
      .maybeSingle();
    const { error } = await admin.from("einvoice_connections").upsert({
      artisan_id: pending.artisan_id,
      env: superPdpEnv(),
      status: "en_cours",
      connected_by: pending.user_id,
      connected_at: now,
      disconnected_at: null,
      last_error: null,
      last_error_at: null,
      updated_at: now,
    });
    if (error) throw new SuperPdpError("enregistrement");
    await saveTokens(admin, pending.artisan_id, tokens);
    const status = await refreshConnection(admin, pending.artisan_id, tokens.access_token);
    // Autre entreprise que la précédente : la relève repart du début.
    const { data: current } = await admin
      .from("einvoice_connections")
      .select("company_id, last_invoice_id")
      .eq("artisan_id", pending.artisan_id)
      .single();
    if (previous && previous.company_id !== current?.company_id) {
      await admin
        .from("einvoice_connections")
        .update({ last_invoice_id: 0 })
        .eq("artisan_id", pending.artisan_id);
    }
    if (status !== "refusee") {
      await syncConnection(admin, {
        artisan_id: pending.artisan_id,
        last_invoice_id:
          previous && previous.company_id !== current?.company_id
            ? 0
            : Number(current?.last_invoice_id ?? 0),
      });
    }
    return back("retour");
  } catch (error) {
    const reason = error instanceof SuperPdpError ? error.code : "erreur";
    console.warn(`superpdp-oauth : raccordement impossible (${reason})`);
    return back("erreur");
  }
});
