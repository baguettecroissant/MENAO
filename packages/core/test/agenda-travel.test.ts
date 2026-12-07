import { describe, expect, it } from "vitest";
import type { AgendaItem } from "../src/agenda";
import { preferFreeDays } from "../src/agenda";
import { dayRoutes, dayTravel, roadMinutes, travelMinutes } from "../src/agenda-travel";
import { distanceMeters } from "../src/commercial-tour";

// Antibes, Vallauris, Juan-les-Pins, Nice (centres approximatifs).
const ANTIBES = { lat: 43.5808, lng: 7.1251 };
const VALLAURIS = { lat: 43.5786, lng: 7.0547 };
const JUAN = { lat: 43.5683, lng: 7.1115 };
const NICE = { lat: 43.7102, lng: 7.262 };

const item = (
  id: string,
  start: string,
  chantierId: string | null,
  kind: AgendaItem["kind"] = "visite",
): AgendaItem => ({
  id,
  kind,
  start,
  durationMinutes: 60,
  title: null,
  place: null,
  chantierId,
});

describe("temps de route estimé (F-203)", () => {
  it("compte quelques minutes entre deux communes proches et davantage pour aller plus loin", () => {
    expect(travelMinutes(ANTIBES, VALLAURIS)).toBe(15);
    expect(travelMinutes(ANTIBES, NICE)).toBe(30);
    expect(travelMinutes(ANTIBES, ANTIBES)).toBe(0);
  });
});

describe("trajets de la journée (F-203)", () => {
  it("part de chez l'artisan, enchaîne les chantiers et donne l'heure de départ", () => {
    const routes = dayRoutes(
      [
        item("v2", "2026-12-01T13:00:00Z", "c2"),
        item("w1", "2026-12-01T07:00:00Z", "c1", "chantier"),
        item("perso", "2026-12-01T16:30:00Z", null, "creneau"),
        item("v3", "2026-12-02T08:00:00Z", "c3"),
      ],
      { c1: JUAN, c2: VALLAURIS, c3: NICE },
      ANTIBES,
    );
    expect(routes.get("w1")).toEqual({
      minutes: 10,
      departAt: "2026-12-01T06:50:00.000Z",
      fromHome: true,
    });
    expect(routes.get("v2")).toEqual({
      minutes: 15,
      departAt: "2026-12-01T12:45:00.000Z",
      fromHome: false,
    });
    expect(routes.has("perso")).toBe(false);
    // Nouveau jour : on repart de chez soi.
    expect(routes.get("v3")?.fromHome).toBe(true);
    expect(dayTravel(routes, ["w1", "v2"])).toEqual({
      minutes: 25,
      firstDepart: "2026-12-01T06:50:00.000Z",
    });
  });

  it("sans point de départ connu, le premier trajet du jour n'est pas compté", () => {
    const routes = dayRoutes(
      [item("a", "2026-12-01T07:00:00Z", "c1"), item("b", "2026-12-01T10:00:00Z", "c2")],
      { c1: JUAN, c2: VALLAURIS },
      null,
    );
    expect(routes.has("a")).toBe(false);
    expect(routes.get("b")?.minutes).toBe(15);
  });
});

describe("jours libres en priorité (F-203)", () => {
  it("garde d'abord les créneaux des jours libres de la semaine, puis les plus proches, dans l'ordre", () => {
    const slots = [
      "2026-12-01T07:00:00Z",
      "2026-12-01T13:00:00Z",
      "2026-12-02T07:00:00Z",
      "2026-12-03T07:00:00Z",
      "2026-12-04T07:00:00Z",
      "2026-12-10T07:00:00Z",
    ].map((s) => new Date(s));
    const busy = [
      { start: "2026-12-01T09:00:00Z", durationMinutes: 60 },
      { start: "2026-12-02T15:00:00Z", durationMinutes: 60 },
    ];
    expect(
      preferFreeDays(slots, busy, 3, new Date("2026-11-30T08:00:00Z")).map((d) => d.toISOString()),
    ).toEqual(["2026-12-01T07:00:00.000Z", "2026-12-03T07:00:00.000Z", "2026-12-04T07:00:00.000Z"]);
  });

  it("au-delà de la semaine, l'ordre des dates reprend le dessus", () => {
    const slots = ["2026-12-01T07:00:00Z", "2026-12-15T07:00:00Z"].map((s) => new Date(s));
    const busy = [{ start: "2026-12-01T09:00:00Z", durationMinutes: 60 }];
    expect(
      preferFreeDays(slots, busy, 1, new Date("2026-11-30T08:00:00Z")).map((d) => d.toISOString()),
    ).toEqual(["2026-12-01T07:00:00.000Z"]);
  });
});

describe("temps de route depuis une distance (fiche d'une demande, lot 101)", () => {
  it("compte les mêmes vitesses que le trajet entre deux points", () => {
    expect(roadMinutes(0.1)).toBe(0);
    expect(roadMinutes(5)).toBe(15);
    expect(roadMinutes(12)).toBe(20);
    expect(roadMinutes(140)).toBe(205);
  });
  it("rend le même résultat que travelMinutes pour la même distance", () => {
    const km = distanceMeters(ANTIBES, NICE) / 1000;
    expect(roadMinutes(km)).toBe(travelMinutes(ANTIBES, NICE));
  });
});
