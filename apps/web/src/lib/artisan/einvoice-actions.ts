"use server";

import { FunctionsHttpError } from "@supabase/supabase-js";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { requireArtisan } from "./requests";

const errors = fr.pro.company.einvoice.errors;
type ErrorStatus = keyof typeof errors;

type Reply = { status?: string; url?: string; received?: number };

/**
 * Appelle `einvoice-connect` (lot 120, F-313, ADR 0504) avec la session du responsable ; la
 * fonction vérifie elle-même qu'il est bien le patron. En cas d'échec, le message à afficher.
 */
async function invokeConnect(body: Record<string, unknown>): Promise<Reply | { error: string }> {
  const { supabase } = await requireArtisan();
  const { data, error } = await supabase.functions.invoke<Reply>("einvoice-connect", {
    method: "POST",
    body,
  });
  if (!error && data) return data;
  let status: string | undefined;
  if (error instanceof FunctionsHttpError) {
    const parsed = (await error.context.json().catch(() => null)) as Reply | null;
    status = parsed?.status;
  }
  return { error: errors[status && status in errors ? (status as ErrorStatus) : "unavailable"] };
}

/** « Relier mon entreprise », « Reprendre chez SUPER PDP », « Reconnecter » : adresse SUPER PDP. */
export async function startEInvoiceConnection(): Promise<{ url: string } | { error: string }> {
  const reply = await invokeConnect({ action: "start", origin: env.NEXT_PUBLIC_SITE_URL });
  if ("error" in reply) return reply;
  return reply.status === "ok" && reply.url ? { url: reply.url } : { error: errors.unavailable };
}

/** « Délier » : MENAO rend l'accès ; les factures déjà reçues restent. */
export async function disconnectEInvoice(): Promise<{ error?: string }> {
  const reply = await invokeConnect({ action: "disconnect" });
  return "error" in reply ? reply : {};
}

/** « Recevoir dans MENAO » alors que le SIREN reçoit ailleurs : transfert vers SUPER PDP. */
export async function receiveEInvoiceHere(): Promise<{ error?: string }> {
  const reply = await invokeConnect({ action: "receive_here" });
  return "error" in reply ? reply : {};
}

/** « Garder l'autre » (ou revenir dessus) : plus de bandeau, le bloc le dit calmement. */
export async function keepEInvoiceElsewhere(keep: boolean): Promise<{ error?: string }> {
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_keep_einvoice_elsewhere", {
    p_keep: keep === true,
  });
  return error ? { error: fr.errors.generic } : {};
}

/**
 * Relève demandée à l'ouverture de Dépenses (au plus toutes les 2 minutes, côté fonction) : le
 * nombre de factures arrivées, 0 en cas d'échec (rien n'est affiché).
 */
export async function syncEInvoices(): Promise<number> {
  const reply = await invokeConnect({ action: "sync" }).catch(() => null);
  if (!reply || "error" in reply) return 0;
  const received = Number(reply.received);
  return Number.isSafeInteger(received) && received > 0 ? received : 0;
}

/**
 * « Qui déclare vos ventes aux particuliers ? » (lot 121, F-315, ADR 0505) : le responsable seul,
 * modifiable ; « autre » : MENAO n'envoie plus rien.
 */
export async function setEReporting(by: "menao" | "autre"): Promise<{ error?: string }> {
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_set_ereporting", {
    p_by: by === "menao" ? "menao" : "autre",
  });
  if (!error) return {};
  return {
    error: error.message.includes("acces_refuse") ? errors.forbidden : fr.errors.generic,
  };
}
