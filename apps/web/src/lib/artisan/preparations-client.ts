import {
  agentRefusal,
  parsePreparations,
  type PreparationBoard,
  type TrustDelay,
  type TrustGesture,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/client";
import { PRO_KEY } from "./agenda-queries";

/**
 * Ce que l'assistante a préparé, va envoyer ou a fait (F-483, ADR 0644), lu et décidé depuis le
 * navigateur. La base vérifie tout : le patron seul, et que c'est encore d'actualité.
 */
export const BOARD_KEY = [...PRO_KEY, "preparations"] as const;

const refused = (error: { code?: string; message?: string } | null): string | null =>
  error ? (agentRefusal(error) ?? fr.pro.agent.board.failed) : null;

/** `null` : base pas encore à jour, ou compte de l'équipe. */
export async function loadBoard(): Promise<PreparationBoard | null> {
  const { data, error } = await createClient().rpc("my_assistant_board", {});
  if (error?.code === "PGRST202" || error?.code === "42501") return null;
  if (error) throw new Error(`Lecture impossible (${error.code})`);
  return parsePreparations(data);
}

/** Accord : l'heure du départ, ou le refus de la base. */
export async function goPreparation(
  id: string,
  text: string | null,
  slots?: readonly string[],
): Promise<{ at: string } | { error: string }> {
  const { data, error } = await createClient().rpc("assistant_preparation_go", {
    p_id: id,
    ...(text === null ? {} : { p_text: text }),
    ...(slots ? { p_slots: [...slots] } : {}),
  });
  return error ? { error: refused(error)! } : { at: data };
}

export const cancelPreparation = async (id: string) =>
  refused((await createClient().rpc("assistant_preparation_cancel", { p_id: id })).error);
export const laterPreparation = async (id: string) =>
  refused((await createClient().rpc("assistant_preparation_later", { p_id: id })).error);
export const dropPreparation = async (id: string) =>
  refused((await createClient().rpc("assistant_preparation_drop", { p_id: id })).error);
/** SMS ouvert dans le téléphone de l'artisan : client sans compte MENAO. */
export const sentPreparation = async (id: string, text: string) =>
  refused(
    (await createClient().rpc("assistant_preparation_sent", { p_id: id, p_text: text })).error,
  );

export const setTrust = async (geste: TrustGesture, seule: boolean) =>
  refused(
    (await createClient().rpc("set_assistant_trust", { p_geste: geste, p_seule: seule })).error,
  );
export const setTrustDelay = async (minutes: TrustDelay) =>
  refused((await createClient().rpc("set_assistant_delay", { p_minutes: minutes })).error);
export const laterTrust = async (geste: TrustGesture) =>
  refused((await createClient().rpc("assistant_trust_later", { p_geste: geste })).error);
