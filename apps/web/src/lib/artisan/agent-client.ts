import type { AgentActionView, AgentLink, AgentResult, AgentScreen } from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { readEvents } from "@/lib/event-stream";
import type { createClient } from "@/lib/supabase/client";
import { settingsHref } from "./settings-paths";

/**
 * L'assistante personnelle vue du navigateur (F-422, ADR 0590) : fil, question au fil de l'eau,
 * gestes confirmés, annulés ou écartés. La base vérifie les droits à chaque geste.
 */

type BrowserClient = ReturnType<typeof createClient>;

export type AgentCard = {
  id: string;
  kind: string;
  args: Record<string, unknown>;
  view: AgentActionView;
  status: "a_confirmer" | "faite" | "annulee" | "ecartee";
  reversible: boolean;
  done_at: string | null;
};
export type AgentMessage = {
  id: string;
  role: "artisan" | "assistante";
  status: "en_cours" | "terminee" | "echec";
  content: string;
  result: AgentResult | null;
  created_at: string;
  actions: AgentCard[];
};
export type AgentReminder = {
  id: string;
  texte: string;
  le: string;
  chantier_id: string | null;
  chantier: string | null;
};
export type AgentThread = {
  messages: AgentMessage[];
  rappels: AgentReminder[];
  memoire: { id: string; texte: string }[];
};

/** À part des autres lectures de l'espace : un geste relit l'espace, pas la conversation. */
export const agentKey = (artisanId: string) => ["assistante", artisanId] as const;

/** `null` : assistante pas encore en service sur cette base, ou compte sans espace. */
export async function fetchAgentThread(supabase: BrowserClient): Promise<AgentThread | null> {
  const { data, error } = await supabase.rpc("my_assistant_thread", {});
  if (error?.code === "PGRST202" || error?.code === "42501") return null;
  if (error) throw new Error(`Lecture impossible (${error.code})`);
  return data as unknown as AgentThread;
}

const FAILURES = ["quota", "busy", "occupee", "unavailable", "forbidden", "invalid"] as const;
export type AgentFailure = (typeof FAILURES)[number] | "timeout" | "error";

export type AgentEvents = {
  onStart(ids: { question: string; answer: string }): void;
  onStep(step: { outil: string; sujet: string | null }): void;
  onAction(action: AgentCard & { message_id: string }): void;
  onEnd(end: { content: string; result: AgentResult | null; failure: AgentFailure | null }): void;
};

/**
 * Pose une question. Rend `null` quand la réponse est arrivée, le motif d'un refus, ou « error »
 * quand le fil s'est coupé en route : la réponse continue côté serveur et se relit dans le fil.
 */
export async function askAgentInBrowser(
  supabase: BrowserClient,
  body: { question: string; chantierId?: string },
  on: AgentEvents,
): Promise<AgentFailure | null> {
  try {
    const { data, error } = await supabase.functions.invoke<{ status?: string } | Response>(
      "artisan-agent",
      { method: "POST", body },
    );
    const refused = (value: { status?: string } | null) =>
      FAILURES.find((s) => s === value?.status) ?? "error";
    if (error instanceof FunctionsHttpError) {
      return refused((await error.context.json().catch(() => null)) as { status?: string } | null);
    }
    if (error || !data) return "error";
    if (!(data instanceof Response)) return refused(data);
    let ended = false;
    await readEvents(data, ({ type, ...event }) => {
      if (type === "debut") {
        on.onStart({ question: String(event.question_id), answer: String(event.reponse_id) });
      }
      if (type === "etape") on.onStep(event as { outil: string; sujet: string | null });
      if (type === "action") on.onAction(event.action as AgentCard & { message_id: string });
      if (type !== "fin") return false;
      ended = true;
      on.onEnd({
        content: String(event.content ?? ""),
        result: (event.result ?? null) as AgentResult | null,
        failure: event.status === "ok" ? null : event.status === "timeout" ? "timeout" : "error",
      });
      return true;
    });
    return ended ? null : "error";
  } catch {
    return "error";
  }
}

// ---------------------------------------------------------------------------
// Écrans à ouvrir
// ---------------------------------------------------------------------------

const SCREEN_HREF: Record<AgentScreen, string> = {
  accueil: "/pro/tableau-de-bord",
  demandes: "/pro/demandes",
  appels_offres: "/pro/demandes/appels-offres",
  chantiers: "/pro/chantiers",
  agenda: "/pro/agenda",
  disponibilites: "/pro/agenda/disponibilites",
  messages: "/pro/messages",
  secretaire: "/pro/secretaire",
  argent: "/pro/argent",
  devis: "/pro/devis",
  factures: "/pro/factures",
  depenses: "/pro/depenses",
  clients: "/pro/clients",
  bibliotheque: "/pro/bibliotheque",
  comptable: "/pro/comptable",
  fiche: "/pro/profil",
  avis: "/pro/avis",
  grade: "/pro/grade",
  partager: "/pro/partager",
  entreprise: "/pro/entreprise",
  documents: settingsHref("documents"),
  zone: settingsHref("zone"),
  metiers: settingsHref("metiers"),
  paiements: settingsHref("paiements"),
  formule: settingsHref("formule"),
  equipe: "/pro/equipe",
  aide: "/pro/aide",
};

/** Adresse de l'écran proposé par une réponse. */
export function agentHref({ ecran, id }: AgentLink): string | null {
  switch (ecran) {
    case "chantier":
      return id ? `/pro/chantiers/${id}` : null;
    case "preparer_devis":
      return id ? `/pro/chantiers/${id}/devis` : null;
    case "demande":
      return id ? `/pro/demandes/${id}` : null;
    case "conversation":
      return id ? `/pro/messages/${id}` : null;
    case "appel":
      return id ? `/pro/secretaire/appels/${id}` : null;
    default:
      return SCREEN_HREF[ecran];
  }
}
