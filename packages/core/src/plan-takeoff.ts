// DPGF créé depuis le relevé des plans (F-140, ADR 0292) : revêtements de chaque pièce, puis lots
// et postes calculés par métier. Chaque quantité dit d'où elle vient (lue sur le plan, calculée,
// tirée d'une photo, à compléter) et garde le détail de son calcul, pour que l'artisan le vérifie.
// Rien n'est deviné : une mesure absente laisse le poste « à compléter ».
import type { DpgfUnit } from "./dpgf";
import type { PlanCountKey, PlanCounts, PlanRoomSource } from "./plan-reading";
import { type Covered, coveredBy, laidFloor, nameKey } from "./plan-covered";
import { DEMOLITION_LOT } from "./plan-notes";
import type { SymbolCount, SymbolKind } from "./plan-symbols";
import { formatPlanMeasure, PLAN_WORK_UNITS, type PlanWork } from "./plan-works";

/**
 * « existant_nettoyer » et « parquet_poncer » : sol existant conservé (tomette à nettoyer, parquet
 * à poncer), sans fourniture de revêtement neuf : un poste de remise en état (ADR 0331).
 */
export const FLOOR_FINISHES = [
  "carrelage",
  "parquet",
  "sol_souple",
  "existant_nettoyer",
  "parquet_poncer",
  "aucun",
] as const;
export const WALL_FINISHES = ["peinture", "faience", "aucun"] as const;
export const CEILING_FINISHES = ["peinture", "plaque", "aucun"] as const;
export type FloorFinish = (typeof FLOOR_FINISHES)[number];
export type WallFinish = (typeof WALL_FINISHES)[number];
export type CeilingFinish = (typeof CEILING_FINISHES)[number];

/** Sols existants conservés : ni chape ni revêtement neuf. */
const KEPT_FLOORS: readonly FloorFinish[] = ["existant_nettoyer", "parquet_poncer"];

export type RoomFinishes = {
  floor: FloorFinish;
  walls: WallFinish;
  ceiling: CeilingFinish;
  /** Hauteur de faïence en mm (murs « faience »). */
  tileHeightMm: number | null;
};

export type TakeoffRoom = {
  name: string;
  level: string | null;
  areaCm2: number | null;
  perimeterMm: number | null;
  heightMm: number | null;
  wet: boolean;
  habitable: boolean;
  source: PlanRoomSource;
  uncertain: boolean;
  finishes: RoomFinishes;
  /** Plafond rampant écrit sur le plan : la hauteur des autres pièces ne vaut pas pour elle. */
  sloped?: boolean;
  /** Hauteur reprise des autres pièces du plan (aucune lue pour celle-ci) : quantité estimée. */
  heightEstimated?: boolean;
};

/**
 * Pièces sans hauteur : la hauteur la plus fréquente des autres pièces du relevé leur est donnée,
 * marquée « estimée » (ADR 0333). Une pièce sous rampant, ou un relevé sans aucune hauteur, reste
 * à compléter.
 */
export function withPlanHeight(rooms: readonly TakeoffRoom[]): TakeoffRoom[] {
  const counted = new Map<number, number>();
  for (const r of rooms) {
    if (r.heightMm !== null) counted.set(r.heightMm, (counted.get(r.heightMm) ?? 0) + 1);
  }
  let usual: number | null = null;
  let best = 0;
  for (const [height, n] of counted) {
    if (n > best || (n === best && usual !== null && height < usual)) {
      usual = height;
      best = n;
    }
  }
  return rooms.map((r) =>
    r.heightMm === null && usual !== null && !r.sloped
      ? { ...r, heightMm: usual, heightEstimated: true }
      : r,
  );
}

/** Origine d'une quantité du DPGF (« saisi » : valeur de l'artisan, dans le relevé ou ensuite). */
/** « partiel » : total des pièces mesurées, une ou plusieurs pièces restant à compléter. */
/** « compte » : nombre de symboles comptés sur le plan ; « compte_verif » : un groupe à vérifier. */
export type TakeoffSource =
  | "plan"
  | "calcul"
  | "photo"
  | "manque"
  | "saisi"
  | "estime"
  | "trace"
  | "partiel"
  | "compte"
  | "compte_verif";

/** Symboles comptés sur les plans, par type (ADR 0336). */
export type TakeoffSymbols = Partial<Record<SymbolKind, SymbolCount>>;

/**
 * Ouvrage mesuré du relevé (F-158) : va dans le lot de son métier. Un ouvrage écrit sur le plan
 * (F-159 lot 6) porte sa pièce ; une dépose va dans le lot « Démolition ».
 */
export type TakeoffWork = Pick<
  PlanWork,
  "name" | "kind" | "quantityMilli" | "source" | "detail" | "trade" | "page" | "uncertain"
> & {
  room?: string | null;
  removal?: boolean;
  /** Poste tiré du contour du bâtiment (F-434) : il ne dit rien des autres postes de son lot. */
  building?: boolean;
};

export type TakeoffLine = {
  kind: "titre" | "poste";
  /** Métier du lot. */
  trade: string;
  lot: string;
  code: string;
  designation: string;
  unit: DpgfUnit | null;
  unitLabel: string | null;
  quantityMilli: number | null;
  source: TakeoffSource | null;
  detail: string | null;
  /** Ouvrages réunis dans ce poste, un par pièce : leur désignation d'avant. */
  members?: string[];
  /** Tracés de l'artisan sur les plans (LineMeasure, F-404). */
  marks?: object;
};

/** Conventions de calcul, rappelées dans le détail de chaque poste. */
export const TAKEOFF_RULES = {
  /** Une porte par pièce, de 0,83 × 2,04 m (déduite des plinthes, faïences et peintures). */
  doorWidthMm: 830,
  doorHeightMm: 2040,
  /** Surface moyenne d'une fenêtre déduite des peintures (1,5 m²). */
  windowAreaCm2: 15_000,
  bathTileHeightMm: 2100,
  wcTileHeightMm: 1200,
} as const;

const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const WC = /\bwc\b|toilette/;
const BATH = /bain|douche|salle d.?eau|\bsde\b|\bsdb\b/;
const KITCHEN = /cuisine|kitchenette/;
const LIVING = /sejour|salon|living|salle a manger/;
const BEDROOM = /chambre|bureau|dressing|mezzanine/;
const CIRCULATION = /entree|degagement|couloir|hall|palier|circulation|escalier/;
const STORAGE = /rangement|placard|cellier|debarras|dressing|penderie|\blocal\b/;

/** Revêtements proposés pour une pièce, que l'artisan corrige ensuite. */
export function defaultFinishes(room: {
  name: string;
  wet: boolean;
  habitable: boolean;
}): RoomFinishes {
  const name = plain(room.name);
  if (!room.habitable)
    return { floor: "aucun", walls: "aucun", ceiling: "aucun", tileHeightMm: null };
  if (WC.test(name)) {
    return {
      floor: "carrelage",
      walls: "faience",
      ceiling: "peinture",
      tileHeightMm: TAKEOFF_RULES.wcTileHeightMm,
    };
  }
  if (BATH.test(name)) {
    return {
      floor: "carrelage",
      walls: "faience",
      ceiling: "peinture",
      tileHeightMm: TAKEOFF_RULES.bathTileHeightMm,
    };
  }
  const floor: FloorFinish = BEDROOM.test(name) || /palier/.test(name) ? "parquet" : "carrelage";
  return { floor, walls: "peinture", ceiling: "peinture", tileHeightMm: null };
}

/**
 * Revêtements retenus d'une pièce : ceux déjà choisis, sinon la proposition de MENAO. Quand le plan
 * parle de la pièce (`noted`), aucun sol ni aucune faïence ne sont proposés d'office : les murs et
 * le plafond non décrits restent en peinture.
 */
export function proposedFinishes(room: {
  name: string;
  wet: boolean;
  habitable: boolean;
  floor: FloorFinish | null;
  walls: WallFinish | null;
  ceiling: CeilingFinish | null;
  tileHeightMm: number | null;
  noted: boolean;
}): RoomFinishes {
  const proposed = defaultFinishes(room);
  const painted = <T extends string>(value: T) =>
    room.noted && value !== "aucun" ? ("peinture" as const) : value;
  return {
    floor: room.floor ?? (room.noted ? "aucun" : proposed.floor),
    walls: room.walls ?? painted(proposed.walls),
    ceiling: room.ceiling ?? painted(proposed.ceiling),
    tileHeightMm: room.tileHeightMm ?? proposed.tileHeightMm,
  };
}

// ---------------------------------------------------------------------------------------------
// Calculs
// ---------------------------------------------------------------------------------------------

const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
/** Millièmes (m², ml, u) en texte : 45 140 → « 45,14 ». */
const fmt = (milli: number) => number.format(milli / 1000);
const m2 = (cm2: number) => Math.round(cm2 / 10);
/** Quantité calculée : deux décimales, comme dans son détail et sur un DPGF (27,13 m²). */
const rounded = (milli: number) => Math.round(milli / 10) * 10;

type Post = {
  quantityMilli: number | null;
  source: TakeoffSource;
  detail: string;
  /** Poste d'attente d'une règle : retiré dès que le lot a des ouvrages écrits sur le plan. */
  placeholder?: boolean;
};

function roomsSource(rooms: readonly TakeoffRoom[], derived: boolean): TakeoffSource {
  // Une seule pièce estimée à l'échelle suffit : la quantité entière est une estimation.
  if (rooms.some((r) => r.source === "estime")) return "estime";
  if (rooms.some((r) => r.source === "photo" || r.uncertain)) return "photo";
  // Toutes les pièces tracées à la main par l'artisan : la quantité est la sienne.
  if (rooms.length > 0 && rooms.every((r) => r.source === "trace")) return "trace";
  if (derived || rooms.some((r) => r.source === "cotes")) return "calcul";
  return "plan";
}

function missing(rooms: readonly TakeoffRoom[], what: string): Post {
  return {
    quantityMilli: null,
    source: "manque",
    detail: `À compléter : ${what} de ${rooms.map((r) => r.name).join(", ")}.`,
  };
}

/**
 * Total sur les pièces dont la mesure est connue. Une pièce sans mesure ne bloque plus le poste :
 * le total des autres est donné, marqué « partiel », et la pièce manquante est nommée. Sans aucune
 * pièce mesurée, le poste reste à compléter.
 */
function onKnown(
  rooms: readonly TakeoffRoom[],
  has: (r: TakeoffRoom) => boolean,
  what: string,
  compute: (known: readonly TakeoffRoom[]) => Post,
): Post | null {
  if (rooms.length === 0) return null;
  const known = rooms.filter(has);
  const absent = rooms.filter((r) => !has(r));
  if (known.length === 0) return missing(absent, what);
  const post = compute(known);
  if (absent.length === 0) return post;
  return {
    ...post,
    source: "partiel",
    detail: `${post.detail} · sans ${absent.map((r) => r.name).join(", ")} : ${what} à compléter.`,
  };
}

/** Poste qui n'est pas une mesure : une unité ou un ensemble, à choisir ou à chiffrer. */
const single = (detail: string): Post => ({ quantityMilli: 1000, source: "calcul", detail });

/** « Séjour 26,14 », mais « Chambre 1 : 13,2 » : un nom qui finit par un chiffre se lit à part. */
const of = (name: string, value: string | number) =>
  `${name}${/\d$/.test(name) ? " :" : ""} ${value}`;

function join(terms: readonly string[]): string {
  const shown = terms.slice(0, 12);
  return (
    shown.join(" + ") +
    (terms.length > shown.length ? ` + ${terms.length - shown.length} autres` : "")
  );
}

/** Somme des surfaces au sol (ou de plafond) des pièces. */
function areaPost(rooms: readonly TakeoffRoom[]): Post | null {
  return onKnown(
    rooms,
    (r) => r.areaCm2 !== null,
    "la surface",
    (known) => {
      const total = rounded(known.reduce((s, r) => s + m2(r.areaCm2 ?? 0), 0));
      return {
        quantityMilli: total,
        source: roomsSource(known, false),
        detail: `${join(known.map((r) => of(r.name, fmt(m2(r.areaCm2 ?? 0)))))} = ${fmt(total)} m²`,
      };
    },
  );
}

/**
 * Un appareil par logement, avec la surface qui sert à le choisir. Une surface chauffée n'est pas un
 * ouvrage : seule sur sa ligne, elle restait « à chiffrer » pour toujours (F-400).
 */
function sized(detail: string, what: string, rooms: readonly TakeoffRoom[]): Post {
  const area = areaPost(rooms);
  return single(area ? `${detail} ${what} : ${area.detail}.` : detail);
}

/** Linéaire de plinthes : périmètre des pièces moins une porte par pièce. */
function skirtingPost(rooms: readonly TakeoffRoom[]): Post | null {
  return onKnown(
    rooms,
    (r) => r.perimeterMm !== null,
    "le périmètre",
    (known) => {
      const sum = known.reduce((s, r) => s + (r.perimeterMm ?? 0), 0);
      const doors = known.length * TAKEOFF_RULES.doorWidthMm;
      const total = rounded(Math.max(0, sum - doors));
      return {
        quantityMilli: total,
        source: roomsSource(known, true),
        detail: `${join(known.map((r) => of(r.name, fmt(r.perimeterMm ?? 0))))} − ${known.length} porte${known.length > 1 ? "s" : ""} × ${fmt(TAKEOFF_RULES.doorWidthMm)} = ${fmt(total)} ml`,
      };
    },
  );
}

/** Faïence (mm²) d'une pièce : périmètre × hauteur, moins la porte sur cette hauteur. */
function tileMm2(r: TakeoffRoom): number {
  const height = r.finishes.tileHeightMm ?? TAKEOFF_RULES.bathTileHeightMm;
  const door = TAKEOFF_RULES.doorWidthMm * Math.min(height, TAKEOFF_RULES.doorHeightMm);
  return Math.max(0, (r.perimeterMm ?? 0) * height - door);
}

function tilePost(all: readonly TakeoffRoom[]): Post | null {
  return onKnown(all, (r) => r.perimeterMm !== null, "le périmètre", tileKnown);
}

function tileKnown(rooms: readonly TakeoffRoom[]): Post {
  const total = rounded(rooms.reduce((s, r) => s + tileMm2(r), 0) / 1000);
  const terms = rooms.map(
    (r) =>
      `${of(r.name, fmt(r.perimeterMm ?? 0))} × ${fmt(r.finishes.tileHeightMm ?? TAKEOFF_RULES.bathTileHeightMm)}`,
  );
  return {
    quantityMilli: total,
    source: roomsSource(rooms, true),
    detail: `${join(terms)}, moins une porte par pièce = ${fmt(total)} m²`,
  };
}

/** Murs peints : périmètre × hauteur, moins faïence et une porte par pièce, moins les fenêtres. */
function wallPaintPost(all: readonly TakeoffRoom[], windows: number | null): Post | null {
  return onKnown(
    all,
    (r) => r.perimeterMm !== null && r.heightMm !== null,
    "le périmètre ou la hauteur",
    (known) => wallPaintKnown(known, windows),
  );
}

function wallPaintKnown(rooms: readonly TakeoffRoom[], windows: number | null): Post {
  // Faïence : toute sa hauteur est déduite ; la porte, seulement au-dessus de la faïence.
  let gross = 0;
  let tiles = 0;
  let doors = 0;
  for (const r of rooms) {
    gross += (r.perimeterMm ?? 0) * (r.heightMm ?? 0);
    const tile =
      r.finishes.walls === "faience"
        ? (r.finishes.tileHeightMm ?? TAKEOFF_RULES.bathTileHeightMm)
        : 0;
    tiles += (r.perimeterMm ?? 0) * tile;
    doors += TAKEOFF_RULES.doorWidthMm * Math.max(0, TAKEOFF_RULES.doorHeightMm - tile);
  }
  // Fenêtres : surface moyenne (convention), mm² ; pas de déduction si leur nombre manque.
  const windowsMm2 = (windows ?? 0) * TAKEOFF_RULES.windowAreaCm2 * 100;
  const totalMm2 = Math.max(0, gross - tiles - doors - windowsMm2);
  const total = rounded(totalMm2 / 1000);
  const parts = [
    `périmètres × hauteurs ${fmt(Math.round(gross / 1000))} m²`,
    tiles ? `faïence ${fmt(Math.round(tiles / 1000))}` : null,
    `${rooms.length} porte${rooms.length > 1 ? "s" : ""} ${fmt(Math.round(doors / 1000))}`,
    windows
      ? `${windows} fenêtre${windows > 1 ? "s" : ""} × 1,5 m² ${fmt(Math.round(windowsMm2 / 1000))}`
      : null,
  ].filter(Boolean);
  const borrowed = rooms.filter((r) => r.heightEstimated);
  return {
    quantityMilli: total,
    source: borrowed.length ? "estime" : roomsSource(rooms, true),
    detail: `${parts.join(" − ")} = ${fmt(total)} m²${
      borrowed.length
        ? ` · hauteur ${fmt(borrowed[0]?.heightMm ?? 0)} m reprise des autres pièces pour ${borrowed.map((r) => r.name).join(", ")}`
        : ""
    }`,
  };
}

/** Nombre compté sur le plan (portes, appareils…). 0 : pas de poste. */
function countPost(counts: PlanCounts, key: PlanCountKey, label: string): Post | null {
  const n = counts[key];
  if (n === 0) return null;
  if (n === null) {
    // Poste d'attente : retiré quand le lot a des ouvrages écrits (une baignoire déposée sans
    // baignoire neuve ne laisse plus « Baignoires : à compléter »).
    return {
      quantityMilli: null,
      source: "manque",
      detail: `À compléter : ${label} non comptés sur le plan.`,
      placeholder: true,
    };
  }
  return { quantityMilli: n * 1000, source: "plan", detail: `Compté sur le plan : ${n}` };
}

/** Nombre déduit des pièces (un émetteur, un point lumineux… par pièce). */
function perRoomPost(
  rooms: readonly TakeoffRoom[],
  per: (r: TakeoffRoom) => number,
  rule: string,
): Post | null {
  const terms = rooms.map((r) => [r, per(r)] as const).filter(([, n]) => n > 0);
  if (terms.length === 0) return null;
  const total = terms.reduce((s, [, n]) => s + n, 0);
  // Une règle par pièce : le nombre ne dépend pas des mesures, il n'est ni lu ni estimé.
  return {
    quantityMilli: total * 1000,
    source: "calcul",
    detail: `${rule} : ${join(terms.map(([r, n]) => of(r.name, n)))} = ${total}`,
  };
}

const toComplete = (reason: string): Post => ({
  quantityMilli: null,
  source: "manque",
  detail: `À compléter : ${reason}`,
  placeholder: true,
});

/** Prises de courant au minimum de la norme NF C 15-100, par pièce (à vérifier). */
function socketsFor(r: TakeoffRoom): number {
  const name = plain(r.name);
  const areaM2 = r.areaCm2 === null ? 0 : r.areaCm2 / 10_000;
  if (!r.habitable) return 1;
  if (LIVING.test(name)) return Math.max(5, Math.ceil(areaM2 / 4)) + (KITCHEN.test(name) ? 6 : 0);
  if (KITCHEN.test(name)) return 6;
  if (BEDROOM.test(name)) return 3;
  if (WC.test(name)) return 0;
  if (BATH.test(name)) return 1;
  if (CIRCULATION.test(name)) return areaM2 > 4 ? 1 : 0;
  return 1;
}

// ---------------------------------------------------------------------------------------------
// Règles par métier
// ---------------------------------------------------------------------------------------------

type Spec = {
  designation: string;
  unit: DpgfUnit;
  unitLabel: string;
  post: Post | null;
  /**
   * Poste de convention remplacé par les ouvrages écrits sur le plan : retiré dès qu'un ouvrage du
   * lot correspond (le plan dit ce qui est prévu, MENAO ne l'ajoute pas une seconde fois).
   */
  replacedBy?: RegExp;
  members?: string[];
};
/** `written` : ouvrages écrits ou mesurés du lot, hors déposes. */
type Ctx = {
  rooms: readonly TakeoffRoom[];
  /** Pièces où cet ouvrage n'est pas déjà écrit. */
  without: (what: Covered, rooms: readonly TakeoffRoom[]) => TakeoffRoom[];
  counts: PlanCounts;
  written: readonly TakeoffWork[];
  symbols: TakeoffSymbols;
};

/** Postes de l'électricien remplis par les symboles comptés, dans l'ordre du DPGF. */
const COUNTED_POSTS: readonly [SymbolKind, string][] = [
  ["point_lumineux", "Points lumineux en plafond (DCL)"],
  ["spot", "Spots encastrés"],
  ["applique", "Appliques"],
  ["prise", "Prises de courant 16 A"],
  ["prise_specialisee", "Prises spécialisées (four, plaque, lave-linge…)"],
  ["interrupteur", "Interrupteurs et poussoirs"],
  ["commande_volet", "Commandes de volets roulants"],
  ["prise_rj45_tv", "Prises RJ45 / TV"],
  ["detecteur", "Détecteurs"],
  ["tableau", "Tableau électrique"],
];

/** Poste d'un type de symbole compté : le total, son détail par pièce, et le doute éventuel. */
function countedPost(c: SymbolCount): Post {
  const rooms = Object.entries(c.rooms)
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : 0))
    .map(([room, n]) => of(room || "pièce non repérée", n));
  return {
    quantityMilli: c.total * 1000,
    source: c.doubt ? "compte_verif" : "compte",
    detail: `Compté sur le plan : ${rooms.join(" · ")}${c.doubt ? " · un groupe à vérifier sur le plan" : ""}`,
  };
}

/**
 * Métiers chiffrés sur des ouvrages mesurés (terrain, toiture, façades) : leur règle n'est qu'un
 * poste d'attente, remplacé par les ouvrages du relevé dès qu'il y en a.
 */
const MEASURED_TRADES = new Set([
  "couvreur",
  "etancheur",
  "facadier",
  "serrurier",
  "terrassier",
  "paysagiste",
]);

/**
 * Ouvrages écrits, pièce par pièce : ce que chacun y couvre déjà. Deux pièces du même nom (« WC » à
 * chaque étage) : l'ouvrage va à celle dont il a la surface, sinon à la première encore libre.
 */
function coveredRooms(works: readonly TakeoffWork[], rooms: readonly TakeoffRoom[]) {
  const covered = new Map<Covered, Map<TakeoffRoom, TakeoffWork>>();
  for (const work of works) {
    if (work.removal || !work.room) continue;
    const named = rooms.filter((r) => nameKey(r.name) === nameKey(work.room ?? ""));
    for (const what of coveredBy(work.name)) {
      // Une peinture à mesurer ne remplace pas la règle, qui sait la calculer.
      if ((what === "murs" || what === "plafond") && work.quantityMilli === null) continue;
      const taken = covered.get(what) ?? new Map<TakeoffRoom, TakeoffWork>();
      const free = named.filter((r) => !taken.has(r));
      const room =
        free.find((r) => r.areaCm2 !== null && m2(r.areaCm2) === work.quantityMilli) ?? free[0];
      if (room) taken.set(room, work);
      covered.set(what, taken);
    }
  }
  return covered;
}

/** Même ouvrage écrit dans plusieurs pièces : un seul poste, avec leur total. */
function workSpecs(works: readonly TakeoffWork[]): Spec[] {
  const groups = new Map<string, TakeoffWork[]>();
  works.forEach((w, i) => {
    const key = w.room ? `${nameKey(w.name)}|${w.kind}` : `seul|${i}`;
    groups.set(key, [...(groups.get(key) ?? []), w]);
  });
  return [...groups.values()].flatMap((group) => {
    const [first] = group;
    if (!first) return [];
    const each = group.map(workSpec);
    const [model] = each;
    if (!model || group.length === 1) return each;
    const places = [...new Set(group.map((w) => w.room ?? ""))];
    const known = group.filter((w) => w.quantityMilli !== null);
    const absent = group.filter((w) => w.quantityMilli === null);
    const total = known.reduce((sum, w) => sum + (w.quantityMilli ?? 0), 0);
    const tracing = "à mesurer d'un tracé sur le plan";
    const label = first.kind === "nombre" ? "" : ` ${model.unitLabel}`;
    const post: Post = known.length
      ? {
          quantityMilli: total,
          source: absent.length
            ? "partiel"
            : (WORST_SOURCE.find((s) => each.some((e) => e.post?.source === s)) ?? "calcul"),
          detail: `${join(known.map((w) => of(w.room ?? "", fmt(w.quantityMilli ?? 0))))} = ${fmt(total)}${label}${
            absent.length ? ` · sans ${absent.map((w) => w.room).join(", ")} : ${tracing}.` : ""
          }`,
        }
      : { quantityMilli: null, source: "manque", detail: `À compléter : ${tracing}.` };
    const where = places.length <= 6 ? places.join(", ") : `${places.length} pièces`;
    return [
      {
        ...model,
        designation: `${first.name} — ${where}`,
        post,
        members: each.map((e) => e.designation),
      },
    ];
  });
}

/** De la moins sûre à la plus sûre : l'origine d'un total est celle de sa mesure la moins sûre. */
const WORST_SOURCE: readonly TakeoffSource[] = [
  "photo",
  "estime",
  "calcul",
  "trace",
  "saisi",
  "compte",
  "plan",
];

/** Poste d'un ouvrage mesuré : la quantité du relevé, son origine et son calcul. */
function workSpec(w: TakeoffWork): Spec {
  const unit = PLAN_WORK_UNITS[w.kind];
  const label = { m2: "m²", ml: "ml", m3: "m³", u: "u" }[unit];
  let post: Post;
  const designation = w.room ? `${w.name} — ${w.room}` : w.name;
  if (w.quantityMilli === null) {
    post = {
      ...toComplete(
        w.room !== undefined && w.room !== null
          ? "à mesurer d'un tracé sur le plan."
          : "quantité non écrite sur le plan.",
      ),
      placeholder: false,
    };
  } else if (w.source === "unite") {
    post = {
      quantityMilli: w.quantityMilli,
      source: "plan",
      detail: "Écrit sur le plan : un ouvrage par note.",
    };
  } else if (w.source === "trace") {
    post = {
      quantityMilli: w.quantityMilli,
      source: "trace",
      detail: "Tracé à la main sur le plan.",
    };
  } else if (w.source === "saisi") {
    post = {
      quantityMilli: w.quantityMilli,
      source: "saisi",
      detail: "Valeur saisie dans le relevé.",
    };
  } else if (w.source === "calcul") {
    post = {
      quantityMilli: w.quantityMilli,
      source: w.uncertain ? "photo" : "calcul",
      detail: `${w.detail ?? "Calculé avec des valeurs lues"} = ${formatPlanMeasure(w.quantityMilli)} ${label}`,
    };
  } else {
    const where = w.page ? `, page ${w.page}` : "";
    post = {
      quantityMilli: w.quantityMilli,
      source: w.source === "photo" || w.uncertain ? "photo" : "plan",
      detail:
        w.source === "compte"
          ? `Compté sur le plan : ${fmt(w.quantityMilli)}`
          : w.source === "photo"
            ? `Lu sur une photo${where}.`
            : `Écrit sur le plan${where}.`,
    };
  }
  return spec(designation, unit, post);
}

const spec = (
  designation: string,
  unit: DpgfUnit,
  post: Post | null,
  replacedBy?: RegExp,
): Spec => ({
  designation,
  unit,
  unitLabel: { m2: "m²", ml: "ml", u: "u", m3: "m³", forfait: "ens" }[unit as string] ?? unit,
  post,
  replacedBy,
});

const habitable = (rooms: readonly TakeoffRoom[]) => rooms.filter((r) => r.habitable);
const floorOf = (rooms: readonly TakeoffRoom[], floor: FloorFinish) =>
  rooms.filter((r) => r.finishes.floor === floor);

const CEILING_POST = "Faux plafond en plaques de plâtre";

const RULES: Record<string, (ctx: Ctx) => Spec[]> = {
  carreleur: ({ rooms, counts, without }) => {
    const tiled = floorOf(rooms, "carrelage");
    return [
      spec("Ragréage du sol", "m2", areaPost(without("ragreage", tiled))),
      spec("Carrelage de sol", "m2", areaPost(without("sol", tiled))),
      spec(
        "Plinthes carrelage assorties",
        "ml",
        skirtingPost(
          without(
            "plinthes",
            tiled.filter((r) => r.finishes.walls !== "faience"),
          ),
        ),
      ),
      spec(
        "Faïence murale",
        "m2",
        tilePost(
          without(
            "faience",
            rooms.filter((r) => r.finishes.walls === "faience"),
          ),
        ),
      ),
      spec(
        "Nettoyage et remise en état du sol existant",
        "m2",
        areaPost(without("nettoyage", floorOf(rooms, "existant_nettoyer"))),
      ),
      spec(
        "Étanchéité (SPEC) sous douche",
        "m2",
        counts.douches ? toComplete("surface des douches non cotée sur le plan.") : null,
      ),
    ];
  },
  peintre: ({ rooms, counts, without }) => [
    spec(
      "Peinture des plafonds",
      "m2",
      areaPost(
        without(
          "plafond",
          rooms.filter((r) => r.finishes.ceiling !== "aucun"),
        ),
      ),
    ),
    spec(
      "Peinture des murs",
      "m2",
      wallPaintPost(
        without(
          "murs",
          rooms.filter((r) => r.finishes.walls !== "aucun"),
        ),
        counts.fenetres,
      ),
    ),
    // Un sol souple se pose sur un support ragréé : même surface (ADR 0334).
    spec("Ragréage sous sol souple", "m2", areaPost(floorOf(rooms, "sol_souple")), /ragreage/),
    spec("Sol souple", "m2", areaPost(without("sol", floorOf(rooms, "sol_souple")))),
    spec(
      "Peinture des portes intérieures",
      "u",
      countPost(counts, "portes", "portes"),
      /\bportes?\b/,
    ),
  ],
  plaquiste: ({ rooms, without }) => {
    return [
      // Faux plafonds écrits pièce par pièce : le total ne garde que les autres pièces en plaque.
      spec(
        CEILING_POST,
        "m2",
        areaPost(
          without(
            "faux_plafond",
            rooms.filter((r) => r.finishes.ceiling === "plaque"),
          ),
        ),
      ),
      spec(
        "Cloisons de distribution",
        "m2",
        toComplete("longueur des cloisons à mesurer sur le plan."),
        /cloison/,
      ),
      spec(
        "Doublage isolant des murs extérieurs",
        "m2",
        toComplete("murs extérieurs à distinguer sur le plan."),
        /doublage/,
      ),
    ];
  },
  menuisier: ({ rooms, counts, without }) => {
    const wood = floorOf(rooms, "parquet");
    return [
      spec("Parquet", "m2", areaPost(without("sol", wood))),
      spec("Plinthes bois", "ml", skirtingPost(without("plinthes", wood))),
      spec(
        "Ponçage et finition du parquet existant",
        "m2",
        areaPost(without("poncage", floorOf(rooms, "parquet_poncer"))),
      ),
      spec(
        "Blocs-portes intérieurs",
        "u",
        countPost(counts, "portes", "portes"),
        /bloc porte|porte (interieure|de distribution|coulissante|a galandage)/,
      ),
      spec(
        "Fenêtres et portes-fenêtres",
        "u",
        countPost(counts, "fenetres", "fenêtres"),
        /fenetre|baie|chassis|velux/,
      ),
      spec("Escalier", "u", countPost(counts, "escaliers", "escaliers")),
    ];
  },
  // Plombier / chauffagiste (F-272) : sanitaires, puis chauffage.
  plombier: ({ counts, rooms }) => [
    spec("WC", "u", countPost(counts, "wc", "WC"), /\bwc\b|cuvette|bati support/),
    spec("Lavabos et vasques", "u", countPost(counts, "lavabos", "lavabos"), /lavabo|vasque/),
    spec("Douches", "u", countPost(counts, "douches", "douches"), /douche|receveur/),
    spec("Baignoires", "u", countPost(counts, "baignoires", "baignoires"), /baignoire/),
    spec("Éviers", "u", countPost(counts, "eviers", "éviers"), /evier/),
    spec("Production d'eau chaude", "u", single("Un appareil par logement, à choisir.")),
    spec(
      "Alimentations et évacuations",
      "forfait",
      single("Forfait : un ensemble, à chiffrer selon les plans."),
    ),
    spec(
      "Émetteurs de chauffage",
      "u",
      perRoomPost(
        habitable(rooms),
        (r) => ([WC, CIRCULATION, STORAGE].some((x) => x.test(plain(r.name))) ? 0 : 1),
        "Un émetteur par pièce de vie et salle d'eau",
      ),
      /radiateur|emetteur|convecteur|seche serviette|plancher chauffant/,
    ),
    spec(
      "Générateur de chaleur",
      "u",
      sized("Un générateur par logement, à choisir.", "Surface à chauffer", habitable(rooms)),
    ),
  ],
  electricien: ({ rooms, symbols }) => {
    // Plan d'électricité lu : le nombre dessiné remplace les minimums de la norme (ADR 0336).
    const counted = COUNTED_POSTS.filter(([kind]) => (symbols[kind]?.total ?? 0) > 0);
    if (counted.length > 0) {
      const posts = counted.map(([kind, label]) => {
        const c = symbols[kind];
        return spec(label, "u", c ? countedPost(c) : null);
      });
      return symbols.tableau?.total
        ? posts
        : [
            ...posts,
            spec("Tableau électrique", "u", single("Un tableau par logement, à dimensionner.")),
          ];
    }
    const living = habitable(rooms);
    return [
      spec(
        "Points lumineux",
        "u",
        perRoomPost(living, () => 1, "Un point par pièce (minimum NF C 15-100, à vérifier)"),
        /point lumineux|luminaire|spot|applique|plafonnier/,
      ),
      spec(
        "Prises de courant 16 A",
        "u",
        perRoomPost(rooms, socketsFor, "Minimum NF C 15-100 par pièce, à vérifier"),
        /\bprises?\b/,
      ),
      spec("Tableau électrique", "u", single("Un tableau par logement, à dimensionner.")),
    ];
  },
  climaticien: ({ rooms }) => {
    const cooled = habitable(rooms).filter(
      (r) => LIVING.test(plain(r.name)) || BEDROOM.test(plain(r.name)),
    );
    return [
      spec(
        "Unités intérieures",
        "u",
        perRoomPost(cooled, () => 1, "Une unité par séjour et chambre"),
        /split|unite interieure|climatis|cassette|gainable/,
      ),
      spec(
        "Groupe extérieur",
        "u",
        sized("Un groupe par logement, puissance à calculer.", "Surface à climatiser", cooled),
      ),
    ];
  },
  macon: ({ rooms }) => [
    spec(
      "Chape",
      "m2",
      areaPost(
        rooms.filter(
          (r) => r.finishes.floor !== "aucun" && !KEPT_FLOORS.includes(r.finishes.floor),
        ),
      ),
    ),
    spec(
      "Dallage et fondations",
      "m2",
      toComplete("emprise du bâtiment à mesurer."),
      /dallage|fondation/,
    ),
    spec(
      "Murs en maçonnerie",
      "m2",
      toComplete("murs à mesurer sur les plans et façades."),
      /\bmurs\b/,
    ),
  ],
  // Couvreur / charpentier (F-272).
  couvreur: () => [
    spec("Charpente", "m2", toComplete("surface de toiture à mesurer."), /charpente/),
    spec("Couverture", "m2", toComplete("surface de toiture à mesurer."), /couverture/),
    spec("Gouttières et descentes", "ml", toComplete("linéaire à mesurer."), /gouttiere/),
  ],
  etancheur: () => [
    spec(
      "Étanchéité des toitures-terrasses",
      "m2",
      toComplete("surface à mesurer."),
      /^etancheite/,
    ),
    spec("Relevés d'étanchéité", "ml", toComplete("linéaire à mesurer."), /releve/),
  ],
  facadier: () => [
    spec(
      "Ravalement des façades",
      "m2",
      toComplete("surface des façades à mesurer."),
      /ravalement|peinture|enduit/,
    ),
  ],
  serrurier: () => [spec("Garde-corps", "ml", toComplete("linéaire à mesurer."))],
  terrassier: () => [
    spec("Terrassement", "m3", toComplete("volume à calculer."), /decapage|fouille/),
  ],
  paysagiste: () => [spec("Aménagement des espaces verts", "m2", toComplete("surface à mesurer."))],
};

/** Ouvrages dont la surface est celle de la pièce. */
const OF_THE_FLOOR: readonly Covered[] = [
  "sol",
  "ragreage",
  "poncage",
  "nettoyage",
  "faux_plafond",
];

/**
 * Lots et postes du DPGF, un lot par métier choisi (dans l'ordre donné) : postes calculés avec les
 * pièces, puis ouvrages mesurés du relevé rangés dans ce métier. Les déposes vont dans le lot
 * « Démolition », en tête, quand il est demandé (`DEMOLITION_LOT` parmi les métiers). Dès qu'un
 * lot a des ouvrages écrits, les postes d'attente de sa règle sont retirés ; ceux du contour du
 * bâtiment ne retirent que les leurs. Un lot sans rien sur les plans (démolition sans dépose, métier
 * chiffré sur ouvrages mesurés sans ouvrage) n'est pas créé, sauf s'il ne resterait aucun lot : il
 * garde alors un poste « à compléter ».
 */
export function planTakeoff(
  rooms: readonly TakeoffRoom[],
  counts: PlanCounts,
  trades: readonly { code: string; label: string }[],
  works: readonly TakeoffWork[] = [],
  symbols: TakeoffSymbols = {},
): TakeoffLine[] {
  rooms = withPlanHeight(rooms);
  const laid = coveredRooms(works, rooms).get("sol");
  // Le sol écrit sur le plan, ou demandé pour cette pièce, l'emporte sur celui des revêtements.
  rooms = rooms.map((room) => {
    const floor = laidFloor(laid?.get(room)?.name ?? "");
    return room.finishes.floor === "aucun" || !floor || floor === "autre"
      ? room
      : { ...room, finishes: { ...room.finishes, floor } };
  });
  const covered = coveredRooms(works, rooms);
  const without: Ctx["without"] = (what, from) => from.filter((r) => !covered.get(what)?.has(r));
  // Ouvrage écrit sans quantité : la même mesure que la règle qu'il remplace.
  const places = new Map<TakeoffWork, { room: TakeoffRoom; what: Covered }>();
  for (const [what, found] of covered) {
    for (const [room, work] of found) if (!places.has(work)) places.set(work, { room, what });
  }
  works = works.map((work) => {
    const place = places.get(work);
    if (!place || work.quantityMilli !== null || work.kind !== "surface") return work;
    const post =
      place.what === "faience"
        ? tilePost(place.room.finishes.walls === "faience" ? [place.room] : [])
        : OF_THE_FLOOR.includes(place.what)
          ? areaPost([place.room])
          : null;
    return !post || post.quantityMilli === null
      ? work
      : {
          ...work,
          quantityMilli: post.quantityMilli,
          source: "calcul",
          uncertain: post.source === "photo" || post.source === "estime",
          detail:
            place.what === "faience"
              ? (post.detail.split(" = ")[0] ?? null)
              : `Surface de la pièce : ${place.room.name}`,
        };
  });
  const ordered = [
    ...trades.filter((t) => t.code === DEMOLITION_LOT),
    ...trades.filter((t) => t.code !== DEMOLITION_LOT),
  ];
  const lots = ordered.map((trade) => {
    if (trade.code === DEMOLITION_LOT) {
      return { trade, specs: workSpecs(works.filter((w) => w.removal)), empty: false };
    }
    // Une dépose ne va que dans le lot « Démolition » : sans ce lot, elle n'est pas chiffrée.
    const written = works.filter((w) => w.trade === trade.code && !w.removal);
    // Peinture écrite pour les murs ou le plafond d'une pièce déjà peinte par la règle (périmètre ×
    // hauteur moins les ouvertures, surface du plafond) : la ligne écrite ferait double emploi.
    const painted = (w: TakeoffWork) => {
      const text = nameKey(w.name);
      if (!w.room || w.quantityMilli !== null || !/peind|peinture/.test(text)) return false;
      const room = rooms.find((r) => nameKey(r.name) === nameKey(w.room ?? ""));
      if (!room) return false;
      if (/\bmurs?\b/.test(text)) return room.finishes.walls !== "aucun";
      if (/plafonds?/.test(text)) return room.finishes.ceiling !== "aucun";
      return false;
    };
    const own = trade.code === "peintre" ? written.filter((w) => !painted(w)) : written;
    // Le bâtiment d'abord, dans l'ordre du chantier : les murs avant la chape.
    const built = workSpecs(own.filter((w) => w.building));
    const measured = workSpecs(own.filter((w) => !w.building));
    // Le contour du bâtiment ne remplace que les postes d'attente qu'il mesure.
    const settled = measured.length > 0;
    const ruled =
      settled && MEASURED_TRADES.has(trade.code)
        ? []
        : (RULES[trade.code]?.({ rooms, without, counts, written: own, symbols }) ?? []).filter(
            (s) =>
              s.post !== null &&
              !(settled && s.post.placeholder) &&
              !(s.replacedBy && own.some((w) => s.replacedBy?.test(nameKey(w.name)))),
          );
    return {
      trade,
      specs: [...built, ...ruled, ...measured],
      // Rien sur les plans : aucun ouvrage, et la règle du métier n'est qu'un poste d'attente.
      empty: built.length + measured.length === 0 && MEASURED_TRADES.has(trade.code),
    };
  });
  const kept = lots.filter((lot) => lot.specs.length > 0 && !lot.empty);
  const created = kept.length ? kept : lots.filter((lot) => lot.trade.code !== DEMOLITION_LOT);

  const lines: TakeoffLine[] = [];
  created.forEach(({ trade, specs }, i) => {
    const n = i + 1;
    const code = `LOT ${String(n).padStart(2, "0")}`;
    const label = trade.label.toUpperCase();
    const lot = `${code} ${label}`;
    lines.push({
      kind: "titre",
      trade: trade.code,
      lot,
      code,
      designation: label,
      unit: null,
      unitLabel: null,
      quantityMilli: null,
      source: null,
      detail: null,
    });
    const posts = specs.length
      ? specs
      : [
          spec(
            `Ouvrages du lot ${trade.label.toLowerCase()}`,
            "forfait",
            toComplete("aucune mesure du relevé ne s'applique à ce lot."),
          ),
        ];
    posts.forEach((s, j) => {
      lines.push({
        kind: "poste",
        trade: trade.code,
        lot,
        code: `${n}.${j + 1}`,
        designation: s.designation.slice(0, 500),
        unit: s.unit,
        unitLabel: s.unitLabel,
        quantityMilli: s.post?.quantityMilli ?? null,
        source: s.post?.source ?? "manque",
        detail: s.post?.detail.slice(0, 1000) ?? null,
        ...(s.members ? { members: s.members } : {}),
      });
    });
  });
  return lines;
}

/** Chiffres du DPGF créé : lots, postes, postes à compléter, quantités tirées d'une photo. */
export function takeoffFigures(lines: readonly Pick<TakeoffLine, "kind" | "source">[]) {
  const posts = lines.filter((l) => l.kind === "poste");
  return {
    lots: lines.filter((l) => l.kind === "titre").length,
    posts: posts.length,
    missing: posts.filter((l) => l.source === "manque").length,
    photo: posts.filter((l) => l.source === "photo").length,
    estimated: posts.filter((l) => l.source === "estime").length,
    partial: posts.filter((l) => l.source === "partiel").length,
    counted: posts.filter((l) => l.source === "compte" || l.source === "compte_verif").length,
  };
}

/**
 * Clé d'un poste pour retrouver son prix quand le DPGF est recalculé : le métier du lot (sans son
 * numéro, qui peut changer), la désignation et l'unité.
 */
export function takeoffPriceKey(lot: string | null, designation: string, unit: string | null) {
  const clean = (text: string) => nameKey(text.replace(/^LOT\s+\d+\s+/i, ""));
  return `${clean(lot ?? "")}|${clean(designation)}|${unit ?? ""}`;
}

/** Ligne du DPGF enregistrée, avant un recalcul. */
export type SavedTenderLine = {
  id: string;
  kind: string;
  lot: string | null;
  designation: string;
  unit: string | null;
  quantity_milli: number | null;
  quantity_source: string | null;
  quantity_detail: string | null;
  unit_price_ht_cents: number | null;
  price_source: string | null;
  price_reference: string | null;
  /** Mesurée par l'artisan sur les plans (F-404). */
  quantity_marks?: object | null;
  /** Choix de l'artisan : en option ou dans l'offre de base (F-414). */
  option?: boolean | null;
};
type KeptPrice = { cents: number; source: string; reference: string | null };

/**
 * DPGF recalculé depuis le relevé (F-388) : ce que l'artisan a choisi reste. La quantité qu'il a
 * mesurée sur les plans, avec ses tracés (F-404). Sa quantité saisie, tant que le calcul de ce poste
 * n'a pas bougé ; sinon le nouveau calcul l'emporte, puisque les pièces ont changé. Le prix d'avant,
 * ou celui d'un ouvrage qu'il vient d'ajouter (`added`), à confronter au prix proposé aujourd'hui
 * (`settledPrice`).
 */
export function keepTenderChoices(
  lines: readonly TakeoffLine[],
  previous: readonly SavedTenderLine[],
  added: readonly {
    trade: string;
    designation: string;
    unit: string;
    price: KeptPrice | null;
  }[] = [],
): { line: TakeoffLine; price: KeptPrice | null; option?: boolean | null }[] {
  const saved = new Map(
    previous
      .filter((l) => l.kind === "poste")
      .map((l) => [takeoffPriceKey(l.lot, l.designation, l.unit), l]),
  );
  return lines.map((line) => {
    if (line.kind !== "poste") return { line, price: null };
    // Un poste réuni garde le prix d'un de ses ouvrages, chiffrés un par un auparavant.
    const names = [line.designation, ...(line.members ?? [])];
    const old = names.flatMap(
      (name) => saved.get(takeoffPriceKey(line.lot, name, line.unit)) ?? [],
    )[0];
    const typed =
      old !== undefined &&
      old.quantity_source === "saisi" &&
      old.quantity_milli !== null &&
      // La base garde 1 000 caractères du calcul.
      old.quantity_detail === (line.detail?.slice(0, 1000) ?? null);
    const measured = old?.quantity_marks && old.quantity_milli !== null ? old : null;
    const chosen = added.find(
      (w) =>
        w.trade === line.trade &&
        w.unit === line.unit &&
        names.some((name) => nameKey(w.designation) === nameKey(name)),
    );
    return {
      line: measured
        ? {
            ...line,
            quantityMilli: measured.quantity_milli,
            source: "trace" as const,
            detail: measured.quantity_detail,
            // Mesure retirée plus tard : le calcul d'aujourd'hui revient.
            marks: {
              ...measured.quantity_marks,
              before: {
                quantityMilli: line.quantityMilli,
                source: line.source,
                detail: line.detail?.slice(0, 1000) ?? null,
              },
            },
          }
        : typed
          ? { ...line, quantityMilli: old.quantity_milli, source: "saisi" as const }
          : line,
      price:
        old && old.unit_price_ht_cents !== null
          ? {
              cents: old.unit_price_ht_cents,
              source: old.price_source ?? "manuel",
              reference: old.price_reference,
            }
          : (chosen?.price ?? null),
      ...(old && typeof old.option === "boolean" && { option: old.option }),
    };
  });
}

/**
 * Prix d'un poste recalculé : un prix saisi ne bouge jamais ; le même ouvrage reprend son prix du
 * jour ; un autre ouvrage que celui proposé a été choisi, il reste. Seul un prix de l'entreprise
 * passe devant celui de MENAO.
 */
export function settledPrice(
  kept: KeptPrice | null,
  proposed: { unitPriceHtCents: number; reference: string; source: string } | null | undefined,
): KeptPrice | null {
  const fresh = proposed
    ? {
        cents: proposed.unitPriceHtCents,
        source: proposed.source,
        reference: proposed.reference,
      }
    : null;
  if (!kept || !fresh) return kept ?? fresh;
  if (kept.source === "manuel") return kept;
  const better = kept.source === "menao" && fresh.source !== "menao";
  return better || nameKey(kept.reference ?? "") === nameKey(fresh.reference ?? "") ? fresh : kept;
}
