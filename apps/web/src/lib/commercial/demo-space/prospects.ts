import "server-only";
import {
  PROSPECT_STATUSES,
  addDays,
  distanceMeters,
  foldSearch,
  type GeoPoint,
  parisLocalToDate,
} from "@menao/core";
import type { Database } from "@menao/db";
import type { SearchResults } from "../search-data";
import { HOT_CITY, TRADES } from "./names";
import { demoId, demoPortfolio, placeOf, workday, type DemoProspect } from "./portfolio";

/**
 * Terrain de la démo (F-373, ADR 0544) : prospects, carte, tournées, recherche et contacts chauds,
 * lus dans le portefeuille fictif avec les mêmes filtres et le même ordre que la base.
 */

type Fn = Database["public"]["Functions"];
type ProspectRow = Fn["commercial_prospects"]["Returns"][number];
type ProspectDetail = Fn["commercial_prospect"]["Returns"][number];
export type Args = Record<string, unknown>;

const NICE: GeoPoint = { lat: 43.7, lng: 7.28 };

const text = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 100) : "");
const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const codes = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
/** Demain à minuit : ce qui est prévu avant est à faire aujourd'hui. */
const tomorrow = (today: string) => parisLocalToDate(addDays(today, 1), "00:00").toISOString();

/** Collègue fictif de la démo. */
const COLLEAGUE = "Hugo M.";
const isStep = (value: unknown) => PROSPECT_STATUSES.some((s) => s === value);

/** Mes prospects par étape. */
export function demoFollowCounts(): Fn["commercial_follow_counts"]["Returns"] {
  const mine = demoPortfolio().prospects.filter((p) => p.kind === "mine");
  return PROSPECT_STATUSES.map((status) => ({
    status,
    nombre: mine.filter((p) => p.status === status).length,
  }));
}

function stageOf(p: DemoProspect): string | null {
  const a = p.artisan;
  if (!a) return null;
  if (a.sub && a.sub !== "canceled") return "abonne";
  return a.status === "valide" ? "valide" : "inscrit";
}

function row(p: DemoProspect) {
  const { commune, codePostal } = placeOf(p);
  return {
    id: p.id,
    nom: p.nom,
    ape_code: TRADES[p.trade].ape,
    code_postal: codePostal,
    commune,
    lat: p.lat,
    lon: p.lon,
    rge: p.rge,
    mine: p.kind === "mine",
    followed_by_other: p.kind === "other",
    status: p.status as ProspectRow["status"],
    next_action_at: p.next as string,
    stage: stageOf(p) as string,
    suivi_par: (p.kind === "other" ? COLLEAGUE : null) as string,
  };
}

function filtered(args: Args): DemoProspect[] {
  const { prospects, today } = demoPortfolio();
  const search = foldSearch(text(args.p_search));
  const postcode = /^\d{1,5}$/.test(search) ? search : null;
  const ape = codes(args.p_ape);
  const end = tomorrow(today);
  return prospects.filter((p) => {
    if (ape.length > 0 && !ape.includes(TRADES[p.trade].ape)) return false;
    if (args.p_filter === "miens" && p.kind !== "mine") return false;
    if (isStep(args.p_filter) && !(p.kind === "mine" && p.status === args.p_filter)) return false;
    if (args.p_filter === "libres" && p.kind !== "free") return false;
    if (args.p_filter === "relances" && !(p.kind === "mine" && p.next && p.next < end))
      return false;
    if (!search) return true;
    const { commune, codePostal } = placeOf(p);
    if (postcode) return codePostal.startsWith(postcode);
    return foldSearch(p.nom).includes(search) || foldSearch(commune).includes(search);
  });
}

/** Le centre de ses prospects suivis : le tri « autour de son secteur » en part (ADR 0510). */
function home(prospects: readonly DemoProspect[]): GeoPoint {
  const mine = prospects.filter((p) => p.kind === "mine");
  if (mine.length === 0) return NICE;
  return {
    lat: mine.reduce((sum, p) => sum + p.lat, 0) / mine.length,
    lng: mine.reduce((sum, p) => sum + p.lon, 0) / mine.length,
  };
}

export function demoProspects(args: Args = {}): ProspectRow[] {
  const rows = filtered(args);
  const byName = (a: DemoProspect, b: DemoProspect) => a.nom.localeCompare(b.nom, "fr");
  if (args.p_filter === "miens" || args.p_filter === "relances") {
    rows.sort((a, b) => (a.next ?? "9").localeCompare(b.next ?? "9") || byName(a, b));
  } else {
    const lat = number(args.p_lat);
    const lng = number(args.p_lng);
    const near = lat !== null && lng !== null;
    const from = near ? { lat, lng } : home(demoPortfolio().prospects);
    const steps = new Map(
      rows.map((p) => {
        const meters = distanceMeters(from, { lat: p.lat, lng: p.lon });
        return [p.id, near ? meters : Math.floor(meters / 1000)];
      }),
    );
    rows.sort(
      (a, b) =>
        (steps.get(a.id) ?? 0) - (steps.get(b.id) ?? 0) || a.place - b.place || byName(a, b),
    );
  }
  const offset = Math.max(0, number(args.p_offset) ?? 0);
  const limit = Math.min(500, Math.max(1, number(args.p_limit) ?? 50));
  return rows.slice(offset, offset + limit).map((p) => ({ ...row(p), total: rows.length }));
}

/** Carte (ADR 0510) : ses prospects un par un, les autres en pastilles au-delà de 600. */
export function demoProspectMap(args: Args = {}) {
  const west = number(args.p_west);
  const south = number(args.p_south);
  const east = number(args.p_east);
  const north = number(args.p_north);
  const asked = west !== null && south !== null && east !== null && north !== null;
  const mine = demoPortfolio().prospects.filter((p) => p.kind === "mine");
  const box = asked
    ? ([west, south, east, north] as const)
    : ([
        Math.min(...mine.map((p) => p.lon)) - 0.02,
        Math.min(...mine.map((p) => p.lat)) - 0.02,
        Math.max(...mine.map((p) => p.lon)) + 0.02,
        Math.max(...mine.map((p) => p.lat)) + 0.02,
      ] as const);
  const rows = filtered(args).filter(
    (p) => p.lon >= box[0] && p.lon <= box[2] && p.lat >= box[1] && p.lat <= box[3],
  );
  const point = (p: DemoProspect) => ({
    id: p.id,
    nom: p.nom,
    lon: p.lon,
    lat: p.lat,
    kind: p.kind as string,
    n: 1,
  });
  const others = rows.filter((p) => p.kind !== "mine");
  let points: {
    id: string | null;
    nom: string | null;
    lon: number;
    lat: number;
    kind: string;
    n: number;
  }[];
  if (others.length <= 600) {
    points = others.map(point);
  } else {
    const size = Math.max((box[2] - box[0]) / 14, 0.0005);
    const cells = new Map<string, DemoProspect[]>();
    for (const p of others) {
      const key = `${Math.floor((p.lon - box[0]) / size)}:${Math.floor((p.lat - box[1]) / size)}`;
      cells.set(key, [...(cells.get(key) ?? []), p]);
    }
    points = [...cells.values()].map((cell) => {
      const [first] = cell;
      if (cell.length === 1 && first) return point(first);
      return {
        id: null,
        nom: null,
        lon: cell.reduce((sum, p) => sum + p.lon, 0) / cell.length,
        lat: cell.reduce((sum, p) => sum + p.lat, 0) / cell.length,
        kind: "cluster",
        n: cell.length,
      };
    });
  }
  return {
    box: [...box],
    counts: {
      mine: rows.length - others.length,
      free: others.filter((p) => p.kind === "free").length,
      other: others.filter((p) => p.kind === "other").length,
    },
    points: [...points, ...rows.filter((p) => p.kind === "mine").map(point)],
  };
}

export function demoProspect(args: Args = {}): ProspectDetail[] {
  const p = demoPortfolio().prospects.find((x) => x.id === args.p_id);
  if (!p) return [];
  return [
    {
      ...row(p),
      denomination: p.nom,
      enseigne: p.nom,
      adresse: p.address,
      siret: p.siret,
      est_siege: true,
      nature_juridique: ["5499", "5710", "1000"][p.nom.length % 3] as string,
      date_creation: p.created,
      tranche_effectif: p.staff,
      phone: p.phone,
      notes: p.notes as string,
    },
  ];
}

/** Rendez-vous et relances du jour, à l'heure. */
export function demoDay(): Fn["commercial_day"]["Returns"] {
  const { prospects, today } = demoPortfolio();
  const start = parisLocalToDate(today, "00:00").toISOString();
  const end = tomorrow(today);
  return prospects
    .filter((p) => p.kind === "mine" && p.next !== null && p.next < end)
    .sort((a, b) => (a.next as string).localeCompare(b.next as string))
    .map((p) => ({
      id: p.id,
      nom: p.nom,
      commune: placeOf(p).commune,
      phone: p.phone,
      status: p.status as ProspectRow["status"],
      next_action_at: p.next as string,
      kind: p.status === "rdv_pris" && (p.next as string) >= start ? "rdv" : "relance",
    }));
}

// ---------------------------------------------------------------------------------------------
// Tournées
// ---------------------------------------------------------------------------------------------

/** Départs possibles : une commune, son centre et ses entreprises. */
export function demoTourStarts(): Fn["commercial_tour_starts"]["Returns"] {
  const groups = new Map<string, DemoProspect[]>();
  for (const p of demoPortfolio().prospects) {
    const { commune } = placeOf(p);
    groups.set(commune, [...(groups.get(commune) ?? []), p]);
  }
  return [...groups]
    .map(([commune, list]) => ({
      commune,
      code_postal: placeOf(list[0] as DemoProspect).codePostal,
      lat: list.reduce((sum, p) => sum + p.lat, 0) / list.length,
      lng: list.reduce((sum, p) => sum + p.lon, 0) / list.length,
      prospects: list.length,
    }))
    .sort((a, b) => b.prospects - a.prospects || a.commune.localeCompare(b.commune, "fr"));
}

/**
 * Prospects autour du départ choisi. Hors du 06 (« Autour de moi » essayé ailleurs), les mêmes
 * entreprises fictives sont placées autour du point, en spirale.
 */
export function demoTourCandidates(args: Args = {}): Fn["commercial_tour_candidates"]["Returns"] {
  const start = { lat: number(args.p_lat) ?? NICE.lat, lng: number(args.p_lng) ?? NICE.lng };
  const radius = Math.max(200, Math.min(number(args.p_radius_m) ?? 3_500, 10_000));
  const ape = codes(args.p_ape);
  const { prospects, today } = demoPortfolio();
  const end = tomorrow(today);
  const open = prospects.filter(
    (p) =>
      (p.kind === "free" ||
        (p.kind === "mine" &&
          !p.artisan &&
          p.status === "a_contacter" &&
          (!p.next || p.next < end))) &&
      ape.includes(TRADES[p.trade].ape),
  );
  const away = distanceMeters(start, home(prospects)) > 60_000;
  // Loin du 06 : surtout des entreprises libres, et deux à recontacter.
  const around = open.filter((p) => p.kind === "free").slice(0, 38);
  around.splice(3, 0, ...open.filter((p) => p.kind === "mine").slice(0, 2));
  const placed = away
    ? around.map((p, i) => {
        const turn = i * 2.4;
        const r = 0.0012 + i * 0.00045;
        return {
          p,
          lat: start.lat + Math.sin(turn) * r,
          lng: start.lng + (Math.cos(turn) * r) / Math.cos((start.lat * Math.PI) / 180),
        };
      })
    : open.map((p) => ({ p, lat: p.lat, lng: p.lon }));
  return placed
    .map(({ p, lat, lng }) => ({
      id: p.id,
      nom: p.nom,
      ape_code: TRADES[p.trade].ape,
      adresse: p.address,
      commune: placeOf(p).commune,
      lat,
      lng,
      rge: p.rge,
      tranche_effectif: p.staff,
      date_creation: p.created,
      mine: p.kind === "mine",
      distance_m: distanceMeters(start, { lat, lng }),
    }))
    .filter((c) => c.distance_m <= radius)
    .sort((a, b) => a.distance_m - b.distance_m)
    .slice(0, 120);
}

/** Tournées terminées, la plus récente d'abord, comme la table et ses arrêts. */
export const demoTours = () =>
  demoPortfolio().tours.map((tour) => ({
    id: tour.id,
    created_at: tour.startedAt,
    commercial_tour_stops: tour.stops.map((s) => ({ outcome: s.outcome })),
  }));

export function demoTour(args: Args = {}) {
  const tour = demoPortfolio().tours.find((x) => x.id === args.p_id);
  if (!tour) return null;
  return {
    id: tour.id,
    status: "terminee",
    duree: "matinee",
    metiers: tour.metiers,
    distance_m: tour.meters,
    created_at: tour.startedAt,
    ended_at: tour.endedAt,
    inscriptions: tour.signups,
    prime_validation_centimes: 11_000,
    stops: tour.stops.map(({ prospect: p, outcome, visitedAt }, i) => ({
      position: i + 1,
      prospect_id: p.id,
      nom: p.nom,
      ape_code: TRADES[p.trade].ape,
      adresse: p.address,
      commune: placeOf(p).commune,
      lat: p.lat,
      lng: p.lon,
      rge: p.rge,
      tranche_effectif: p.staff,
      date_creation: p.created,
      outcome,
      visited_at: visitedAt,
      phone: p.phone,
      next_action_at: p.next,
      accroche: null,
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Contacts chauds et inscriptions préparées
// ---------------------------------------------------------------------------------------------

/** Contacts chauds (ADR 0399) : deux pris en main, trois libres, un réservé au secteur voisin. */
export function demoHotContacts(): Fn["commercial_hot_contacts"]["Returns"] {
  const { hot, today } = demoPortfolio();
  const sources = ["inscription", "rappel", "inscription", "pub", "rappel", "pub"];
  const steps = [["documents", "profil"], [], ["charte", "documents"], ["zone"], [], ["documents"]];
  const day = (n: number, time: string) => parisLocalToDate(workday(today, n), time).toISOString();
  return hot.map((c, i) => {
    const mine = i < 2;
    const away = i === hot.length - 1;
    return {
      id: demoId(7_000 + i),
      source: sources[i] as string,
      company: c.nom,
      trade: TRADES[c.trade].label,
      city: away ? HOT_CITY : placeOf(c).commune,
      offered_at: day(i < 2 ? -1 : 0, i % 2 ? "08:10" : "07:45"),
      state: mine ? "a_moi" : away ? "reserve_secteur" : "libre",
      free_at: (away ? day(2, "08:10") : null) as string,
      in_sector: !away,
      first_name: (mine ? c.first : null) as string,
      phone: (mine ? `+3363998${String(9_100 + i)}` : null) as string,
      steps: steps[i] as string[],
      claimed_at: (mine ? day(-1, "17:20") : null) as string,
    };
  });
}

/** Inscriptions préparées (ADR 0395) : une ouverte ce matin, une envoyée hier, une à relancer. */
export function demoPreparedSignups(): Fn["commercial_prepared_signups"]["Returns"] {
  const { prepared, artisans, today } = demoPortfolio();
  const at = (n: number, time: string) => parisLocalToDate(workday(today, n), time);
  const week = (date: Date) => new Date(date.getTime() + 7 * 86_400_000).toISOString();
  const waiting = prepared.map((c, i) => {
    const created = at([-1, -1, -4][i] ?? -1, ["16:40", "11:15", "10:05"][i] ?? "10:00");
    return {
      id: demoId(7_100 + i),
      key: "abc"[i]!.repeat(32),
      siret: `0000${String(40_000 + i)}00011`,
      company_name: c.nom,
      first_name: c.first,
      phone: `+3363998${String(9_200 + i)}`,
      created_at: created.toISOString(),
      expires_at: week(created),
      opened_at: (i === 0 ? at(-1, "18:20").toISOString() : null) as string,
      converted_at: null as unknown as string,
      artisan_status: null as unknown as "brouillon",
      manque: [] as string[],
    };
  });
  // Celles qui ont déjà donné une inscription : l'état du dossier vient de l'artisan.
  const done = artisans
    .filter((a) => a.preparedAt)
    .sort((a, b) => b.signedAt.localeCompare(a.signedAt))
    .slice(0, 9)
    .map((a) => ({
      id: demoId(7_200 + a.rank),
      key: "d".repeat(32),
      siret: a.siret,
      company_name: a.nom,
      first_name: a.first,
      phone: a.phone,
      created_at: a.preparedAt as string,
      expires_at: week(new Date(a.preparedAt as string)),
      opened_at: a.preparedAt as string,
      converted_at: a.signedAt,
      artisan_status: a.status,
      manque: a.missing,
    }));
  return [...waiting, ...done].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// ---------------------------------------------------------------------------------------------
// Recherche
// ---------------------------------------------------------------------------------------------

/** Recherche de l'espace (ADR 0511) : mêmes champs et mêmes groupes que `commercial_search`. */
export function demoSearch(args: Args = {}): SearchResults {
  const asked = text(args.p_q);
  const q = foldSearch(asked);
  const empty = { artisans: [], prepared: [], prospects: [], hot: [], base: [], base_count: 0 };
  if (q.length < 2) return empty;
  const digits = asked.replace(/\D/g, "");
  const siret = digits.length >= 9 ? digits : null;
  const phone = digits.length >= 6 ? digits.replace(/^(33|0)/, "") : null;
  const says = (...fields: (string | null)[]) =>
    foldSearch(fields.filter(Boolean).join(" ")).includes(q);
  const calls = (value: string | null) =>
    phone !== null && value !== null && value.replace(/\D/g, "").includes(phone);
  // Le nom qui commence par le mot cherché passe devant.
  const first = <T extends { nom: string }>(list: T[]) =>
    list.sort(
      (a, b) =>
        Number(foldSearch(b.nom).startsWith(q)) - Number(foldSearch(a.nom).startsWith(q)) ||
        a.nom.localeCompare(b.nom, "fr"),
    );
  const { artisans, prospects } = demoPortfolio();
  const mine = prospects.filter(
    (p) =>
      p.kind === "mine" &&
      (says(p.nom, placeOf(p).commune, p.notes) ||
        (siret !== null && p.siret.startsWith(siret)) ||
        calls(p.phone) ||
        p.reports.some((r) => says(r.summary))),
  );
  const base = prospects.filter((p) => {
    if (p.kind === "mine") return false;
    const { commune, codePostal } = placeOf(p);
    if (/^\d{2,5}$/.test(asked)) return codePostal.startsWith(asked);
    if (siret !== null) return p.siret.startsWith(siret);
    return says(p.nom) || (q.length >= 3 && foldSearch(commune) === q);
  });
  return {
    artisans: first(
      artisans.filter(
        (a) =>
          says(a.nom, placeOf(a).commune, a.first, a.last) ||
          (siret !== null && a.siret.startsWith(siret)) ||
          calls(a.phone),
      ),
    )
      .slice(0, 10)
      .map((a) => ({
        id: a.id,
        nom: a.nom,
        commune: placeOf(a).commune,
        attention: a.attention,
        status: a.status,
      })),
    prepared: demoPreparedSignups()
      .filter((s) => !s.converted_at && (says(s.company_name, s.first_name) || calls(s.phone)))
      .slice(0, 5)
      .map((s) => ({
        id: s.id,
        nom: s.company_name,
        first_name: s.first_name,
        created_at: s.created_at,
        opened: s.opened_at !== null,
        expired: s.expires_at < new Date().toISOString(),
      })),
    prospects: first(mine)
      .slice(0, 10)
      .map((p) => ({
        id: p.id,
        nom: p.nom,
        commune: placeOf(p).commune,
        status: p.status,
        next_action_at: p.next,
        report: p.reports.find((r) => says(r.summary))?.summary ?? null,
      })),
    hot: demoHotContacts()
      .filter(
        (h) => h.state === "a_moi" && (says(h.company, h.city, h.first_name) || calls(h.phone)),
      )
      .map((h) => ({ id: h.id, nom: h.company, commune: h.city, trade: h.trade })),
    base: first(base)
      .slice(0, 6)
      .map((p) => {
        const { commune, codePostal } = placeOf(p);
        return {
          id: p.id,
          nom: p.nom,
          commune,
          code_postal: codePostal,
          taken: p.kind === "other",
        };
      }),
    base_count: Math.min(100, base.length),
  };
}
