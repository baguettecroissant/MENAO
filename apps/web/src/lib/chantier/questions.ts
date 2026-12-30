import {
  parseChantierQuestions,
  parseClientAssistant,
  type ChantierQuestion,
  type ClientAssistant,
} from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import type { AgendaClient } from "@/lib/artisan/agenda-data";

/** Questions du client sur ses travaux (F-488, ADR 0649), des deux côtés du chantier. */
export const chantierAssistantKey = (id: string) => ["chantier-assistant", id] as const;
export const chantierQuestionsKey = (id: string) => ["chantier-questions", id] as const;

/** `null` : l'artisan ne l'a pas allumée. */
export async function fetchChantierAssistant(
  supabase: AgendaClient,
  id: string,
): Promise<ClientAssistant | null> {
  const { data } = await supabase.rpc("chantier_assistant", { p_chantier_id: id });
  return parseClientAssistant(data);
}

export type AskResult = { exchange: ChantierQuestion } | { refused: "limite" | "echec" };
export async function askChantierQuestion(
  supabase: AgendaClient,
  chantierId: string,
  question: string,
): Promise<AskResult> {
  const { data, error } = await supabase.functions.invoke<{
    status: string;
    id: string;
    reponse: string | null;
  }>("chantier-assistant", { body: { chantierId, question } });
  if (data?.status === "ok") {
    return {
      exchange: {
        id: data.id,
        question,
        answer: data.reponse,
        forwarded: false,
        at: new Date().toISOString(),
      },
    };
  }
  const body =
    error instanceof FunctionsHttpError
      ? ((await error.context.json().catch(() => null)) as { status?: string } | null)
      : null;
  return { refused: body?.status === "limite" ? "limite" : "echec" };
}

/** La question part dans la conversation, écrite par le client lui-même. */
export const forwardChantierQuestion = async (supabase: AgendaClient, id: string) =>
  !(await supabase.rpc("chantier_question_forward", { p_id: id })).error;

/** Relus par l'artisan sur la fiche du chantier, du plus récent au plus ancien. */
export async function fetchChantierQuestions(
  supabase: AgendaClient,
  chantierId: string,
): Promise<ChantierQuestion[]> {
  const { data } = await supabase
    .from("chantier_questions")
    .select("id, question, reponse, transmise_le, created_at")
    .eq("chantier_id", chantierId)
    .order("created_at", { ascending: false })
    .limit(30);
  return parseChantierQuestions(data);
}
