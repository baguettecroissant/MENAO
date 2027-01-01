import {
  agentRefusal,
  type AssistantCall,
  type HabitDraft,
  type HabitPage,
  habitRow,
  nearBase,
  parseAssistantCall,
  parseHabitPage,
  parseReady,
  type ReadyPile,
  readyWaiting,
} from "@menao/core";
import type { Json } from "@menao/db";
import { useEffect } from "react";
import { AppState } from "react-native";
import { fr } from "@/i18n/fr";
import { useCallable } from "./agent";
import { allowAi } from "./ai-consent";
import { onLiveChange } from "./live-signal";
import { depositPhoto, processDeposit, type PickedPhoto } from "./photos";
import { useAccountRead, useBoardRead } from "./preparations";
import { createReadStore, perAccount } from "./read-store";
import { supabase } from "./supabase";

/**
 * L'assistante qui appelle, ce qui est prêt après un appel et ses habitudes (F-510, ADR 0669), lus et
 * décidés depuis l'application, comme sur le site. La base vérifie tout : la personne, la formule,
 * l'heure du départ.
 */
const refused = (error: { code?: string; message?: string } | null): string | null =>
  error ? (agentRefusal(error) ?? fr.proAgent.board.failed) : null;
/** Base pas encore à jour, ou compte qui n'y a pas droit. */
const absent = (code: string | undefined) => code === "PGRST202" || code === "42501";
const inFront = () => AppState.currentState !== "background";

/** Pendant la sonnerie, la réponse donnée sur un autre appareil se voit vite. */
const RINGING_MS = 4_000;
const QUIET_MS = 15_000;

export async function loadCall(): Promise<AssistantCall | null> {
  const { data, error } = await supabase.rpc("my_assistant_call");
  if (absent(error?.code)) return null;
  if (error) throw new Error(`Lecture impossible (${error.code})`);
  return parseAssistantCall(data);
}
const callOf = perAccount(() =>
  createReadStore<AssistantCall>({
    load: loadCall,
    pace: (call) => (call?.statut === "sonne" ? RINGING_MS : QUIET_MS),
    active: inFront,
    onChange: onLiveChange,
  }),
);
/** Son appel, tant qu'elle sonne ou qu'ils se parlent. */
export const useIncomingCall = (on: boolean) => useAccountRead(callOf, on);

/** Décroche ; `null` : trop tard, elle ne sonne plus. */
export async function answerCall(id: string): Promise<AssistantCall | null> {
  const { data } = await supabase.rpc("assistant_call_answer", { p_id: id });
  return parseAssistantCall(data);
}
export const declineCall = async (id: string) =>
  refused((await supabase.rpc("assistant_call_decline", { p_id: id })).error);
/** `written` : ce qu'elle n'a pas eu le temps de dire s'écrit dans la discussion. */
export const endCall = async (id: string, written: boolean) =>
  refused((await supabase.rpc("assistant_call_end", { p_id: id, p_ecrit: written })).error);

async function loadReady(): Promise<ReadyPile | null> {
  const { data, error } = await supabase.rpc("my_assistant_ready", {});
  if (absent(error?.code)) return null;
  if (error) throw new Error(`Lecture impossible (${error.code})`);
  return parseReady(data);
}
const readyOf = perAccount(() =>
  createReadStore<ReadyPile>({
    load: loadReady,
    pace: () => null,
    active: inFront,
    onChange: onLiveChange,
  }),
);
/** Ce que ses derniers appels ont laissé à valider ; rien si la formule ne comprend pas la voix. */
export const useReadyRead = () => useAccountRead(readyOf, useCallable());
export const useReadyPile = (): ReadyPile | null => useReadyRead().data ?? null;
/** « 3 choses sont prêtes » : sa pile du jour et ce que ses appels ont laissé ; `undefined` : pas encore lus. */
export function useReadyCount(): number | undefined {
  const callable = useCallable();
  const { board } = useBoardRead();
  const { data: pile } = useReadyRead();
  if (board === undefined || (callable && pile === undefined)) return undefined;
  return (board?.pretes.length ?? 0) + readyWaiting(pile ?? null).length;
}

type Gone = { error: string | null; at?: string };
/** Accord : vers un client, l'heure du départ ; sinon, c'est fait. */
export async function goReady(id: string, text?: string): Promise<Gone> {
  const { data, error } = await supabase.rpc("assistant_action_go", {
    p_action_id: id,
    ...(text === undefined ? {} : { p_text: text }),
  });
  if (error) return { error: refused(error) };
  const at = (data as { part_le?: unknown } | null)?.part_le;
  return { error: null, ...(typeof at === "string" ? { at } : {}) };
}
export const holdReady = async (id: string) =>
  refused((await supabase.rpc("assistant_action_hold", { p_action_id: id })).error);
export const dropReady = async (id: string) =>
  refused((await supabase.rpc("assistant_drop_action", { p_action_id: id })).error);
export const seenReady = async (id: string) =>
  refused((await supabase.rpc("assistant_ready_seen", { p_action_id: id })).error);

/** Le ticket d'un achat déjà noté : réduit ici, vérifié et rangé par `process-upload`. */
export async function attachTicket(expenseId: string, photo: PickedPhoto): Promise<string | null> {
  const t = fr.proAgent.call.ready;
  const sent = await depositPhoto("expense_document", photo);
  if ("status" in sent) return sent.status === "too_large" ? t.ticketHeavy : t.ticketFailed;
  const status = await processDeposit({ purpose: "expense_document", expenseId }, sent.path);
  return status === "ok" ? null : t.ticketFailed;
}

const habitsOf = perAccount(() =>
  createReadStore<HabitPage>({
    async load() {
      const { data, error } = await supabase.rpc("my_assistant_habits");
      if (absent(error?.code)) return null;
      if (error) throw new Error(`Lecture impossible (${error.code})`);
      return parseHabitPage(data);
    },
    pace: () => null,
    active: inFront,
    onChange: onLiveChange,
  }),
);
/** `null` : pas en service ici, ou compte d'ouvrier. */
export function useHabits() {
  const { data, failed, refresh } = useAccountRead(habitsOf);
  // Changées ailleurs, ou par elle pendant la discussion.
  useEffect(() => void refresh(), [refresh]);
  return { page: data, failed, refresh };
}
export const saveHabit = async (id: string | null, draft: HabitDraft, modele?: string) =>
  refused(
    (
      await supabase.rpc("save_assistant_habit", {
        // Nouvelle : pas d'identifiant, que le type généré ne prévoit pas.
        p_id: id as string,
        ...habitRow(draft, modele),
        p_rythme: draft.rythme as unknown as Json,
      })
    ).error,
  );
export const setHabit = async (id: string, on: boolean) =>
  refused((await supabase.rpc("set_assistant_habit", { p_id: id, p_actif: on })).error);
export const removeHabit = async (id: string) =>
  refused((await supabase.rpc("remove_assistant_habit", { p_id: id })).error);

/** Une phrase dite ou écrite : ce qu'elle en a compris, ou ce qu'elle demande ; "non" : sans l'IA. */
export async function understandHabit(
  said: string,
): Promise<HabitDraft | { question: string } | "non" | null> {
  if (!(await allowAi())) return "non";
  const { data, error } = await supabase.functions.invoke<
    ({ status: string } & Partial<HabitDraft>) & { question?: string }
  >(nearBase("artisan-agent"), { body: { comprendre: said } });
  if (error || data?.status !== "ok") return null;
  if (data.question) return { question: data.question };
  const { titre, consigne, rythme, heure } = data;
  return titre && consigne && rythme && heure !== undefined
    ? { titre, consigne, rythme, heure }
    : null;
}
