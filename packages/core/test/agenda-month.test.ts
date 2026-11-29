import { describe, expect, it } from "vitest";
import { SUGGESTED_HOURS, type AgendaItem } from "../src/agenda";
import { freeDays, monthStart, monthWeeks, shiftMonth, weekFill } from "../src/agenda-month";

const item = (
  start: string,
  durationMinutes: number,
  kind: AgendaItem["kind"] = "visite",
): AgendaItem => ({
  id: start,
  kind,
  start,
  durationMinutes,
  title: null,
  place: null,
  chantierId: null,
});

describe("vue mois de l'agenda (F-200)", () => {
  it("découpe le mois en semaines du lundi au dimanche", () => {
    const weeks = monthWeeks("2026-12-17");
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(weeks[4]?.[6]).toBe("2027-01-03");
    // Février 2027 commence un lundi et tient en 4 semaines.
    expect(monthWeeks("2027-02-10")).toHaveLength(4);
  });

  it("passe d'un mois à l'autre", () => {
    expect(monthStart("2026-12-17")).toBe("2026-12-01");
    expect(shiftMonth("2026-12-17", 1)).toBe("2027-01-01");
    expect(shiftMonth("2026-01-31", -1)).toBe("2025-12-01");
  });
});

describe("remplissage de la semaine (F-200)", () => {
  it("compte le temps occupé dans les horaires, sans doublon ni créneau proposé", () => {
    const fill = weekFill({
      monday: "2026-11-30",
      hours: SUGGESTED_HOURS,
      absences: [{ startsOn: "2026-12-04", endsOn: "2026-12-04" }],
      items: [
        // Lundi 8 h – 12 h (240 min) et une visite qui chevauche (comptée une fois).
        item("2026-11-30T07:00:00Z", 240, "chantier"),
        item("2026-11-30T10:00:00Z", 60),
        // Mardi 12 h – 14 h : hors horaires jusqu’à 13 h 30, puis 30 min comptées.
        item("2026-12-01T11:00:00Z", 120),
        // Créneau proposé : ne compte pas.
        item("2026-12-02T08:00:00Z", 60, "propose"),
      ],
    });
    // 4 jours travaillés (vendredi absent) × 8 h.
    expect(fill.workMinutes).toBe(4 * 480);
    expect(fill.busyMinutes).toBe(240 + 30);
    expect(fill.percent).toBe(14);
  });

  it("vaut 0 % sans horaires de travail ni éléments", () => {
    expect(weekFill({ monday: "2026-11-30", hours: [], absences: [], items: [] }).percent).toBe(0);
  });
});

describe("jours libres (F-200)", () => {
  it("donne les jours travaillés sans rien d'inscrit, hors absences", () => {
    expect(
      freeDays({
        from: "2026-11-30",
        days: 7,
        hours: SUGGESTED_HOURS,
        absences: [{ startsOn: "2026-12-04", endsOn: "2026-12-04" }],
        items: [
          item("2026-11-30T07:00:00Z", 240),
          item("2026-12-01T13:00:00Z", 60, "propose"),
          item("2026-12-02T17:00:00Z", 60, "occupe"),
        ],
      }),
    ).toEqual(["2026-12-01", "2026-12-03"]);
  });
});
