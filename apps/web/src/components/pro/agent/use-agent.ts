"use client";

import { createAgentChat, type AgentChat, type AgentView } from "@menao/core";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { fr } from "@/i18n/fr";
import { agentBackend } from "@/lib/artisan/agent-client";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { createClient } from "@/lib/supabase/client";

/** Chantier sous les yeux de l'artisan : « préviens-le » parle de lui. */
const SITE = /^\/pro\/(?:chantiers|messages)\/([0-9a-f]{8}-[0-9a-f-]{27})/;

/** La discussion (`createAgentChat`) et ce qu'elle montre à cet instant. */
export type Agent = Omit<AgentChat, "initial" | "view" | "subscribe"> &
  AgentView & {
    /** La discussion elle-même, pour qui la suit hors de l'écran (conversation parlée, F-485). */
    source: Pick<AgentChat, "view" | "subscribe">;
  };

/** Suit une discussion ; l'onglet retrouvé, elle se relit si elle a pu changer ailleurs. */
export function useChat(chat: AgentChat): Agent {
  const view = useSyncExternalStore(chat.subscribe, chat.view, () => chat.initial);
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === "visible") chat.refresh();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [chat]);
  return { ...chat, ...view, source: chat };
}

/**
 * Une discussion par espace ouvert, gardée avec ses autres lectures : changer de page ou fermer le
 * panneau n'arrête rien, se déconnecter l'oublie.
 */
const chats = new WeakMap<QueryClient, AgentChat>();
function useSpaceChat(): AgentChat {
  const client = useQueryClient();
  let chat = chats.get(client);
  if (!chat) {
    chat = createAgentChat(agentBackend(createClient()), { failed: fr.pro.agent.card.failed });
    chats.set(client, chat);
  }
  return chat;
}

/** En service sur cette base et pour ce compte. */
export function useAgentAvailable(): boolean {
  const chat = useSpaceChat();
  return useSyncExternalStore(
    chat.subscribe,
    () => !!chat.view().thread,
    () => false,
  );
}

/** Cette personne peut être appelée, et sa formule comprend la voix (F-510). */
export function useCallable(): boolean {
  const chat = useSpaceChat();
  return useSyncExternalStore(
    chat.subscribe,
    () => !!chat.view().thread?.reglages?.points?.appels,
    () => false,
  );
}

/** La discussion de l'espace ; un geste passé relit ses écrans, ceux du serveur aussi. */
export function useSpaceAgent(): Agent {
  const agent = useChat(useSpaceChat());
  const client = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const [before] = useState(agent.changes);
  const refreshSpace = useEffectEvent(() => {
    void client.invalidateQueries({ queryKey: PRO_KEY });
    router.refresh();
  });
  useEffect(() => {
    if (agent.changes !== before) refreshSpace();
  }, [agent.changes, before]);
  return {
    ...agent,
    // Pendant un appel, il ne regarde pas l'écran : la page ouverte n'y change rien.
    ask: (text, chantierId, files, spoken, call) =>
      agent.ask(
        text,
        chantierId ?? (call ? undefined : SITE.exec(pathname)?.[1]),
        files,
        spoken,
        call,
      ),
  };
}
