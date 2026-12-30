import { describe, expect, it } from "vitest";
import { byUrgency, countByFamily, taskUrgency } from "../src/team-tasks";

const now = new Date("2027-01-04T09:00:00Z");
const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();

describe("« À traiter » (ADR 0640)", () => {
  it("range par échéance, puis les plus anciens sans délai", () => {
    const list = [
      { n: "sans délai, récent", dueAt: null, receivedAt: at(-1) },
      { n: "demain", dueAt: at(20), receivedAt: at(-2) },
      { n: "en retard", dueAt: at(-2), receivedAt: at(-50) },
      { n: "sans délai, ancien", dueAt: null, receivedAt: at(-90) },
    ];
    expect([...list].sort(byUrgency).map((t) => t.n)).toEqual([
      "en retard",
      "demain",
      "sans délai, ancien",
      "sans délai, récent",
    ]);
  });

  it("dit l'urgence : en retard, bientôt, normal", () => {
    expect(taskUrgency(at(-0.1), now)).toBe("retard");
    expect(taskUrgency(at(6), now)).toBe("bientot");
    expect(taskUrgency(at(6.1), now)).toBe("normal");
    expect(taskUrgency(null, now)).toBe("normal");
  });

  it("compte chaque famille, même vide", () => {
    const counts = countByFamily([
      { family: "appels" },
      { family: "appels" },
      { family: "argent" },
    ]);
    expect(counts.appels).toBe(2);
    expect(counts.argent).toBe(1);
    expect(counts.litiges).toBe(0);
  });
});
