import { describe, expect, it } from "vitest";
import {
  sortTenders,
  tenderDaysLeft,
  tenderListFigures,
  tenderCardProgress,
  tenderLotProgress,
} from "../src/tender-board";

const now = new Date("2026-12-07T10:00:00Z");

describe("tenderDaysLeft", () => {
  it("compte les jours de Paris avant la remise", () => {
    expect(tenderDaysLeft("2026-12-16", now)).toBe(9);
    expect(tenderDaysLeft("2026-12-07", now)).toBe(0);
    expect(tenderDaysLeft("2026-12-01", now)).toBe(-6);
    expect(tenderDaysLeft(null, now)).toBeNull();
  });

  it("change de jour à minuit à Paris, pas à minuit UTC", () => {
    expect(tenderDaysLeft("2026-12-08", new Date("2026-12-07T23:30:00Z"))).toBe(0);
  });
});

describe("tenderListFigures", () => {
  it("compte les dossiers à rendre, la prochaine remise et les dossiers retenus", () => {
    const rows = [
      { status: "en_cours", due_on: "2026-12-16" },
      { status: "en_cours", due_on: "2026-12-10" },
      { status: "en_cours", due_on: "2026-12-01" },
      { status: "en_cours", due_on: null },
      { status: "envoye", due_on: "2026-12-02" },
      { status: "retenu", due_on: "2026-11-20" },
      { status: "perdu", due_on: null },
    ];
    expect(tenderListFigures(rows, now)).toEqual({
      toSubmit: 4,
      nextDueDays: 3,
      submitted: 3,
      won: 1,
    });
  });

  it("sans dossier", () => {
    expect(tenderListFigures([], now)).toEqual({
      toSubmit: 0,
      nextDueDays: null,
      submitted: 0,
      won: 0,
    });
  });
});

describe("tenderLotProgress", () => {
  it("regroupe les postes par lot dans l'ordre du DPGF", () => {
    const p = (lot: string | null, q: number | null, price: number | null) => ({
      kind: "poste" as const,
      lot,
      quantityMilli: q,
      unitPriceHtCents: price,
    });
    expect(
      tenderLotProgress([
        { kind: "titre", lot: "Climatisation", quantityMilli: null, unitPriceHtCents: null },
        p("Climatisation", 2000, 486000),
        p("Climatisation", 14000, null),
        p("Plâtrerie", 40000, 1240),
        p(null, null, 1000),
      ]),
    ).toEqual([
      { lot: "Climatisation", name: "Climatisation", posts: 2, priced: 1 },
      { lot: "Plâtrerie", name: "Plâtrerie", posts: 1, priced: 1 },
      { lot: "", name: "", posts: 1, priced: 0 },
    ]);
  });

  it("nomme le lot d'après son titre dans le DPGF quand le lot n'est qu'un numéro", () => {
    expect(
      tenderLotProgress([
        {
          kind: "titre",
          lot: "1",
          designation: "Plomberie sanitaire",
          quantityMilli: null,
          unitPriceHtCents: null,
        },
        { kind: "poste", lot: "1", quantityMilli: 4000, unitPriceHtCents: 18000 },
        { kind: "poste", lot: "2", quantityMilli: 1000, unitPriceHtCents: null },
      ]),
    ).toEqual([
      { lot: "1", name: "Plomberie sanitaire", posts: 1, priced: 1 },
      { lot: "2", name: "2", posts: 1, priced: 0 },
    ]);
  });
});

describe("tenderCardProgress", () => {
  it("donne l'avancement, le total HT et les noms des lots d'un dossier", () => {
    expect(
      tenderCardProgress(
        [
          {
            kind: "titre",
            lot: "1",
            designation: "Plomberie sanitaire",
            quantityMilli: null,
            architectQuantityMilli: null,
            unitPriceHtCents: null,
          },
          {
            kind: "poste",
            lot: "1",
            quantityMilli: 4000,
            architectQuantityMilli: 4000,
            unitPriceHtCents: 18000,
          },
          {
            kind: "poste",
            lot: "1",
            quantityMilli: 2000,
            architectQuantityMilli: 2000,
            unitPriceHtCents: null,
          },
          {
            kind: "poste",
            lot: null,
            quantityMilli: 1000,
            architectQuantityMilli: 1000,
            unitPriceHtCents: 5000,
          },
        ],
        2000,
      ),
    ).toEqual({ posts: 3, priced: 2, totalHtCents: 77000, lots: ["Plomberie sanitaire"] });
  });
});

describe("sortTenders", () => {
  it("met la remise la plus proche d'abord, puis sans date, puis en retard, puis les rendus", () => {
    const row = (id: string, status: string, due_on: string | null = null) => ({
      id,
      status,
      due_on,
    });
    const rows = [
      row("perdu", "perdu"),
      row("retard", "en_cours", "2026-12-01"),
      row("sans-1", "en_cours"),
      row("loin", "en_cours", "2027-01-20"),
      row("envoye", "envoye", "2026-12-08"),
      row("sans-2", "en_cours"),
      row("aujourdhui", "en_cours", "2026-12-07"),
      row("retenu", "retenu"),
    ];
    expect(sortTenders(rows, now).map((r) => r.id)).toEqual([
      "aujourdhui",
      "loin",
      "sans-1",
      "sans-2",
      "retard",
      "retenu",
      "envoye",
      "perdu",
    ]);
  });
});
