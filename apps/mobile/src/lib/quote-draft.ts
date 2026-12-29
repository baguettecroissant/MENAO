import {
  draftSummary,
  parseAiAgents,
  parseDraftLines,
  type DraftLine,
  type DraftSummary,
} from "@menao/core";
import { supabase } from "./supabase";

/**
 * Brouillon de devis préparé dès l'acceptation (F-235, ADR 0433), comme sur le site : patron et
 * chef d'équipe (RLS), formules Premium et Ultimate.
 */
export type QuoteDraftCard =
  | { kind: "preparing" }
  | {
      kind: "ready";
      summary: DraftSummary;
      /** Points à vérifier pendant la visite, gardés une fois le brouillon repris. */
      checks: string[];
      /** Brouillon repris dans le devis, ou écarté. */
      settled: boolean;
    };

export async function loadQuoteDraftCard(requestId: string): Promise<QuoteDraftCard | null> {
  const [{ data: agents }, { data }] = await Promise.all([
    supabase.rpc("my_ai_agents"),
    supabase
      .from("quote_auto_drafts")
      .select("status, lines, checks, settled_at")
      .eq("request_id", requestId)
      .maybeSingle(),
  ]);
  if (!parseAiAgents(agents).agents.quoteDraft || !data) return null;
  if (data.status === "a_preparer" || data.status === "en_cours") return { kind: "preparing" };
  if (data.status !== "pret") return null;
  const lines = parseDraftLines(data.lines);
  if (lines.length === 0) return null;
  const checks = Array.isArray(data.checks) ? data.checks : [];
  return {
    kind: "ready",
    summary: draftSummary(lines),
    checks: checks.filter((c): c is string => typeof c === "string"),
    settled: data.settled_at !== null,
  };
}

/** Lignes d'un brouillon prêt et pas encore repris, pour l'éditeur du devis. */
export async function pendingDraftLines(requestId: string): Promise<DraftLine[] | null> {
  const { data } = await supabase
    .from("quote_auto_drafts")
    .select("status, lines, settled_at")
    .eq("request_id", requestId)
    .maybeSingle();
  if (!data || data.status !== "pret" || data.settled_at) return null;
  const lines = parseDraftLines(data.lines);
  return lines.length ? lines : null;
}

/** Brouillon repris dans le devis enregistré, ou écarté (« Tout effacer », « Écarter »). */
export async function settleQuoteDraft(requestId: string): Promise<void> {
  await supabase.rpc("artisan_settle_quote_draft", { p_request_id: requestId });
}
