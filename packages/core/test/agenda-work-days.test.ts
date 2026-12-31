import { describe, expect, it } from "vitest";
import {
  canMoveItem,
  checkDays,
  seriesEdit,
  SUGGESTED_HOURS,
  workDayBatches,
  workDaysPlan,
} from "../src";

const hours = SUGGESTED_HOURS;

describe("jours d'un chantier (F-491)", () => {
  it("pose tous les jours travaillés d'un chantier de trois mois", () => {
    const { days, holidays, absent } = workDaysPlan({
      from: "2027-03-01",
      to: "2027-05-28",
      hours,
      absences: [],
    });
    // 13 semaines de cinq jours, moins Pâques et l'Ascension (les 1er et 8 mai sont des samedis).
    expect(holidays).toEqual(["2027-03-29", "2027-05-06", "2027-05-17"]);
    expect(absent).toEqual([]);
    expect(days).toHaveLength(62);
    expect(days[0]).toBe("2027-03-01");
    expect(days.at(-1)).toBe("2027-05-28");
    expect(workDayBatches(days).map((b) => b.length)).toEqual([60, 2]);
  });

  it("saute les congés mais garde le premier jour choisi", () => {
    const plan = workDaysPlan({
      from: "2027-01-01",
      to: "2027-01-08",
      hours,
      absences: [{ startsOn: "2027-01-05", endsOn: "2027-01-06" }],
    });
    expect(plan.days).toEqual(["2027-01-01", "2027-01-04", "2027-01-07", "2027-01-08"]);
    expect(plan.absent).toEqual(["2027-01-05", "2027-01-06"]);
  });

  it("sans horaires, tous les jours comptent ; une fin avant le début donne le premier jour", () => {
    expect(
      workDaysPlan({ from: "2027-02-05", to: "2027-02-07", hours: [], absences: [] }).days,
    ).toHaveLength(3);
    expect(
      workDaysPlan({ from: "2027-02-05", to: "2027-02-01", hours, absences: [] }).days,
    ).toEqual(["2027-02-05"]);
  });

  it("nomme le jour pris, même au-delà de la première semaine", () => {
    const busy = [{ start: "2027-01-20T08:00:00.000Z", durationMinutes: 60 }];
    const { days } = workDaysPlan({ from: "2027-01-04", to: "2027-01-22", hours, absences: [] });
    const check = checkDays({
      days,
      start: "08:00",
      durationMinutes: 570,
      hours,
      absences: [],
      busy,
      workDay: true,
    });
    expect(check).toEqual({
      absence: false,
      outside: false,
      conflicts: [{ date: "2027-01-20", busy }],
    });
  });
});

describe("série chaque semaine (F-491)", () => {
  const series = { first: "2027-01-05", until: "2027-06-29", skipped: ["2027-01-12"] };
  it("garde son premier jour quand on corrige une semaine plus loin", () => {
    expect(seriesEdit({ ...series, occurrence: "2027-02-02", date: "2027-02-02" })).toEqual({
      date: "2027-01-05",
      skip: [],
    });
  });
  it("change de jour de la semaine, avec les jours retirés", () => {
    expect(seriesEdit({ ...series, occurrence: "2027-02-02", date: "2027-02-04" })).toEqual({
      date: "2027-01-07",
      skip: ["2027-01-14"],
    });
    expect(seriesEdit({ ...series, occurrence: "2027-02-02", date: "2027-02-08" })).toEqual({
      date: "2027-01-04",
      skip: ["2027-01-11"],
    });
  });
  it("commence plus tard quand on change son premier jour", () => {
    expect(seriesEdit({ ...series, occurrence: "2027-01-05", date: "2027-01-20" })).toEqual({
      date: "2027-01-20",
      skip: [],
    });
  });
  it("avance son début si elle dépasse un an", () => {
    expect(
      seriesEdit({
        first: "2027-01-05",
        occurrence: "2027-12-07",
        date: "2027-12-07",
        until: "2028-03-07",
      }).date,
    ).toBe("2027-03-09");
  });
});

describe("visite déplaçable (F-491)", () => {
  const now = new Date("2027-01-10T10:00:00Z");
  const visit = { kind: "visite" as const, start: "2027-01-12T09:00:00Z" };
  it("tant que le devis n'est pas parti et qu'elle est à venir", () => {
    expect(canMoveItem(visit, "rdv_planifie", now)).toBe(true);
    expect(canMoveItem(visit, "devis_envoye", now)).toBe(false);
    expect(canMoveItem({ ...visit, start: "2027-01-09T09:00:00Z" }, "rdv_planifie", now)).toBe(
      false,
    );
    expect(canMoveItem({ ...visit, kind: "chantier" }, "travaux_en_cours", now)).toBe(true);
    expect(canMoveItem({ ...visit, kind: "propose" }, null, now)).toBe(false);
  });
});
