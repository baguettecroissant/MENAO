import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTalk,
  speakLines,
  TALK_FILL_CALL_MS,
  TALK_FILL_MS,
  TALK_HUM_TAKES,
  TALK_HUMS,
  talkHums,
  TALK_HUM_MS,
  type TalkDevice,
  type TalkLine,
  talkLines,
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
    opening?: string;
    silence?: readonly [string, string];
    onBye?: (quiet: boolean) => void;
    steps?: string[];
  } = {},
) {
  let messages: AgentMessage[] = [message("a0", "Réponse d'avant")];
  let working = false;
  let cut = false;
  const listeners = new Set<() => void>();
  const said: TalkLine[] = [];
  let saying = "";
  const asked: string[] = [];
  const states: TalkView["state"][] = [];
  let end: ((got: { audio: string; heard: TalkHeard } | null) => void) | null = null;
  let spoken: (() => void) | null = null;
  let mics = 0;
  let open = 0;
  let reply: AgentMessage | null = message("a1", "C'est noté.");
  const chat = {
    view: () => ({ thread: { messages }, working, step: null, saying }) as unknown as AgentView,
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
      speak: (lines, signal) =>
        new Promise((resolve) => {
          void (async () => {
            for await (const line of lines) if (!signal.aborted) said.push(line);
          })();
          spoken = () => resolve(options.mute ?? null);
          signal.addEventListener("abort", () => resolve(null));
        }),
    },
    chat,
    ask: async (text) => {
      asked.push(text);
      working = cut;
      if (reply) messages = [...messages, reply];
    },
    stepWords: () => options.steps?.shift() ?? "Je regarde.",
    rest: "Le reste est à l'écran.",
    opening: options.opening,
    silence: options.silence,
    onBye: options.onBye,
  });
  talk.subscribe(() => states.push(talk.view().state));
  const settle = async () => {
    for (let i = 0; i < 40; i++) await Promise.resolve();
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
    says(text: string) {
      saying += text;
      for (const l of [...listeners]) l();
    },
    late(next: AgentMessage) {
      working = false;
      saying = "";
      messages = [...messages, next];
      for (const l of [...listeners]) l();
    },
    cut: () => {
      reply = null;
      cut = true;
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
    // « Je vous écoute » n'est dit qu'une fois le micro vraiment ouvert.
    expect(s.states).toEqual(["ecrit", "ecoute", "ecrit", "reflechit", "parle", "ecoute"]);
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
    await s.settle();
    expect(s.said).toEqual(["Je regarde."]);
    s.late(message("a2", "Voilà."));
    await s.settle();
    expect(s.said).toEqual(["Je regarde.", "Voilà."]);
  });
  it("dit ses phrases pendant que la suite s'écrit, sans les redire à la fin", async () => {
    const s = scene();
    s.cut();
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    s.says("Demain, vous avez deux chantiers.");
    await s.settle();
    expect(s.said).toEqual(["Demain, vous avez deux chantiers."]);
    expect(s.talk.view().state).toBe("parle");
    vi.advanceTimersByTime(TALK_FILL_MS + 1);
    s.late(message("a2", "Demain, vous avez deux chantiers. Le premier est à 8 h."));
    await s.settle();
    expect(s.said).toEqual(["Demain, vous avez deux chantiers.", "Le premier est à 8 heures."]);
  });
  it("un petit mot comble l'attente d'une vraie demande", async () => {
    const s = scene({ understood: [{ text: "Bloque jeudi matin chez Fabre" }] });
    s.cut();
    s.talk.touch();
    await s.settle();
    s.phrase();
    await s.settle();
    vi.advanceTimersByTime(TALK_HUM_MS[0] + 1);
    await s.settle();
    expect(s.said).toEqual([TALK_HUMS[0]]);
    vi.advanceTimersByTime(TALK_HUM_MS[1]);
    await s.settle();
    expect(s.said).toEqual([...TALK_HUMS]);
    s.says("Voilà.");
    vi.advanceTimersByTime(TALK_FILL_MS);
    await s.settle();
    expect(s.said).toEqual([...TALK_HUMS, "Voilà."]);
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
  it("elle appelle : elle parle la première, écoute, et raccroche quand elle prend congé (F-510)", async () => {
    const onBye = vi.fn();
    const s = scene({ opening: "Bonsoir Thomas. Alors, cette journée ?", onBye });
    s.talk.touch();
    await s.settle();
    expect(s.said).toEqual(["Bonsoir Thomas. Alors, cette journée ?"]);
    expect(s.mics()).toBe(0);
    s.speakDone();
    await s.settle();
    expect(s.talk.view().state).toBe("ecoute");
    s.phrase();
    await s.settle();
    s.speakDone();
    await s.settle();
    // Sa réponse n'est pas un congé : elle réécoute, sans redire son ouverture.
    expect(s.mics()).toBe(2);
    expect(onBye).not.toHaveBeenCalled();
    s.answerWith(message("a2", "C'est prêt, à relire ce soir. Bonne soirée, Thomas."));
    s.phrase();
    await s.settle();
    s.speakDone();
    await s.settle();
    expect(onBye.mock.calls).toEqual([[false]]);
    expect(s.open()).toBe(0);
    expect(s.said.filter((l) => l === "Bonsoir Thomas. Alors, cette journée ?")).toHaveLength(1);
  });
  it("pendant un appel, elle dit ce qu'elle fait au fur et à mesure, sans se répéter", async () => {
    const steps = ["Je note l'achat.", "Je note l'achat.", "Je prépare le devis."];
    const s = scene({ opening: "Bonsoir.", onBye: vi.fn(), steps });
    s.talk.touch();
    await s.settle();
    s.speakDone();
    await s.settle();
    s.cut();
    s.phrase();
    await s.settle();
    vi.advanceTimersByTime(TALK_FILL_CALL_MS + 1);
    await s.settle();
    expect(s.said).toEqual(["Bonsoir.", "Je note l'achat."]);
    vi.advanceTimersByTime(6000);
    await s.settle();
    expect(s.said).toEqual(["Bonsoir.", "Je note l'achat.", "Je prépare le devis."]);
  });
  it("il ne répond plus : elle demande une fois, puis raccroche d'elle-même", async () => {
    const onBye = vi.fn();
    const s = scene({ opening: "Bonsoir.", silence: ["Vous êtes là ?", "À plus tard."], onBye });
    const quiet = async () => {
      s.speakDone();
      await s.settle();
      s.phrase("personne");
      await s.settle();
    };
    s.talk.touch();
    await s.settle();
    await quiet();
    expect(s.said).toEqual(["Bonsoir.", "Vous êtes là ?"]);
    expect(onBye).not.toHaveBeenCalled();
    // Il a répondu entre-temps : le prochain silence repart de la question.
    s.speakDone();
    await s.settle();
    s.phrase();
    await s.settle();
    await quiet();
    expect(s.said.slice(-1)).toEqual(["Vous êtes là ?"]);
    await quiet();
    expect(s.said.slice(-1)).toEqual(["À plus tard."]);
    s.speakDone();
    await s.settle();
    expect(onBye.mock.calls).toEqual([[true]]);
    expect(s.open()).toBe(0);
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

describe("speakLines", () => {
  const device = (made: string[], played: string[], mute?: TalkMute) => ({
    make: async (line: TalkLine) => {
      made.push(String(typeof line === "string" ? line : "mot"));
      return mute ?? { line };
    },
    play: async (_: unknown, text: string) => {
      played.push(text);
      await Promise.resolve();
    },
  });
  it("première phrase seule, la suite d'un trait, dans l'ordre", async () => {
    const [made, played]: [string[], string[]] = [[], []];
    const lines = talkLines();
    lines.push(TALK_HUMS[0], "Un.", "Deux.", "Trois.");
    lines.end();
    expect(await speakLines(lines, new AbortController().signal, device(made, played))).toBeNull();
    expect(made[0]).toBe("mot");
    expect(made.slice(1).join(" ")).toBe("Un. Deux. Trois.");
    expect(played.join(" ").trim()).toBe("Un. Deux. Trois.");
  });
  it("coupée, elle se tait tout de suite, même si rien n'arrive", async () => {
    const stop = new AbortController();
    const speech = speakLines(talkLines(), stop.signal, device([], []));
    stop.abort();
    expect(await speech).toBeNull();
  });
  it("rend pourquoi elle n'a pas pu", async () => {
    const lines = talkLines();
    lines.push("Un.");
    const played: string[] = [];
    const speech = speakLines(lines, new AbortController().signal, device([], played, "minutes"));
    expect(await speech).toBe("minutes");
    expect(played).toEqual([]);
  });
});

describe("talkHums", () => {
  it("ne redit jamais le même petit mot de suite, et garde les deux familles à part", () => {
    const pick = talkHums();
    for (const [at, hum] of TALK_HUMS.entries()) {
      let last = -1;
      for (let i = 0; i < 50; i++) {
        const next = pick(hum);
        expect(next).not.toBe(last);
        expect(Math.floor(next / (TALK_HUM_TAKES / 2))).toBe(at);
        last = next;
      }
    }
  });
});
