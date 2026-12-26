import "server-only";
import type { ChatAnswer } from "@menao/core";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Réponse de MENAO enregistrée : métré, fournitures, étapes, ou question de précision. */
export type PlanChatResult = ChatAnswer & {
  question?: { texte: string; choix: string[] };
  /** Métré ajouté au DPGF (F-269) : date de l'ajout. */
  ajoute_au_dpgf?: string;
  /** Changements proposés déjà appliqués (F-388) : leurs rangs dans `actions`. */
  actions_faites?: number[];
};

export type PlanChatMessage = {
  id: string;
  role: "artisan" | "menao";
  content: string;
  result: PlanChatResult | null;
  createdAt: string;
};

/** Conversation d'un appel d'offres (lecture : RLS, l'entreprise seule) et questions du mois. */
export async function getPlanChat(supabase: Client, tenderId: string) {
  const [{ data: rows }, { data: quota }] = await Promise.all([
    supabase
      .from("tender_chat_messages")
      .select("id, role, content, result, created_at")
      .eq("tender_id", tenderId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.rpc("artisan_plan_chat_quota"),
  ]);
  // Les 200 derniers messages, du plus ancien au plus récent.
  const messages: PlanChatMessage[] = [...(rows ?? [])].reverse().map((m) => ({
    id: m.id,
    role: m.role === "menao" ? "menao" : "artisan",
    content: m.content,
    result: m.result && typeof m.result === "object" ? (m.result as PlanChatResult) : null,
    createdAt: m.created_at,
  }));
  const q = (quota ?? {}) as { used?: number; limit?: number };
  return { messages, quota: { used: q.used ?? 0, limit: q.limit ?? 40 } };
}
