import { FunctionsHttpError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { PlanChatReply } from "./plan-chat-actions";

const STATUSES = ["quota", "busy", "timeout", "unavailable", "forbidden"] as const;

/**
 * Question posée à « Demander à MENAO » (F-160) directement par le navigateur (F-264) : une
 * réponse prend parfois plus d'une minute, au-delà de ce que le serveur du site peut attendre.
 * La fonction plan-chat vérifie le jeton de l'utilisateur (formule, entreprise, quota) comme avant.
 */
export async function askPlanChatInBrowser(
  tenderId: string,
  question: string,
): Promise<PlanChatReply> {
  const text = question.trim();
  if (text.length < 2 || text.length > 2000) return { status: "invalid" };
  try {
    const { data, error } = await createClient().functions.invoke<PlanChatReply>("plan-chat", {
      method: "POST",
      body: { tenderId, question: text },
    });
    if (error instanceof FunctionsHttpError) {
      const body = (await error.context.json().catch(() => null)) as { status?: string } | null;
      const status = STATUSES.find((s) => s === body?.status);
      return status ? { status } : { status: "error" };
    }
    return error || !data ? { status: "error" } : data;
  } catch {
    return { status: "error" };
  }
}
