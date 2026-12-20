// Accès aux modèles d'IA (ADR 0012, 0518) : tous les appels passent par l'API Anthropic en direct
// (ANTHROPIC_API_KEY), sans passerelle ni repli vers un autre fournisseur. AI_BASE_URL ne sert
// qu'aux tests (faux serveur e2e/mock-ai.mjs en CI). Adresse et jeton sont toujours explicites :
// les variables ANTHROPIC_BASE_URL et ANTHROPIC_AUTH_TOKEN que le SDK lirait sinon (posées par
// des outils sur un poste de développement) ne détournent jamais la clé vers un autre serveur.
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env.ts";

export type LlmConfig = { client: Anthropic; primary: string; fallback: string };

/** Client Anthropic, ou null sans clé (les fonctions gardent alors leur repli sans IA). */
export function llmConfig(): LlmConfig | null {
  const apiKey = env("ANTHROPIC_API_KEY");
  if (!apiKey) return null;
  const baseURL = env("AI_BASE_URL").replace(/\/$/, "") || "https://api.anthropic.com";
  return {
    client: new Anthropic({ apiKey, authToken: null, baseURL, timeout: 25_000, maxRetries: 1 }),
    primary: env("AI_ANALYZE_MODEL") || "claude-haiku-5-5",
    fallback: env("AI_ANALYZE_FALLBACK_MODEL") || "claude-sonnet-5-5",
  };
}

/** Modèle des lignes de devis dictées (F-19) : Sonnet, la qualité prime sur la rapidité. */
export function quoteModel(): string {
  return env("AI_QUOTE_MODEL") || "claude-sonnet-5-5";
}

/**
 * Modèle de la lecture des plans (F-158, ADR 0324) : Opus 5.5, retenu après évaluation (aucune
 * quantité inventée, lots mieux rangés, plus d'ouvrages relevés sur de vrais plans, pour environ
 * 2 centimes de plus par lecture). `AI_PLAN_MODEL` le change sans code.
 */
export function planModel(): string {
  return env("AI_PLAN_MODEL") || "claude-opus-5-5";
}

/**
 * Modèle du chat « Demander à MENAO » (F-160, ADR 0348) : Sonnet 5.5, retenu après évaluation sur
 * de vrais plans (28 réponses justes sur 28, comme Opus à un cas près, deux fois moins cher et plus
 * rapide). `AI_PLAN_CHAT_MODEL` le change sans code (par exemple pour revenir à Opus).
 */
export function planChatModel(): string {
  return env("AI_PLAN_CHAT_MODEL") || "claude-sonnet-5-5";
}

/**
 * Raisonnement selon le modèle. Haiku 5.5 l'accepte désactivé (réponse la plus rapide) ;
 * Sonnet 5.5 l'impose (« disabled » renvoie une 400 « Reasoning is mandatory ») : raisonnement
 * adaptatif à effort bas, suffisant pour une extraction en sortie structurée.
 */
export function reasoningFor(model: string): {
  thinking: { type: "disabled" } | { type: "adaptive" };
  effort?: "low";
} {
  return /haiku/i.test(model)
    ? { thinking: { type: "disabled" } }
    : { thinking: { type: "adaptive" }, effort: "low" };
}

/** Remplace les noms connus (prénom, nom) par [nom], en complément de scrubPersonalData. */
export function scrubNames(text: string, names: (string | null | undefined)[]): string {
  let clean = text;
  for (const name of names) {
    if (!name || name.trim().length < 2) continue;
    const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    clean = clean.replace(new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, "giu"), "[nom]");
  }
  return clean;
}

/** Première adresse de X-Forwarded-For (posée par la passerelle Supabase). */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "inconnue";
}

/** Empreinte SHA-256 (hexadécimal) : les adresses IP ne sont jamais stockées en clair. */
export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Limite par utilisateur et par adresse IP (fenêtre d'une heure). */
export async function withinHourlyLimits(
  admin: SupabaseClient,
  scope: string,
  userId: string,
  req: Request,
  perUser: number,
  perIp: number,
): Promise<boolean> {
  const ipHash = (await sha256(clientIp(req))).slice(0, 32);
  for (const [key, max] of [
    [`${scope}:user:${userId}`, perUser],
    [`${scope}:ip:${ipHash}`, perIp],
  ] as const) {
    const { data } = await admin.rpc("consume_rate_limit", {
      p_key: key,
      p_max: max,
      p_window_seconds: 3600,
    });
    if (data !== true) return false;
  }
  return true;
}

export type AiRun = {
  function_name:
    | "analyze-need"
    | "transcribe"
    | "quote-from-voice"
    | "read-document"
    | "suggest-need"
    | "describe-photo"
    | "read-expense"
    | "pro-assistant"
    | "client-assistant"
    | "commercial-copilot"
    | "voice-assistant"
    | "artisan-assistant"
    | "read-dpgf"
    | "read-plan"
    | "read-catalog"
    | "plan-chat"
    | "quote-draft";
  model: string;
  outcome: "ok" | "invalide" | "peu_sur" | "refus" | "erreur";
  latency_ms: number;
  input_tokens?: number | null;
  output_tokens?: number | null;
  audio_seconds?: number | null;
  confidence?: number | null;
  project_id?: string | null;
};

/** Journal sans données personnelles (F-06) : métriques uniquement, jamais de texte. */
export async function logAiRuns(admin: SupabaseClient, runs: AiRun[]): Promise<void> {
  if (runs.length === 0) return;
  const { error } = await admin.from("ai_runs").insert(runs);
  if (error) console.error("ai_runs : insertion impossible", error.code);
}
