import { describe, expect, it } from "vitest";
import type { AgendaItem } from "../src/agenda";
import { SUGGESTED_HOURS, addDays } from "../src/agenda";
import {
  dayFree,
  dayHours,
  firstFreeStart,
  nextAgendaItem,
  planningWeeks,
  quietDays,
} from "../src/agenda-planning";

// Horaires de départ : du lundi au vendredi, 8 h – 12 h et 13 h 30 – 17 h 30.
const hours = [...SUGGESTED_HOURS];
/** Lundi 30 novembre 2026, 7 h à Paris. */
const now = new Date("2026-11-30T06:00:00Z");

const item = (
  id: string,
  start: string,
  durationMinutes: number,
  more: Partial<AgendaItem> = {},
): AgendaItem => ({
  id,
  kind: "visite",
  start,
  durationMinutes,
  title: "Terrasse bois",
  place: null,
  chantierId: null,
  ...more,
});
const free = (date: string, items: AgendaItem[], at = now) =>
  dayFree({ date, hours, absences: [], items, now: at });

describe("temps libre d'un jour, en mots (F-450)", () => {
  it("dit la journée, le matin ou l'après-midi", () => {
    expect(free("2026-12-01", [])?.kind).toBe("journee");
    expect(free("2026-12-01", [item("a", "2026-12-01T12:30:00Z", 240)])?.kind).toBe("matin");
    expect(free("2026-12-01", [item("a", "2026-12-01T07:00:00Z", 240)])?.kind).toBe("apres_midi");
  });

  it("donne les heures quand le jour est entamé", () => {
    expect(free("2026-12-01", [item("a", "2026-12-01T08:00:00Z", 60)])).toEqual({
      kind: "plages",
      ranges: [
        { start: "08:00", end: "09:00" },
        { start: "10:00", end: "12:00" },
        { start: "13:30", end: "17:30" },
      ],
    });
    // Aujourd'hui à 14 h 10 : ce qui reste, à la demi-heure suivante.
    expect(free("2026-11-30", [], new Date("2026-11-30T13:10:00Z"))).toEqual({
      kind: "plages",
      ranges: [{ start: "14:30", end: "17:30" }],
    });
  });

  it("ne dit rien un jour complet, fermé, passé ou d'absence", () => {
    expect(free("2026-12-01", [item("a", "2026-12-01T07:00:00Z", 600)])).toBeNull();
    expect(free("2026-12-05", [])).toBeNull();
    expect(free("2026-11-27", [])).toBeNull();
    expect(
      dayFree({
        date: "2026-12-01",
        hours,
        absences: [{ startsOn: "2026-12-01", endsOn: "2026-12-04" }],
        items: [],
        now,
      }),
    ).toBeNull();
  });

  it("se sert des horaires de départ quand aucun n'est renseigné", () => {
    expect(dayFree({ date: "2026-12-01", hours: [], absences: [], items: [], now })?.kind).toBe(
      "journee",
    );
  });
});

describe("planning jour par jour (F-450)", () => {
  const days = Array.from({ length: 21 }, (_, i) => addDays("2026-11-30", i));
  const work = (day: string, index: number) =>
    item(`chantier-${index}`, `${day}T07:00:00Z`, 540, {
      kind: "chantier",
      chantierId: "c1",
      workDay: { index, count: 3 },
    });
  const weeks = planningWeeks({
    days,
    hours,
    absences: [{ startsOn: "2026-12-09", endsOn: "2026-12-09", label: "Congés" }],
    items: [
      item("soir", "2026-12-01T16:30:00Z", 60),
      work("2026-12-01", 1),
      work("2026-12-02", 2),
      work("2026-12-04", 3),
    ],
    now,
  });

  it("groupe par semaine : cette semaine, la prochaine, puis les dates", () => {
    expect(weeks.map((w) => [w.monday, w.when, w.last])).toEqual([
      ["2026-11-30", "cette", "2026-12-06"],
      ["2026-12-07", "prochaine", "2026-12-13"],
      ["2026-12-14", "autre", "2026-12-20"],
    ]);
  });

  it("efface les jours fermés sans rien et garde l'ordre des heures", () => {
    expect(weeks[0]?.days.map((d) => d.date)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]);
    expect(weeks[0]?.days[1]?.entries.map((e) => e.id)).toEqual(["chantier-1", "soir"]);
  });

  it("ne montre en grand que le premier jour d'un chantier qui se suit", () => {
    const [mon, tue, , fri] = [1, 2, 3, 4].map((i) => weeks[0]?.days[i]?.entries[0]);
    expect(mon?.continued).toBe(false);
    expect(tue?.continued).toBe(true);
    // Un jour sans ce chantier entre les deux : il se montre de nouveau en grand.
    expect(fri?.continued).toBe(false);
  });

  it("ne répète pas les jours de congés qui se suivent, une ligne par semaine", () => {
    const off = planningWeeks({
      days,
      hours,
      absences: [{ startsOn: "2026-12-03", endsOn: "2026-12-15", label: "Congés" }],
      items: [item("visite", "2026-12-09T08:00:00Z", 60)],
      now,
    });
    expect(off.map((w) => w.days.filter((d) => d.absence).map((d) => d.date))).toEqual([
      ["2026-12-03"],
      // Un rendez-vous pendant les congés garde son jour, et la suite reprend après lui.
      ["2026-12-07", "2026-12-09", "2026-12-10"],
      ["2026-12-14"],
    ]);
    // Le jour même se distingue des jours passés, déjà en congés.
    const today = planningWeeks({
      days: days.slice(0, 7),
      hours,
      absences: [{ startsOn: "2026-11-30", endsOn: "2026-12-06" }],
      items: [],
      now: new Date("2026-12-02T08:00:00Z"),
    });
    expect(today[0]?.days.map((d) => d.date)).toEqual(["2026-11-30", "2026-12-02"]);
  });

  it("repère une semaine sans rien d'inscrit, l'absence comptant pour quelque chose", () => {
    expect(weeks.map((w) => w.empty)).toEqual([false, false, true]);
    expect(weeks[1]?.days[2]?.absence?.label).toBe("Congés");
    expect(weeks[1]?.days[2]?.free).toBeNull();
  });

  it("n'affiche un jour passé que s'il contient quelque chose", () => {
    const past = planningWeeks({
      days: Array.from({ length: 5 }, (_, i) => addDays("2026-11-23", i)),
      hours,
      absences: [],
      items: [item("v", "2026-11-24T09:00:00Z", 60)],
      now,
    });
    expect(past[0]?.when).toBe("autre");
    expect(past[0]?.days.map((d) => [d.date, d.past, d.free])).toEqual([
      ["2026-11-24", true, null],
    ]);
  });
});

describe("colonnes, prochain rendez-vous et heure proposée (F-450)", () => {
  const week = Array.from({ length: 7 }, (_, i) => addDays("2026-11-30", i));

  it("resserre les jours fermés sans rien d'inscrit", () => {
    expect([...quietDays({ days: week, items: [], hours })]).toEqual(["2026-12-05", "2026-12-06"]);
    expect([
      ...quietDays({ days: week, items: [item("s", "2026-12-05T09:00:00Z", 60)], hours }),
    ]).toEqual(["2026-12-06"]);
  });

  it("met en avant le rendez-vous en cours ou le suivant du jour, jamais une proposition", () => {
    const items = [
      item("fini", "2026-11-30T07:00:00Z", 60),
      item("propose", "2026-11-30T09:30:00Z", 60, { kind: "propose" }),
      item("suivant", "2026-11-30T10:00:00Z", 60),
      item("demain", "2026-12-01T07:00:00Z", 60),
    ];
    expect(nextAgendaItem(items, new Date("2026-11-30T09:00:00Z"))?.id).toBe("suivant");
    expect(nextAgendaItem(items, new Date("2026-11-30T10:30:00Z"))?.id).toBe("suivant");
    expect(nextAgendaItem(items, new Date("2026-11-30T12:00:00Z"))).toBeNull();
  });

  it("propose la première heure libre du jour", () => {
    const at = (date: string, items: AgendaItem[], when = now) =>
      firstFreeStart({ date, hours, absences: [], items, now: when });
    expect(at("2026-12-01", [])).toBe(8 * 60);
    expect(at("2026-12-01", [item("a", "2026-12-01T07:00:00Z", 240)])).toBe(13 * 60 + 30);
    // Jour fermé : l'heure d'ouverture habituelle ; ce soir : l'heure qui vient.
    expect(at("2026-12-05", [])).toBe(8 * 60);
    expect(at("2026-11-30", [], new Date("2026-11-30T17:20:00Z"))).toBe(19 * 60);
  });

  it("donne la journée de travail, même un jour fermé", () => {
    expect(dayHours(hours, "2026-12-01")).toEqual({ start: "08:00", end: "17:30" });
    expect(dayHours(hours, "2026-12-05")).toEqual({ start: "08:00", end: "17:30" });
  });
});
