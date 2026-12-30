"use client";

import { Keyboard } from "lucide-react";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { canSpeak, wakeVoice } from "@/lib/artisan/device-voice";
import type { Agent } from "./use-agent";
import { useTalk } from "./use-talk";
import "./talk.css";

const t = fr.pro.agent.talk;

/**
 * Ils se parlent (F-485, ADR 0646) : à la place de la saisie, sous la discussion qui s'écrit. Son
 * portrait se touche pour couper la parole, envoyer tout de suite ou reprendre.
 */
export function TalkDock({
  agent,
  stepText,
  onWrite,
  onEnd,
}: {
  agent: Agent;
  /** Ce qu'elle est en train de faire. */
  stepText: string;
  onWrite: () => void;
  onEnd: () => void;
}) {
  const { name } = useAssistant();
  const { state, trouble, face, touch } = useTalk(agent);
  const hint = trouble ? t.troubles[trouble] : canSpeak() ? t.hints[state] : t.mute;
  const busy = state === "reflechit" || state === "ecrit";
  return (
    <section className="tk animate-menao-fade-up" data-state={state} aria-label={t.title(name)}>
      <button
        ref={face}
        type="button"
        onClick={() => {
          // Dans son toucher : l'iPhone ne laisse parler que là.
          if (state !== "ecoute") wakeVoice();
          touch();
        }}
        disabled={busy}
        aria-label={t.touch[state]}
        className={`tk-face ${focusRing}`}
      >
        <AssistantFace className="" />
      </button>
      <p role="status" className="tk-title">
        {frenchSpacing(state === "reflechit" && agent.step ? stepText : t.states[state])}
      </p>
      <p className="tk-hint" role={trouble ? "alert" : undefined}>
        {frenchSpacing(hint)}
      </p>
      <div className="tk-foot">
        <Button type="button" variant="secondary" onClick={onWrite}>
          <Keyboard aria-hidden="true" className="size-5" />
          {t.write}
        </Button>
        <Button type="button" variant="dark" onClick={onEnd}>
          {t.end}
        </Button>
      </div>
    </section>
  );
}
