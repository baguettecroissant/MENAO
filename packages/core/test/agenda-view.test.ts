import { describe, expect, it } from "vitest";
import type { AgendaItem } from "../src/agenda";
import {
  agendaLoadRange,
  agendaRange,
  agendaViewFrom,
  chantierSpans,
  dayHeadline,
  isoWeek,
  movedItem,
  searchAgenda,
  shiftAgendaDate,
  snapMinutes,
} from "../src/agenda-view";

const base: AgendaItem = {
  id: "x",
  kind: "visite",
  start: "2026-12-01T13:00:00Z",
  durationMinutes: 60,
  title: "Terrasse bois",
  place: "06220 Vallauris",
  chantierId: "c1",
};

describe("vues de l'agenda (F-201)", () => {
  it("lit la vue et la date de l'adresse, anciens liens ?semaine= compris", () => {
    expect(agendaViewFrom({ vue: "mois", date: "2026-12-17" }, "2026-12-01")).toEqual({
      view: "mois",
      date: "2026-12-17",
    });
    expect(agendaViewFrom({ semaine: "2026-11-30", jour: "2026-12-02" }, "2026-12-01")).toEqual({
      view: "semaine",
      date: "2026-12-02",
    });
    expect(agendaViewFrom({ vue: "n'importe", date: "2026-02-30" }, "2026-12-01")).toEqual({
      view: "semaine",
      date: "2026-12-01",
    });
  });

  it("donne les jours affichés par chaque vue", () => {
    expect(agendaRange("jour", "2026-12-01").days).toEqual(["2026-12-01"]);
    expect(agendaRange("semaine", "2026-12-03").days[0]).toBe("2026-11-30");
    const month = agendaRange("mois", "2026-12-17");
    expect([month.days[0], month.days.at(-1), month.days.length]).toEqual([
      "2026-11-30",
      "2027-01-03",
      35,
    ]);
    expect(agendaRange("liste", "2026-12-01").days).toHaveLength(30);
  });

  it("avance d'un jour, d'une semaine, d'un mois ou d'une liste", () => {
    expect(shiftAgendaDate("jour", "2026-12-01", 1)).toBe("2026-12-02");
    expect(shiftAgendaDate("semaine", "2026-12-01", -1)).toBe("2026-11-24");
    expect(shiftAgendaDate("mois", "2026-12-17", 1)).toBe("2027-01-01");
    expect(shiftAgendaDate("liste", "2026-12-01", 1)).toBe("2026-12-31");
  });

  it("numérote les semaines comme le calendrier (ISO)", () => {
    expect(isoWeek("2026-12-01")).toBe(49);
    expect(isoWeek("2027-01-03")).toBe(53);
    expect(isoWeek("2027-01-04")).toBe(1);
  });

  it("arrondit au quart d'heure", () => {
    expect(snapMinutes(8 * 60 + 7)).toBe(8 * 60);
    expect(snapMinutes(8 * 60 + 8)).toBe(8 * 60 + 15);
    expect(snapMinutes(-20)).toBe(0);
    expect(snapMinutes(24 * 60 + 5)).toBe(24 * 60);
  });
});

describe("chantiers sur plusieurs jours (F-201)", () => {
  it("réunit les jours d'un même chantier qui se suivent en une barre", () => {
    const day = (id: string, start: string, index: number): AgendaItem => ({
      ...base,
      id: `chantier-${id}`,
      kind: "chantier",
      start,
      durationMinutes: 240,
      title: "Salle de bains",
      workDay: { index, count: 4 },
    });
    const days = [
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ];
    expect(
      chantierSpans(
        [
          day("w1", "2026-11-30T07:00:00Z", 1),
          day("w2", "2026-12-01T07:00:00Z", 2),
          day("w3", "2026-12-02T07:00:00Z", 3),
          day("w4", "2026-12-04T07:00:00Z", 4),
          base,
        ],
        days,
      ),
    ).toEqual([
      {
        chantierId: "c1",
        title: "Salle de bains",
        place: "06220 Vallauris",
        from: 0,
        to: 2,
        days: 4,
      },
      {
        chantierId: "c1",
        title: "Salle de bains",
        place: "06220 Vallauris",
        from: 4,
        to: 4,
        days: 4,
      },
    ]);
  });
});

describe("recherche et résumé du jour (F-201)", () => {
  it("cherche sans tenir compte des accents ni des majuscules", () => {
    const items = [base, { ...base, id: "y", title: "Fuite cuisine", place: "06400 Cannes" }];
    expect(searchAgenda(items, "vallaURIS").map((i) => i.id)).toEqual(["x"]);
    expect(searchAgenda(items, "fuîte").map((i) => i.id)).toEqual(["y"]);
    expect(searchAgenda(items, "  ")).toHaveLength(2);
  });

  it("compte les rendez-vous et les chantiers d'un jour", () => {
    const items: AgendaItem[] = [
      base,
      { ...base, id: "w", kind: "chantier", start: "2026-12-01T07:00:00Z", durationMinutes: 240 },
      { ...base, id: "p", kind: "propose", start: "2026-12-01T15:00:00Z" },
      { ...base, id: "o", kind: "occupe", start: "2026-12-02T15:00:00Z" },
    ];
    expect(dayHeadline(items, "2026-12-01")).toEqual({
      visits: 1,
      chantiers: 1,
      proposed: 1,
      first: "08:00",
    });
    expect(dayHeadline(items, "2026-12-03")).toEqual({
      visits: 0,
      chantiers: 0,
      proposed: 0,
      first: null,
    });
  });
});

describe("déplacer ou allonger un élément (F-201)", () => {
  it("visite : nouvelle heure et nouvelle durée", () => {
    expect(
      movedItem(
        { ...base, id: "visite-c1" },
        { date: "2026-12-03", startMinutes: 930, durationMinutes: 90 },
      ),
    ).toEqual({
      kind: "visite",
      chantierId: "c1",
      date: "2026-12-03",
      time: "15:30",
      durationMinutes: 90,
    });
  });

  it("jour de travaux et créneau perso : jour et heures", () => {
    expect(
      movedItem(
        { ...base, id: "chantier-w2", kind: "chantier" },
        { date: "2026-12-02", startMinutes: 480, durationMinutes: 540 },
      ),
    ).toEqual({
      kind: "chantier",
      id: "w2",
      chantierId: "c1",
      date: "2026-12-02",
      start: "08:00",
      end: "17:00",
    });
    expect(
      movedItem(
        { ...base, id: "b1", kind: "creneau", chantierId: null, title: "Point P" },
        { date: "2026-12-01", startMinutes: 1050, durationMinutes: 60 },
      ),
    ).toEqual({ kind: "creneau", id: "b1", date: "2026-12-01", start: "17:30", end: "18:30" });
  });

  it("refuse ce qui ne se déplace pas ici, ou déborde sur le lendemain", () => {
    const at = { date: "2026-12-01", startMinutes: 600, durationMinutes: 60 };
    expect(movedItem({ ...base, kind: "demarrage" }, at)).toBeNull();
    expect(movedItem({ ...base, kind: "propose" }, at)).toBeNull();
    expect(movedItem({ ...base, kind: "occupe" }, at)).toBeNull();
    expect(movedItem({ ...base, kind: "creneau", seriesId: "b1" }, at)).toBeNull();
    expect(
      movedItem({ ...base, id: "visite-c1" }, { ...at, startMinutes: 23 * 60 + 30 }),
    ).toBeNull();
  });
});

describe("agendaLoadRange", () => {
  it("lit la semaine entière en vue Jour (bande des jours du téléphone)", () => {
    const r = agendaLoadRange("jour", "2026-12-02", "2026-11-29", 60);
    expect(r.days).toEqual(["2026-12-02"]);
    expect(r.first).toBe("2026-11-30");
    expect(r.last).toBe("2026-12-06");
    expect(r.absencesTo).toBe("2026-12-06");
    expect(r.upcoming).toBeNull();
  });

  it("lit les jours affichés en vue Semaine et Liste", () => {
    const week = agendaLoadRange("semaine", "2026-12-02", "2026-11-29", 60);
    expect([week.first, week.last]).toEqual(["2026-11-30", "2026-12-06"]);
    const list = agendaLoadRange("liste", "2026-12-02", "2026-11-29", 60);
    expect(list.first).toBe("2026-12-02");
    expect(list.last).toBe(list.days.at(-1));
  });

  it("en vue Mois, prolonge les absences et lit les 60 prochains jours (jours libres)", () => {
    const r = agendaLoadRange("mois", "2026-12-15", "2026-11-29", 60);
    expect(r.first).toBe("2026-11-30");
    expect(r.last).toBe("2027-01-03");
    expect(r.absencesTo).toBe("2027-01-28");
    expect(r.upcoming).toEqual({ first: "2026-11-29", last: "2027-01-27" });
  });

  it("en vue Mois lointaine, garde la fin du mois pour les absences", () => {
    const r = agendaLoadRange("mois", "2027-06-10", "2026-11-29", 60);
    expect(r.absencesTo).toBe(r.last);
  });
});
