import {
  parseEInvoiceConnection,
  parseInvoiceEReporting,
  type EInvoiceConnectionView,
  type InvoiceEReporting,
} from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { fr } from "@/i18n/fr";
import { env } from "./env";
import { openHostedPage } from "./hosted";
import { supabase } from "./supabase";

const errors = fr.proCompanyPage.einvoice.errors;
type ErrorStatus = keyof typeof errors;
type Reply = { status?: string; url?: string; received?: number };

/**
 * Raccordement à la facture électronique (lot 120, F-313, ADR 0504), comme sur le site : état lu
 * par la base (null pour un membre de l'équipe), actions par l'Edge Function `einvoice-connect`,
 * qui vérifie elle-même que l'on est le responsable de l'entreprise.
 */
export async function loadEInvoiceConnection(): Promise<EInvoiceConnectionView | null> {
  const { data, error } = await supabase.rpc("my_einvoice_connection");
  return error ? null : parseEInvoiceConnection(data);
}

async function invokeConnect(body: Record<string, unknown>): Promise<Reply | { error: string }> {
  const { data, error } = await supabase.functions.invoke<Reply>("einvoice-connect", { body });
  if (!error && data) return data;
  let status: string | undefined;
  if (error instanceof FunctionsHttpError) {
    const parsed = (await error.context.json().catch(() => null)) as Reply | null;
    status = parsed?.status;
  }
  return { error: errors[status && status in errors ? (status as ErrorStatus) : "unavailable"] };
}

/**
 * « Relier mon entreprise » (ou reprendre, reconnecter) : SUPER PDP dans la fenêtre sécurisée du
 * téléphone ; elle se ferme quand la page de retour du site rouvre l'appli
 * (`menao://pro-mon-entreprise?retour=facture_electronique`). Erreur : le message à afficher.
 */
export async function connectEInvoice(): Promise<{ error?: string }> {
  const reply = await invokeConnect({
    action: "start",
    app: true,
    origin: env.siteUrl.replace(/\/+$/, ""),
  });
  if ("error" in reply) return reply;
  if (reply.status !== "ok" || !reply.url) return { error: errors.unavailable };
  // Autre SIREN que celui de la fiche : SUPER PDP a rendu l'accès, rien n'est relié.
  const outcome = await openHostedPage(reply.url);
  return outcome === "facture_electronique_siren" ? { error: errors.other_siren } : {};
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

/** « Garder l'autre » : plus de bandeau, le bloc le dit calmement. */
export async function keepEInvoiceElsewhere(keep: boolean): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("artisan_keep_einvoice_elsewhere", { p_keep: keep });
  return error ? { error: fr.errors.generic } : {};
}

/**
 * « Qui déclare vos ventes aux particuliers ? » (lot 121, F-315, ADR 0505), comme sur le site :
 * le responsable seul, modifiable ; « autre » : MENAO n'envoie plus rien.
 */
export async function setEReporting(by: "menao" | "autre"): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("artisan_set_ereporting", {
    p_by: by === "menao" ? "menao" : "autre",
  });
  if (!error) return {};
  return { error: error.message.includes("acces_refuse") ? errors.forbidden : fr.errors.generic };
}

/**
 * Mention sous chaque facture d'Argent (lot 121) : l'état de déclaration ; null pour un membre de
 * l'équipe sans accès à l'argent.
 */
export async function loadInvoiceEReporting(): Promise<InvoiceEReporting | null> {
  const { data, error } = await supabase.rpc("my_invoice_ereporting");
  return error ? null : parseInvoiceEReporting(data);
}

/** Relève demandée à l'ouverture de Dépenses : factures arrivées, 0 en cas d'échec (rien d'affiché). */
export async function syncEInvoices(): Promise<number> {
  const reply = await invokeConnect({ action: "sync" }).catch(() => null);
  if (!reply || "error" in reply) return 0;
  const received = Number(reply.received);
  return Number.isSafeInteger(received) && received > 0 ? received : 0;
}
