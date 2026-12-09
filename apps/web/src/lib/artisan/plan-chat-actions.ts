"use server";

import { z } from "zod";
import { requireTeamPermission } from "./space";
import { getPlanChat, type PlanChatMessage, type PlanChatResult } from "./plan-chat";

export type PlanChatReply =
  | {
      status: "ok";
      kind: "answer" | "question";
      messageId: string;
      answer: string;
      result: PlanChatResult;
      used: number;
      limit: number;
    }
  | { status: "quota"; used?: number; limit?: number }
  | { status: "busy" | "timeout" | "unavailable" | "forbidden" | "invalid" | "error" };

/**
 * Conversation enregistrée, relue pendant l'attente (F-263, point 122) : la réponse est en base
 * avant que l'appel ne revienne, ou même s'il est coupé en route.
 */
export async function reloadPlanChat(
  tenderId: string,
): Promise<{ messages: PlanChatMessage[]; quota: { used: number; limit: number } } | null> {
  if (!z.uuid().safeParse(tenderId).success) return null;
  const { supabase } = await requireTeamPermission("money");
  return getPlanChat(supabase, tenderId);
}
