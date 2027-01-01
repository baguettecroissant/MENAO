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

/** Elle a appelé (F-510) : elle parle la première, et raccroche quand il lui dit au revoir. */
export type TalkCall = {
  id: string;
  ouverture: string;
  /** Finie ; `quiet` : il ne répondait plus. */
  onBye: (quiet: boolean) => void;
};

/**
 * Parler avec l'assistante (F-485, ADR 0646), tant que l'écran est là : le déroulé vit dans
 * `createTalk`, l'écran le suit. `face` : l'élément dont l'onde suit la voix, sans redessiner la page.
 */
export function useTalk(agent: Agent, call?: TalkCall) {
  const face = useRef<HTMLButtonElement>(null);
  const [talk, setTalk] = useState<Talk | null>(null);
  const latest = useRef({ agent, call });
  useEffect(() => {
    latest.current = { agent, call };
  });
  useAwake();
  const { key: voice } = useAssistant().voice;
  useEffect(() => {
    const device = talkDevice(
      (level) => face.current?.style.setProperty("--voix", level.toFixed(2)),
      voice,
    );
    const calling = latest.current.call;
    const mine = createTalk({
      device,
      chat: latest.current.agent.source,
      ask: (text) => latest.current.agent.ask(text, undefined, undefined, true, calling?.id),
      stepWords,
      rest: fr.pro.agent.talk.rest,
      ...(calling && {
        opening: calling.ouverture || undefined,
        silence: fr.pro.agent.call.silence,
        onBye: (quiet: boolean) => latest.current.call?.onBye(quiet),
      }),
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
