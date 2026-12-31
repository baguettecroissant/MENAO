import {
  agentFailure,
  agentRefusal,
  agentRouteUrl,
  askRenewed,
  nearBase,
  readAgentAnswer,
  type AgentBackend,
  type AgentCard,
  type AgentLink,
  type AgentScreen,
  type AgentThread,
} from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import type { createClient } from "@/lib/supabase/client";
import { refreshLibraryPrices } from "./library-actions";
import { settingsHref } from "./settings-paths";

type BrowserClient = ReturnType<typeof createClient>;

/**
 * Réveille l'assistante quand le micro s'ouvre (F-485) : endormie, elle ferait attendre la première
 * réponse. Rien n'est demandé.
 */
export function wakeAgent(supabase: BrowserClient): void {
  for (const name of ["transcribe", "artisan-agent", "assistant-speech"]) {
    void supabase.functions.invoke(nearBase(name), { method: "GET" });
  }
  // La consigne se met en mémoire pendant qu'il parle (F-495) : la première réponse vient plus vite.
  void supabase.functions.invoke(nearBase("artisan-agent"), {
    body: { reveil: true, joins: true },
  });
}

/**
 * L'assistante personnelle vue du navigateur (F-422, ADR 0590) : fil, question au fil de l'eau,
 * gestes confirmés, annulés ou écartés. La base vérifie les droits à chaque geste.
 */
export function agentBackend(supabase: BrowserClient): AgentBackend {
  return {
    async load() {
      const { data, error } = await supabase.rpc("my_assistant_thread", {});
      if (error?.code === "PGRST202" || error?.code === "42501") return null;
      if (error) throw new Error(`Lecture impossible (${error.code})`);
      return data as unknown as AgentThread;
    },
    async ask(body, on) {
      return askRenewed(
        async () => {
          const { data, error } = await supabase.functions.invoke<{ status?: string } | Response>(
            nearBase("artisan-agent"),
            { method: "POST", body },
          );
          if (error instanceof FunctionsHttpError) {
            return agentFailure(
              (await error.context.json().catch(() => null)) as { status?: string } | null,
            );
          }
          if (error || !data) return "error";
          return data instanceof Response ? readAgentAnswer(data, on) : agentFailure(data);
        },
        async () => !(await supabase.auth.refreshSession()).error,
      );
    },
    async settle(act, { id, kind }, text) {
      const { data, error } = await supabase.rpc(
        act === "run"
          ? "assistant_run_action"
          : act === "undo"
            ? "assistant_undo_action"
            : "assistant_drop_action",
        { p_action_id: id, ...(text === undefined ? {} : { p_text: text }) },
      );
      if (error) return { refused: agentRefusal(error) };
      // Prix de l'heure changé ou remis : les ouvrages calculés avec lui suivent.
      if (kind === "reglages_devis" && act !== "drop") {
        // Le réglage est fait : un recalcul raté ne le refuse pas.
        await refreshLibraryPrices().catch(() => undefined);
      }
      return (data ?? {}) as Pick<AgentCard, "status" | "reversible">;
    },
    async edit(id, text) {
      const { error } = await supabase.rpc("assistant_edit_action", {
        p_action_id: id,
        p_text: text,
      });
      return error && (agentRefusal(error) ?? "");
    },
    async forget(what, id) {
      await (what === "reminder"
        ? supabase.rpc("assistant_drop_reminder", { p_id: id })
        : supabase.rpc("assistant_forget", { p_id: id }));
    },
    async saveNote(id, text, topic) {
      const { error } = await supabase.rpc("assistant_save_note", {
        // Nouvelle : pas d'identifiant, que le type généré ne prévoit pas.
        p_id: id as string,
        p_texte: text,
        p_sujet: topic,
      });
      return error && (agentRefusal(error) ?? "");
    },
    async forgetAll() {
      const { error } = await supabase.rpc("assistant_forget_all");
      return error && (agentRefusal(error) ?? "");
    },
    async setPreferences({ apprendre, matin, soir, heure, clients }) {
      const saved = await Promise.all([
        supabase.rpc("set_assistant_settings", {
          p_apprendre: apprendre,
          p_matin: matin,
          p_soir: soir,
          p_heure: heure,
        }),
        // Répondre aux clients (F-488) : seulement si la base connaît ce réglage.
        ...(clients === undefined
          ? []
          : [supabase.rpc("set_assistant_clients", { p_ouvert: clients })]),
      ]);
      const error = saved.find((r) => r.error)?.error;
      return error ? (agentRefusal(error) ?? "") : null;
    },
    async clear() {
      return !(await supabase.rpc("assistant_clear")).error;
    },
  };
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
  notes: "/pro/notes",
  courriers: "/pro/courriers",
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
export function agentHref({ ecran, id, adresse }: AgentLink): string | null {
  switch (ecran) {
    case "chantier":
      return id ? `/pro/chantiers/${id}` : null;
    case "preparer_devis":
      return id ? `/pro/chantiers/${id}/devis` : null;
    case "note_technique":
      return id ? `/pro/chantiers/${id}/note` : null;
    case "demande":
      return id ? `/pro/demandes/${id}` : null;
    case "conversation":
      return id ? `/pro/messages/${id}` : null;
    case "appel":
      return id ? `/pro/secretaire/appels/${id}` : null;
    case "appel_offres":
      return id ? `/pro/demandes/appels-offres/${id}` : null;
    case "facture":
      return id ? `/factures/${id}/pdf` : null;
    case "courrier":
      return id ? `/pro/courriers?courrier=${id}` : null;
    case "itineraire":
      return adresse ? agentRouteUrl(adresse, "google") : null;
    default:
      return SCREEN_HREF[ecran];
  }
}
