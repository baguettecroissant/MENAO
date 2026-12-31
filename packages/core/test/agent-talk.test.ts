import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTalk,
  TALK_FILL_MS,
  type TalkDevice,
  type TalkMute,
  type TalkView,
} from "../src/agent-talk";
import type { TalkHeard } from "../src/agent-voice";
import type { AgentMessage, AgentView } from "../src/space-agent-chat";

const message = (id: string, content: string, status: AgentMessage["status"] = "terminee") =>
  ({
    id,
    role: "assistante",
    status,
    content,
    actions: [],
    result: null,
    created_at: "",
  }) as AgentMessage;

/** Une conversation jouée à la main : le micro, l'oreille et la voix obéissent à l'essai. */
function scene(
  options: {
    understood?: Awaited<ReturnType<TalkDevice<string>["understand"]>>[];
    refused?: "formule";
    mute?: TalkMute;
  } = {},
) {
  let messages: AgentMessage[] = [message("a0", "Réponse d'avant")];
  let working = false;
  const listeners = new Set<() => void>();
  const said: string[] = [];
  const asked: string[] = [];
  const states: TalkView["state"][] = [];
  let end: ((got: { audio: string; heard: TalkHeard } | null) => void) | null = null;
  let spoken: (() => void) | null = null;
  let mics = 0;
  let open = 0;
  let reply: AgentMessage | null = message("a1", "C'est noté.");
  const chat = {
    view: () => ({ thread: { messages }, working, step: null }) as unknown as AgentView,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  const understood = [...(options.understood ?? [])];
  const talk = createTalk<string>({
    device: {
      async listen() {
        if (options.refused) return options.refused;
        mics++;
        open++;
        const recording = new Promise<{ audio: string; heard: TalkHeard } | null>((resolve) => {
          end = (got) => {
            open--;
            end = null;
            resolve(got);
          };
        });
        return {
          recording,
          finish: () => end?.({ audio: "son", heard: "parle" }),
          drop: () => end?.(null),
        };
      },
      understand: async () => understood.shift() ?? { text: "Bloque jeudi" },
      speak: (sentences, signal) =>
        new Promise((resolve) => {
          said.push(...sentences);
          spoken = () => resolve(options.mute ?? null);
          signal.addEventListener("abort", () => resolve(null));
        }),
    },
    chat,
    ask: async (text) => {
      asked.push(text);
      if (reply) messages = [...messages, reply];
    },
    stepWords: () => "Je regarde.",
    rest: "Le reste est à l'écran.",
  });
  talk.subscribe(() => states.push(talk.view().state));
  const settle = async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  };
  return {
    talk,
    said,
    asked,
    states,
    settle,
    speakDone: () => spoken?.(),
    phrase: (heard: TalkHeard = "fini") => end?.({ audio: "son", heard }),
    answerWith: (next: AgentMessage | null) => (reply = next),
    late(next: AgentMessage) {
      working = false;
      messages = [...messages, next];
      for (const l of [...listeners]) l();
    },
    cut: () => {
      reply = null;
      working = true;
    },
    mics: () => mics,
    open: () => open,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createTalk", () => {
  it("écoute, demande, répond à voix haute, puis réécoute", async () => {
    const s = scene();
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    expect(s.asked).toEqual(["Bloque jeudi"]);
    expect(s.said).toEqual(["C'est noté."]);
    expect(s.talk.view().state).toBe("parle");
    expect(s.open()).toBe(0);
    s.speakDone();
    await s.settle();
    expect(s.states).toEqual(["ecoute", "ecrit", "reflechit", "parle", "ecoute"]);
    expect(s.mics()).toBe(2);
  });
  it("personne ne parle : pause, micro fermé, rien d'envoyé", async () => {
    const s = scene();
    s.talk.touch();
    await s.settle();
    s.phrase("personne");
    await s.settle();
    expect(s.talk.view()).toEqual({ state: "pause", trouble: null });
    expect(s.asked).toEqual([]);
  });
  it("un bruit pris pour une phrase : elle réécoute", async () => {
    const s = scene({ understood: ["rien"] });
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    expect(s.talk.view().state).toBe("ecoute");
    expect(s.asked).toEqual([]);
  });
  it("coupée pendant qu'elle parle, elle écoute aussitôt", async () => {
    const s = scene();
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    s.talk.touch();
    await s.settle();
    expect(s.talk.view().state).toBe("ecoute");
    expect(s.open()).toBe(1);
  });
  it("n'a pas pu répondre : pause, sans redire la réponse d'avant", async () => {
    const s = scene();
    s.answerWith(null);
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    expect(s.said).toEqual([]);
    expect(s.talk.view().state).toBe("pause");
  });
  it("fil coupé : elle attend la réponse, et dit ce qu'elle fait", async () => {
    const s = scene();
    s.cut();
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    vi.advanceTimersByTime(TALK_FILL_MS + 1);
    expect(s.said).toEqual(["Je regarde."]);
    s.late(message("a2", "Voilà."));
    await s.settle();
    expect(s.said).toEqual(["Je regarde.", "Voilà."]);
  });
  it("fermée en route : plus rien n'est dit, le micro est rendu", async () => {
    const s = scene();
    s.talk.touch();
    await s.settle();
    s.talk.close();
    await s.settle();
    expect(s.open()).toBe(0);
    s.talk.touch();
    expect(s.asked).toEqual([]);
  });
  it("téléphone rangé : elle se tait, mais finit ce qu'elle prépare", async () => {
    const s = scene();
    s.cut();
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    s.talk.rest();
    expect(s.talk.view().state).toBe("reflechit");
  });
  it("touché pendant l'écoute : la phrase part sans attendre", async () => {
    const s = scene();
    s.talk.touch();
    await s.settle();
    s.talk.touch();
    await s.settle();
    expect(s.asked).toEqual(["Bloque jeudi"]);
  });
  it("dit pourquoi la dictée s'arrête", async () => {
    const s = scene({ understood: ["limite"] });
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    expect(s.talk.view()).toEqual({ state: "pause", trouble: "limite" });
  });
  it("formule sans la voix : elle le dit, sans ouvrir le micro", async () => {
    const s = scene({ refused: "formule" });
    s.talk.touch();
    await s.settle();
    expect(s.talk.view()).toEqual({ state: "pause", trouble: "formule" });
    expect(s.mics()).toBe(0);
  });
  it("minutes épuisées : la réponse reste à l'écran, elle ne réécoute pas seule", async () => {
    const s = scene({ mute: "minutes" });
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    s.speakDone();
    await s.settle();
    expect(s.asked).toEqual(["Bloque jeudi"]);
    expect(s.talk.view()).toEqual({ state: "pause", trouble: "minutes" });
    expect(s.mics()).toBe(1);
  });
});
