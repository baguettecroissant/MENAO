import { FunctionsHttpError } from "@supabase/supabase-js";
import { readEvents } from "@/lib/event-stream";
import { createClient } from "@/lib/supabase/client";
import type { PlanChatReply } from "./plan-chat-actions";

const STATUSES = ["quota", "busy", "timeout", "unavailable", "forbidden"] as const;

/** Travail en cours, dit au fil de l'eau : l'outil et ce sur quoi il porte. */
export type PlanChatStep = { outil: string; sujet: string | null };

/** Lit les étapes à mesure qu'elles arrivent, et rend la réponse (dernier événement). */
async function readSteps(
  response: Response,
  onStep: (step: PlanChatStep) => void,
): Promise<PlanChatReply | null> {
  let reply: PlanChatReply | null = null;
  await readEvents(response, ({ type, ...data }) => {
    if (type === "etape") onStep(data as PlanChatStep);
    if (type !== "fin") return false;
    reply = data as PlanChatReply;
    return true;
  });
  return reply;
}

/**
 * Question posée à « Demander à MENAO » (F-160) directement par le navigateur (F-264) : une
 * réponse prend parfois plus d'une minute, au-delà de ce que le serveur du site peut attendre.
 * La fonction plan-chat vérifie le jeton de l'utilisateur (formule, entreprise, quota) comme avant,
 * et dit ce qu'elle fait au fil de l'eau (F-388). `vue` : le plan affiché, pour « ici ».
 */
export async function askPlanChatInBrowser(
  tenderId: string,
  question: string,
  vue: { fichier: number; page: number } | null,
  onStep: (step: PlanChatStep) => void,
): Promise<PlanChatReply> {
  const text = question.trim();
  if (text.length < 2 || text.length > 2000) return { status: "invalid" };
  try {
    const { data, error } = await createClient().functions.invoke<PlanChatReply | Response>(
      "plan-chat",
      {
        method: "POST",
        body: { tenderId, question: text, ...(vue ? { vue } : {}), stream: true },
      },
    );
    if (error instanceof FunctionsHttpError) {
      const body = (await error.context.json().catch(() => null)) as { status?: string } | null;
      const status = STATUSES.find((s) => s === body?.status);
      return status ? { status } : { status: "error" };
    }
    if (error || !data) return { status: "error" };
    return data instanceof Response
      ? ((await readSteps(data, onStep)) ?? { status: "error" })
      : data;
  } catch {
    return { status: "error" };
  }
}
