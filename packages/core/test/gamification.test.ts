import { describe, expect, it } from "vitest";
import {
  claimableReward,
  levelProgress,
  nearestObjectives,
  nextReward,
  type GradeLevel,
} from "../src/gamification";

// Valeurs par défaut des maquettes (niveau 5 à 1 000 XP).
const levels: GradeLevel[] = [
  { level: 1, xpMin: 0, reward: null, rewardDetail: null },
  { level: 2, xpMin: 150, reward: null, rewardDetail: null },
  { level: 3, xpMin: 350, reward: null, rewardDetail: null },
  { level: 4, xpMin: 600, reward: null, rewardDetail: null },
  {
    level: 5,
    xpMin: 1000,
    reward: "Ensemble de chantier MENAO",
    rewardDetail: "Veste et pantalon",
  },
];

describe("gamification (F-24)", () => {
  it("niveau et avancement vers le suivant (maquette : 850 / 1 000 XP, niv. 4 vers niv. 5)", () => {
    const p = levelProgress(levels, 850);
    expect(p.current?.level).toBe(4);
    expect(p.next?.level).toBe(5);
    expect(p.progress).toBeCloseTo(250 / 400);
  });

  it("début et dernier niveau", () => {
    expect(levelProgress(levels, 0)).toMatchObject({
      current: { level: 1 },
      next: { level: 2 },
      progress: 0,
    });
    expect(levelProgress(levels, 1200)).toMatchObject({
      current: { level: 5 },
      next: null,
      progress: 1,
    });
  });

  it("prochaine récompense et récompense à réclamer", () => {
    expect(nextReward(levels, 4)?.level).toBe(5);
    expect(nextReward(levels, 5)).toBeNull();
    expect(claimableReward(levels, 4, [])).toBeNull();
    expect(claimableReward(levels, 5, [])?.reward).toBe("Ensemble de chantier MENAO");
    expect(claimableReward(levels, 5, [5])).toBeNull();
  });
});

describe("objectif le plus proche (F-454)", () => {
  const goal = (code: string, progress: number, target: number, xp = 100) => ({
    code,
    progress,
    target,
    xp,
  });
  const order = (list: ReturnType<typeof goal>[]) => nearestObjectives(list).map((o) => o.code);

  it("le plus avancé d'abord, sans toucher à la liste reçue", () => {
    const list = [goal("a", 1, 15), goal("b", 1, 3), goal("c", 0, 1)];
    expect(order(list)).toEqual(["b", "a", "c"]);
    expect(list.map((o) => o.code)).toEqual(["a", "b", "c"]);
  });

  it("à avancement égal : le moins à faire, puis le plus de points, puis l'ordre reçu", () => {
    expect(order([goal("a", 0, 40), goal("b", 0, 1), goal("c", 0, 5)])).toEqual(["b", "c", "a"]);
    expect(order([goal("a", 0, 1, 50), goal("b", 0, 1, 200), goal("c", 0, 1, 200)])).toEqual([
      "b",
      "c",
      "a",
    ]);
  });

  it("cible nulle : jamais devant un objectif entamé", () => {
    expect(order([goal("a", 0, 0), goal("b", 1, 5)])).toEqual(["b", "a"]);
  });
});
