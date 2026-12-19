// Envoi des factures aux clients professionnels par SUPER PDP (lot 122, F-317, ADR 0506).
// Appelé par la relève (einvoice-sync) pour une entreprise reliée : chaque facture à un client avec
// SIREN, émise depuis la liaison, part en Factur-X (PDF habituel + données EN 16931) vers l'adresse
// du client dans l'annuaire ; les statuts officiels sont relus ; « Encaissée » est renvoyé au
// paiement. Rien n'est journalisé hors codes courts (CLAUDE.md règle 11).
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EINVOICE_EMISSION_MAX_ATTEMPTS,
  EINVOICE_EMISSION_MAX_PER_SYNC,
  clientSiren,
  einvoiceRecipient,
  emissionExternalId,
  emissionNote,
  emissionReasonCode,
  emissionStateOf,
  encaisseeEvent,
  enInvoiceOf,
  nextEmissionState,
  type EInvoiceEmissionState,
  type EmissionDocument,
  emissionValidationCode,
} from "../../../packages/core/src/einvoice-emission.ts";
import { superPdpErrorCode } from "../../../packages/core/src/einvoice-connection.ts";
import type { InvoiceDocument } from "../../../packages/documents/src/invoice-data.ts";
import { invoicePdfBytes } from "./invoice-pdf.ts";
import { api, apiJson, SuperPdpError, superPdpEnv } from "./superpdp.ts";

type Connection = {
  artisan_id: string;
  connected_at: string;
  directory_identifier: string | null;
  emission_event_cursor: number;
};
type OutboxRow = {
  invoice_id: string;
  document: unknown;
  pdf_path: string | null;
  attempts: number;
  last_error: string | null;
};
export type SentInvoice = {
  id?: number;
  external_id?: string;
  events?: { status_code?: string }[];
};
type EventRow = {
  id: number;
  invoice_id: number;
  status_code: string;
  details?: unknown;
};

/** Date de Paris (AAAA-MM-JJ) d'un instant. */
function parisDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

/** État de l'envoi d'une facture (une ligne par facture). */
async function record(
  admin: SupabaseClient,
  artisanId: string,
  invoiceId: string,
  values: Record<string, unknown>,
): Promise<void> {
  await admin.from("einvoice_emissions").upsert(
    { invoice_id: invoiceId, artisan_id: artisanId, ...values },
    {
      onConflict: "invoice_id",
    },
  );
}

/** Facture déjà déposée lors d'un essai interrompu (réponse perdue) : retrouvée par son identifiant. */
export async function findSent(token: string, externalId: string): Promise<SentInvoice | null> {
  const page = await apiJson<{ data?: SentInvoice[] }>(
    token,
    "/v1.beta/invoices?direction=out&order=desc&limit=100",
  );
  return (
    (Array.isArray(page.data) ? page.data : []).find((i) => i.external_id === externalId) ?? null
  );
}

/** Adresse du client dans l'annuaire (null : pas de plateforme) ; une recherche par SIREN. */
export async function lookup(
  token: string,
  siren: string,
  cache: Map<string, string | null>,
): Promise<string | null> {
  if (cache.has(siren)) return cache.get(siren)!;
  const env = superPdpEnv();
  let entries: { identifier?: unknown; is_active?: unknown }[] = [];
  if (env === "production") {
    const page = await apiJson<{ data?: typeof entries }>(
      token,
      `/v1.beta/french_directory/entries?number=${siren}`,
    );
    entries = Array.isArray(page.data) ? page.data : [];
  }
  const recipient = einvoiceRecipient(env, siren, entries);
  cache.set(siren, recipient);
  return recipient;
}

/**
 * Factur-X (PDF habituel + données EN 16931) puis dépôt chez SUPER PDP, avec l'identifiant
 * externe (idempotence). Refus du validateur : `{ ok: false, code }`. Erreur passagère : noté par
 * `onTransient`, puis SuperPdpError (la relève s'arrête et reprendra).
 */
export async function depositFacturX(
  token: string,
  pdf: Uint8Array<ArrayBuffer>,
  enInvoice: unknown,
  externalId: string,
  onTransient: (code: string) => Promise<void>,
): Promise<{ ok: true; invoice: SentInvoice } | { ok: false; code: string }> {
  const form = new FormData();
  form.append("pdf", new Blob([pdf], { type: "application/pdf" }), "facture.pdf");
  form.append(
    "invoice",
    new Blob([JSON.stringify(enInvoice)], { type: "application/json" }),
    "facture.json",
  );
  const converted = await api(token, "/v1.beta/invoices/convert?from=en16931&to=factur-x", {
    method: "POST",
    body: form,
    headers: { Accept: "application/pdf" },
  });
  if (converted.status === 400) {
    const body = await converted.json().catch(() => null);
    return { ok: false, code: emissionValidationCode(body?.message) };
  }
  if (!converted.ok) {
    await converted.body?.cancel();
    await onTransient(superPdpErrorCode(converted.status));
    throw new SuperPdpError(superPdpErrorCode(converted.status), converted.status);
  }
  const facturX = new Uint8Array(await converted.arrayBuffer());

  let sent: Response;
  try {
    sent = await api(token, `/v1.beta/invoices?external_id=${encodeURIComponent(externalId)}`, {
      method: "POST",
      body: facturX,
      headers: { "Content-Type": "application/pdf" },
    });
  } catch (error) {
    await onTransient("reseau");
    throw error;
  }
  if (sent.status === 400) {
    const body = await sent.json().catch(() => null);
    return { ok: false, code: emissionValidationCode(body?.message) };
  }
  if (!sent.ok) {
    await sent.body?.cancel();
    await onTransient(superPdpErrorCode(sent.status));
    throw new SuperPdpError(superPdpErrorCode(sent.status), sent.status);
  }
  return { ok: true, invoice: (await sent.json()) as SentInvoice };
}

/** Une facture : annuaire, Factur-X, dépôt. Une erreur passagère arrête la série (SuperPdpError). */
async function sendOne(
  admin: SupabaseClient,
  token: string,
  connection: Connection,
  row: OutboxRow,
  cache: Map<string, string | null>,
): Promise<void> {
  const artisanId = connection.artisan_id;
  const doc = row.document as EmissionDocument & InvoiceDocument;
  const siren = clientSiren(doc?.client?.siren);
  if (!siren) return;
  const externalId = emissionExternalId(row.invoice_id);

  // Réponse perdue lors d'un essai précédent : la facture est peut-être déjà partie.
  if (row.attempts > 0 && (row.last_error === "reseau" || row.last_error === "plateforme")) {
    const found = await findSent(token, externalId);
    if (found?.id) {
      await record(admin, artisanId, row.invoice_id, {
        state: "deposee",
        platform_invoice_id: found.id,
        last_error: null,
        sent_at: new Date().toISOString(),
      });
      return;
    }
  }

  const recipient = await lookup(token, siren, cache);
  if (!recipient) {
    await record(admin, artisanId, row.invoice_id, { state: "sans_plateforme", last_error: null });
    return;
  }
  const built = enInvoiceOf(doc, {
    seller: connection.directory_identifier ?? "",
    buyer: recipient,
  });
  if (!built.ok) {
    await record(admin, artisanId, row.invoice_id, {
      state: "en_correction",
      recipient,
      attempts: EINVOICE_EMISSION_MAX_ATTEMPTS,
      last_error: built.reason,
    });
    return;
  }

  // Tentative comptée avant l'envoi : une coupure ne fait pas boucler.
  await record(admin, artisanId, row.invoice_id, {
    state: "a_envoyer",
    recipient,
    attempts: row.attempts + 1,
  });

  // PDF impossible à fabriquer (document incomplet…) : motif visible, nouvel essai à la relève.
  let pdf: Uint8Array<ArrayBuffer>;
  try {
    pdf = await invoicePdfBytes(admin, { ...doc, pdf_path: row.pdf_path });
  } catch {
    await record(admin, artisanId, row.invoice_id, { last_error: "pdf" });
    return;
  }
  const deposit = await depositFacturX(token, pdf, built.invoice, externalId, (code) =>
    record(admin, artisanId, row.invoice_id, { last_error: code }),
  );
  if (!deposit.ok) {
    await record(admin, artisanId, row.invoice_id, {
      state: "en_correction",
      attempts: EINVOICE_EMISSION_MAX_ATTEMPTS,
      last_error: deposit.code,
    });
    return;
  }
  const invoice = deposit.invoice;
  let state: EInvoiceEmissionState = "deposee";
  for (const event of invoice.events ?? []) state = nextEmissionState(state, event.status_code);
  await record(admin, artisanId, row.invoice_id, {
    state,
    platform_invoice_id: typeof invoice.id === "number" ? invoice.id : null,
    last_error: null,
    sent_at: new Date().toISOString(),
  });
}

/** Statuts des factures envoyées, relus depuis le dernier événement (curseur sur la liaison). */
async function refreshStatuses(
  admin: SupabaseClient,
  token: string,
  connection: Connection,
): Promise<void> {
  const artisanId = connection.artisan_id;
  const { data } = await admin
    .from("einvoice_emissions")
    .select("invoice_id, platform_invoice_id, state")
    .eq("artisan_id", artisanId)
    .not("platform_invoice_id", "is", null);
  const byPlatform = new Map<number, { invoice_id: string; state: EInvoiceEmissionState }>();
  for (const row of (data ?? []) as {
    invoice_id: string;
    platform_invoice_id: number;
    state: EInvoiceEmissionState;
  }[]) {
    byPlatform.set(Number(row.platform_invoice_id), row);
  }
  if (byPlatform.size === 0) return;

  let cursor = Number(connection.emission_event_cursor) || 0;
  for (let page = 0; page < 5; page++) {
    const list = await apiJson<{ data?: EventRow[]; has_after?: boolean }>(
      token,
      `/v1.beta/invoice_events?starting_after_id=${cursor}&limit=500`,
    );
    const events = (Array.isArray(list.data) ? list.data : []).filter(
      (e) => Number.isSafeInteger(e.id) && e.id > cursor,
    );
    const changed = new Map<string, Record<string, unknown>>();
    for (const event of events) {
      cursor = Math.max(cursor, event.id);
      const row = byPlatform.get(event.invoice_id);
      if (!row || !emissionStateOf(event.status_code)) continue;
      const next = nextEmissionState(row.state, event.status_code);
      if (next === row.state) continue;
      row.state = next;
      const values: Record<string, unknown> = { state: next };
      if (next === "refusee" || next === "litige" || next === "suspendue") {
        const details = Array.isArray(event.details) ? event.details : [];
        values.reason_code = emissionReasonCode((details[0] as { reason?: unknown })?.reason);
        values.client_note = emissionNote(details);
      }
      if (next === "encaissee") values.encaissee_sent_at = new Date().toISOString();
      changed.set(row.invoice_id, { ...(changed.get(row.invoice_id) ?? {}), ...values });
    }
    for (const [invoiceId, values] of changed) {
      await admin.from("einvoice_emissions").update(values).eq("invoice_id", invoiceId);
    }
    await admin
      .from("einvoice_connections")
      .update({ emission_event_cursor: cursor })
      .eq("artisan_id", artisanId);
    if (!list.has_after || events.length === 0) return;
  }
}

/** « Encaissée » (fr:212) pour les factures envoyées et payées. */
async function sendCash(admin: SupabaseClient, token: string, artisanId: string): Promise<void> {
  const { data } = await admin.rpc("einvoice_cash_items", { p_artisan_id: artisanId });
  for (const row of (data ?? []) as {
    invoice_id: string;
    platform_invoice_id: number;
    paid_on: string;
    vat_breakdown: { rateBp: number; baseHtCents: number; tvaCents: number }[];
  }[]) {
    const event = encaisseeEvent({
      platformInvoiceId: String(row.platform_invoice_id),
      paidOn: row.paid_on,
      vatBreakdown: Array.isArray(row.vat_breakdown) ? row.vat_breakdown : [],
    });
    if (!event) continue;
    const res = await api(token, "/v1.beta/invoice_events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    });
    await res.body?.cancel();
    if (res.ok) {
      await admin
        .from("einvoice_emissions")
        .update({ state: "encaissee", encaissee_sent_at: new Date().toISOString() })
        .eq("invoice_id", row.invoice_id);
    } else {
      if (res.status === 401) throw new SuperPdpError("jeton", 401);
      await admin
        .from("einvoice_emissions")
        .update({ last_error: superPdpErrorCode(res.status) })
        .eq("invoice_id", row.invoice_id);
      if (res.status === 429 || res.status >= 500) return;
    }
  }
}

/**
 * Une passe d'envoi pour une entreprise reliée. Une panne n'arrête pas la relève : la passe
 * reprend à la suivante (« jeton » est remonté pour que la liaison passe « à reconnecter »).
 */
export async function sendEmissions(
  admin: SupabaseClient,
  artisanId: string,
  token: string,
): Promise<void> {
  const { data: connection } = await admin
    .from("einvoice_connections")
    .select("artisan_id, connected_at, directory_identifier, emission_event_cursor")
    .eq("artisan_id", artisanId)
    .maybeSingle();
  if (!connection) return;
  const c = connection as Connection;
  try {
    const { data: rows } = await admin.rpc("einvoice_outbox", {
      p_artisan_id: artisanId,
      p_since: parisDate(c.connected_at),
      p_limit: EINVOICE_EMISSION_MAX_PER_SYNC,
    });
    const cache = new Map<string, string | null>();
    for (const row of (rows ?? []) as OutboxRow[]) {
      try {
        await sendOne(admin, token, c, row, cache);
      } catch (error) {
        // Plateforme ou réseau : la relève s'arrête et reprendra. Autre erreur : motif visible
        // sur cette facture, les suivantes partent quand même.
        if (error instanceof SuperPdpError) throw error;
        await record(admin, artisanId, row.invoice_id, { last_error: "interne" });
      }
    }
    await refreshStatuses(admin, token, c);
    await sendCash(admin, token, artisanId);
  } catch (error) {
    const code = error instanceof SuperPdpError ? error.code : "erreur";
    console.warn(`superpdp : envoi des factures interrompu (${code})`);
    if (code === "jeton") throw error;
  }
}
