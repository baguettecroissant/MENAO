import { describe, expect, it } from "vitest";
import {
  ARTISAN_STAGES,
  artisanDay,
  artisanStage,
  artisanStageIndex,
  monthAgainstPrevious,
  monthBefore,
  monthMarginCents,
  parisMonth,
  previousMonthCents,
  responseWindow,
  revenueBars,
  type AgendaItem,
} from "../src";

describe("étapes du chantier côté artisan (lot 101)", () => {
  it("compte six étapes, de la visite au chantier clôturé", () => {
    expect(ARTISAN_STAGES).toEqual(["visite", "devis", "signe", "travaux", "reception", "clos"]);
  });
  it("place chaque état du chantier dans son étape", () => {
    expect(artisanStage("rdv_planifie")).toBe("visite");
    expect(artisanStage("demande_envoyee")).toBe("visite");
    expect(artisanStage("devis_envoye")).toBe("devis");
    expect(artisanStage("devis_en_revision")).toBe("devis");
    expect(artisanStage("devis_signe")).toBe("signe");
    expect(artisanStage("acompte_paye")).toBe("signe");
    expect(artisanStage("planifie")).toBe("signe");
    expect(artisanStage("en_cours")).toBe("travaux");
    expect(artisanStage("travaux_termines")).toBe("reception");
    expect(artisanStage("reserves_a_lever")).toBe("reception");
    expect(artisanStage("receptionne")).toBe("reception");
    expect(artisanStage("cloture")).toBe("clos");
    expect(artisanStageIndex("en_cours")).toBe(3);
  });
  it("n'en donne aucune à un chantier annulé, refusé ou en litige", () => {
    expect(artisanStageIndex("annule")).toBeNull();
    expect(artisanStageIndex("devis_refuse")).toBeNull();
    expect(artisanStageIndex("en_litige")).toBeNull();
  });
});

describe("délai de réponse d'une demande", () => {
  const created = "2026-12-07T08:00:00Z";
  const expires = "2026-12-09T08:00:00Z";
  it("donne la part du délai qui reste et les heures pleines restantes", () => {
    const w = responseWindow(created, expires, new Date("2026-12-08T08:30:00Z"));
    expect(w.left).toBeCloseTo(23.5 / 48);
    expect(w.hours).toBe(23);
    expect(responseWindow(created, expires, new Date("2026-12-09T07:50:00Z")).hours).toBe(1);
  });
  it("tombe à zéro une fois la demande expirée", () => {
    expect(responseWindow(created, expires, new Date("2026-12-10T00:00:00Z"))).toEqual({
      left: 0,
      hours: 0,
    });
  });
  it("garde l'anneau plein si les dates sont invalides", () => {
    expect(responseWindow("x", expires, new Date()).left).toBe(1);
    expect(responseWindow(expires, created, new Date()).left).toBe(1);
  });
});

describe("mois en cours face au mois précédent entier", () => {
  it("dit quand le mois précédent est dépassé", () => {
    expect(monthAgainstPrevious(491_040, 446_952)).toEqual({ kind: "depasse", percent: 110 });
  });
  it("donne la part atteinte sinon", () => {
    expect(monthAgainstPrevious(100_000, 400_000)).toEqual({ kind: "en_cours", percent: 25 });
    expect(monthAgainstPrevious(0, 400_000)).toEqual({ kind: "en_cours", percent: 0 });
  });
  it("ne compare rien sans encaissement le mois précédent", () => {
    expect(monthAgainstPrevious(491_040, 0)).toBeNull();
  });
});

describe("mois de Paris", () => {
  it("bascule à minuit heure de Paris", () => {
    expect(parisMonth(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12");
    expect(parisMonth(new Date("2026-11-30T22:30:00Z"))).toBe("2026-11");
  });
  it("remonte les mois en changeant d'année", () => {
    expect(monthBefore("2026-02", 3)).toBe("2025-11");
    expect(monthBefore("2026-12", 0)).toBe("2026-12");
  });
});

describe("barres des encaissements", () => {
  const now = new Date("2026-12-07T10:00:00Z");
  it("additionne par mois de Paris et retire les premiers mois vides", () => {
    const bars = revenueBars(
      [
        { amountCents: 1000, paidAt: "2026-10-02T10:00:00Z" },
        { amountCents: 500, paidAt: "2026-10-20T10:00:00Z" },
        { amountCents: 700, paidAt: "2026-12-01T10:00:00Z" },
        { amountCents: 900, paidAt: null },
        { amountCents: 300, paidAt: "2025-01-01T10:00:00Z" },
      ],
      now,
    );
    expect(bars).toEqual([
      { month: "2026-10", cents: 1500, current: false },
      { month: "2026-11", cents: 0, current: false },
      { month: "2026-12", cents: 700, current: true },
    ]);
  });
  it("garde toujours le mois en cours", () => {
    expect(revenueBars([], now)).toEqual([{ month: "2026-12", cents: 0, current: true }]);
  });
});

describe("mois précédent entier", () => {
  it("additionne tout le mois précédent, heure de Paris", () => {
    expect(
      previousMonthCents(
        [
          { amountCents: 1000, paidAt: "2026-11-01T00:30:00+01:00" },
          { amountCents: 500, paidAt: "2026-11-30T23:30:00+01:00" },
          { amountCents: 700, paidAt: "2026-12-01T00:10:00+01:00" },
          { amountCents: 900, paidAt: null },
        ],
        new Date("2026-12-07T10:00:00Z"),
      ),
    ).toBe(1500);
  });
});

describe("marge du mois", () => {
  it("retire les dépenses hors taxes du mois des factures hors taxes du mois", () => {
    expect(
      monthMarginCents(
        {
          invoices: [
            { issuedOn: "2026-12-04", htCents: 333_600 },
            { issuedOn: "2026-11-25", htCents: 100_000 },
          ],
          expenses: [
            { issuedOn: "2026-12-05", htCents: 151_200 },
            { issuedOn: "2026-11-29", htCents: 98_600 },
          ],
        },
        new Date("2026-12-07T10:00:00Z"),
      ),
    ).toEqual({ incomeCents: 333_600, expensesCents: 151_200, marginCents: 182_400 });
  });
});

describe("journée de l'artisan", () => {
  const item = (over: Partial<AgendaItem>): AgendaItem => ({
    id: Math.random().toString(),
    kind: "visite",
    start: "2026-12-07T15:30:00Z",
    durationMinutes: 60,
    title: null,
    place: null,
    chantierId: "c",
    ...over,
  });
  it("garde le jour même, dans l'ordre, sans les plages du téléphone", () => {
    const visit = item({ id: "v" });
    const work = item({
      id: "w",
      kind: "chantier",
      start: "2026-12-07T07:00:00Z",
      durationMinutes: 480,
    });
    const phone = item({ id: "p", kind: "occupe", start: "2026-12-07T09:00:00Z" });
    const tomorrow = item({ id: "t", start: "2026-12-08T08:00:00Z" });
    const day = artisanDay([visit, phone, tomorrow, work], new Date("2026-12-07T10:00:00Z"));
    expect(day.items.map((i) => i.id)).toEqual(["w", "v"]);
    expect(day.focus?.id).toBe("w");
    expect(day.current?.id).toBe("w");
  });
  it("prend le prochain élément quand rien n'est en cours", () => {
    const visit = item({ id: "v" });
    const day = artisanDay([visit], new Date("2026-12-07T10:00:00Z"));
    expect(day.focus).toBeNull();
    expect(day.current?.id).toBe("v");
    expect(day.running).toBeNull();
  });
  it("« Maintenant » seulement pour un élément commencé, à l'heure de Paris (F-268)", () => {
    // Formation de 13 h 30 (heure de Paris) ; il est 10 h 47 à Paris.
    const formation = item({ id: "f", kind: "creneau", start: "2026-12-09T12:30:00Z" });
    const before = artisanDay([formation], new Date("2026-12-09T09:47:00Z"));
    expect(before.running).toBeNull();
    expect(before.current?.id).toBe("f");
    const during = artisanDay([formation], new Date("2026-12-09T12:45:00Z"));
    expect(during.running?.id).toBe("f");
  });
  it("chevauchement : le dernier commencé est en cours et devient le chantier du jour (F-263)", () => {
    const longDay = item({
      id: "jour5",
      kind: "chantier",
      chantierId: "gainable",
      start: "2026-12-07T07:00:00Z",
      durationMinutes: 540,
    });
    const start = item({
      id: "demarrage",
      kind: "demarrage",
      chantierId: "nolwenn",
      start: "2026-12-07T14:55:00Z",
      durationMinutes: 60,
    });
    const day = artisanDay([longDay, start], new Date("2026-12-07T15:00:00Z"));
    expect(day.current?.id).toBe("demarrage");
    expect(day.focus?.id).toBe("demarrage");
    const morning = artisanDay([longDay, start], new Date("2026-12-07T09:00:00Z"));
    expect(morning.focus?.id).toBe("jour5");
    expect(morning.current?.id).toBe("jour5");
  });
  it("ne garde rien d'un jour sans rendez-vous", () => {
    expect(artisanDay([], new Date()).items).toEqual([]);
  });
});
