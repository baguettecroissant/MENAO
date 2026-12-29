import { describe, expect, it } from "vitest";
import {
  applyDaysOff,
  blockDays,
  canPickDay,
  dayRuns,
  daysBetweenIncluded,
  freeUpDays,
  halfDayRange,
  togglePickedDay,
  type Absence,
  type DayOffSlot,
  type DaysOffStore,
} from "../src";

const today = "2027-01-04";
const conges = { id: "a", startsOn: "2027-01-11", endsOn: "2027-01-15", label: "Congés" };

/** Base simulée ; `refuse` : période que la base n'accepte pas. */
function memory(start: (Absence & { id: string })[], refuse?: string) {
  const absences = new Map(start.map((a) => [a.id, a]));
  const slots = new Map<string, DayOffSlot>();
  let n = 0;
  const store: DaysOffStore = {
    addAbsence: async (a) => {
      if (a.startsOn === refuse) return { error: "refusé" };
      const id = `n${++n}`;
      absences.set(id, { ...a, id });
      return { id };
    },
    deleteAbsence: async (id) => ({ error: absences.delete(id) ? null : "introuvable" }),
    addSlot: async (s) => {
      const id = `s${++n}`;
      slots.set(id, s);
      return { id };
    },
    deleteSlot: async (id) => ({ error: slots.delete(id) ? null : "introuvable" }),
  };
  const periods = () => [...absences.values()].map((a) => `${a.startsOn}>${a.endsOn}`).sort();
  return { store, periods, slots };
}

describe("choix des jours", () => {
  it("d'aujourd'hui à un an", () => {
    expect(canPickDay("2027-01-03", today)).toBe(false);
    expect(canPickDay(today, today)).toBe(true);
    expect(canPickDay("2028-01-04", today)).toBe(true);
    expect(canPickDay("2028-01-05", today)).toBe(false);
  });
  it("glisse dans les deux sens, par-dessus un mois", () => {
    expect(daysBetweenIncluded("2027-02-01", "2027-01-30")).toEqual([
      "2027-01-30",
      "2027-01-31",
      "2027-02-01",
    ]);
  });
  it("ajoute puis retire un jour", () => {
    expect(togglePickedDay(["2027-01-08"], "2027-01-05")).toEqual(["2027-01-05", "2027-01-08"]);
    expect(togglePickedDay(["2027-01-05"], "2027-01-05")).toEqual([]);
  });
  it("réunit les jours qui se suivent", () => {
    expect(dayRuns(["2027-01-06", "2027-01-05", "2027-01-08", "2027-01-05"])).toEqual([
      { startsOn: "2027-01-05", endsOn: "2027-01-06" },
      { startsOn: "2027-01-08", endsOn: "2027-01-08" },
    ]);
  });
});

describe("blockDays", () => {
  const base = { absences: [conges], hours: [], label: " Formation " };
  it("journées : une absence par période, sans toucher aux jours déjà absents", () => {
    const change = blockDays({
      ...base,
      part: "journee",
      days: ["2027-01-08", "2027-01-11", "2027-01-16", "2027-01-17"],
    });
    expect(change.addAbsences).toEqual([
      { startsOn: "2027-01-08", endsOn: "2027-01-08", label: "Formation" },
      { startsOn: "2027-01-16", endsOn: "2027-01-17", label: "Formation" },
    ]);
  });
  it("demi-journées : un créneau par jour, aux horaires de l'artisan", () => {
    const hours = [
      { weekday: 5 as const, start: "07:30", end: "11:45" },
      { weekday: 5 as const, start: "13:00", end: "16:00" },
    ];
    expect(
      blockDays({ ...base, label: "", hours, part: "matin", days: ["2027-01-08"] }).addSlots,
    ).toEqual([{ date: "2027-01-08", start: "07:30", end: "11:45", label: null }]);
    expect(halfDayRange(hours, "2027-01-08", "apres_midi")).toEqual({
      start: "13:00",
      end: "16:00",
    });
    // Jour fermé : horaires proposés au départ.
    expect(halfDayRange(hours, "2027-01-09", "apres_midi")).toEqual({
      start: "13:30",
      end: "17:30",
    });
  });
});

describe("freeUpDays", () => {
  it("coupe les congés autour du jour libéré et garde le motif", () => {
    const change = freeUpDays({ days: ["2027-01-13"], absences: [conges], today });
    expect(change.removeAbsences).toEqual([conges]);
    expect(change.addAbsences).toEqual([
      { startsOn: "2027-01-11", endsOn: "2027-01-12", label: "Congés" },
      { startsOn: "2027-01-14", endsOn: "2027-01-15", label: "Congés" },
    ]);
  });
  it("n'essaie pas de réenregistrer une période finie", () => {
    const current = { id: "b", startsOn: "2027-01-01", endsOn: "2027-01-05", label: null };
    const change = freeUpDays({ days: [today, "2027-01-05"], absences: [current], today });
    expect(change.addAbsences).toEqual([]);
  });
});

describe("applyDaysOff", () => {
  it("enregistre, puis « Annuler » rend l'agenda d'avant", async () => {
    const db = memory([conges]);
    const change = freeUpDays({ days: ["2027-01-13"], absences: [conges], today });
    const done = await applyDaysOff(change, db.store);
    expect(done.error).toBeNull();
    expect(db.periods()).toEqual(["2027-01-11>2027-01-12", "2027-01-14>2027-01-15"]);
    await applyDaysOff(done.undo, db.store);
    expect(db.periods()).toEqual(["2027-01-11>2027-01-15"]);
  });
  it("tout ou rien : un refus défait ce qui vient d'être fait", async () => {
    const db = memory([conges], "2027-01-14");
    const change = freeUpDays({ days: ["2027-01-13"], absences: [conges], today });
    expect((await applyDaysOff(change, db.store)).error).toBe("refusé");
    expect(db.periods()).toEqual(["2027-01-11>2027-01-15"]);
  });
  it("annule des demi-journées", async () => {
    const db = memory([]);
    const days = ["2027-01-08", "2027-01-11"];
    const change = blockDays({ days, part: "matin", label: null, absences: [], hours: [] });
    const done = await applyDaysOff(change, db.store);
    expect(db.slots.size).toBe(2);
    await applyDaysOff(done.undo, db.store);
    expect(db.slots.size).toBe(0);
  });
});
