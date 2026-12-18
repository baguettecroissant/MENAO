// Déclaration des ventes aux particuliers (e-reporting) par SUPER PDP (lot 121, F-315, ADR 0505).
// Appelée par la relève (einvoice-sync) pour une entreprise reliée : régime de TVA donné à SUPER
// PDP, ventes et encaissements transmis (identifiant unique : jamais de doublon), états relus.
// Aucune donnée du client n'est transmise (montants et taux seulement) ; rien n'est journalisé hors
// codes courts (CLAUDE.md règle 11).
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EREPORTING_BATCH,
  EREPORTING_MAX_ATTEMPTS,
  EREPORTING_MAX_PER_SYNC,
  b2cPaymentPayload,
  b2cTransactionPayload,
  ereportingDeclarationStatus,
  ereportingFrom,
  ereportingPaymentsRequired,
  ereportingStarted,
  parseEReportingItem,
  superPdpVatRegime,
  type ArtisanVatRegime,
  type EReportingItem,
} from "../../../packages/core/src/einvoice-ereporting.ts";
import { superPdpErrorCode } from "../../../packages/core/src/einvoice-connection.ts";
import { env } from "./env.ts";
import { api, apiJson, SuperPdpError } from "./superpdp.ts";

type Sent = { id?: number; external_id?: string; status?: string };
type Declaration = {
  id: number;
  kind: string;
  end_period: string;
  events?: { status_code?: string; created_at?: string }[];
};

function parisToday(now = new Date()): string {
  return new Intl.DateTimeFormat("fr-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

const DATA_STATUSES = new Set(["pending", "to_send", "sent", "error"]);

/** Un lot envoyé à SUPER PDP ; null si refusé (code dans l'erreur), les éléments acceptés sinon. */
async function post(token: string, path: string, data: unknown[]): Promise<Sent[]> {
  const res = await api(token, path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data }),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new SuperPdpError(superPdpErrorCode(res.status), res.status);
  }
  const body = (await res.json()) as { data?: Sent[] };
  return Array.isArray(body.data) ? body.data : [];
}

/** Régime de TVA chez SUPER PDP : envoyé à la première transmission, puis s'il change. */
async function pushVatRegime(
  admin: SupabaseClient,
  artisanId: string,
  token: string,
  regime: ArtisanVatRegime | null,
  debits: boolean,
  pushed: string | null,
): Promise<boolean> {
  const body = superPdpVatRegime(regime, debits);
  if (!body) return false;
  const key = `${body.vat_regime}:${body.has_vat_on_debits}`;
  if (key === pushed) return true;
  await apiJson(token, "/v1.beta/companies", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await admin.from("einvoice_connections").update({ vat_pushed: key }).eq("artisan_id", artisanId);
  return true;
}

async function record(
  admin: SupabaseClient,
  artisanId: string,
  items: EReportingItem[],
  invoiceOf: Map<string, string | null>,
  result: { sent: Sent[] } | { error: string },
  attempts: Map<string, number>,
) {
  const now = new Date().toISOString();
  const byExternal = new Map(
    "sent" in result ? result.sent.map((s) => [String(s.external_id ?? ""), s]) : [],
  );
  // Réponse sans l'identifiant MENAO (encaissements) : dans l'ordre d'envoi, si elle est complète.
  const inOrder = "sent" in result && result.sent.length === items.length ? result.sent : null;
  const rows = items.map((item, index) => {
    const base = {
      artisan_id: artisanId,
      external_id: item.externalId,
      kind: item.kind,
      invoice_id: invoiceOf.get(item.externalId) ?? null,
      report_date: item.date,
    };
    if ("error" in result) {
      return {
        ...base,
        attempts: (attempts.get(item.externalId) ?? 0) + 1,
        last_error: result.error.slice(0, 40),
      };
    }
    const s = byExternal.get(item.externalId) ?? inOrder?.[index];
    return {
      ...base,
      platform_id: typeof s?.id === "number" ? s.id : null,
      data_status: s?.status && DATA_STATUSES.has(s.status) ? s.status : "pending",
      sent_at: now,
      attempts: (attempts.get(item.externalId) ?? 0) + 1,
      last_error: null,
    };
  });
  if (rows.length) {
    await admin.from("einvoice_reports").upsert(rows, { onConflict: "artisan_id,external_id" });
  }
}

/**
 * Envoie un lot ; s'il est refusé (requête invalide), chaque élément est renvoyé seul pour isoler
 * celui qui pose problème. Une panne de la plateforme (429, 5xx) arrête la transmission.
 */
async function sendBatch(
  admin: SupabaseClient,
  artisanId: string,
  token: string,
  kind: "transaction" | "payment",
  items: EReportingItem[],
  payments: boolean,
  invoiceOf: Map<string, string | null>,
  attempts: Map<string, number>,
): Promise<boolean> {
  const path = kind === "transaction" ? "/v1.beta/b2c_transactions" : "/v1.beta/b2c_payments";
  const payload = (item: EReportingItem) =>
    kind === "transaction" ? b2cTransactionPayload(item, payments) : b2cPaymentPayload(item);
  try {
    const sent = await post(token, path, items.map(payload));
    await record(admin, artisanId, items, invoiceOf, { sent }, attempts);
    return true;
  } catch (error) {
    const code = error instanceof SuperPdpError ? error.code : "erreur";
    if (code !== "requete" || items.length === 1) {
      await record(admin, artisanId, items, invoiceOf, { error: code }, attempts);
      return code === "requete";
    }
    for (const item of items) {
      const ok = await sendBatch(
        admin,
        artisanId,
        token,
        kind,
        [item],
        payments,
        invoiceOf,
        attempts,
      );
      if (!ok) return false;
    }
    return true;
  }
}

/**
 * États des éléments transmis (une page par sorte, les plus récents), retrouvés par l'identifiant
 * SUPER PDP ou, à défaut, par l'identifiant MENAO (l'identifiant SUPER PDP est alors noté).
 */
async function refreshStatuses(admin: SupabaseClient, artisanId: string, token: string) {
  const { data: open } = await admin
    .from("einvoice_reports")
    .select("external_id, kind, platform_id, data_status")
    .eq("artisan_id", artisanId)
    .not("sent_at", "is", null)
    .or("data_status.is.null,data_status.neq.sent")
    .limit(500);
  if (!open?.length) return;
  for (const kind of ["transaction", "payment"] as const) {
    const wanted = open.filter((r) => r.kind === kind);
    if (!wanted.length) continue;
    const path = kind === "transaction" ? "b2c_transactions" : "b2c_payments";
    const page = await apiJson<{ data?: Sent[] }>(
      token,
      `/v1.beta/${path}?order=desc&limit=100${kind === "payment" ? "&role_code=SE" : ""}`,
    );
    const list = page.data ?? [];
    const byId = new Map(list.map((s) => [s.id, s]));
    const byExternal = new Map(list.map((s) => [String(s.external_id ?? ""), s]));
    for (const row of wanted) {
      const found =
        (row.platform_id !== null ? byId.get(Number(row.platform_id)) : undefined) ??
        byExternal.get(row.external_id);
      if (!found) continue;
      const next = found.status && DATA_STATUSES.has(found.status) ? found.status : null;
      const id = typeof found.id === "number" ? found.id : null;
      if (next === row.data_status && (id === null || id === Number(row.platform_id))) continue;
      await admin
        .from("einvoice_reports")
        .update({
          ...(next ? { data_status: next } : {}),
          ...(id !== null ? { platform_id: id } : {}),
        })
        .eq("artisan_id", artisanId)
        .eq("external_id", row.external_id);
    }
  }
}

/** Dernière déclaration au fisc faite par SUPER PDP (ventes ou encaissements). */
async function refreshDeclaration(admin: SupabaseClient, artisanId: string, token: string) {
  const page = await apiJson<{ data?: Declaration[] }>(
    token,
    "/v1.beta/ereportings?role_code=SE&order=desc&limit=5",
  );
  const latest = (page.data ?? [])
    .map((d) => ({ d, status: ereportingDeclarationStatus(d.events ?? []) }))
    .filter((x) => x.status !== null);
  if (!latest.length) return;
  // Un refus sur l'une des déclarations récentes l'emporte : l'équipe corrige.
  const pick = latest.find((x) => x.status === "refusee") ?? latest[0]!;
  const at =
    (pick.d.events ?? [])
      .map((e) => e.created_at ?? "")
      .sort()
      .at(-1) || null;
  await admin
    .from("einvoice_connections")
    .update({
      last_declaration_status: pick.status,
      last_declaration_period_end: pick.d.end_period,
      last_declaration_at: at,
    })
    .eq("artisan_id", artisanId);
}

/**
 * Transmission des ventes aux particuliers pour une entreprise reliée, si MENAO est le déclarant
 * et la date de départ passée. Ne lève pas : une erreur est notée sur la liaison.
 */
export async function sendEReporting(
  admin: SupabaseClient,
  artisanId: string,
  token: string,
): Promise<void> {
  const { data: c } = await admin
    .from("einvoice_connections")
    .select("env, status, ereporting_by, ereporting_since, vat_pushed")
    .eq("artisan_id", artisanId)
    .maybeSingle();
  if (!c || c.status !== "reliee" || c.ereporting_by !== "menao") return;
  const from = ereportingFrom({
    since: c.ereporting_since,
    override: env("EREPORTING_TEST_FROM"),
    sandbox: c.env === "sandbox",
  });
  if (!ereportingStarted(parisToday(), from)) return;
  try {
    const { data: a } = await admin
      .from("artisans")
      .select("regime_tva, tva_sur_debits")
      .eq("id", artisanId)
      .single();
    const regime = (a?.regime_tva ?? null) as ArtisanVatRegime | null;
    const debits = a?.tva_sur_debits === true;
    // Sans régime confirmé, SUPER PDP ne saurait pas quand déclarer : rien n'est transmis.
    if (!(await pushVatRegime(admin, artisanId, token, regime, debits, c.vat_pushed))) {
      await admin
        .from("einvoice_connections")
        .update({ ereporting_error: "regime_tva", ereporting_error_at: new Date().toISOString() })
        .eq("artisan_id", artisanId);
      return;
    }
    const payments = ereportingPaymentsRequired(regime, debits);
    const { data: rows, error } = await admin.rpc("ereporting_items", {
      p_artisan_id: artisanId,
      p_from: from,
      p_payments: payments,
      p_limit: EREPORTING_MAX_PER_SYNC,
    });
    if (error) throw new SuperPdpError("base");
    const invoiceOf = new Map<string, string | null>();
    const items: EReportingItem[] = [];
    for (const row of (rows ?? []) as Record<string, unknown>[]) {
      const item = parseEReportingItem(row);
      if (!item) continue;
      items.push(item);
      invoiceOf.set(item.externalId, typeof row.invoice_id === "string" ? row.invoice_id : null);
    }
    const attempts = new Map<string, number>();
    if (items.length) {
      const { data: known } = await admin
        .from("einvoice_reports")
        .select("external_id, attempts")
        .eq("artisan_id", artisanId)
        .in(
          "external_id",
          items.map((i) => i.externalId),
        );
      for (const k of known ?? []) attempts.set(k.external_id, Number(k.attempts) || 0);
    }
    // Les ventes d'abord : un encaissement suit sa facture.
    for (const kind of ["transaction", "payment"] as const) {
      const list = items.filter(
        (i) => i.kind === kind && (attempts.get(i.externalId) ?? 0) < EREPORTING_MAX_ATTEMPTS,
      );
      for (let i = 0; i < list.length; i += EREPORTING_BATCH) {
        const ok = await sendBatch(
          admin,
          artisanId,
          token,
          kind,
          list.slice(i, i + EREPORTING_BATCH),
          payments,
          invoiceOf,
          attempts,
        );
        if (!ok) throw new SuperPdpError("plateforme");
      }
    }
    await refreshStatuses(admin, artisanId, token);
    await refreshDeclaration(admin, artisanId, token);
    await admin
      .from("einvoice_connections")
      .update({ ereporting_error: null, ereporting_error_at: null })
      .eq("artisan_id", artisanId);
  } catch (error) {
    const code = error instanceof SuperPdpError ? error.code : "erreur";
    console.warn(`superpdp : e-reporting impossible (${code})`);
    await admin
      .from("einvoice_connections")
      .update({
        ereporting_error: code.slice(0, 40),
        ereporting_error_at: new Date().toISOString(),
      })
      .eq("artisan_id", artisanId);
  }
}
