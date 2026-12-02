import {
  leadAlerts,
  leadCause,
  leadProgress,
  parisToday,
  type MarketArtisan,
  type MarketDemand,
} from "@menao/core";
import {
  LEAD_FILTERS,
  matchesLeadFilter,
  parseLeadFilter,
  parseLeadMonth,
  recentMonths,
  sortLeadArtisans,
  type LeadArtisan,
} from "../lead-targets";
import { parseMarketPeriod } from "../market";
import type { AdminViews } from "../views";
import type { AdminInput } from "../views/types";
import { DEMO_PLANS, queryOf, shiftDays } from "./argent-common";
import { demoDossiers, type DemoDossier } from "./artisans-dossiers";
import { demoTowerInput } from "./tower";
import {
  DEMO_TRADES,
  demoArtisans,
  demoToday,
  demoTradeLabel,
  seeded,
  type DemoArtisan,
} from "./world";

/**
 * Pilotage de démonstration (ADR 0423) : objectifs de demandes des artisans fictifs (mêmes
 * chiffres du mois que la tour de contrôle et que la fiche de chaque artisan) et carte du marché
 * dans les Alpes-Maritimes.
 */

// ---------------------------------------------------------------------------
// Objectifs de demandes
// ---------------------------------------------------------------------------

type LeadsView = NonNullable<AdminViews["objectifs"]>;

/** Mois à `back` mois avant `month` (AAAA-MM-01). */
function monthBefore(month: string, back: number): string {
  const d = new Date(`${month}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - back);
  return d.toISOString().slice(0, 10);
}

/** Nombre de mois de `month` au mois `current` (0 : le mois en cours). */
const monthsAgo = (month: string, current: string) =>
  (Number(current.slice(0, 4)) - Number(month.slice(0, 4))) * 12 +
  Number(current.slice(5, 7)) -
  Number(month.slice(5, 7));

/**
 * Demandes reçues mois par mois et recherches dans la zone : même tirage que l'objectif de la
 * fiche d'un artisan (`demoLead` de `artisans-fiche`), à garder identique. Le mois en cours est
 * celui du monde commun ; rien avant la validation ; un artisan sans demande ce mois-ci en a peu
 * eu avant.
 */
function leadDraws(a: DemoArtisan, currentMonth: string) {
  const random = seeded(3000 + a.n);
  const past = () =>
    a.received === 0 ? Math.floor(random() * 1.7) : 1 + Math.floor(random() * 4.5);
  const received = new Map<string, number>();
  for (let back = 5; back >= 0; back -= 1) {
    const m = monthBefore(currentMonth, back);
    const drawn = monthBefore(m, -1) <= a.validatedOn ? 0 : past();
    received.set(m, back === 0 ? a.received : drawn);
  }
  const searches = a.received === 0 && random() < 0.3 ? 0 : 6 + Math.floor(random() * 50);
  return { received, searches };
}

/** Suivi d'un artisan sur les 6 mois qui finissent au mois suivi, comme `getLeadTargets`. */
function leadArtisan(
  a: DemoArtisan,
  month: string,
  currentMonth: string,
  direct: number,
  today: string,
): LeadArtisan {
  const draws = leadDraws(a, currentMonth);
  const current = month === currentMonth;
  // Mois suivi passé : tirage propre au mois, pour ce que la fiche ne montre pas.
  const random = seeded(3100 + a.n * 37 + monthsAgo(month, currentMonth));
  const validated = (m: string) => monthBefore(m, -1) > a.validatedOn;
  const receivedOf = (m: string) =>
    draws.received.get(m) ?? (validated(m) ? 1 + Math.floor(random() * 4.5) : 0);
  const months = Array.from({ length: 6 }, (_, i) => monthBefore(month, 5 - i));
  const history = months.map((m) =>
    leadProgress({
      month: m,
      today,
      validatedOn: a.validatedOn,
      target: a.target,
      received: receivedOf(m),
    }),
  );
  const progress =
    history.at(-1) ??
    leadProgress({
      month,
      today,
      validatedOn: a.validatedOn,
      target: a.target,
      received: receivedOf(month),
    });
  const searches =
    current || draws.searches === 0 || !validated(month)
      ? draws.searches
      : 6 + Math.floor(random() * 50);
  return {
    id: a.id,
    name: a.name,
    city: a.city,
    trades: a.tradeCodes.map(demoTradeLabel),
    validatedOn: a.validatedOn,
    target: a.target,
    ownTarget: false,
    paused: a.paused,
    absent: false,
    visible: a.visible,
    searches,
    direct: current ? direct : validated(month) && random() < 0.15 ? 1 : 0,
    accepted: Math.round(progress.received * 0.7),
    progress,
    history,
    alerts: leadAlerts(history, today),
    cause: leadCause({ progress, paused: a.paused, absent: false, visible: a.visible, searches }),
  };
}

/**
 * Objectifs de demandes des artisans fictifs : mois en cours ou l'un des mois passés, filtre et
 * recherche, mêmes calculs que la vraie lecture.
 */
export function demoLeadsView({ search }: AdminInput): LeadsView {
  const today = demoToday();
  const currentMonth = `${today.slice(0, 7)}-01`;
  const filter = parseLeadFilter(search.statut);
  const asked = parseLeadMonth(search.mois);
  const month = asked && asked < currentMonth ? asked : currentMonth;
  const query = queryOf(search);
  const current = month === currentMonth;
  // Demandes directes du mois : celles de la tour de contrôle de démonstration.
  const direct = new Map(demoTowerInput(parisToday()).artisans.map((a) => [a.id, a.direct]));
  const world = demoArtisans(today);
  const artisans = world.map((a) =>
    leadArtisan(a, month, currentMonth, direct.get(a.id) ?? 0, today),
  );

  const followed = artisans.filter((a) => a.progress.status !== "hors_suivi");
  const byStatus = (status: string) => followed.filter((a) => a.progress.status === status).length;
  const needle = query?.toLocaleLowerCase("fr");
  const searched = needle
    ? artisans.filter((a) => a.name.toLocaleLowerCase("fr").includes(needle))
    : artisans;
  const rows = sortLeadArtisans(searched.filter((a) => matchesLeadFilter(a, filter)));
  const shown = new Set(rows.map((a) => a.id));
  return {
    filter,
    query,
    current,
    month,
    monthParam: current ? null : month.slice(0, 7),
    months: recentMonths(today),
    defaultTarget: 4,
    summary: {
      followed: followed.length,
      reached: byStatus("atteint"),
      onTrack: byStatus("dans_les_temps"),
      late: byStatus("en_retard"),
      missed: byStatus("manque"),
      rate: followed.length ? Math.round((100 * byStatus("atteint")) / followed.length) : null,
      zero: followed.filter((a) => a.progress.received === 0).length,
      twoMonths: artisans.filter((a) => a.alerts.includes("deux_mois")).length,
      received: artisans.reduce((sum, a) => sum + a.progress.received, 0),
      direct: artisans.reduce((sum, a) => sum + a.direct, 0),
      noSearch: followed.filter((a) => a.searches === 0).length,
    },
    chips: LEAD_FILTERS.filter(
      (key) => current || (key !== "en_retard" && key !== "dans_les_temps"),
    ).map((key) => ({ key, count: searched.filter((a) => matchesLeadFilter(a, key)).length })),
    rows,
    // Limites des formules (Base et Premium), pour les artisans affichés, mois en cours seulement.
    planLimits: current
      ? world.flatMap((a) => {
          const limit = DEMO_PLANS[a.plan].demandesMois;
          return limit !== null && shown.has(a.id)
            ? [
                {
                  artisanId: a.id,
                  plan: a.plan,
                  limit,
                  received: a.received + (direct.get(a.id) ?? 0),
                },
              ]
            : [];
        })
      : [],
  };
}

// ---------------------------------------------------------------------------
// Marché
// ---------------------------------------------------------------------------

type MarketView = AdminViews["marche"];

/**
 * Ville de chaque secteur commercial (coordonnées approximatives) et zone, en degrés, où placer
 * ses artisans : vers les terres, jamais en mer.
 */
const SECTOR_CITIES: Record<
  number,
  { name: string; lon: number; lat: number; west: number; east: number; north: number }
> = {
  1: { name: "Nice", lon: 7.262, lat: 43.71, west: 0.05, east: 0.02, north: 0.05 },
  2: { name: "Menton", lon: 7.4975, lat: 43.7745, west: 0.05, east: 0, north: 0.025 },
  3: { name: "Antibes", lon: 7.1251, lat: 43.5804, west: 0.05, east: -0.005, north: 0.05 },
  4: { name: "Cannes", lon: 7.0174, lat: 43.5528, west: 0.04, east: 0.02, north: 0.04 },
  5: { name: "Grasse", lon: 6.9265, lat: 43.6602, west: 0.04, east: 0.04, north: 0.03 },
};

/** Communes où les particuliers cherchent : secteur, centre approximatif et poids de la demande. */
const COMMUNES = [
  { insee: "06088", name: "Nice", sector: 1, lon: 7.262, lat: 43.71, weight: 1 },
  { insee: "06123", name: "Saint-Laurent-du-Var", sector: 1, lon: 7.19, lat: 43.673, weight: 0.3 },
  { insee: "06033", name: "Carros", sector: 1, lon: 7.188, lat: 43.793, weight: 0.15 },
  { insee: "06083", name: "Menton", sector: 2, lon: 7.4975, lat: 43.7745, weight: 0.3 },
  {
    insee: "06104",
    name: "Roquebrune-Cap-Martin",
    sector: 2,
    lon: 7.464,
    lat: 43.763,
    weight: 0.15,
  },
  { insee: "06004", name: "Antibes", sector: 3, lon: 7.1251, lat: 43.5804, weight: 0.6 },
  { insee: "06027", name: "Cagnes-sur-Mer", sector: 3, lon: 7.149, lat: 43.664, weight: 0.4 },
  { insee: "06157", name: "Vence", sector: 3, lon: 7.112, lat: 43.722, weight: 0.2 },
  { insee: "06029", name: "Cannes", sector: 4, lon: 7.0174, lat: 43.5528, weight: 0.6 },
  { insee: "06030", name: "Le Cannet", sector: 4, lon: 7.019, lat: 43.577, weight: 0.3 },
  {
    insee: "06079",
    name: "Mandelieu-la-Napoule",
    sector: 4,
    lon: 6.938,
    lat: 43.546,
    weight: 0.25,
  },
  { insee: "06069", name: "Grasse", sector: 5, lon: 6.9265, lat: 43.6602, weight: 0.4 },
  { insee: "06095", name: "Peymeinade", sector: 5, lon: 6.876, lat: 43.642, weight: 0.12 },
] as const;

/** Part de chaque métier dans les recherches (le plombier en tête). */
const TRADE_WEIGHTS: Record<string, number> = {
  electricien: 0.9,
  plombier: 1,
  chauffagiste: 0.6,
  climaticien: 0.7,
  macon: 0.5,
  peintre: 0.8,
  plaquiste: 0.35,
  carreleur: 0.45,
  menuisier: 0.55,
  couvreur: 0.4,
  paysagiste: 0.35,
};

/** Zone d'un artisan fictif : la région ou le département pour quelques-uns, sinon locale. */
const zoneOf = (a: DemoArtisan) =>
  a.n % 26 === 0 ? "region" : a.n % 16 === 0 ? "departement" : a.n % 3 === 0 ? "communes" : "rayon";

/**
 * Un point par dossier fictif (validés du monde commun, en vérification, inscriptions en cours,
 * refusés, suspendus ; pas les radiés), autour de la ville de son secteur, avec sa zone
 * d'intervention. Du plus ancien inscrit au plus récent, comme la vraie lecture.
 */
function marketArtisans(dossiers: readonly DemoDossier[]): MarketArtisan[] {
  const random = seeded(74);
  return dossiers
    .filter((d) => d.status !== "radie")
    .map((d) => {
      const { a } = d;
      const city = SECTOR_CITIES[a.sector] ?? SECTOR_CITIES[1];
      const [x, y] = [random(), random()];
      const zone = zoneOf(a);
      const communes = COMMUNES.filter((c) => c.sector === a.sector).map((c) => c.name);
      return {
        id: a.id,
        nom: a.name,
        statut: d.status,
        metiers: [...a.tradeCodes].sort(),
        lon: city ? Number((city.lon - city.west + x * (city.west + city.east)).toFixed(5)) : null,
        lat: city ? Number((city.lat + y * city.north).toFixed(5)) : null,
        rayon_km: zone === "rayon" ? ([15, 20, 25, 30][a.n % 4] ?? 20) : null,
        zone_labels:
          zone === "region"
            ? ["Provence-Alpes-Côte d'Azur"]
            : zone === "departement"
              ? ["Alpes-Maritimes"]
              : zone === "communes"
                ? communes
                : [],
        commune: city?.name ?? a.city,
        inscrit_le: d.createdAt,
        // Première validation (« Voir grandir ») : les suspendus ont été validés avant.
        valide_le:
          d.status === "valide"
            ? (d.decidedAt ?? d.createdAt)
            : d.status === "suspendu"
              ? shiftDays(d.createdAt, 3)
              : null,
      };
    })
    .sort((p, q) => p.inscrit_le.localeCompare(q.inscrit_le));
}

/**
 * Demande par commune et par métier sur la période : recherches selon le poids de la commune et
 * du métier, résultats, demandes envoyées, et couverture par les artisans fictifs du secteur (ou
 * du département, de la région). Sans artisan du métier, aucune demande ne part : « à recruter ».
 */
function marketDemand(artisans: readonly DemoArtisan[], days: number): MarketDemand[] {
  const random = seeded(76);
  const rows: MarketDemand[] = [];
  for (const commune of COMMUNES) {
    for (const [trade] of DEMO_TRADES) {
      const [volume, shown, sent] = [random(), random(), random()];
      const searches = Math.round(
        (days / 30) * 10 * commune.weight * (TRADE_WEIGHTS[trade] ?? 0.4) * (0.6 + 0.8 * volume),
      );
      if (searches === 0) continue;
      const covering = artisans.filter(
        (a) =>
          a.tradeCodes.includes(trade) &&
          (a.sector === commune.sector || zoneOf(a) === "region" || zoneOf(a) === "departement"),
      );
      const results = Math.round(searches * (0.75 + 0.2 * shown));
      rows.push({
        code_insee: commune.insee,
        ville: commune.name,
        metier: trade,
        lon: commune.lon,
        lat: commune.lat,
        recherches: searches,
        resultats: results,
        demandes: covering.length ? Math.round(results * (0.35 + 0.3 * sent)) : 0,
        couverture: covering.length,
        couverture_large: covering.filter((a) => zoneOf(a) === "region").length,
      });
    }
  }
  return rows.sort(
    (a, b) => b.recherches - a.recherches || a.code_insee.localeCompare(b.code_insee),
  );
}

/** Marché des Alpes-Maritimes : dossiers fictifs placés et demande de la période choisie. */
export function demoMarketView({ search }: AdminInput): MarketView {
  const days = parseMarketPeriod(search.periode);
  const dossiers = demoDossiers();
  return {
    days,
    artisans: marketArtisans(dossiers),
    demand: marketDemand(
      dossiers.filter((d) => d.status === "valide").map((d) => d.a),
      days,
    ),
    // Quelques recherches sans commune reconnue.
    withoutCommune: Math.round((days / 30) * 4),
    trades: DEMO_TRADES.map(([code, label]) => ({ code, label })),
  };
}
