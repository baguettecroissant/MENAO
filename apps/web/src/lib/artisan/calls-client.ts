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
} from "@menao/core";
import type { Json } from "@menao/db";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/client";
import { PRO_KEY } from "./agenda-queries";
import { uploadExpenseDocument } from "./expense-upload";

/**
 * L'assistante qui appelle, ce qui est prêt après un appel et ses habitudes (F-510, ADR 0669), lus et
 * décidés depuis le navigateur. La base vérifie tout : la personne, la formule, l'heure du départ.
 */
export const CALL_KEY = [...PRO_KEY, "appel"] as const;
export const READY_KEY = [...PRO_KEY, "pret"] as const;
export const HABITS_KEY = [...PRO_KEY, "habitudes"] as const;

const refused = (error: { code?: string; message?: string } | null): string | null =>
  error ? (agentRefusal(error) ?? fr.pro.agent.board.failed) : null;
/** Base pas encore à jour, ou compte qui n'y a pas droit. */
const absent = (code: string | undefined) => code === "PGRST202" || code === "42501";

export async function loadCall(): Promise<AssistantCall | null> {
  const { data, error } = await createClient().rpc("my_assistant_call");
  if (absent(error?.code)) return null;
  if (error) throw new Error(`Lecture impossible (${error.code})`);
  return parseAssistantCall(data);
}
/** Décroche ; `null` : trop tard, elle ne sonne plus. */
export async function answerCall(id: string): Promise<AssistantCall | null> {
  const { data } = await createClient().rpc("assistant_call_answer", { p_id: id });
  return parseAssistantCall(data);
}
export const declineCall = async (id: string) =>
  refused((await createClient().rpc("assistant_call_decline", { p_id: id })).error);
/** `written` : ce qu'elle n'a pas eu le temps de dire s'écrit dans la discussion. */
export const endCall = async (id: string, written: boolean) =>
  refused((await createClient().rpc("assistant_call_end", { p_id: id, p_ecrit: written })).error);

export async function loadReady(): Promise<ReadyPile | null> {
  const { data, error } = await createClient().rpc("my_assistant_ready", {});
  if (absent(error?.code)) return null;
  if (error) throw new Error(`Lecture impossible (${error.code})`);
  return parseReady(data);
}
type Gone = { error: string | null; at?: string };
/** Accord : vers un client, l'heure du départ ; sinon, c'est fait. */
export async function goReady(id: string, text?: string): Promise<Gone> {
  const { data, error } = await createClient().rpc("assistant_action_go", {
    p_action_id: id,
    ...(text === undefined ? {} : { p_text: text }),
  });
  if (error) return { error: refused(error) };
  const at = (data as { part_le?: unknown } | null)?.part_le;
  return { error: null, ...(typeof at === "string" ? { at } : {}) };
}
export const holdReady = async (id: string) =>
  refused((await createClient().rpc("assistant_action_hold", { p_action_id: id })).error);
export const dropReady = async (id: string) =>
  refused((await createClient().rpc("assistant_drop_action", { p_action_id: id })).error);
export const seenReady = async (id: string) =>
  refused((await createClient().rpc("assistant_ready_seen", { p_action_id: id })).error);

/** Le ticket d'un achat déjà noté : réduit ici, vérifié et rangé par `process-upload`. */
export async function attachTicket(expense: string, file: File): Promise<string | null> {
  const t = fr.pro.agent.call.ready;
  const sent = await uploadExpenseDocument(file);
  if ("error" in sent) return sent.error === "too_large" ? t.ticketHeavy : t.ticketFailed;
  const { data, error } = await createClient().functions.invoke<{ status: string }>(
    "process-upload",
    { body: { purpose: "expense_document", path: sent.path, expenseId: expense } },
  );
  return error || data?.status !== "ok" ? t.ticketFailed : null;
}

/** `null` : pas en service ici, ou compte d'ouvrier. */
export async function loadHabits(): Promise<HabitPage | null> {
  const { data, error } = await createClient().rpc("my_assistant_habits");
  if (absent(error?.code)) return null;
  if (error) throw new Error(`Lecture impossible (${error.code})`);
  return parseHabitPage(data);
}
export const saveHabit = async (id: string | null, draft: HabitDraft, modele?: string) =>
  refused(
    (
      await createClient().rpc("save_assistant_habit", {
        // Nouvelle : pas d'identifiant, que le type généré ne prévoit pas.
        p_id: id as string,
        ...habitRow(draft, modele),
        p_rythme: draft.rythme as unknown as Json,
      })
    ).error,
  );
export const setHabit = async (id: string, on: boolean) =>
  refused((await createClient().rpc("set_assistant_habit", { p_id: id, p_actif: on })).error);
export const removeHabit = async (id: string) =>
  refused((await createClient().rpc("remove_assistant_habit", { p_id: id })).error);

/** Une phrase dite ou écrite : ce qu'elle en a compris, ou ce qu'elle demande. */
export async function understandHabit(
  said: string,
): Promise<HabitDraft | { question: string } | null> {
  const { data, error } = await createClient().functions.invoke<
    ({ status: string } & Partial<HabitDraft>) & { question?: string }
  >(nearBase("artisan-agent"), { body: { comprendre: said } });
  if (error || data?.status !== "ok") return null;
  if (data.question) return { question: data.question };
  const { titre, consigne, rythme, heure } = data;
  return titre && consigne && rythme && heure !== undefined
    ? { titre, consigne, rythme, heure }
    : null;
}
