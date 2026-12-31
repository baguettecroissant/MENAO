import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEW_EAR } from "../src/agent-voice";
import { createLiveEar, hearLive, type LiveSocket, silenceNeeded } from "../src/live-ear";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const SOUND = new Uint8Array(3200);
/** Une écoute jouée à la main : le service répond ce que l'essai décide. */
function ear(
  pass: () => Promise<unknown> = async () => ({ adresse: "wss://x", jeton: "j", mots: ["MENAO"] }),
) {
  const sent: { type: string }[] = [];
  let opened = 0;
  let socket: LiveSocket | null = null;
  const live = createLiveEar({
    pass: pass as never,
    connect: () => {
      opened++;
      return (socket = {
        send: (data: string) => sent.push(JSON.parse(data) as { type: string }),
        close: () => undefined,
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
      });
    },
  });
  const tell = (event: object) => socket?.onmessage?.({ data: JSON.stringify(event) });
  return {
    live,
    tell,
    types: () => sent.map((m) => m.type),
    opened: () => opened,
    lose: () => socket?.onclose?.(),
    async ready() {
      await vi.advanceTimersByTimeAsync(0);
      tell({ type: "session.created" });
      tell({ type: "session.updated" });
    },
  };
}
const words = (text: string) => ({ type: "transcription.text.delta", text });

describe("silenceNeeded", () => {
  it("répond vite à une phrase finie, attend quand il cherche ses mots", () => {
    expect(silenceNeeded("Qu'est-ce que j'ai demain ?")).toBeLessThan(600);
    expect(silenceNeeded("Bloque jeudi matin.")).toBeLessThan(600);
    for (const hanging of [
      "Il me faudrait un devis pour",
      "Un devis pour...",
      "Appelle Monsieur Fabre et,",
      "Alors il me faut euh.",
      "Prépare le devis de l'",
      "Où en est le chantier de M.",
      "Rappelle Mme.",
    ]) {
      expect(silenceNeeded(hanging)).toBeGreaterThan(1400);
    }
  });
  it("laisse venir la demande après une entrée en matière", () => {
    expect(silenceNeeded("Bonjour Manon.")).toBeGreaterThan(900);
    expect(silenceNeeded("Dis-moi,")).toBeGreaterThan(900);
  });
  it("ne prend pas une fin de mot pour un mot de liaison", () => {
    expect(silenceNeeded("Montre-moi le planning.")).toBeLessThan(600);
    expect(silenceNeeded("Ajoute la salle de bain.")).toBeLessThan(600);
    expect(silenceNeeded("Envoie-le.")).toBeLessThan(600);
  });
});

describe("createLiveEar", () => {
  it("garde ses premiers mots le temps que la liaison s'ouvre", async () => {
    const s = ear();
    const turn = s.live.turn();
    turn.push(SOUND, 0);
    turn.push(SOUND, 0);
    expect(turn.alive()).toBe(false);
    await s.ready();
    expect(turn.alive()).toBe(true);
    expect(s.types()).toEqual(["session.update", "input_audio.append", "input_audio.append"]);
  });
  it("phrase finie : la fin est là presque aussitôt", async () => {
    const s = ear();
    const turn = s.live.turn();
    await s.ready();
    s.tell(words("Bloque jeudi"));
    turn.push(SOUND, 500);
    // Le dernier mot est encore en route : pas de point, on attend.
    expect(turn.over()).toBe(false);
    s.tell(words(" matin."));
    expect(turn.over()).toBe(true);
    expect(await turn.end()).toBe("Bloque jeudi matin.");
  });
  it("un point au milieu : les mots encore en route ne sont pas coupés", async () => {
    const s = ear();
    const turn = s.live.turn();
    await s.ready();
    s.tell(words("C'est bien."));
    turn.push(SOUND, 0);
    // Il dit « Bloque jeudi » ; ses mots ne sont pas encore écrits quand il se tait.
    await vi.advanceTimersByTimeAsync(1500);
    turn.push(SOUND, 600);
    expect(turn.over()).toBe(false);
    s.tell(words(" Bloque jeudi"));
    await vi.advanceTimersByTimeAsync(300);
    turn.push(SOUND, 900);
    expect(turn.over()).toBe(false);
    s.tell(words(" matin."));
    expect(turn.over()).toBe(true);
  });
  it("il cherche un mot, puis reprend : rien n'est coupé", async () => {
    const s = ear();
    const turn = s.live.turn();
    await s.ready();
    s.tell(words("Un devis pour"));
    s.tell({ type: "turn.end" });
    turn.push(SOUND, 1200);
    await vi.advanceTimersByTimeAsync(900);
    expect(turn.over()).toBe(false);
    s.tell({ type: "turn.start" });
    turn.push(SOUND, 0);
    s.tell(words(" une terrasse."));
    expect(turn.over()).toBe(false);
    turn.push(SOUND, 500);
    expect(turn.over()).toBe(true);
  });
  it("le service entend la fin même quand le micro croit entendre du bruit", async () => {
    const s = ear();
    const turn = s.live.turn();
    await s.ready();
    s.tell(words("Bloque jeudi matin."));
    turn.push(SOUND, 0);
    s.tell({ type: "turn.eager_end" });
    expect(turn.over()).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    turn.push(SOUND, 0);
    expect(turn.over()).toBe(true);
  });
  it("portrait touché en pleine phrase : ses derniers mots sont attendus", async () => {
    const s = ear();
    const turn = s.live.turn();
    await s.ready();
    s.tell(words("Bloque"));
    const end = turn.end();
    s.tell(words(" jeudi."));
    await vi.advanceTimersByTimeAsync(800);
    expect(await end).toBe("Bloque jeudi.");
  });
  it("une seule liaison pour plusieurs phrases, les mots ne se mélangent pas", async () => {
    const s = ear();
    const first = s.live.turn();
    await s.ready();
    s.tell(words("Un."));
    const end = first.end();
    await vi.advanceTimersByTimeAsync(800);
    expect(await end).toBe("Un.");
    s.tell(words(" reste"));
    const second = s.live.turn();
    s.tell(words("Deux."));
    expect(second.text()).toBe("Deux.");
    expect(s.opened()).toBe(1);
  });
  it("liaison perdue : l'enregistrement prend le relais, puis elle se rouvre", async () => {
    const s = ear();
    const turn = s.live.turn();
    await s.ready();
    s.lose();
    expect(turn.alive()).toBe(false);
    expect(turn.over()).toBe(false);
    s.live.turn();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.opened()).toBe(2);
  });
  it("pas d'écoute en direct ici : rien ne bloque", async () => {
    const s = ear(async () => null);
    const turn = s.live.turn();
    await vi.advanceTimersByTimeAsync(0);
    turn.push(SOUND, 0);
    expect(turn.alive()).toBe(false);
    expect(await turn.end()).toBe("");
  });
  it("écrit MENAO comme il faut", async () => {
    const s = ear();
    const turn = s.live.turn();
    await s.ready();
    s.tell(words("Ouvre Ménao."));
    expect(turn.text()).toBe("Ouvre MENAO.");
  });
  it("liaison ouverte mais muette : l'enregistrement est relu", async () => {
    const s = ear();
    const turn = s.live.turn();
    expect(hearLive(turn, NEW_EAR, "parle")).toBe("parle");
    await s.ready();
    expect(hearLive(turn, { ...NEW_EAR, quietMs: 1200 }, "fini")).toBe("attend");
    expect(hearLive(turn, { ...NEW_EAR, quietMs: 2600 }, "fini")).toBe("fini");
    expect(hearLive(turn, { ...NEW_EAR, waitedMs: 15_000 }, "attend")).toBe("personne");
    s.tell(words("Bloque"));
    expect(hearLive(turn, { ...NEW_EAR, waitedMs: 15_000 }, "attend")).toBe("parle");
  });
});
