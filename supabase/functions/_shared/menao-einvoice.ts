// Factures de MENAO lui-même par SUPER PDP (lot 123, lot F, F-319, ADR 0507). Appelé par la relève
// (einvoice-sync) quand l'interrupteur `factures_menao_actives` est ouvert, avec le jeton de
// l'application (Menao France) :
//  - factures et avoirs Stripe gardés par le webhook → Factur-X (PDF de Stripe + EN 16931) déposé
//    vers l'adresse de l'artisan dans l'annuaire ; statuts relus ; « Encaissée » au paiement ;
//  - factures reçues des fournisseurs → rangées dans l'admin, « Prise en charge » renvoyée seule.
// Rien n'est journalisé hors codes courts (CLAUDE.md règle 11).
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EINVOICE_EMISSION_MAX_ATTEMPTS,
  clientSiren,
  emissionNote,
  emissionReasonCode,
  emissionStateOf,
  encaisseeEvent,
  enInvoiceOf,
  nextEmissionState,
  type EInvoiceEmissionState,
} from "../../../packages/core/src/einvoice-emission.ts";
import {
  EINVOICE_STATUS_MAX_ATTEMPTS,
  einvoiceStatusEvent,
  superPdpErrorCode,
  superPdpInvoiceId,
  type SuperPdpDirectoryEntry,
} from "../../../packages/core/src/einvoice-connection.ts";
import {
  EInvoiceError,
  einvoicePieceColumns,
  einvoiceRecord,
} from "../../../packages/core/src/einvoice.ts";
import { detectFileType } from "../../../packages/core/src/files.ts";
import {
  MENAO_EINVOICE_MAX_PER_SYNC,
  menaoEmissionDocument,
  menaoExternalId,
  type MenaoBuyer,
  type MenaoInvoiceSnapshot,
  type MenaoSeller,
} from "../../../packages/core/src/menao-einvoice.ts";
import { depositFacturX, findSent, lookup } from "./einvoice-emission.ts";
import { EINVOICE_MAX_BYTES, readEInvoiceFile } from "./einvoice-ingest.ts";
import { api, apiJson, platformAccessToken, SuperPdpError } from "./superpdp.ts";

type Account = {
  company_number: string | null;
  directory_identifier: string | null;
  event_cursor: number;
  invoice_cursor: number;
};
type OutboxRow = {
  id: string;
  stripe_id: string;
  kind: string;
  snapshot: MenaoInvoiceSnapshot;
  attempts: number;
  last_error: string | null;
  buyer: MenaoBuyer | null;
  buyer_directory: string | null;
  credited: { numero: string; issued_on: string } | null;
};
type EventRow = { id: number; invoice_id: number; status_code: string; details?: unknown };
type Company = { id: number; number: string; formal_name?: string; trade_name?: string };

const BUCKET = "menao-einvoices";

async function setAccount(admin: SupabaseClient, values: Record<string, unknown>): Promise<void> {
  await admin
    .from("menao_einvoice_account")
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("id", true);
}

async function record(admin: SupabaseClient, id: string, values: Record<string, unknown>) {
  await admin.from("menao_invoices_out").update(values).eq("id", id);
}

/** Entreprise du jeton (Menao France) et son adresse de réception dans l'annuaire. */
async function refreshAccount(admin: SupabaseClient, token: string): Promise<Account> {
  const [company, entries] = await Promise.all([
    apiJson<Company>(token, "/v1.beta/companies/me"),
    apiJson<{ data?: (SuperPdpDirectoryEntry & { identifier?: string })[] }>(
      token,
      "/v1.beta/directory_entries",
    ),
  ]);
  const list = Array.isArray(entries.data) ? entries.data : [];
  const active = list.find((e) => e.status === "created" && e.is_replyto !== true);
  const name = (company.trade_name || company.formal_name || "").trim().slice(0, 200);
  const number = /^[0-9]{9}$/.test(company.number ?? "") ? company.number : null;
  await setAccount(admin, {
    company_id: Number.isSafeInteger(company.id) ? company.id : null,
    company_number: number,
    company_name: name || null,
    directory_identifier: active?.identifier?.slice(0, 80) ?? null,
  });
  const { data } = await admin
    .from("menao_einvoice_account")
    .select("company_number, directory_identifier, event_cursor, invoice_cursor")
    .eq("id", true)
    .single();
  return data as Account;
}

/** PDF de la facture Stripe (lien hébergé chez Stripe seulement), ou null. */
async function stripePdf(url: string | null): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!url) return null;
  let host: string;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    host = parsed.hostname;
  } catch {
    return null;
  }
  if (host !== "stripe.com" && !host.endsWith(".stripe.com")) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > EINVOICE_MAX_BYTES || detectFileType(bytes) !== "pdf") return null;
    return bytes;
  } catch {
    return null;
  }
}

/** Une facture Stripe : annuaire, Factur-X, dépôt. Une erreur passagère arrête la série. */
async function sendOne(
  admin: SupabaseClient,
  token: string,
  account: Account & { company_number: string; directory_identifier: string },
  seller: MenaoSeller,
  row: OutboxRow,
  cache: Map<string, string | null>,
): Promise<void> {
  const externalId = menaoExternalId(row.stripe_id);
  // Réponse perdue lors d'un essai précédent : la facture est peut-être déjà partie.
  if (row.attempts > 0 && (row.last_error === "reseau" || row.last_error === "plateforme")) {
    const found = await findSent(token, externalId);
    if (found?.id) {
      await record(admin, row.id, {
        state: "deposee",
        platform_invoice_id: found.id,
        last_error: null,
        sent_at: new Date().toISOString(),
      });
      return;
    }
  }

  const siren = clientSiren(row.buyer?.siren);
  if (!row.buyer || !siren) {
    await record(admin, row.id, {
      state: "en_correction",
      attempts: EINVOICE_EMISSION_MAX_ATTEMPTS,
      last_error: "siren_client",
    });
    return;
  }
  const recipient = row.buyer_directory ?? (await lookup(token, siren, cache));
  if (!recipient) {
    // Décision 4 : PDF de Stripe comme aujourd'hui ; l'admin voit l'artisan à inviter (lot B).
    await record(admin, row.id, { state: "sans_plateforme", last_error: null });
    return;
  }
  const doc = menaoEmissionDocument(
    row.snapshot,
    { ...seller, siren: account.company_number },
    { ...row.buyer, siren },
    row.credited,
  );
  const built = enInvoiceOf(doc, { seller: account.directory_identifier, buyer: recipient });
  if (!built.ok) {
    await record(admin, row.id, {
      state: "en_correction",
      recipient,
      attempts: EINVOICE_EMISSION_MAX_ATTEMPTS,
      last_error: built.reason,
    });
    return;
  }

  // Tentative comptée avant l'envoi : une coupure ne fait pas boucler.
  await record(admin, row.id, { state: "a_envoyer", recipient, attempts: row.attempts + 1 });
  const pdf = await stripePdf(row.snapshot.pdf_url);
  if (!pdf) {
    await record(admin, row.id, { last_error: "pdf" });
    return;
  }
  const deposit = await depositFacturX(token, pdf, built.invoice, externalId, (code) =>
    record(admin, row.id, { last_error: code }),
  );
  if (!deposit.ok) {
    await record(admin, row.id, {
      state: "en_correction",
      attempts: EINVOICE_EMISSION_MAX_ATTEMPTS,
      last_error: deposit.code,
    });
    return;
  }
  let state: EInvoiceEmissionState = "deposee";
  for (const event of deposit.invoice.events ?? []) {
    state = nextEmissionState(state, event.status_code);
  }
  await record(admin, row.id, {
    state,
    platform_invoice_id: typeof deposit.invoice.id === "number" ? deposit.invoice.id : null,
    last_error: null,
    sent_at: new Date().toISOString(),
  });
}

/** Statuts des factures envoyées, relus depuis le dernier événement (curseur du compte). */
async function refreshStatuses(
  admin: SupabaseClient,
  token: string,
  account: Account,
): Promise<void> {
  const { data } = await admin
    .from("menao_invoices_out")
    .select("id, platform_invoice_id, state")
    .not("platform_invoice_id", "is", null)
    .not("state", "in", "(encaissee,refusee,rejetee)");
  const byPlatform = new Map<number, { id: string; state: EInvoiceEmissionState }>();
  for (const row of (data ?? []) as {
    id: string;
    platform_invoice_id: number;
    state: EInvoiceEmissionState;
  }[]) {
    byPlatform.set(Number(row.platform_invoice_id), row);
  }
  let cursor = Number(account.event_cursor) || 0;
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
      changed.set(row.id, { ...(changed.get(row.id) ?? {}), ...values });
    }
    for (const [id, values] of changed) await record(admin, id, values);
    await setAccount(admin, { event_cursor: cursor });
    if (!list.has_after || events.length === 0) return;
  }
}

/** « Encaissée » (fr:212) pour les factures déposées et payées par Stripe. */
async function sendCash(admin: SupabaseClient, token: string): Promise<void> {
  const { data } = await admin.rpc("menao_einvoice_cash_items");
  for (const row of (data ?? []) as {
    id: string;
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
      await record(admin, row.id, {
        state: "encaissee",
        encaissee_sent_at: new Date().toISOString(),
      });
    } else {
      if (res.status === 401) throw new SuperPdpError("jeton", 401);
      await record(admin, row.id, { last_error: superPdpErrorCode(res.status) });
      if (res.status === 429 || res.status >= 500) return;
    }
  }
}

/** Factures reçues par Menao France depuis la dernière : fichiers rangés, puis le registre. */
async function pullReceived(
  admin: SupabaseClient,
  token: string,
  account: Account,
): Promise<number> {
  let cursor = Number(account.invoice_cursor) || 0;
  let handled = 0;
  for (;;) {
    const page = await apiJson<{ data?: { id: number }[]; has_after?: boolean }>(
      token,
      `/v1.beta/invoices?direction=in&order=asc&limit=25&starting_after_id=${cursor}`,
    );
    const invoices = (Array.isArray(page.data) ? page.data : []).filter(
      (invoice) => superPdpInvoiceId(invoice.id) !== null && invoice.id > cursor,
    );
    for (const invoice of invoices) {
      if (handled >= 25) return handled;
      const res = await api(token, `/v1.beta/invoices/${invoice.id}?format=original`, {
        headers: { Accept: "application/pdf, application/xml" },
      });
      if (!res.ok) {
        await res.body?.cancel();
        throw new SuperPdpError(superPdpErrorCode(res.status), res.status);
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      const stored = await storeReceived(admin, String(invoice.id), bytes);
      if (stored === "erreur") return handled;
      cursor = invoice.id;
      handled++;
      await setAccount(admin, { invoice_cursor: cursor });
    }
    if (!page.has_after || invoices.length === 0) return handled;
  }
}

/** Range une facture reçue (fichier d'origine + copie lisible) ; « erreur » : à retenter. */
async function storeReceived(
  admin: SupabaseClient,
  platformInvoiceId: string,
  bytes: Uint8Array,
): Promise<"ok" | "ecartee" | "erreur"> {
  if (bytes.length > EINVOICE_MAX_BYTES) return "ecartee";
  let received: Awaited<ReturnType<typeof readEInvoiceFile>>;
  try {
    received = await readEInvoiceFile(bytes);
  } catch (error) {
    const code = error instanceof EInvoiceError ? error.code : "illisible";
    console.warn(`menao-einvoice : facture reçue illisible (${code})`);
    return "ecartee";
  }
  const id = crypto.randomUUID();
  const originalPath = `${id}/original.${received.mime === "application/pdf" ? "pdf" : "xml"}`;
  const pdfPath = `${id}/facture.pdf`;
  const bucket = admin.storage.from(BUCKET);
  const [original, readable] = await Promise.all([
    bucket.upload(originalPath, bytes, { contentType: received.mime, upsert: false }),
    received.mime === "application/pdf"
      ? Promise.resolve({ error: null })
      : bucket.upload(pdfPath, received.readablePdf, {
          contentType: "application/pdf",
          upsert: false,
        }),
  ]);
  const cleanUp = () => bucket.remove([originalPath, pdfPath]);
  if (original.error || readable.error) {
    await cleanUp();
    console.error("menao-einvoice : dépôt des fichiers impossible");
    return "erreur";
  }
  const { data: outcome, error } = await admin.rpc("menao_add_received_invoice", {
    p_id: id,
    p_platform_invoice_id: platformInvoiceId,
    p_format: received.format,
    p_original_path: originalPath,
    p_original_mime: received.mime,
    // Factur-X : le fichier d'origine est déjà le PDF lisible.
    p_pdf_path: received.mime === "application/pdf" ? originalPath : pdfPath,
    p_record: einvoiceRecord(received.invoice),
    p_columns: einvoicePieceColumns(received.invoice),
  });
  if (error) {
    await cleanUp();
    console.error(`menao-einvoice : enregistrement impossible (${error.code ?? "?"})`);
    return "erreur";
  }
  if (outcome !== "nouvelle") await cleanUp();
  return "ok";
}

/** Renvoie les statuts en attente (« Prise en charge », « Refusée ») ; retentés à la relève suivante. */
async function sendStatuses(admin: SupabaseClient, token: string): Promise<void> {
  const { data } = await admin
    .from("menao_invoices_in")
    .select(
      "id, platform_invoice_id, status_to_send, refusal_reason, refusal_note, status_attempts",
    )
    .not("status_to_send", "is", null)
    .lt("status_attempts", EINVOICE_STATUS_MAX_ATTEMPTS)
    .order("created_at")
    .limit(50);
  for (const row of (data ?? []) as {
    id: string;
    platform_invoice_id: string;
    status_to_send: "recue" | "refusee";
    refusal_reason: string | null;
    refusal_note: string | null;
    status_attempts: number;
  }[]) {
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
    if (status === 400 && row.status_to_send === "refusee") status = await send(true);
    if (status >= 200 && status < 300) {
      await admin
        .from("menao_invoices_in")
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
        .from("menao_invoices_in")
        .update({
          status_attempts: row.status_attempts + 1,
          status_error: superPdpErrorCode(status),
        })
        .eq("id", row.id);
      if (status === 429 || status >= 500) return;
    }
  }
}

/** Une relève complète pour Menao France. Renvoie un code court (« ok » ou l'erreur). */
export async function syncMenao(admin: SupabaseClient): Promise<string> {
  const now = new Date().toISOString();
  try {
    const token = await platformAccessToken();
    const account = await refreshAccount(admin, token);
    if (account.company_number && account.directory_identifier) {
      const { data: setting } = await admin
        .from("platform_settings")
        .select("value")
        .eq("key", "factures_menao_vendeur")
        .maybeSingle();
      const seller = (setting?.value ?? {}) as MenaoSeller;
      const { data: rows } = await admin.rpc("menao_einvoice_outbox", {
        p_limit: MENAO_EINVOICE_MAX_PER_SYNC,
      });
      const cache = new Map<string, string | null>();
      const ready = account as Account & { company_number: string; directory_identifier: string };
      for (const row of (rows ?? []) as OutboxRow[]) {
        try {
          await sendOne(admin, token, ready, seller, row, cache);
        } catch (error) {
          if (error instanceof SuperPdpError) throw error;
          await record(admin, row.id, { last_error: "interne" });
        }
      }
    }
    await refreshStatuses(admin, token, account);
    await sendCash(admin, token);
    await pullReceived(admin, token, account);
    await sendStatuses(admin, token);
    await setAccount(admin, {
      last_sync_at: now,
      last_error: account.directory_identifier ? null : "adresse",
    });
    return "ok";
  } catch (error) {
    const code = error instanceof SuperPdpError ? error.code : "erreur";
    console.warn(`menao-einvoice : relève interrompue (${code})`);
    await setAccount(admin, { last_sync_at: now, last_error: code.slice(0, 40) });
    return code;
  }
}
