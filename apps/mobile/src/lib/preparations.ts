import {
  agentRefusal,
  parsePreparations,
  type PreparationBoard,
  type TrustDelay,
  type TrustGesture,
} from "@menao/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { fr } from "@/i18n/fr";
import { createBoardStore, type BoardState, type BoardStore } from "./board-store";
import { useExamplesActive } from "./examples";
import { emitLiveChange, onLiveChange } from "./live-signal";
import { useSession } from "./session";
import { supabase } from "./supabase";

/**
 * Ce que l'assistante a préparé, va envoyer ou a fait (F-483, ADR 0644), lu et décidé depuis
 * l'application, comme sur le site. La base vérifie tout : le patron seul, et que c'est encore
 * d'actualité.
 */
const refused = (error: { code?: string; message?: string } | null): string | null =>
  error ? (agentRefusal(error) ?? fr.proAgent.board.failed) : null;

/** `null` : base pas encore à jour, ou compte de l'équipe. */
async function loadBoard(): Promise<PreparationBoard | null> {
  const { data, error } = await supabase.rpc("my_assistant_board", {});
  if (error?.code === "PGRST202" || error?.code === "42501") return null;
  if (error) throw new Error(`Lecture impossible (${error.code})`);
  return parsePreparations(data);
}

const NOBODY: BoardState = { board: null, failed: false };
/** Autre compte ou exemples : rien à lire. */
const nobody: BoardStore = {
  view: () => NOBODY,
  subscribe: () => () => undefined,
  refresh: () => Promise.resolve(),
};
/** Celui du compte connecté, oublié dès qu'il change. */
let current: { userId: string; store: BoardStore } | null = null;

function storeOf(userId: string | null): BoardStore {
  if (!userId) return nobody;
  if (current?.userId !== userId) {
    const store = createBoardStore({
      load: loadBoard,
      active: () => AppState.currentState !== "background",
      onChange: onLiveChange,
      onDeparted: emitLiveChange,
    });
    current = { userId, store };
  }
  return current.store;
}

/** Pile et journal, avec l'état de la lecture et de quoi relire après une décision. */
export function useBoardRead(): BoardState & { refresh: () => Promise<void> } {
  const { session, role } = useSession();
  const example = useExamplesActive();
  const store = storeOf(role === "artisan" && !example ? (session?.user.id ?? null) : null);
  const state = useSyncExternalStore(store.subscribe, store.view, store.view);
  return { ...state, refresh: store.refresh };
}

/** Pile et journal ; `null` : pas en service ici, ou pas encore lus. */
export const useBoard = (): PreparationBoard | null => useBoardRead().board ?? null;

/** L'heure, relue toutes les quinze secondes : « dans 7 min » descend tout seul. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Accord : l'heure du départ, ou le refus de la base. */
export async function goPreparation(
  id: string,
  text: string | null,
  slots?: readonly string[],
): Promise<{ at: string } | { error: string }> {
  const { data, error } = await supabase.rpc("assistant_preparation_go", {
    p_id: id,
    ...(text === null ? {} : { p_text: text }),
    ...(slots ? { p_slots: [...slots] } : {}),
  });
  return error ? { error: refused(error) ?? fr.proAgent.board.failed } : { at: data };
}

export const cancelPreparation = async (id: string) =>
  refused((await supabase.rpc("assistant_preparation_cancel", { p_id: id })).error);
export const laterPreparation = async (id: string) =>
  refused((await supabase.rpc("assistant_preparation_later", { p_id: id })).error);
export const dropPreparation = async (id: string) =>
  refused((await supabase.rpc("assistant_preparation_drop", { p_id: id })).error);
/** SMS ouvert dans le téléphone de l'artisan : client sans compte MENAO. */
export const sentPreparation = async (id: string, text: string) =>
  refused((await supabase.rpc("assistant_preparation_sent", { p_id: id, p_text: text })).error);

export const setTrust = async (geste: TrustGesture, seule: boolean) =>
  refused((await supabase.rpc("set_assistant_trust", { p_geste: geste, p_seule: seule })).error);
export const setTrustDelay = async (minutes: TrustDelay) =>
  refused((await supabase.rpc("set_assistant_delay", { p_minutes: minutes })).error);
export const laterTrust = async (geste: TrustGesture) =>
  refused((await supabase.rpc("assistant_trust_later", { p_geste: geste })).error);
