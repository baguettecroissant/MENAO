import "server-only";
import type { SecretaryCallMessage } from "@menao/core";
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

/**
 * Client et chantier rattachés à l'appel ; `createdClientId` : la fiche que la secrétaire a mise
 * elle-même au carnet à la fin de cet appel (F-509).
 */
export type CallLink = {
  clientId: string | null;
  chantierId: string | null;
  createdClientId: string | null;
};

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

/**
 * Rendez-vous déplacé ou annulé par le client en rappelant (F-425), ajouté aux appels lus. Même
 * règle : lu à part, l'erreur ignorée exprès tant que la base n'a pas ces colonnes.
 */
export async function withVisitChanges<
  T extends { id: string; secretary_messages: SecretaryCallMessage[] },
>(supabase: Client, calls: T[]): Promise<T[]> {
  const ids = calls
    .filter((c) => c.secretary_messages.some((m) => m.kind === "rendez_vous"))
    .map((c) => c.id);
  if (ids.length === 0) return calls;
  const { data } = await supabase
    .from("secretary_calls")
    .select("id, secretary_messages(appointment_at, moved_from, cancelled_at)")
    .in("id", [...new Set(ids)]);
  const changes = new Map((data ?? []).map((row) => [row.id, row.secretary_messages]));
  return calls.map((call) => {
    const changed = changes.get(call.id);
    if (!changed) return call;
    return {
      ...call,
      secretary_messages: call.secretary_messages.map((m) => ({
        ...m,
        ...changed.find((x) => x.appointment_at === m.appointment_at && m.appointment_at),
      })),
    };
  });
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
      .select("id, client_id, chantier_id, created_client_id")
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
    links[row.id] = {
      clientId: row.client_id,
      chantierId: row.chantier_id,
      createdClientId: row.created_client_id,
    };
  }
  return { callers, links };
}
