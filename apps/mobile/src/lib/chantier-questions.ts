import {
  parseChantierQuestions,
  parseClientAssistant,
  type ChantierQuestion,
  type ClientAssistant,
} from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useCallback } from "react";
import { supabase } from "./supabase";
import { useFocusData } from "./use-focus-data";

/**
 * Questions du client sur ses travaux (F-488, ADR 0649), des deux côtés du chantier, comme sur le
 * site.
 */

/** L'assistante de l'artisan ; `null` : il ne l'a pas allumée. */
export function useClientAssistant(chantierId: string) {
  const load = useCallback(async (): Promise<ClientAssistant | null> => {
    const { data } = await supabase.rpc("chantier_assistant", { p_chantier_id: chantierId });
    return parseClientAssistant(data);
  }, [chantierId]);
  return useFocusData(load, undefined, `assistante-chantier:${chantierId}`);
}

export type AskResult = { exchange: ChantierQuestion } | { refused: "limite" | "echec" };
export async function askChantierQuestion(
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
export const forwardChantierQuestion = async (id: string) =>
  !(await supabase.rpc("chantier_question_forward", { p_id: id })).error;

/** Relues par l'artisan sur la fiche du chantier, de la plus récente à la plus ancienne. */
export function useChantierQuestions(chantierId: string, active: boolean): ChantierQuestion[] {
  const load = useCallback(async () => {
    if (!active) return [];
    const { data, error } = await supabase
      .from("chantier_questions")
      .select("id, question, reponse, transmise_le, created_at")
      .eq("chantier_id", chantierId)
      .order("created_at", { ascending: false })
      .limit(30);
    return error ? null : parseChantierQuestions(data);
  }, [chantierId, active]);
  return useFocusData(load, undefined, `questions:${chantierId}`)[0] ?? [];
}
