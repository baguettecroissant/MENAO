import { describe, expect, it } from "vitest";
import {
  lightPageSteps,
  lightPlanBudgets,
  PLAN_LIGHT_BYTES,
  PLAN_PDF_MAX_PAGES,
  suggestPlanPages,
  type WeighedPlan,
} from "../src/plan-weight";

const MB = 1024 * 1024;
const plan = (over: Partial<WeighedPlan>): WeighedPlan => ({
  bytes: 2 * MB,
  pages: 4,
  exact: false,
  picked: false,
  ...over,
});

describe("lightPlanBudgets", () => {
  it("laisse un dossier léger tel quel", () => {
    expect(lightPlanBudgets([plan({}), plan({ bytes: 9 * MB })])).toEqual([null, null]);
  });

  it("allège les PDF lourds, et partage le poids entre leurs pages", () => {
    const [heavy, small] = lightPlanBudgets([
      plan({ bytes: 60 * MB, pages: 40 }),
      plan({ bytes: 0.5 * MB }),
    ]);
    expect(small).toBeNull();
    expect(heavy).toBe(Math.floor((PLAN_LIGHT_BYTES - 0.5 * MB) / 40));
  });

  it("ne dépasse jamais le poids visé, tous plans confondus", () => {
    const plans = [
      plan({ bytes: 14 * MB, pages: 3 }),
      plan({ bytes: 30 * MB, pages: 25 }),
      plan({ bytes: 0.8 * MB, pages: 1 }),
      plan({ bytes: 3 * MB, pages: 6, exact: true }),
    ];
    const total = lightPlanBudgets(plans).reduce<number>(
      (sum, budget, i) =>
        sum + (budget === null ? (plans[i]?.bytes ?? 0) : budget * (plans[i]?.pages ?? 0)),
      0,
    );
    expect(total).toBeLessThanOrEqual(PLAN_LIGHT_BYTES);
  });

  it("ne touche jamais un dessin AutoCAD converti : ses mesures sont dans le fichier", () => {
    expect(
      lightPlanBudgets([plan({ bytes: 14 * MB, exact: true }), plan({ bytes: 6 * MB })])[0],
    ).toBeNull();
  });

  it("laisse tel quel un PDF qui ne s'ouvre pas", () => {
    expect(lightPlanBudgets([plan({ bytes: 40 * MB, pages: null })])).toEqual([null]);
  });

  it("réécrit un PDF dont l'artisan a choisi les pages, même léger", () => {
    const [picked, other] = lightPlanBudgets([plan({ picked: true, pages: 6 }), plan({})]);
    expect(picked).toBeGreaterThan(MB);
    expect(other).toBeNull();
  });

  it("garde de quoi lire une page même quand les autres fichiers prennent toute la place", () => {
    const [heavy] = lightPlanBudgets([
      plan({ bytes: 20 * MB, pages: 10 }),
      plan({ bytes: 14 * MB, exact: true }),
    ]);
    expect(heavy).toBeGreaterThanOrEqual(200 * 1024);
  });
});

describe("lightPageSteps", () => {
  it("rend une page plus grande quand le poids le permet", () => {
    expect(lightPageSteps(1.4 * MB)[0]?.side).toBe(4000);
    expect(lightPageSteps(600 * 1024)[0]?.side).toBe(3200);
    expect(lightPageSteps(150 * 1024)[0]?.side).toBe(2400);
  });

  it("va toujours du plus net au plus léger", () => {
    const steps = lightPageSteps(1.4 * MB);
    for (const [i, step] of steps.entries()) {
      const next = steps[i + 1];
      if (next) expect(next.side * next.quality).toBeLessThan(step.side * step.quality);
    }
  });
});

describe("suggestPlanPages", () => {
  const a4 = { width: 595, height: 842 };
  const a1 = { width: 2384, height: 1684 };

  it("garde toutes les pages d'un dossier court", () => {
    const pages = Array.from({ length: 24 }, () => ({ ...a4, chars: 3000 }));
    expect(suggestPlanPages(pages)).toHaveLength(24);
  });

  it("laisse de côté les pages de texte d'un gros dossier", () => {
    const pages = [
      ...Array.from({ length: 20 }, () => ({ ...a4, chars: 2600 })),
      ...Array.from({ length: 12 }, () => ({ ...a1, chars: 4000 })),
      { ...a4, chars: 300 },
    ];
    expect(suggestPlanPages(pages)).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33]);
  });

  it("garde tout si rien ne ressemble à un plan, sans dépasser ce qui se lit", () => {
    const pages = Array.from({ length: 140 }, () => ({ ...a4, chars: 2600 }));
    expect(suggestPlanPages(pages)).toHaveLength(PLAN_PDF_MAX_PAGES);
  });
});
