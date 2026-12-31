"use client";

import { createTalk, type AgentStep, type Talk, type TalkView } from "@menao/core";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useAssistant } from "@/components/pro/assistant";
import { fr } from "@/i18n/fr";
import { talkDevice } from "@/lib/artisan/listen";
import type { Agent } from "./use-agent";

/** L'écran reste allumé pendant qu'ils se parlent. */
function useAwake() {
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    let gone = false;
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock
        ?.request("screen")
        .then((got) => {
          if (gone) void got.release();
          else lock = got;
        })
        .catch(() => undefined);
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

const stepWords = (step: AgentStep | null): string => {
  const label = step && fr.pro.agent.steps[step.outil];
  return (typeof label === "function" ? label(null) : label) ?? fr.pro.agent.talk.wait;
};

const PAUSED: TalkView = { state: "pause", trouble: null };

/**
 * Parler avec l'assistante (F-485, ADR 0646), tant que l'écran est là : le déroulé vit dans
 * `createTalk`, l'écran le suit. `face` : l'élément dont l'onde suit la voix, sans redessiner la page.
 */
export function useTalk(agent: Agent) {
  const face = useRef<HTMLButtonElement>(null);
  const [talk, setTalk] = useState<Talk | null>(null);
  const latest = useRef(agent);
  useEffect(() => {
    latest.current = agent;
  });
  useAwake();
  const { key: voice } = useAssistant().voice;
  useEffect(() => {
    const device = talkDevice(
      (level) => face.current?.style.setProperty("--voix", level.toFixed(2)),
      voice,
    );
    const mine = createTalk({
      device,
      chat: latest.current.source,
      ask: (text) => latest.current.ask(text, undefined, undefined, true),
      stepWords,
      rest: fr.pro.agent.talk.rest,
    });

    setTalk(mine);
    mine.touch();
    const hide = () => {
      if (document.visibilityState === "hidden") mine.rest();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      mine.close();
      device.close();
    };
  }, [voice]);
  const view = useSyncExternalStore(
    talk?.subscribe ?? NEVER,
    () => talk?.view() ?? PAUSED,
    () => PAUSED,
  );
  return { ...view, face, touch: () => talk?.touch() };
}
const NEVER = () => () => undefined;
