/**
 * La météo des chantiers (F-487, ADR 0648). Prévisions ouvertes du Deutscher Wetterdienst (MOSMIX,
 * CC BY 4.0), ramenées aux heures de chantier : quand il pleut, ce qui souffle, s'il gèle, et le
 * premier jour sec où décaler. Rien ne se décale seul, l'artisan décide.
 */
import { absenceOn, parisDateTime, weekdayOf } from "./agenda";
import type { Absence, AgendaItem, HoursRange } from "./agenda";
import { dayFree } from "./agenda-planning";
import type { PreparationView } from "./assistant-prepare";
import { isPublicHoliday } from "./public-holidays";
import { agentDay } from "./space-agent-values";

/** Mention demandée par la licence des données. */
export const WEATHER_SOURCE = "Prévisions : Deutscher Wetterdienst";

export const WEATHER_RISKS = ["pluie", "vent", "gel"] as const;
export type WeatherRisk = (typeof WEATHER_RISKS)[number];

export type WeatherDay = {
  date: string;
  rainMm: number;
  rainPercent: number;
  /** Heures de pluie, à Paris. */
  rainFrom: number | null;
  rainTo: number | null;
  /** Km/h. */
  gusts: number;
  min: number;
  max: number;
  risks: WeatherRisk[];
};

/** Heures de chantier, à Paris. */
const FROM_HOUR = 7;
const TO_HOUR = 18;
/** Ce qui arrête un chantier dehors : une vraie pluie, probable ; des rafales ; du gel au matin. */
const RAIN_MM = 2;
const RAIN_PERCENT = 50;
const GUST_KMH = 60;
const FROST_C = 0;
/** Une heure compte comme pluvieuse. */
const WET_MM = 0.2;
const WET_PERCENT = 45;
/** En dessous, la journée est trop entamée pour être jugée. */
const HOURS_MIN = 8;

const series = (kml: string, name: string): (number | null)[] => {
  const found = new RegExp(`elementName="${name}"[^>]*>\\s*<dwd:value>([^<]*)`).exec(kml)?.[1];
  return (found?.trim().split(/\s+/) ?? []).map((v) => {
    const n = Number(v);
    return v !== "-" && Number.isFinite(n) ? n : null;
  });
};

/** Un relevé MOSMIX, jour par jour ; un relevé illisible ne donne aucun jour. */
export function parseMosmix(kml: string): WeatherDay[] {
  const steps = [...kml.matchAll(/<dwd:TimeStep>([^<]+)<\/dwd:TimeStep>/g)].map((m) => m[1] ?? "");
  const [rain, percent, gust, temp] = ["RR1c", "R101", "FX1", "TTT"].map((n) => series(kml, n));
  type Hour = { hour: number; mm: number; percent: number; gust: number; temp: number };
  const days = new Map<string, Hour[]>();
  steps.forEach((step, i) => {
    // Une valeur horaire vaut pour l'heure qui vient de finir.
    const began = new Date(new Date(step).getTime() - 3_600_000);
    const t = temp?.[i];
    if (Number.isNaN(began.getTime()) || t === null || t === undefined) return;
    const { date, minutes } = parisDateTime(began);
    const hour = Math.floor(minutes / 60);
    if (hour < FROM_HOUR || hour >= TO_HOUR) return;
    const list = days.get(date) ?? [];
    list.push({
      hour,
      mm: rain?.[i] ?? 0,
      percent: percent?.[i] ?? 0,
      gust: (gust?.[i] ?? 0) * 3.6,
      temp: t - 273.15,
    });
    days.set(date, list);
  });
  return [...days].flatMap(([date, hours]) => {
    if (hours.length < HOURS_MIN) return [];
    const rainMm = Math.round(hours.reduce((s, h) => s + h.mm, 0) * 10) / 10;
    const rainPercent = Math.round(Math.max(...hours.map((h) => h.percent)));
    const gusts = Math.round(Math.max(...hours.map((h) => h.gust)));
    const min = Math.round(Math.min(...hours.map((h) => h.temp)));
    const max = Math.round(Math.max(...hours.map((h) => h.temp)));
    const wet = hours.filter((h) => h.mm >= WET_MM && h.percent >= WET_PERCENT);
    const risks: WeatherRisk[] = [];
    if (rainMm >= RAIN_MM && rainPercent >= RAIN_PERCENT) risks.push("pluie");
    if (gusts >= GUST_KMH) risks.push("vent");
    if (min <= FROST_C) risks.push("gel");
    return [
      {
        date,
        rainMm,
        rainPercent,
        rainFrom: wet[0]?.hour ?? null,
        rainTo: wet.length ? (wet.at(-1)?.hour ?? 0) + 1 : null,
        gusts,
        min,
        max,
        risks,
      },
    ];
  });
}

/** Tel que `weather_store` l'attend. */
export const weatherPayload = (days: readonly WeatherDay[]) =>
  days.map((d) => ({
    jour: d.date,
    pluie_mm: d.rainMm,
    pluie_pct: d.rainPercent,
    pluie_de: d.rainFrom,
    pluie_a: d.rainTo,
    rafales: d.gusts,
    t_min: d.min,
    t_max: d.max,
    risques: d.risks,
  }));

type Raw = Record<string, unknown>;
const record = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const num = (v: unknown) => {
  const n = typeof v === "string" && v ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const risksOf = (v: unknown) =>
  Array.isArray(v) ? WEATHER_RISKS.filter((r) => (v as unknown[]).includes(r)) : [];

export function parseWeatherDays(raw: unknown): WeatherDay[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    const r = record(x);
    const date = text(r.jour);
    if (!date) return [];
    return [
      {
        date,
        rainMm: num(r.pluie_mm) ?? 0,
        rainPercent: num(r.pluie_pct) ?? 0,
        rainFrom: num(r.pluie_de),
        rainTo: num(r.pluie_a),
        gusts: num(r.rafales) ?? 0,
        min: num(r.t_min) ?? 0,
        max: num(r.t_max) ?? 0,
        risks: risksOf(r.risques),
      },
    ];
  });
}

/** Un chantier dehors, un jour où le temps l'empêche. */
export type WeatherThreat = {
  chantierId: string;
  title: string;
  client: string | null;
  town: string | null;
  /** Ce qui gêne ces travaux-là. */
  risks: WeatherRisk[];
  day: WeatherDay;
};

export function parseWeatherThreats(raw: unknown): WeatherThreat[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    const r = record(x);
    const [day] = parseWeatherDays([r.meteo]);
    const chantierId = text(r.chantier_id);
    if (!day || !chantierId) return [];
    return [
      {
        chantierId,
        title: text(r.titre) ?? "Chantier",
        client: text(r.client),
        town: text(r.ville),
        risks: risksOf(r.gene),
        day,
      },
    ];
  });
}

const degrees = (n: number) => `${String(n).replace("-", "−")} °C`;
const rainSaid = (d: WeatherDay) =>
  d.rainFrom !== null && d.rainTo !== null
    ? `pluie de ${d.rainFrom} h à ${d.rainTo} h`
    : "de la pluie";
const riskSaid = (d: WeatherDay, risk: WeatherRisk) =>
  risk === "pluie"
    ? rainSaid(d)
    : risk === "vent"
      ? `rafales à ${d.gusts} km/h`
      : `gel le matin (${degrees(d.min)})`;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Il peut pleuvoir, sans de quoi arrêter un chantier. */
const softRain = (d: WeatherDay) =>
  d.risks.includes("pluie")
    ? null
    : d.rainMm >= RAIN_MM || d.rainPercent >= 40
      ? "pluie possible"
      : d.rainFrom !== null
        ? "quelques gouttes"
        : null;

/** « Pluie de 10 h à 16 h, 6 à 13 °C ». */
export function weatherSaid(d: WeatherDay): string {
  const parts = d.risks.map((r) => riskSaid(d, r));
  const soft = softRain(d);
  if (soft) parts.unshift(soft);
  if (parts.length === 0) parts.push("temps sec");
  return `${capital(parts.join(", "))}, ${String(d.min).replace("-", "−")} à ${degrees(d.max)}`;
}

/** Pour une petite icône. */
export type WeatherIcon = "pluie" | "vent" | "gel" | "gouttes" | "sec";
export const weatherIcon = (d: WeatherDay): WeatherIcon =>
  d.risks[0] ?? (softRain(d) ? "gouttes" : "sec");

/** Premier jour ouvré, libre et sans ce qui gêne, après le jour menacé. */
export function dryFreeDay(input: {
  after: string;
  risks: readonly WeatherRisk[];
  days: readonly WeatherDay[];
  items: readonly AgendaItem[];
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  now: Date;
}): WeatherDay | null {
  const { hours, absences, now } = input;
  const items = input.items.filter((i) => i.kind !== "propose");
  return (
    input.days.find(
      (d) =>
        d.date > input.after &&
        !d.risks.some((r) => input.risks.includes(r)) &&
        !absenceOn(absences, d.date) &&
        !isPublicHoliday(d.date) &&
        (hours.length
          ? hours.some((h) => h.weekday === weekdayOf(d.date))
          : weekdayOf(d.date) < 6) &&
        dayFree({ date: d.date, hours, absences, items, now })?.kind === "journee",
    ) ?? null
  );
}

const TITLE: Record<WeatherRisk, string> = {
  pluie: "Il va pleuvoir",
  vent: "Gros coup de vent",
  gel: "Il va geler",
};

/** `null` : le temps s'est arrangé, elle se tait. */
export function weatherView(
  threats: readonly WeatherThreat[],
  dry: WeatherDay | null,
  today: string,
): PreparationView | null {
  const [first] = threats;
  const risk = first?.risks[0];
  if (!first || !risk) return null;
  const who = first.client ?? first.title;
  const when = agentDay(first.day.date, today);
  const days = [...new Set(threats.map((t) => t.day.date))];
  const list = days.map((d) => agentDay(d, today)).join(", ");
  return {
    de: "Météo",
    titre: `${TITLE[risk]} ${when} chez ${who}`,
    dit: dry
      ? `« ${first.title} » se fait dehors. Le premier jour sec et libre est ${agentDay(dry.date, today)}.`
      : `« ${first.title} » se fait dehors. Je ne vois pas encore de jour à la fois sec et libre.`,
    raisons: [
      ...threats.slice(0, 3).map((t) => ({
        texte: `${capital(agentDay(t.day.date, today))} : ${t.risks.map((r) => riskSaid(t.day, r)).join(", ")}`,
        attention: true,
      })),
      ...(dry
        ? [
            {
              texte: `${capital(agentDay(dry.date, today))} : ${weatherSaid(dry).replace(/^./, (l) => l.toLowerCase())}`,
            },
          ]
        : []),
    ],
    gestes: [
      {
        texte: "Décaler le chantier",
        demande: `${capital(rainOr(risk))} ${days.length > 1 ? `(${list})` : when} : décale les travaux de ${who} (« ${first.title} »)${dry ? ` ${days.length > 1 ? "à partir du premier jour sec et libre, vers" : "à"} ${agentDay(dry.date, today)}` : ", trouve un autre jour"}, et prépare le message pour prévenir le client.`,
      },
    ],
    ecran: "agenda",
  };
}
const rainOr = (r: WeatherRisk) =>
  r === "pluie" ? "pluie annoncée" : r === "vent" ? "vent fort annoncé" : "gel annoncé";

/** Ce que l'assistante lit de la météo. */
export function agentWeatherText(
  days: readonly WeatherDay[],
  threats: readonly WeatherThreat[],
  today: string,
): string {
  if (days.length === 0) return "pas de prévision pour ce lieu en ce moment";
  return [
    "Prévisions aux heures de chantier (7 h à 18 h) :",
    ...days.map((d) => `- ${agentDay(d.date, today)} (${d.date}) : ${weatherSaid(d)}`),
    ...(threats.length
      ? [
          "Travaux dehors menacés :",
          ...threats.map(
            (t) =>
              `- ${t.client ?? t.title} (« ${t.title} ») ${t.day.date} : ${t.risks.map((r) => riskSaid(t.day, r)).join(", ")}`,
          ),
        ]
      : ["Aucun chantier dehors menacé d'après l'agenda."]),
  ].join("\n");
}
