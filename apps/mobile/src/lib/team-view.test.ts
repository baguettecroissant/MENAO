import { inOrder, type TeamDay, type TeamMemberDay, type WeatherDay } from "@menao/core";
import { describe, expect, it } from "vitest";
import { comingWeather, dayOn, instructionPeople, isEvening } from "./team-view";

const weather = (date: string): WeatherDay => ({
  date,
  rainMm: 0,
  rainPercent: 0,
  rainFrom: null,
  rainTo: null,
  gusts: 10,
  min: 6,
  max: 13,
  risks: [],
});
const member = (over: Partial<TeamMemberDay>): TeamMemberDay => ({
  userId: "u1",
  firstName: "Karim",
  lastName: "Essai",
  role: "ouvrier",
  me: false,
  works: [],
  instructions: [],
  ...over,
});
const work = (chantierId: string, title: string) => ({
  chantierId,
  kind: "travaux" as const,
  start: "2026-12-30T07:00:00Z",
  end: null,
  title,
  address: null,
  postalCode: null,
  town: null,
});

// 16 h 59 puis 17 h à Paris.
const before = new Date("2026-12-30T15:59:00Z");
const after = new Date("2026-12-30T16:00:00Z");

describe("comingWeather", () => {
  const days = [weather("2026-12-30"), weather("2026-12-31")];

  it("aujourd'hui, puis demain à partir de 17 h", () => {
    expect(isEvening(before)).toBe(false);
    expect(isEvening(after)).toBe(true);
    expect(comingWeather(days, before)).toEqual({ day: days[0], tomorrow: false });
    expect(comingWeather(days, after)).toEqual({ day: days[1], tomorrow: true });
  });

  it("rien sans prévision", () => {
    expect(comingWeather(undefined, before)).toBeNull();
    expect(comingWeather(null, before)).toBeNull();
    expect(comingWeather([weather("2026-12-30")], after)).toBeNull();
  });
});

describe("journées de l'équipe", () => {
  const days: TeamDay[] = [
    {
      date: "2026-12-30",
      members: [member({ works: [work("c1", "Cuisine")] }), member({ userId: "u2", me: true })],
    },
    {
      date: "2026-12-31",
      members: [member({ works: [work("c1", "Cuisine"), work("c2", "Salle de bain")] })],
    },
  ];

  it("retrouve un jour par sa date, jamais celui d'hier à sa place", () => {
    expect(dayOn(days, "2026-12-31")).toBe(days[1]);
    expect(dayOn(days, "2027-01-01")).toBeUndefined();
  });

  it("propose les autres, avec chaque chantier une seule fois", () => {
    expect(instructionPeople(days)).toEqual([
      {
        userId: "u1",
        name: "Karim",
        sites: [
          { id: "c1", title: "Cuisine" },
          { id: "c2", title: "Salle de bain" },
        ],
      },
    ]);
    expect(instructionPeople([])).toEqual([]);
  });

  it("garde l'ordre pendant la saisie d'un mot, les nouvelles à la fin", () => {
    const items = [{ id: "b" }, { id: "nouvelle" }, { id: "a" }];
    expect(inOrder(items, ["a", "b"]).map((i) => i.id)).toEqual(["a", "b", "nouvelle"]);
  });
});
