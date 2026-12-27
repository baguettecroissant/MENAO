import "server-only";
import type { Database } from "@menao/db";
import type { SupabaseClient } from "@supabase/supabase-js";

type Client = SupabaseClient<Database>;

/** Réglages arrivés avec F-423 et F-424 ; null tant que la base ne les a pas. */
export type SecretaryExtras = {
  /** Me passer aussi les urgences la nuit. */
  transferNight: boolean;
  /** « En ce moment » et sa date de fin. */
  notice: string | null;
  noticeUntil: string | null;
} | null;

/** Client reconnu à son numéro : fiche du carnet (patron) et dernier chantier. */
export type KnownCaller = {
  clientId: string | null;
  name: string | null;
  chantierId: string | null;
  title: string | null;
};

/** Client et chantier créés depuis l'appel. */
export type CallLink = { clientId: string | null; chantierId: string | null };

/**
 * Lus à part, l'erreur ignorée exprès : ces colonnes et ces fonctions arrivent avec une migration,
 * la page doit marcher avant comme après.
 */
export async function secretaryExtras(
  supabase: Client,
  artisanId: string,
): Promise<SecretaryExtras> {
  const { data, error } = await supabase
    .from("secretary_settings")
    .select("transfer_night, notice, notice_until")
    .eq("artisan_id", artisanId)
    .maybeSingle();
  if (error) return null;
  return {
    transferNight: data?.transfer_night ?? false,
    notice: data?.notice ?? null,
    noticeUntil: data?.notice_until ?? null,
  };
}

/** Qui appelle, d'après les numéros, et ce que l'artisan a déjà créé depuis ces appels. */
export async function callPeople(
  supabase: Client,
  calls: { id: string; caller_phone: string | null }[],
): Promise<{ callers: Record<string, KnownCaller>; links: Record<string, CallLink> }> {
  const callers: Record<string, KnownCaller> = {};
  const links: Record<string, CallLink> = {};
  if (calls.length === 0) return { callers, links };
  const phones = [...new Set(calls.flatMap((c) => (c.caller_phone ? [c.caller_phone] : [])))];
  const ids = [...new Set(calls.map((c) => c.id))];
  const [people, attached] = await Promise.all([
    phones.length > 0
      ? supabase.rpc("my_secretary_callers", { p_phones: phones })
      : Promise.resolve({ data: null }),
    supabase
      .from("secretary_calls")
      .select("id, client_id, chantier_id")
      .in("id", ids)
      .not("client_id", "is", null),
  ]);
  for (const row of people.data ?? []) {
    callers[row.phone] = {
      clientId: row.client_id,
      name: row.name,
      chantierId: row.chantier_id,
      title: row.title,
    };
  }
  for (const row of attached.data ?? []) {
    links[row.id] = { clientId: row.client_id, chantierId: row.chantier_id };
  }
  return { callers, links };
}
