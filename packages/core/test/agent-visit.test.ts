import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createVisit, type VisitDevice } from "../src/agent-visit";
import { VISIT_MAX_SECONDS } from "../src/agent-voice";

const settle = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

/** Un micro joué à la main : `part` rend un morceau, `last` part à l'arrêt. */
function scene(draft = "") {
  let onPart: ((audio: string) => void) | null = null;
  let last: string | null = null;
  let open = 0;
  let refuse: "micro" | null = null;
  const waits = new Map<string, () => void>();
  const device: VisitDevice<string> = {
    async record(_cut, part) {
      if (refuse) return refuse;
      open++;
      onPart = part;
      return {
        async stop() {
          open--;
          if (last) part(last);
          last = null;
        },
      };
    },
    async understand(audio) {
      if (audio === "lent") await new Promise<void>((done) => waits.set(audio, done));
      if (audio === "raté") return "echec";
      return audio === "bruit" ? "rien" : { text: `${audio}.` };
    },
  };
  return {
    visit: createVisit(device, draft),
    part: (audio: string) => onPart?.(audio),
    endWith: (audio: string) => (last = audio),
    release: (audio: string) => waits.get(audio)?.(),
    refuse: () => (refuse = "micro"),
    open: () => open,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createVisit", () => {
  it("écrit au fil du récit, puis se relit avec le dernier morceau", async () => {
    const s = scene();
    await s.visit.start();
    s.part("Une douche");
    await settle();
    expect(s.visit.view()).toMatchObject({ mode: "ecoute", told: "Une douche." });
    s.endWith("Avant mars");
    await s.visit.finish();
    expect(s.visit.view()).toMatchObject({ mode: "relit", told: "Une douche. Avant mars." });
    expect(s.open()).toBe(0);
  });
  it("garde l'ordre, même si un morceau tarde", async () => {
    const s = scene();
    await s.visit.start();
    s.part("lent");
    s.part("ensuite");
    await settle();
    expect(s.visit.view().told).toBe("");
    s.release("lent");
    await settle();
    expect(s.visit.view().told).toBe("lent. ensuite.");
  });
  it("compte le temps parlé, pas les pauses", async () => {
    const s = scene();
    await s.visit.start();
    vi.advanceTimersByTime(3000);
    s.visit.pause();
    await settle();
    vi.advanceTimersByTime(5000);
    expect(s.visit.view()).toMatchObject({ mode: "pause", seconds: 3 });
    expect(s.open()).toBe(0);
    await s.visit.start();
    expect(s.visit.view().mode).toBe("ecoute");
  });
  it("s'arrête tout seul au maximum", async () => {
    const s = scene();
    await s.visit.start();
    vi.advanceTimersByTime(VISIT_MAX_SECONDS * 1000);
    await settle();
    expect(s.visit.view()).toMatchObject({ mode: "relit", trouble: "maximum", room: false });
  });
  it("un passage raté se dit, un bruit non", async () => {
    const s = scene();
    await s.visit.start();
    s.part("bruit");
    await settle();
    expect(s.visit.view().trouble).toBeNull();
    s.part("raté");
    await settle();
    expect(s.visit.view().trouble).toBe("manque");
  });
  it("micro refusé : reste où il était, et dit pourquoi", async () => {
    const s = scene("Déjà dit.");
    s.refuse();
    await s.visit.start();
    expect(s.visit.view()).toMatchObject({ mode: "relit", trouble: "micro", told: "Déjà dit." });
  });
  it("écran fermé : micro rendu, récit gardé", async () => {
    const s = scene();
    await s.visit.start();
    s.part("Une douche");
    await settle();
    s.visit.leave();
    await settle();
    expect(s.open()).toBe(0);
    expect(s.visit.view()).toMatchObject({ mode: "pause", told: "Une douche." });
  });
});
