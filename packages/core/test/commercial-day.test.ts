import { describe, expect, it } from "vitest";
import {
  COMMERCIAL_SECTORS,
  advisorFor,
  coverageCells,
  firstToGo,
  PLANNING_END,
  daySlots,
  fleetTargets,
  inZone,
  layoutDay,
  parisDayMinutes,
  scoreAdvice,
  scoreSteps,
  slotConflict,
  slotToIso,
  snapMinutes,
  sortTeam,
  sortTodo,
  suggestedDay,
  todoCounts,
  todoState,
  zoneCoverage,
  zoneTargets,
} from "../src";

describe("À faire", () => {
  it("colore selon la date : retard, aujourd'hui, à venir", () => {
    expect(todoState("2027-01-03", "2027-01-04")).toBe("retard");
    expect(todoState("2027-01-04", "2027-01-04")).toBe("jour");
    expect(todoState("2027-01-05", "2027-01-04")).toBe("avenir");
  });

  it("compte et range du plus en retard au plus lointain", () => {
    const rows = [
      { due_on: "2027-01-06", at: null, subject: "c" },
      { due_on: "2027-01-04", at: "2027-01-04T15:00:00Z", subject: "b" },
      { due_on: "2027-01-04", at: "2027-01-04T08:00:00Z", subject: "z" },
      { due_on: "2027-01-02", at: null, subject: "a" },
    ];
    expect(sortTodo(rows).map((r) => r.subject)).toEqual(["a", "z", "b", "c"]);
    expect(todoCounts(rows, "2027-01-04")).toEqual({ tout: 4, retard: 1, jour: 2, avenir: 1 });
  });
});

describe("Planning", () => {
  it("lit et écrit l'heure de Paris, été comme hiver", () => {
    expect(parisDayMinutes("2027-01-04T09:15:00Z")).toEqual({ day: "2027-01-04", minutes: 615 });
    expect(parisDayMinutes("2027-07-04T22:30:00Z")).toEqual({ day: "2027-07-05", minutes: 30 });
    expect(slotToIso("2027-01-04", 615)).toBe("2027-01-04T09:15:00.000Z");
    expect(slotToIso("2027-07-05", 480)).toBe("2027-07-05T06:00:00.000Z");
  });

  it("pose au quart d'heure, dans la journée", () => {
    expect(snapMinutes(613)).toBe(615);
    expect(snapMinutes(100)).toBe(480);
    expect(snapMinutes(2000, 45)).toBe(PLANNING_END - 45);
    // Une tournée de la journée peut commencer l'après-midi : elle garde une heure visible.
    expect(snapMinutes(2000, 420)).toBe(PLANNING_END - 60);
  });

  const entry = (id: string, minutes: number, length = 45, status = "prevu") => ({
    id,
    starts_at: slotToIso("2027-01-04", minutes),
    minutes: length,
    status,
  });

  it("repère un créneau déjà pris, sauf par lui-même ou par un rendez-vous fini", () => {
    const entries = [entry("a", 600), entry("fini", 720, 45, "fait")];
    expect(slotConflict(entries, slotToIso("2027-01-04", 630), 45)?.id).toBe("a");
    expect(slotConflict(entries, slotToIso("2027-01-04", 645), 45)).toBeNull();
    expect(slotConflict(entries, slotToIso("2027-01-04", 570), 45)?.id).toBe("a");
    expect(slotConflict(entries, slotToIso("2027-01-04", 600), 45, "a")).toBeNull();
    expect(slotConflict(entries, slotToIso("2027-01-04", 720), 45)).toBeNull();
  });

  it("propose des créneaux à venir, libres ou pris", () => {
    const slots = daySlots(
      [entry("a", 600)],
      "2027-01-04",
      45,
      new Date(slotToIso("2027-01-04", 550)),
    );
    expect(slots[0]).toEqual({ time: "09:30", minutes: 570, free: false });
    expect(slots.find((s) => s.time === "10:30")?.free).toBe(false);
    expect(slots.find((s) => s.time === "11:00")?.free).toBe(true);
    expect(slots.at(-1)?.time).toBe("18:30");
  });

  it("met côte à côte les rendez-vous qui se chevauchent, et eux seuls", () => {
    const rows = layoutDay([entry("a", 600, 60), entry("b", 630, 60), entry("c", 700, 30)]);
    expect(rows.map((r) => [r.entry.id, r.col, r.cols])).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
      ["c", 0, 1],
    ]);
    expect(layoutDay([])).toEqual([]);
  });

  it("propose aujourd'hui, sinon le prochain jour ouvré", () => {
    expect(suggestedDay("2027-01-04", 600)).toBe("2027-01-04");
    expect(suggestedDay("2027-01-04", 1100)).toBe("2027-01-05");
    expect(suggestedDay("2027-01-08", 1100)).toBe("2027-01-11");
    expect(suggestedDay("2027-01-09", 600)).toBe("2027-01-11");
  });
});

describe("Taux de réussite", () => {
  const now = { met: 40, signups: 16, validated: 12, subscribed: 4, trials_done: 5 };

  it("calcule chaque taux sur l'étape d'avant, l'abonnement sur les essais finis", () => {
    const before = { met: 30, signups: 10, validated: 6, subscribed: 1, trials_done: 2 };
    expect(scoreSteps(now, before)).toEqual([
      { key: "met", value: 40, rate: null, delta: null },
      { key: "signups", value: 16, rate: 40, delta: 7 },
      { key: "validated", value: 12, rate: 75, delta: 15 },
      // Deux essais finis le mois d'avant : trop peu pour comparer.
      { key: "subscribed", value: 4, rate: 80, delta: null },
    ]);
  });

  it("ne montre aucun taux sans base, et ne dépasse jamais 100", () => {
    const zero = { met: 0, signups: 0, validated: 0, subscribed: 0, trials_done: 0 };
    expect(scoreSteps(zero, zero).every((s) => s.rate === null && s.delta === null)).toBe(true);
    expect(
      scoreSteps({ met: 2, signups: 3, validated: 3, subscribed: 0, trials_done: 0 }, zero)[1]
        ?.rate,
    ).toBe(100);
  });

  it("conseille l'étape la plus faible, jamais sur trois artisans", () => {
    expect(scoreAdvice({ ...now, signups: 8, validated: 7 })).toBe("rencontres");
    expect(scoreAdvice({ ...now, validated: 6 })).toBe("dossiers");
    expect(scoreAdvice({ ...now, validated: 15 })).toBeNull();
    expect(
      scoreAdvice({ met: 3, signups: 0, validated: 0, subscribed: 0, trials_done: 0 }),
    ).toBeNull();
  });
});

describe("Couverture du secteur", () => {
  it("accepte un département ou des codes postaux", () => {
    expect(inZone("06400", ["06"])).toBe(true);
    expect(inZone("06400", ["06000"])).toBe(false);
    expect(inZone("75001", [])).toBe(true);
  });

  it("met en premier le métier le plus loin du but", () => {
    const rows = [
      { trade: "plombier", postal_code: "06000", artisans: 4 },
      { trade: "plombier", postal_code: "83000", artisans: 9 },
      { trade: "macon", postal_code: "06400", artisans: 1 },
    ];
    expect(zoneCoverage(rows, ["06"], { plombier: 10, macon: 10 })).toEqual([
      { trade: "macon", done: 1, target: 10, missing: 9 },
      { trade: "plombier", done: 4, target: 10, missing: 6 },
    ]);
  });

  it("additionne la flotte visée des secteurs", () => {
    expect(fleetTargets().plombier).toBe(124);
    expect(fleetTargets([2]).plombier).toBe(10);
  });

  it("vise la part de la flotte qui revient à la zone du conseiller", () => {
    expect(zoneTargets([])).toEqual(fleetTargets());
    expect(zoneTargets(["06"])).toEqual(fleetTargets());
    expect(zoneTargets(["75"])).toEqual({});
    const sector = COMMERCIAL_SECTORS.find((s) => s.number === 2);
    expect(zoneTargets(sector?.postalCodes ?? [])).toEqual(fleetTargets([2]));
    // Une seule ville : moins que le secteur, jamais zéro.
    const one = zoneTargets([sector?.postalCodes[0] ?? ""]);
    expect(one.plombier).toBeLessThan(10);
    expect(Math.min(...Object.values(one))).toBe(1);
  });

  it("montre au responsable où aller, et à qui le proposer", () => {
    const menton = COMMERCIAL_SECTORS.find((s) => s.number === 2)?.postalCodes[0] ?? "";
    const cells = coverageCells([{ trade: "plombier", postal_code: menton, artisans: 9 }]);
    expect(cells).toHaveLength(14 * 5);
    expect(cells.find((c) => c.sector === 2 && c.trade === "plombier")).toMatchObject({
      done: 9,
      target: 10,
      level: 3,
    });
    const first = firstToGo(cells, 3);
    // Le plus gros besoin d'abord, puis d'autres métiers.
    expect(first.map((c) => `${c.trade} ${c.sector}`)).toEqual([
      "plombier 1",
      "macon 1",
      "electricien 1",
    ]);
    const team = [
      { nom: "Sans zone", zone: [] },
      { nom: "Léa", zone: [menton] },
      { nom: "Inès", zone: ["06"] },
    ];
    expect(advisorFor(2, team)?.nom).toBe("Inès");
    expect(advisorFor(2, team.slice(0, 2))?.nom).toBe("Léa");
    expect(advisorFor(4, team.slice(0, 2))).toBeNull();
  });
});

describe("Équipe", () => {
  it("montre d'abord qui a des retards, puis qui est le plus loin de son objectif", () => {
    const team = [
      { nom: "Zoé", late: 0, done: 7, goal: 7 },
      { nom: "Ana", late: 2, done: 7, goal: 7 },
      { nom: "Léo", late: 0, done: 1, goal: 7 },
      { nom: "Bob", late: 0, done: 0, goal: null },
    ];
    expect(sortTeam(team).map((m) => m.nom)).toEqual(["Ana", "Léo", "Bob", "Zoé"]);
  });
});
