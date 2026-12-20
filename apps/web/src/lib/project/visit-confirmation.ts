"use server";

import { VISIT_ANSWERS, VISIT_CONFIRMATION_CODE, type VisitAnswer } from "@menao/core";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Réponse du client au rappel de la veille, sans connexion (F-333, ADR 0516) : le code du lien
 * est le seul droit, vérifié par la base (answer_visit_confirmation, idempotente).
 */
export async function answerVisitConfirmation(
  code: string,
  answer: VisitAnswer,
): Promise<{ answer: VisitAnswer } | { error: string }> {
  if (!VISIT_CONFIRMATION_CODE.test(code) || !z.enum(VISIT_ANSWERS).safeParse(answer).success) {
    return { error: fr.errors.generic };
  }
  const { data, error } = await createPublicClient().rpc("answer_visit_confirmation", {
    p_code: code,
    p_answer: answer,
  });
  if (error) {
    return { error: error.code === "22023" ? error.message : fr.errors.generic };
  }
  const parsed = z.enum(VISIT_ANSWERS).safeParse(data);
  return parsed.success ? { answer: parsed.data } : { error: fr.errors.generic };
}
