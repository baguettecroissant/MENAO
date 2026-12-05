import "server-only";
import { draftSummary, parseDraftLines, type DraftLine, type DraftSummary } from "@menao/core";
import { planRights } from "@/lib/artisan/plan-rights";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type DraftFailure = "trop_court" | "vide" | "indisponible";

/**
 * Carte du brouillon de devis (F-235, maquette du lot 94) sur la demande acceptée et la fiche du
 * chantier : formule sans brouillon, pas encore préparé, en préparation, échec ou prêt à relire.
 */
export type QuoteDraftCardState =
  | { kind: "locked" }
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "failed"; failure: DraftFailure; canRetry: boolean }
  | {
      kind: "ready";
      summary: DraftSummary;
      checks: string[];
      photos: number;
      seconds: number | null;
      /** Repris dans le devis enregistré, ou écarté (« Devis vide »). */
      settled: boolean;
      /** Pas de prix de l'heure : la bibliothèque MENAO chiffre moins de lignes. */
      noHourPrice: boolean;
      lines: DraftLine[];
    };

const FAILURES: readonly DraftFailure[] = ["trop_court", "vide", "indisponible"];

/** Lignes d'un brouillon prêt et pas encore repris, pour l'éditeur du devis. */
export async function pendingDraftLines(
  supabase: Client,
  requestId: string,
): Promise<DraftLine[] | null> {
  const { data } = await supabase
    .from("quote_auto_drafts")
    .select("status, lines, settled_at")
    .eq("request_id", requestId)
    .maybeSingle();
  if (!data || data.status !== "pret" || data.settled_at) return null;
  const lines = parseDraftLines(data.lines);
  return lines.length ? lines : null;
}

/** État de la carte pour une demande acceptée (patron et chef d'équipe, RLS). */
export async function loadQuoteDraftCard(
  supabase: Client,
  requestId: string,
): Promise<QuoteDraftCardState> {
  const [rights, { data: draft }, { data: settings }] = await Promise.all([
    planRights(supabase),
    supabase
      .from("quote_auto_drafts")
      .select("status, lines, checks, failure, photos, duration_ms, runs, settled_at")
      .eq("request_id", requestId)
      .maybeSingle(),
    supabase.from("artisan_pricing_settings").select("hour_price_cents").maybeSingle(),
  ]);
  if (!rights.quoteDraft) return { kind: "locked" };
  if (!draft) return { kind: "idle" };
  if (draft.status === "a_preparer" || draft.status === "en_cours") return { kind: "preparing" };
  if (draft.status === "echec") {
    return {
      kind: "failed",
      failure: FAILURES.find((f) => f === draft.failure) ?? "indisponible",
      canRetry: draft.runs < 5,
    };
  }
  const lines = parseDraftLines(draft.lines);
  const checks = Array.isArray(draft.checks)
    ? draft.checks.filter((c): c is string => typeof c === "string")
    : [];
  return {
    kind: "ready",
    summary: draftSummary(lines),
    checks,
    photos: draft.photos,
    seconds: draft.duration_ms === null ? null : Math.max(1, Math.round(draft.duration_ms / 1000)),
    settled: draft.settled_at !== null,
    noHourPrice: settings?.hour_price_cents == null,
    lines,
  };
}
