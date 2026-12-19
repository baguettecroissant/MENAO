// Client SUPER PDP (lot 120, F-313, ADR 0504) : jetons OAuth chiffrés, relève des factures reçues
// et renvoi des statuts. Rien n'est journalisé hors codes courts (CLAUDE.md règle 11) ; aucun
// jeton ne quitte les fonctions serveur.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EINVOICE_STATUS_MAX_ATTEMPTS,
  EINVOICE_SYNC_MAX_INVOICES,
  SUPERPDP_API,
  SUPERPDP_REVOKE_URL,
  SUPERPDP_TOKEN_URL,
  einvoiceConnectionStatus,
  einvoiceStatusEvent,
  superPdpErrorCode,
  superPdpInvoiceId,
  type EInvoiceConnectionStatus,
  type SuperPdpDirectoryEntry,
  type SuperPdpEnv,
  type SuperPdpVerification,
} from "../../../packages/core/src/einvoice-connection.ts";
import { sendEmissions } from "./einvoice-emission.ts";
import { sendEReporting } from "./einvoice-ereporting.ts";
import { ingestEInvoice, notifyReceived } from "./einvoice-ingest.ts";
import { env } from "./env.ts";

export function superPdpEnv(): SuperPdpEnv {
  return env("SUPERPDP_ENV") === "production" ? "production" : "sandbox";
}

export function superPdpConfigured(): boolean {
  return Boolean(env("SUPERPDP_CLIENT_ID") && env("SUPERPDP_CLIENT_SECRET") && tokenKeyRaw());
}

/** Adresse de retour enregistrée chez SUPER PDP (fonction superpdp-oauth). */
export function superPdpRedirectUri(): string {
  return `${env("SUPABASE_URL").replace(/\/$/, "")}/functions/v1/superpdp-oauth`;
}

// ---------------------------------------------------------------------------------------------
// Chiffrement (AES-GCM, clé EINVOICE_TOKEN_KEY : 32 octets en base64)
// ---------------------------------------------------------------------------------------------
function binary(value: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(value.length));
  for (let i = 0; i < value.length; i++) bytes[i] = value.charCodeAt(i);
  return bytes;
}

function tokenKeyRaw(): Uint8Array<ArrayBuffer> | null {
  try {
    const raw = binary(atob(env("EINVOICE_TOKEN_KEY")));
    return raw.length === 32 ? raw : null;
  } catch {
    return null;
  }
}

let cachedKey: Promise<CryptoKey> | null = null;
function tokenKey(): Promise<CryptoKey> {
  const raw = tokenKeyRaw();
  if (!raw) throw new Error("cle_absente");
  cachedKey ??= crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  return cachedKey;
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (value: string) => binary(atob(value));

export async function seal(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await tokenKey(),
    new TextEncoder().encode(plain),
  );
  return `v1.${b64(iv)}.${b64(new Uint8Array(data))}`;
}

export async function unseal(sealed: string): Promise<string> {
  const [version, iv, data] = sealed.split(".");
  if (version !== "v1" || !iv || !data) throw new Error("chiffre_invalide");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: unb64(iv) },
    await tokenKey(),
    unb64(data),
  );
  return new TextDecoder().decode(plain);
}

export function base64Url(bytes: Uint8Array): string {
  return b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Vérificateur PKCE et son défi (S256). */
export async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(48)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64Url(new Uint8Array(digest)) };
}

// ---------------------------------------------------------------------------------------------
// Jetons
// ---------------------------------------------------------------------------------------------
type TokenResponse = { access_token: string; refresh_token?: string; expires_in?: number };

export class SuperPdpError extends Error {
  constructor(
    readonly code: string,
    readonly httpStatus: number | null = null,
  ) {
    super(code);
  }
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  let res: Response;
  try {
    res = await fetch(SUPERPDP_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${btoa(`${env("SUPERPDP_CLIENT_ID")}:${env("SUPERPDP_CLIENT_SECRET")}`)}`,
      },
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new SuperPdpError("reseau");
  }
  if (!res.ok) {
    await res.body?.cancel();
    // invalid_grant (400) ou client refusé (401) : l'accès est perdu, il faut reconnecter.
    const lost = res.status === 400 || res.status === 401;
    throw new SuperPdpError(lost ? "jeton" : superPdpErrorCode(res.status), res.status);
  }
  const body = (await res.json().catch(() => null)) as TokenResponse | null;
  if (!body?.access_token) throw new SuperPdpError("reponse");
  return body;
}

export function exchangeCode(code: string, verifier: string): Promise<TokenResponse> {
  return tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: superPdpRedirectUri(),
    code_verifier: verifier,
  });
}

/** Garde les jetons (chiffrés). Le jeton de renouvellement change à chaque usage. */
export async function saveTokens(
  admin: SupabaseClient,
  artisanId: string,
  tokens: TokenResponse,
  previousRefresh?: string,
): Promise<void> {
  const refresh = tokens.refresh_token ?? previousRefresh;
  if (!refresh) throw new SuperPdpError("reponse");
  const expires = new Date(Date.now() + Math.max(60, (tokens.expires_in ?? 1800) - 60) * 1000);
  const { error } = await admin.from("einvoice_connection_tokens").upsert({
    artisan_id: artisanId,
    refresh_token_enc: await seal(refresh),
    access_token_enc: await seal(tokens.access_token),
    access_expires_at: expires.toISOString(),
    updated_at: new Date().toISOString(),
  });
  if (error) throw new SuperPdpError("enregistrement");
}

/** Jeton d'accès valable : celui gardé s'il vaut encore, sinon renouvelé (et gardé aussitôt). */
export async function accessToken(admin: SupabaseClient, artisanId: string): Promise<string> {
  const { data } = await admin
    .from("einvoice_connection_tokens")
    .select("refresh_token_enc, access_token_enc, access_expires_at")
    .eq("artisan_id", artisanId)
    .maybeSingle();
  if (!data) throw new SuperPdpError("jeton");
  if (
    data.access_token_enc &&
    data.access_expires_at &&
    new Date(data.access_expires_at) > new Date()
  ) {
    return unseal(data.access_token_enc);
  }
  const refresh = await unseal(data.refresh_token_enc);
  const tokens = await tokenRequest({ grant_type: "refresh_token", refresh_token: refresh });
  await saveTokens(admin, artisanId, tokens, refresh);
  return tokens.access_token;
}

/**
 * Jeton de l'application elle-même (client_credentials) : il agit pour l'entreprise qui possède
 * l'application chez SUPER PDP, c'est-à-dire Menao France (lot F, ADR 0507). Gardé en mémoire
 * le temps de l'appel de la fonction, jamais en base.
 */
let platformToken: { value: string; expires: number } | null = null;
export async function platformAccessToken(): Promise<string> {
  if (platformToken && platformToken.expires > Date.now()) return platformToken.value;
  const tokens = await tokenRequest({ grant_type: "client_credentials" });
  platformToken = {
    value: tokens.access_token,
    expires: Date.now() + Math.max(60, (tokens.expires_in ?? 1800) - 60) * 1000,
  };
  return tokens.access_token;
}

/** Révoque un jeton de renouvellement (RFC 7009) ; ignore les erreurs. */
export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  try {
    await fetch(SUPERPDP_REVOKE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${btoa(`${env("SUPERPDP_CLIENT_ID")}:${env("SUPERPDP_CLIENT_SECRET")}`)}`,
      },
      body: new URLSearchParams({ token: refreshToken, token_type_hint: "refresh_token" }),
      signal: AbortSignal.timeout(15_000),
    }).then((res) => res.body?.cancel());
  } catch {
    console.warn("superpdp : révocation impossible");
  }
}

/** Rend l'accès à SUPER PDP (révocation, RFC 7009) ; ignore les erreurs. */
export async function revokeTokens(admin: SupabaseClient, artisanId: string): Promise<void> {
  const { data } = await admin
    .from("einvoice_connection_tokens")
    .select("refresh_token_enc")
    .eq("artisan_id", artisanId)
    .maybeSingle();
  if (data) {
    try {
      await revokeRefreshToken(await unseal(data.refresh_token_enc));
    } catch {
      console.warn("superpdp : révocation impossible");
    }
  }
  await admin.from("einvoice_connection_tokens").delete().eq("artisan_id", artisanId);
}

// ---------------------------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------------------------
export async function api(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${SUPERPDP_API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new SuperPdpError("reseau");
  }
  return res;
}

export async function apiJson<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await api(token, path, init);
  if (!res.ok) {
    await res.body?.cancel();
    throw new SuperPdpError(superPdpErrorCode(res.status), res.status);
  }
  return (await res.json()) as T;
}

type Company = { id: number; number: string; formal_name?: string; trade_name?: string };
type Session = {
  company_verification_status?: SuperPdpVerification;
  user_identity_verification_status?: SuperPdpVerification;
};
type DirectoryEntry = SuperPdpDirectoryEntry & { identifier?: string };

/** Entreprise autorisée chez SUPER PDP (numéro SIREN au format français). */
export async function fetchCompany(token: string): Promise<Company> {
  return await apiJson<Company>(token, "/v1.beta/companies/me");
}

/** État du raccordement relu chez SUPER PDP, et mis à jour dans MENAO. */
export async function refreshConnection(
  admin: SupabaseClient,
  artisanId: string,
  token: string,
): Promise<EInvoiceConnectionStatus> {
  const [company, session, entries] = await Promise.all([
    apiJson<Company>(token, "/v1.beta/companies/me"),
    apiJson<Session>(token, "/v1.beta/oauth2_sessions/me"),
    apiJson<{ data: DirectoryEntry[] }>(token, "/v1.beta/directory_entries"),
  ]);
  const list = Array.isArray(entries.data) ? entries.data : [];
  const status = einvoiceConnectionStatus({
    company: session.company_verification_status,
    user: session.user_identity_verification_status,
    entries: list,
  });
  const active = list.find((e) => e.status === "created" && e.is_replyto !== true);
  const name = (company.trade_name || company.formal_name || "").trim().slice(0, 200);
  const { error } = await admin
    .from("einvoice_connections")
    .update({
      status,
      company_id: company.id,
      company_number: /^[0-9]{9}$/.test(company.number ?? "") ? company.number : null,
      company_name: name || null,
      directory_identifier: active?.identifier?.slice(0, 80) ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("artisan_id", artisanId);
  if (error) throw new SuperPdpError("enregistrement");
  return status;
}

/** « Recevoir dans MENAO » : crée l'adresse de réception (transfert depuis une autre plateforme). */
export async function createDirectoryEntry(
  token: string,
  entry: { directory: "ppf"; identifier: string },
): Promise<void> {
  const res = await api(token, "/v1.beta/directory_entries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(entry),
  });
  await res.body?.cancel();
  if (!res.ok) throw new SuperPdpError(superPdpErrorCode(res.status), res.status);
}

type InvoiceOverview = { id: number; direction: "in" | "out" };

/**
 * Relève les factures reçues depuis la dernière (identifiants strictement croissants) : chacune
 * passe par la réception du lot C. Le curseur n'avance que sur une issue définitive ; une erreur
 * passagère arrête la relève, reprise à la suivante.
 */
async function pullInvoices(
  admin: SupabaseClient,
  artisanId: string,
  token: string,
  cursor: number,
): Promise<{ cursor: number; received: { signedTotalCents: number; supplier: string }[] }> {
  const received: { signedTotalCents: number; supplier: string }[] = [];
  let handled = 0;
  for (;;) {
    const page = await apiJson<{ data: InvoiceOverview[]; has_after: boolean }>(
      token,
      `/v1.beta/invoices?direction=in&order=asc&limit=25&starting_after_id=${cursor}`,
    );
    const invoices = (Array.isArray(page.data) ? page.data : []).filter(
      (invoice) => superPdpInvoiceId(invoice.id) !== null && invoice.id > cursor,
    );
    for (const invoice of invoices) {
      if (handled >= EINVOICE_SYNC_MAX_INVOICES) return { cursor, received };
      const res = await api(token, `/v1.beta/invoices/${invoice.id}?format=original`, {
        headers: { Accept: "application/pdf, application/xml" },
      });
      if (!res.ok) {
        await res.body?.cancel();
        throw new SuperPdpError(superPdpErrorCode(res.status), res.status);
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      const outcome = await ingestEInvoice(admin, {
        artisanId,
        platform: "superpdp",
        platformInvoiceId: String(invoice.id),
        bytes,
      });
      // À retenter (boîte pleine, panne de stockage, interrupteur fermé) : on s'arrête là.
      if (
        outcome.status === "erreur" ||
        outcome.status === "boite_pleine" ||
        outcome.status === "fermee"
      ) {
        return { cursor, received };
      }
      if (outcome.status === "nouvelle") received.push(outcome);
      cursor = invoice.id;
      handled++;
      await admin
        .from("einvoice_connections")
        .update({ last_invoice_id: cursor })
        .eq("artisan_id", artisanId);
    }
    if (!page.has_after || invoices.length === 0) return { cursor, received };
  }
}

type PendingStatus = {
  id: string;
  platform_invoice_id: string;
  status_to_send: "recue" | "refusee";
  refusal_reason: string | null;
  refusal_note: string | null;
  status_attempts: number;
};

/** Renvoie les statuts en attente (« Prise en charge », « Refusée ») ; retentés à la relève suivante. */
async function sendStatuses(
  admin: SupabaseClient,
  artisanId: string,
  token: string,
): Promise<void> {
  const { data } = await admin
    .from("received_einvoices")
    .select(
      "id, platform_invoice_id, status_to_send, refusal_reason, refusal_note, status_attempts",
    )
    .eq("artisan_id", artisanId)
    .eq("platform", "superpdp")
    .not("status_to_send", "is", null)
    .lt("status_attempts", EINVOICE_STATUS_MAX_ATTEMPTS)
    .order("created_at")
    .limit(50);
  for (const row of (data ?? []) as PendingStatus[]) {
    const send = async (fallback: boolean) => {
      const event = einvoiceStatusEvent({
        platformInvoiceId: row.platform_invoice_id,
        status: row.status_to_send,
        reason: row.refusal_reason,
        note: row.refusal_note,
        fallback,
      });
      if (!event) return 422;
      const res = await api(token, "/v1.beta/invoice_events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
      });
      await res.body?.cancel();
      return res.status;
    };
    let status = await send(false);
    // Code motif refusé par la plateforme : renvoi avec « AUTRE » et la note.
    if (status === 400 && row.status_to_send === "refusee") status = await send(true);
    if (status >= 200 && status < 300) {
      // Seulement si le statut à renvoyer n'a pas changé entre-temps.
      await admin
        .from("received_einvoices")
        .update({
          status_to_send: null,
          status_sent_at: new Date().toISOString(),
          status_error: null,
        })
        .eq("id", row.id)
        .eq("status_to_send", row.status_to_send);
    } else {
      if (status === 401) throw new SuperPdpError("jeton", 401);
      await admin
        .from("received_einvoices")
        .update({
          status_attempts: row.status_attempts + 1,
          status_error: superPdpErrorCode(status),
        })
        .eq("id", row.id);
      if (status === 429 || status >= 500) return;
    }
  }
}

/**
 * Une relève complète pour une entreprise : état chez SUPER PDP, factures, statuts. Jeton refusé
 * → « à reconnecter » (les factures restent chez SUPER PDP). Renvoie l'état ou le code d'erreur.
 */
export async function syncConnection(
  admin: SupabaseClient,
  connection: { artisan_id: string; last_invoice_id: number },
): Promise<{ status: string; received: number }> {
  const artisanId = connection.artisan_id;
  const now = new Date().toISOString();
  try {
    const token = await accessToken(admin, artisanId);
    const state = await refreshConnection(admin, artisanId, token);
    let received: { signedTotalCents: number; supplier: string }[] = [];
    if (state !== "refusee") {
      const pulled = await pullInvoices(
        admin,
        artisanId,
        token,
        Number(connection.last_invoice_id) || 0,
      );
      received = pulled.received;
      await sendStatuses(admin, artisanId, token);
    }
    // Ventes aux particuliers (lot D) : seulement reliée ; une panne n'arrête pas la relève.
    if (state === "reliee") await sendEReporting(admin, artisanId, token);
    // Factures aux clients pros (lot E) : même règle.
    if (state === "reliee") await sendEmissions(admin, artisanId, token);
    await admin
      .from("einvoice_connections")
      .update({ last_sync_at: now, last_error: null, last_error_at: null })
      .eq("artisan_id", artisanId);
    await notifyReceived(admin, artisanId, received);
    return { status: state, received: received.length };
  } catch (error) {
    const code = error instanceof SuperPdpError ? error.code : "erreur";
    console.warn(`superpdp : relève impossible (${code})`);
    const lost = code === "jeton" || code === "acces";
    await admin
      .from("einvoice_connections")
      .update({
        last_sync_at: now,
        last_error: code,
        last_error_at: now,
        ...(lost ? { status: "a_reconnecter" } : {}),
      })
      .eq("artisan_id", artisanId);
    if (lost) await admin.from("einvoice_connection_tokens").delete().eq("artisan_id", artisanId);
    return { status: lost ? "a_reconnecter" : "erreur", received: 0 };
  }
}
