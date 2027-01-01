import { router, usePathname, useRootNavigationState } from "expo-router";
import { useEffect, useEffectEvent } from "react";
import { AppState } from "react-native";
import { useAgent, useCallable } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { voiceIncluded } from "@/lib/assistant-voice";
import { CALL_PATH } from "@/lib/call-desk";
import { useReadyCount } from "@/lib/calls";
import { dismissSheets } from "@/lib/dismiss-sheets";
import { useExamplesActive } from "@/lib/examples";
import {
  askToTalk,
  forgetTalk,
  SHORTCUT_PORTRAIT,
  shortcuts,
  TALK_FRESH_MS,
  useTalkAsked,
} from "@/lib/shortcuts";
import { AGENT_PATH } from "./agent-bell";

const RIGHT_MS = 1_500;

/**
 * À la racine de l'application (F-510, ADR 0669) : le widget, le bouton et Siri demandent à lui
 * parler, la discussion s'ouvre et elle écoute ; en retour, ils savent qui elle est et ce qui est prêt.
 */
export function ShortcutsWatch() {
  const { thread } = useAgent();
  const example = useExamplesActive();
  const callable = useCallable();
  const pathname = usePathname();
  const navigable = Boolean(useRootNavigationState()?.key);
  const asked = useTalkAsked();

  useEffect(() => {
    if (!shortcuts) return;
    const read = () => {
      if (shortcuts?.demande()) askToTalk();
    };
    read();
    const pressed = shortcuts.addListener("ouvrir", read);
    const front = AppState.addEventListener("change", (state) => {
      if (state === "active") read();
    });
    return () => {
      pressed.remove();
      front.remove();
    };
  }, []);

  const open = useEffectEvent(async (at: number) => {
    forgetTalk();
    // Trop tard, pas d'assistante ici, ou elle l'appelle déjà.
    if (Date.now() - at > TALK_FRESH_MS || !thread || example || pathname === CALL_PATH) return;
    // Formule sans la voix : elle écoute quand même, et répond par écrit.
    const aloud =
      callable ||
      (await Promise.race([
        voiceIncluded(),
        new Promise<boolean>((done) => setTimeout(() => done(true), RIGHT_MS)),
      ]));
    dismissSheets();
    router.navigate({
      pathname: AGENT_PATH,
      params: aloud ? { parler: String(at) } : { dicter: "1" },
    });
  });
  const known = navigable && thread !== undefined;
  useEffect(() => {
    if (asked !== null && known) void open(asked);
  }, [asked, known]);

  return shortcuts && !example && thread !== undefined ? <Share on={thread !== null} /> : null;
}

/** Son prénom, son visage et ce qui attend : rien d'un client. */
function Share({ on }: { on: boolean }) {
  const { name, voice } = useAssistant();
  const ready = useReadyCount();
  const portrait = SHORTCUT_PORTRAIT[voice.key];
  useEffect(() => {
    if (!on) shortcuts?.partager(null, null, 0);
    else if (ready !== undefined) shortcuts?.partager(name, portrait, ready);
  }, [on, name, portrait, ready]);
  return null;
}
