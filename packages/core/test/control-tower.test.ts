import { describe, expect, it } from "vitest";
import {
  OTHER_SECTOR,
  TOWER,
  type TowerArtisanInput,
  type TowerCampaignInput,
  type TowerInput,
  advisedDailyBudget,
  buildTower,
  sectorOfPostalCode,
  towerCellKey,
} from "../src/control-tower";

const artisan = (id: string, over: Partial<TowerArtisanInput> = {}): TowerArtisanInput => ({
  id,
  name: id,
  postalCode: "06000",
  city: "Nice",
  trades: ["plombier"],
  validatedOn: "2026-10-01",
  target: 4,
  trial: true,
  trialEnd: "2027-01-31",
  paused: false,
  absent: false,
  visible: true,
  received: {},
  direct: 0,
  received30: 0,
  last: null,
  ...over,
});

const campaign = (id: string, over: Partial<TowerCampaignInput> = {}): TowerCampaignInput => ({
  id,
  code: id,
  name: id,
  channel: "google",
  trade: "plombier",
  sector: 1,
  dailyBudget: 1000,
  status: "active",
  link: null,
  notes: null,
  createdOn: "2026-12-01",
  externalId: null,
  auto: false,
  days: [],
  totalSpend: 0,
  projects: 0,
  ...over,
});

const base: TowerInput = {
  month: "2026-12-01",
  today: "2026-12-16",
  defaultTarget: 4,
  spendCap: TOWER.defaultSpendCap,
  requestCost: TOWER.defaultRequestCost,
  priority: true,
  trades: [
    { code: "electricien", label: "Électricien" },
    { code: "plombier", label: "Plombier" },
    { code: "peintre", label: "Peintre" },
  ],
  artisans: [
    artisan("a-sans-demande"),
    artisan("b-servi", { received: { plombier: 3 } }),
    artisan("c-deux-metiers", {
      postalCode: "06600",
      trades: ["plombier", "electricien"],
      received: { plombier: 1 },
    }),
    artisan("d-en-pause", { paused: true }),
    artisan("e-peintre", { postalCode: "99999", trades: ["peintre"], received: { peintre: 4 } }),
  ],
  requests: [
    {
      day: "2026-12-05",
      trade: "peintre",
      postalCode: "99999",
      campaign: null,
      count: 2,
      artisans: 4,
    },
    {
      day: "2026-12-10",
      trade: "plombier",
      postalCode: "06000",
      campaign: "g1",
      count: 1,
      artisans: 2,
    },
    {
      day: "2026-12-12",
      trade: "plombier",
      postalCode: "06000",
      campaign: null,
      count: 1,
      artisans: 1,
    },
    {
      day: "2026-12-12",
      trade: "plombier",
      postalCode: "06600",
      campaign: null,
      count: 1,
      artisans: 1,
    },
  ],
  campaigns: [
    campaign("g1", {
      days: [
        { day: "2026-12-14", spend: 2000, clicks: 12 },
        { day: "2026-12-15", spend: 1000, clicks: null },
      ],
      totalSpend: 3000,
    }),
  ],
};

describe("tour de contrôle des demandes (ADR 0420)", () => {
  it("secteur d'un code postal : le premier secteur qui le cite, sinon « Autres »", () => {
    expect(sectorOfPostalCode("06000")).toBe(1);
    expect(sectorOfPostalCode("06600")).toBe(3);
    // 06140 est cité par les secteurs 3 et 5 : le premier l'emporte.
    expect(sectorOfPostalCode("06140")).toBe(3);
    expect(sectorOfPostalCode("83000")).toBe(OTHER_SECTOR);
    expect(sectorOfPostalCode(null)).toBe(OTHER_SECTOR);
  });

  it("budget conseillé : ce qui manque ÷ 2,5 × le coût, étalé sur les jours restants", () => {
    const input = {
      remaining: 5,
      cost: 3300,
      tracked: 2,
      spend: 3000,
      spendCap: 8000,
      daysLeft: 16,
    };
    // 5 ÷ 2,5 × 33 € = 66 € sur 16 jours = 4,13 € par jour, arrondis à 5 €.
    expect(advisedDailyBudget(input)).toEqual({ daily: 500, capped: false });
    // Plafond : 2 artisans × 80 € − 150 € déjà dépensés = 10 € à étaler.
    expect(advisedDailyBudget({ ...input, spend: 15000 })).toEqual({ daily: 100, capped: true });
    expect(advisedDailyBudget({ ...input, spend: 16000 })).toEqual({ daily: 0, capped: true });
    expect(advisedDailyBudget({ ...input, remaining: 0 })).toEqual({ daily: 0, capped: false });
    expect(advisedDailyBudget({ ...input, daysLeft: 0 })).toEqual({ daily: 0, capped: false });
  });

  it("cases : retard de l'artisan réparti entre ses métiers, artisans injoignables à part", () => {
    const tower = buildTower(base);
    const cell = (trade: string, sector: number) => {
      const found = tower.cells.find((c) => c.key === towerCellKey(trade, sector));
      if (!found) throw new Error(`case absente : ${trade}:${sector}`);
      return found;
    };

    // 3 métiers × (5 secteurs + « Autres »).
    expect(tower.cells).toHaveLength(18);
    expect(tower.sectors.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, OTHER_SECTOR]);
    expect(tower.daysLeft).toBe(16);

    const nice = cell("plombier", 1);
    expect(nice).toMatchObject({
      status: "critique",
      tracked: 2,
      late: 1,
      unreachable: 1,
      due: 8,
      expected: 4,
      received: 3,
      behind: 2,
      remaining: 5,
      requests: 2,
      capacity: 2,
      dailyBudget: 1000,
      spend: 3000,
      attributed: 1,
      costPerRequest: 3000,
      // Une seule demande attribuée : le coût de référence reste retenu.
      cost: 3300,
      costObserved: false,
      advisedDaily: 500,
      capped: false,
    });
    // Le moins servi en premier, l'artisan en pause en dernier.
    expect(nice.artisans.map((a) => a.id)).toEqual(["a-sans-demande", "b-servi", "d-en-pause"]);

    // Deux métiers : l'objectif et le retard sont partagés entre les deux cases.
    expect(cell("plombier", 3)).toMatchObject({
      status: "critique",
      tracked: 1,
      due: 2,
      expected: 1,
      received: 1,
      behind: 0.5,
      remaining: 1.5,
      advisedDaily: 200,
    });
    expect(cell("electricien", 3)).toMatchObject({ tracked: 1, due: 2, received: 0, behind: 0.5 });
    expect(cell("peintre", OTHER_SECTOR)).toMatchObject({ status: "atteint", remaining: 0 });
    expect(cell("peintre", 1).status).toBe("vide");
  });

  it("totaux, courbe du mois et actions du jour", () => {
    const tower = buildTower(base);
    expect(tower.totals).toMatchObject({
      followed: 5,
      tracked: 4,
      onTime: 2,
      late: 2,
      unreachable: 1,
      due: 16,
      expected: 8,
      received: 8,
      requests: 5,
      artisansPerRequest: 1.6,
      spend: 3000,
      cap: 32000,
      attributed: 1,
      costPerRequest: 3000,
      cellsLate: 3,
      cellsWithoutCampaign: 2,
      dailyBudget: 1000,
      advisedDaily: 900,
    });

    // Tous les artisans, le moins servi en premier, celui qui ne peut pas recevoir en dernier.
    expect(tower.artisans.map((x) => x.id)).toEqual([
      "a-sans-demande",
      "c-deux-metiers",
      "b-servi",
      "e-peintre",
      "d-en-pause",
    ]);

    expect(tower.days).toHaveLength(16);
    expect(tower.days.at(-1)).toEqual({ day: "2026-12-16", received: 8, expected: 8.3, spend: 0 });
    expect(tower.days[13]).toMatchObject({ day: "2026-12-14", received: 8, spend: 2000 });
    expect(tower.days[4]).toMatchObject({ day: "2026-12-05", received: 4 });

    // Nice a une campagne active au bon budget : rien à faire. Antibes n'en a pas : à créer.
    expect(tower.actions.map((a) => [a.kind, a.cell, a.to])).toEqual([
      ["creer", "electricien:3", 200],
      ["creer", "plombier:3", 200],
    ]);
  });

  it("actions : couper une campagne trop chère, saisir la dépense de la veille, monter, pause", () => {
    const expensive = buildTower({
      ...base,
      requests: [
        {
          day: "2026-12-10",
          trade: "plombier",
          postalCode: "06000",
          campaign: "g1",
          count: 5,
          artisans: 9,
        },
      ],
      campaigns: [
        campaign("g1", {
          dailyBudget: 100,
          days: [{ day: "2026-12-14", spend: 30000, clicks: null }],
          totalSpend: 30000,
        }),
      ],
    });
    // 300 € pour 5 demandes : 60 € la demande, au-dessus de 50 €. Pas de saisie pour la veille.
    // Coût observé retenu : 5 ÷ 2,5 × 60 € = 120 €, mais le plafond (160 € − 300 €) est atteint.
    expect(expensive.actions.map((a) => [a.kind, a.cell, a.campaign])).toEqual([
      ["couper", "plombier:1", "g1"],
      ["creer", "electricien:3", null],
      ["creer", "plombier:3", null],
      ["saisir", "plombier:1", "g1"],
    ]);
    expect(expensive.cells.find((c) => c.key === "plombier:1")).toMatchObject({
      cost: 6000,
      costObserved: true,
      advisedDaily: 0,
      capped: true,
    });

    // Campagne relevée automatiquement chez la régie : plus rien à saisir.
    const auto = buildTower({
      ...base,
      campaigns: [campaign("g1", { externalId: "120210000000001", auto: true })],
    });
    expect(auto.actions.some((a) => a.kind === "saisir")).toBe(false);
    expect(buildTower(base).actions.some((a) => a.kind === "saisir")).toBe(false);
    expect(
      buildTower({ ...base, campaigns: [campaign("g1")] }).actions.map((a) => a.kind),
    ).toContain("saisir");

    const low = buildTower({
      ...base,
      campaigns: [
        campaign("g1", { dailyBudget: 100, days: [{ day: "2026-12-15", spend: 100, clicks: 1 }] }),
      ],
    });
    expect(low.actions.find((a) => a.cell === "plombier:1")).toMatchObject({
      kind: "monter",
      from: 100,
      to: 500,
    });

    const paused = buildTower({
      ...base,
      campaigns: [campaign("g1", { status: "en_pause" })],
    });
    expect(paused.actions.find((a) => a.cell === "plombier:1")?.kind).toBe("activer");

    const reached = buildTower({
      ...base,
      artisans: [artisan("servi", { received: { plombier: 4 } })],
      campaigns: [campaign("g1", { days: [{ day: "2026-12-15", spend: 100, clicks: 1 }] })],
    });
    expect(reached.actions).toEqual([
      expect.objectContaining({ kind: "pause", cell: "plombier:1", from: 1000, to: 0 }),
    ]);
  });

  it("mois terminé : ni budget conseillé ni action, objectif manqué compté en retard", () => {
    const tower = buildTower({ ...base, today: "2027-01-05" });
    expect(tower.closed).toBe(true);
    expect(tower.daysLeft).toBe(0);
    expect(tower.actions).toEqual([]);
    expect(tower.days).toHaveLength(31);
    expect(tower.totals.late).toBe(3);
    expect(tower.totals.advisedDaily).toBe(0);
    expect(tower.cells.find((c) => c.key === "plombier:1")).toMatchObject({
      status: "critique",
      late: 2,
      remaining: 0,
    });
  });
});
