"use client";

import { Keyboard, Phone } from "lucide-react";
import { use, useState } from "react";
import { PHONE } from "@/components/assistant/use-phone-window";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { Button, ButtonLink, focusRing } from "@/components/ui";
import { ProSpaceContext } from "@/components/pro/app/space-context";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { wakeVoice } from "@/lib/artisan/assistant-voice";
import type { AnyRoute } from "@/lib/route";
import type { Agent } from "./use-agent";
import { type TalkCall, useTalk } from "./use-talk";
import "./talk.css";
import "./call.css";

const t = fr.pro.agent.talk;
const tc = fr.pro.agent.call;

/**
 * Ils se parlent (F-485, ADR 0646) : à la place de la saisie, sous la discussion qui s'écrit. Son
 * portrait se touche pour couper la parole, envoyer tout de suite ou reprendre.
 */
export function TalkDock({
  agent,
  call,
  stepText,
  onWrite,
  onEnd,
}: {
  agent: Agent;
  /** C'est elle qui appelle (F-510). */
  call?: TalkCall;
  /** Ce qu'elle est en train de faire. */
  stepText: string;
  onWrite: () => void;
  onEnd: () => void;
}) {
  const { name } = useAssistant();
  const { state, trouble, face, touch } = useTalk(agent, call);
  const [phone] = useState(() => window.matchMedia(PHONE).matches);
  const space = use(ProSpaceContext);
  // Logiciel seul (F-515) : la voix est une option, pas une formule.
  const option = space?.software ? fr.pro.software.locked : null;
  const hint =
    trouble === "formule" && option
      ? option.voice
      : trouble
        ? t.troubles[trouble]
        : call && phone
          ? tc.eyes
          : t.hints[state];
  const locked = trouble === "formule";
  const patron = space?.teamPosition === "patron";
  const busy = state === "reflechit" || state === "ecrit";
  return (
    <section
      className="tk animate-menao-fade-up"
      data-state={state}
      aria-label={(call ? tc.talk : t.title)(name)}
    >
      <button
        ref={face}
        type="button"
        onClick={() => {
          // Dans son toucher : l'iPhone ne laisse parler que là.
          if (state !== "ecoute") wakeVoice();
          touch();
        }}
        disabled={busy || locked}
        aria-label={t.touch[state]}
        className={`tk-face ${focusRing}`}
      >
        <AssistantFace className="" />
      </button>
      <p role="status" className="tk-title">
        {frenchSpacing(
          locked
            ? t.locked(name)
            : state === "reflechit" && agent.step
              ? stepText
              : t.states[state],
        )}
      </p>
      <p className="tk-hint" role={trouble ? "alert" : undefined}>
        {frenchSpacing(hint)}
      </p>
      <div className="tk-foot">
        <Button type="button" variant="secondary" onClick={onWrite}>
          <Keyboard aria-hidden="true" className="size-5" />
          {t.write}
        </Button>
        {locked && patron ? (
          <ButtonLink href={"/pro/entreprise/formule" as AnyRoute} variant="dark">
            {option?.voiceCta ?? t.plans}
          </ButtonLink>
        ) : call ? (
          <button type="button" onClick={onEnd} className={`tk-fin ${focusRing}`}>
            <Phone
              aria-hidden="true"
              className="rotate-[135deg]"
              fill="currentColor"
              strokeWidth={0}
            />
            {tc.hangUp}
          </button>
        ) : (
          <Button type="button" variant="dark" onClick={onEnd}>
            {t.end}
          </Button>
        )}
      </div>
    </section>
  );
}
