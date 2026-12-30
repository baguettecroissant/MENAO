import { describe, expect, it } from "vitest";
import {
  agentWeatherText,
  dryFreeDay,
  parseMosmix,
  parseWeatherDays,
  parseWeatherThreats,
  weatherIcon,
  weatherPayload,
  weatherSaid,
  weatherView,
} from "../src/weather";

const TODAY = "2027-01-05";
/** Un relevé de `count` heures à partir d'un instant ; une valeur par heure. */
function kml(from: string, count: number, at: (paris: number, i: number) => number[]) {
  const start = Date.parse(from);
  const rows = Array.from({ length: count }, (_, i) =>
    at((i + new Date(start).getUTCHours() + 24) % 24, i),
  );
  const steps = rows.map(
    (_, i) => `<dwd:TimeStep>${new Date(start + i * 3_600_000).toISOString()}</dwd:TimeStep>`,
  );
  const names = ["RR1c", "R101", "FX1", "TTT"];
  return `${steps.join("\n")}${names.map((n, k) => `<dwd:Forecast dwd:elementName="${n}">\n<dwd:value>   ${rows.map((r) => (r[k] === undefined ? "-" : r[k])).join("   ")}</dwd:value></dwd:Forecast>`).join("")}`;
}
const row = (date: string, over: Record<string, unknown> = {}) => ({
  jour: date,
  pluie_mm: 0,
  pluie_pct: 5,
  pluie_de: null,
  pluie_a: null,
  rafales: 20,
  t_min: 6,
  t_max: 13,
  risques: [],
  ...over,
});
const wet = (date: string) =>
  row(date, { pluie_mm: "8.4", pluie_pct: 90, pluie_de: 10, pluie_a: 16, risques: ["pluie"] });
const threat = (date: string) => ({
  chantier_id: "c1",
  titre: "Réfection de la toiture",
  client: "Paul",
  ville: "Nice",
  gene: ["pluie"],
  meteo: wet(date),
});

describe("relevé MOSMIX", () => {
  it("ramène les heures à la journée de chantier, à l'heure de Paris", () => {
    // Pluie dans le relevé de 10 h à 13 h UTC : tombée de 10 h à 14 h à Paris en hiver.
    const [day, ...others] = parseMosmix(
      kml("2027-01-06T00:00:00Z", 24, (h) => [
        h >= 10 && h <= 13 ? 1 : 0,
        h >= 10 && h <= 13 ? 80 : 5,
        5,
        281.15 + (h === 13 ? 4 : 0),
      ]),
    );
    expect(others).toEqual([]);
    expect(day).toEqual({
      date: "2027-01-06",
      rainMm: 4,
      rainPercent: 80,
      rainFrom: 10,
      rainTo: 14,
      gusts: 18,
      min: 8,
      max: 12,
      risks: ["pluie"],
    });
    expect(weatherPayload(day ? [day] : [])[0]).toMatchObject({ jour: "2027-01-06", pluie_de: 10 });
  });

  it("ignore la pluie de la nuit et garde le vent et le gel", () => {
    const [day] = parseMosmix(
      kml("2027-01-06T00:00:00Z", 24, (h) => [
        h < 5 ? 5 : 0,
        h < 5 ? 95 : 0,
        h === 12 ? 18 : 3,
        h < 8 ? 271.15 : 278.15,
      ]),
    );
    expect(day?.risks).toEqual(["vent", "gel"]);
    expect(day?.rainFrom).toBeNull();
  });

  it("ne juge ni une journée entamée, ni un relevé illisible", () => {
    expect(parseMosmix(kml("2027-01-06T14:00:00Z", 6, () => [0, 0, 1, 280]))).toEqual([]);
    expect(parseMosmix("<html>erreur</html>")).toEqual([]);
    expect(parseMosmix(kml("2027-01-06T00:00:00Z", 24, () => []))).toEqual([]);
  });
});

describe("dit simplement", () => {
  it("la pluie, le gel, un temps sec, un doute", () => {
    const said = parseWeatherDays([
      wet("2027-01-06"),
      row("2027-01-07"),
      row("2027-01-08", { t_min: -2, risques: ["gel"] }),
      row("2027-01-09", { pluie_mm: 3, pluie_pct: 35 }),
    ]);
    expect(said.map(weatherSaid)).toEqual([
      "Pluie de 10 h à 16 h, 6 à 13 °C",
      "Temps sec, 6 à 13 °C",
      "Gel le matin (−2 °C), −2 à 13 °C",
      "Pluie possible, 6 à 13 °C",
    ]);
    expect(said.map(weatherIcon)).toEqual(["pluie", "sec", "gel", "gouttes"]);
  });
  it("se tait sans donnée", () => {
    expect(parseWeatherDays(null)).toEqual([]);
    expect(agentWeatherText([], [], TODAY)).toContain("pas de prévision");
  });
});

describe("chantier menacé", () => {
  const days = parseWeatherDays([
    wet("2027-01-07"),
    wet("2027-01-08"),
    row("2027-01-09"),
    row("2027-01-11"),
    row("2027-01-12"),
  ]);
  const base = {
    after: "2027-01-07",
    risks: ["pluie"] as const,
    days,
    hours: [],
    absences: [],
    now: new Date("2027-01-05T09:00:00Z"),
  };
  it("propose le premier jour sec, ouvré et libre", () => {
    expect(dryFreeDay({ ...base, items: [] })?.date).toBe("2027-01-11");
    const busy = {
      id: "x",
      kind: "chantier" as const,
      title: "Autre",
      start: "2027-01-11T07:00:00Z",
      end: "2027-01-11T16:00:00Z",
    };
    expect(dryFreeDay({ ...base, items: [busy as never] })?.date).toBe("2027-01-12");
    expect(dryFreeDay({ ...base, items: [], days: days.slice(0, 2) })).toBeNull();
  });
  it("prévient, et prépare la demande de décaler", () => {
    const threats = parseWeatherThreats([threat("2027-01-07"), threat("2027-01-08")]);
    const view = weatherView(threats, days[3] ?? null, TODAY);
    expect(view?.titre).toBe("Il va pleuvoir jeudi 7 janvier chez Paul");
    expect(view?.dit).toContain("lundi 11 janvier");
    expect(view?.raisons?.map((r) => r.texte)).toEqual([
      "Jeudi 7 janvier : pluie de 10 h à 16 h",
      "Vendredi 8 janvier : pluie de 10 h à 16 h",
      "Lundi 11 janvier : temps sec, 6 à 13 °C",
    ]);
    expect(view?.gestes?.[0]?.demande).toContain("décale les travaux de Paul");
    expect(weatherView(threats, null, TODAY)?.dit).toContain("pas encore de jour");
    expect(weatherView([], null, TODAY)).toBeNull();
    expect(agentWeatherText(days, threats, TODAY)).toContain("Travaux dehors menacés");
  });
});
