import { parseAiAgents, type ChantierStatus } from "@menao/core";
import {
  clientChantierSchema,
  clientFormSchema,
  clientRpcPayload,
  parseCarnetClients,
  QUOTE_REMINDER_DEFAULTS,
  quoteRemindersSchema,
  type CarnetClient,
  type ClientChantierInput,
  type ClientFormInput,
} from "@menao/validation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { env } from "./env";
import { supabase } from "./supabase";

/**
 * Carnet de clients et devis « Mon client » dans l'appli (F-285, ADR 0480) : mêmes fonctions de la
 * base que le site, qui vérifie l'entreprise, la formule (clients pros) et l'état du devis.
 */
export type Carnet = { clients: CarnetClient[]; clientsPro: boolean };

type Result<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error?: string; fieldErrors?: Record<string, string[] | undefined> };

const rpcError = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

export const carnetKey = "pro-carnet";

export async function loadCarnet(): Promise<Carnet | null> {
  const [{ data, error }, { data: agents }] = await Promise.all([
    supabase.rpc("artisan_clients"),
    supabase.rpc("my_ai_agents"),
  ]);
  if (error) return null;
  return { clients: parseCarnetClients(data), clientsPro: parseAiAgents(agents).agents.clientsPro };
}

export type ClientChantier = {
  id: string;
  title: string;
  status: ChantierStatus;
  ville_nom: string | null;
};

/** Chantiers d'un client, du plus récent au plus ancien ; la RLS s'en tient à ceux de l'artisan. */
export async function loadClientChantiers(
  client: Pick<CarnetClient, "client_id" | "origin">,
): Promise<ClientChantier[] | null> {
  const { data, error } = await supabase
    .from("chantiers")
    .select("id, title, status, ville_nom")
    .eq(client.origin === "client" ? "client_id" : "particulier_id", client.client_id)
    .order("updated_at", { ascending: false });
  return error ? null : data;
}

export async function saveClient(
  clientId: string | null,
  input: ClientFormInput,
): Promise<Result<{ id: string }>> {
  const parsed = clientFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const { data, error } = await supabase.rpc("artisan_save_client", {
    p_client_id: clientId as string,
    p_client: clientRpcPayload(parsed.data),
  });
  if (error || !data) return { ok: false, error: error ? rpcError(error) : fr.errors.generic };
  return { ok: true, id: data };
}

export async function archiveClient(clientId: string, archived: boolean): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_archive_client", {
    p_client_id: clientId,
    p_archived: archived,
  });
  return error ? rpcError(error) : null;
}

export async function createClientChantier(
  clientId: string,
  input: ClientChantierInput,
): Promise<Result<{ chantierId: string }>> {
  const parsed = clientChantierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const { data, error } = await supabase.rpc("artisan_create_client_chantier", {
    p_client_id: clientId,
    p_title: parsed.data.title,
    p_adresse: parsed.data.adresse ?? undefined,
    p_code_postal: parsed.data.codePostal ?? undefined,
    p_ville_nom: parsed.data.villeNom ?? undefined,
  });
  if (error || !data) return { ok: false, error: error ? rpcError(error) : fr.errors.generic };
  return { ok: true, chantierId: data };
}

/** Nouveau lien personnel du devis envoyé, à partager (SMS, WhatsApp…). */
export async function quoteLinkUrl(quoteId: string): Promise<Result<{ url: string }>> {
  const { data, error } = await supabase.rpc("artisan_quote_link", { p_quote_id: quoteId });
  if (error || !data) return { ok: false, error: error ? rpcError(error) : fr.errors.generic };
  return { ok: true, url: `${env.siteUrl.replace(/\/+$/, "")}/devis/${data}` };
}

export async function resendQuoteEmail(quoteId: string): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_resend_quote_email", { p_quote_id: quoteId });
  return error ? rpcError(error) : null;
}

/** Relances des devis sans réponse (F-285), réglées dans l'appli comme sur le site (F-306). */
export type QuoteReminders = { days: number; beforeEnd: boolean; message: string };

/** Réglage du patron (RLS : son entreprise) ; défauts de la base sans ligne. Null en cas d'erreur. */
export async function loadQuoteReminders(): Promise<QuoteReminders | null> {
  const { data, error } = await supabase
    .from("artisan_pricing_settings")
    .select("quote_reminder_days, quote_reminder_before_end, quote_reminder_message")
    .maybeSingle();
  if (error) return null;
  return {
    days: data?.quote_reminder_days ?? QUOTE_REMINDER_DEFAULTS.days,
    beforeEnd: data?.quote_reminder_before_end ?? QUOTE_REMINDER_DEFAULTS.beforeEnd,
    message: data?.quote_reminder_message ?? QUOTE_REMINDER_DEFAULTS.message,
  };
}

/** Enregistre les relances (artisan_set_quote_reminders, réservé au patron). */
export async function saveQuoteReminders(input: {
  days: string;
  beforeEnd: boolean;
  message: string;
}): Promise<Result> {
  const parsed = quoteRemindersSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const { error } = await supabase.rpc("artisan_set_quote_reminders", {
    p_days: parsed.data.days,
    p_before_end: parsed.data.beforeEnd,
    // Mot vide : aucun mot ajouté (la base le range à null).
    p_message: parsed.data.message ?? "",
  });
  return error ? { ok: false, error: rpcError(error) } : { ok: true };
}
