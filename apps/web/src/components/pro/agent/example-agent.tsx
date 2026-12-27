"use client";

import {
  EXAMPLE_AGENT_IDEAS,
  createAgentChat,
  exampleAgentBackend,
  type AgentLink,
} from "@menao/core";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { agentHref } from "@/lib/artisan/agent-client";
import { exampleDay } from "@/lib/artisan/example-dashboard";
import { EXAMPLES_BASE } from "@/lib/artisan/examples-base";
import { AgentCorner } from "./agent";
import { BriefView, type BriefProps } from "./brief-view";
import { useChat } from "./use-agent";

/** Demandes montrées à l'ouverture ; les autres viennent au fil des réponses. */
const FIRST_IDEAS = 4;

/** Écran d'exemple du lien d'une réponse. */
const exampleScreen = (link: AgentLink) =>
  agentHref(link)?.replace(/^\/pro\//, `${EXAMPLES_BASE}/`) ?? null;

function ExampleBrief(props: BriefProps & { firstName: string | null }) {
  const [todo] = useState(() => exampleDay(new Date()).todo);
  return (
    <BriefView
      {...props}
      todo={todo}
      base={EXAMPLES_BASE}
      ideas={EXAMPLE_AGENT_IDEAS.slice(0, FIRST_IDEAS)}
    />
  );
}

/**
 * Manon dans l'espace d'exemples (F-426, ADR 0594) : la même sonnette que dans l'espace artisan,
 * pour l'artisan qui découvre et pour le conseiller qui montre MENAO. Rien n'est lu, écrit ni
 * envoyé ; tout repart de zéro quand la page est rechargée.
 */
export function ExampleAgent({ firstName }: { firstName: string | null }) {
  const [chat] = useState(() =>
    createAgentChat(exampleAgentBackend(), { failed: fr.pro.agent.card.failed }),
  );
  return (
    <AgentCorner
      agent={useChat(chat)}
      example={{
        brief: (props) => <ExampleBrief {...props} firstName={firstName} />,
        href: exampleScreen,
        note: fr.pro.agent.example,
      }}
    />
  );
}
