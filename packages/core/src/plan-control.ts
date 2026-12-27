// Contrôle du DPGF par les plans (F-387, ADR 0556) : les quantités de l'architecte comparées à ce
// que MENAO mesure sur ses plans, ou remplies avec eux quand il les a laissées vides. Seuls les
// ouvrages reconnus sans ambiguïté sont comparés ; le reste est annoncé « non contrôlé », jamais
// donné pour juste.
import { dpgfUnit } from "./dpgf";
import type { BuildingKey, BuildingMeasure } from "./plan-building";
import { roomsOfPlace } from "./plan-place";
import type { PlanCounts } from "./plan-reading";
import {
  planTakeoff,
  TAKEOFF_RULES,
  type TakeoffLine,
  type TakeoffRoom,
  type TakeoffSource,
  type TakeoffSymbols,
} from "./plan-takeoff";

const ROOM_KINDS = [
  "sols",
  "carrelage",
  "parquet",
  "sol_souple",
  "plinthes",
  "faience",
  "plafonds",
  "murs",
  "murs_plafonds",
  "portes",
  "fenetres",
  "wc",
  "lavabos",
  "douches",
  "baignoires",
  "eviers",
  "points_lumineux",
  "spots",
  "prises",
  "interrupteurs",
  "rj45",
] as const;
type RoomKind = (typeof ROOM_KINDS)[number];

/** Gros œuvre et enveloppe (F-435), comparés au bâtiment mesuré. */
export type BuildingControlKind =
  | "terre_vegetale"
  | "fouilles"
  | "fondations"
  | "dallage"
  | "murs_exterieurs"
  | "planchers"
  | "doublages"
  | "cloisons"
  | "facades"
  | "echafaudage"
  | "charpente"
  | "couverture"
  | "gouttieres"
  | "etancheite"
  | "releves";
export type ControlKind = RoomKind | BuildingControlKind;

export type ControlLine = {
  id: string;
  code: string | null;
  designation: string;
  /** Lot du poste : dit quel sol des plinthes « assorties » accompagnent. */
  lot?: string | null;
  /** Titres au-dessus du poste (`headingsOf`) : « Étage » limite la comparaison à l'étage. */
  heading?: string | null;
  unitLabel: string | null;
  /** Quantité écrite par l'architecte. */
  quantityMilli: number | null;
  unitPriceHtCents: number | null;
  /** Option ou variante (F-414) : ses quantités s'ajoutent à l'offre de base ou la remplacent. */
  isOption?: boolean;
};

export type ControlRowLine = {
  id: string;
  code: string | null;
  designation: string;
  quantityMilli: number | null;
};

export type ControlRow = {
  kind: ControlKind;
  unit: "m2" | "ml" | "m3" | "u";
  /** Total des lignes du DPGF ; null sans ligne, ou quand l'architecte a laissé une case vide. */
  dpgfMilli: number | null;
  planMilli: number;
  /** Plans moins DPGF : positif quand le DPGF oublie quelque chose ; 0 pour une case vide. */
  gapMilli: number;
  /**
   * « absent » : ouvrage du même métier que d'autres lignes, sans ligne à lui ; « vide » : ligne
   * sans quantité, à remplir avec les plans.
   */
  status: "ok" | "manque" | "trop" | "absent" | "vide";
  /**
   * Quantités des plans que les lignes peuvent prendre telles quelles : la seule ligne de l'ouvrage,
   * ou plusieurs quand chacune a ses pièces (« Parquet chambre 1 », « Parquet chambre 2 »).
   */
  takes: { id: string; quantityMilli: number }[];
  /** Origine de la mesure des plans, et son calcul en toutes lettres. */
  source: TakeoffSource;
  detail: string;
  lines: ControlRowLine[];
  /** Lignes du même ouvrage, mais pas comptées : variante, extérieur, niveau absent des plans. */
  apart: ControlRowLine[];
  /** Pièces des plans que les lignes, écrites pièce par pièce, ne citent pas. */
  outside: string[];
  /** Écart au prix de l'artisan (moyenne de ses prix sur ces lignes) ; null sans prix. */
  valueHtCents: number | null;
};

export type PlanControl = {
  rows: ControlRow[];
  /** Postes du DPGF que les plans ne permettent pas de contrôler. */
  unchecked: number;
  /** Sols du DPGF impossibles à comparer tant que le sol de chaque pièce n'est pas choisi. */
  floorsToChoose: boolean;
  /** Le DPGF a du gros œuvre ou de la toiture, et le bâtiment n'est pas encore tracé. */
  buildingToDraw: boolean;
};

const words = (text: string) =>
  ` ${text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;

/** Travaux qui préparent ou défont un ouvrage : reconnus au début de la ligne seulement. */
const HEAD_APART =
  /^ (?:(?:fourniture|pose|application|realisation|execution|mise en oeuvre|travaux|et|de|d|du|des|la|le|les|une?) )*(depose|deposer|demolition|demontage|arrachage|evacuation|enlevement|protection|nettoyage|preparation|preparatoires?|lessivage|poncage|impression|couche d impression|sous couche|enduit|rebouchage|ratissage|primaire|ragreage|chape|etancheite|spec|natte|isolation|isolant|joints?|barres? de seuil|seuils?|nez de marche|reprises?|raccords?|reparation|percement|calfeutrement|repose|reglage) /;
/** Hors du marché de base, ou hors des pièces mesurées. */
const APART =
  / (variante|option|optionnel|pse|tranche|plus value|moins value|escaliers?|marches?|exterieure?s?|facades?|terrasses?|balcons?) /;
/** Ce que la ligne comprend en plus ne dit pas ce qu'elle est. */
const INCLUDED = / (y compris|compris|incluant|inclus|avec|hors) .*$/;

type Rule = { kind: RoomKind; unit: ControlRow["unit"]; yes: RegExp; no?: RegExp };

/** Première règle qui reconnaît la ligne : de l'ouvrage le plus précis au plus général. */
const RULES: readonly Rule[] = [
  { kind: "plinthes", unit: "ml", yes: / plinthes? / },
  {
    kind: "faience",
    unit: "m2",
    yes: / (faiences?|carrelage mural|carreaux muraux|revetement mural (en )?(carrelage|faience|gres)) /,
  },
  {
    kind: "murs_plafonds",
    unit: "m2",
    yes: / peintures? .*(murs? et (sur )?(des )?plafonds?|plafonds? et (sur )?(des )?murs?) /,
  },
  { kind: "plafonds", unit: "m2", yes: / (peintures? .*plafonds?|plafonds? .*peintures?) / },
  {
    kind: "murs",
    unit: "m2",
    yes: / (peintures? .*(murs?|murales?|cloisons?|parois)|murs? .*peintures?) /,
    no: / (papier|toile|boiseries?|portes?|huisseries?) /,
  },
  { kind: "parquet", unit: "m2", yes: / (parquets?|stratifies?|plancher bois) / },
  {
    kind: "sol_souple",
    unit: "m2",
    yes: / (sols? souples?|sols? (en )?(pvc|vinyles?|lino|linoleum|caoutchouc)|moquettes?|dalles? pvc|lames? pvc|lvt) /,
  },
  {
    kind: "carrelage",
    unit: "m2",
    yes: / (carrelages?|carreaux|gres cerame|dallage gres) /,
    no: / (murs?|mural|murale|muraux|platre) /,
  },
  { kind: "sols", unit: "m2", yes: / (revetements? de sols?|sols? finis?) / },
  {
    kind: "fenetres",
    unit: "u",
    yes: / (fenetres?|portes? fenetres?|baies? vitrees?|baies? coulissantes?|chassis|velux) /,
    no: / (volets?|stores?|appuis?|habillages?|grilles?|occultations?|garde corps) /,
  },
  {
    kind: "portes",
    unit: "u",
    yes: / (blocs? portes?|portes? (interieures?|de distribution|coulissantes?|a galandage|isoplanes?|alveolaires?|pleines?|palieres?|de communication)) /,
    no: / (placards?|garage|serviettes?|peintures?|quincaillerie|poignees?|serrures?|ferme porte) /,
  },
  {
    kind: "wc",
    unit: "u",
    yes: / (wc|cuvettes?|toilettes?) /,
    no: / (robinets?|abattants?|cloisons?|papier|balais?|accessoires?|plaques? de commande|portes?|barres?|alimentation|evacuations?|peintures?|ventilation|bouches?) /,
  },
  {
    kind: "lavabos",
    unit: "u",
    yes: / (lavabos?|vasques?|lave mains?) /,
    no: / (robinets?|robinetterie|mitigeurs?|siphons?|miroirs?|alimentation|evacuations?|vidage) /,
  },
  {
    kind: "douches",
    unit: "u",
    yes: / (receveurs?|bacs? a? ?douches?|cabines? de douches?|douches? (a l )?italiennes?) /,
    no: / (parois?|portes?|mitigeurs?|colonnes?|siphons?|bondes?) /,
  },
  {
    kind: "baignoires",
    unit: "u",
    yes: / baignoires? /,
    no: / (mitigeurs?|tabliers?|pare|robinetterie|vidage|siphons?) /,
  },
  {
    kind: "eviers",
    unit: "u",
    yes: / eviers? /,
    no: / (mitigeurs?|robinetterie|siphons?|vidage|meubles?) /,
  },
  { kind: "rj45", unit: "u", yes: / (rj ?45|prises? (tv|informatiques?|telephoniques?|reseau)) / },
  {
    kind: "prises",
    unit: "u",
    yes: / (prises? de courant|prises? (electriques?|16 ?a|2p t|2 ?x ?16 ?a|simples?|doubles?)|pc 16 ?a?|pc 2p t) /,
    no: / (32 ?a|20 ?a|specialisees?|plaques? de cuisson|four|lave|terre|eau|air|exterieures?) /,
  },
  {
    kind: "spots",
    unit: "u",
    yes: / (spots?|downlights?|encastres? led) /,
    no: / (transformateurs?|alimentation) /,
  },
  {
    kind: "points_lumineux",
    unit: "u",
    yes: / (points? lumineux|points? d eclairage|dcl|plafonniers?|luminaires?|suspensions?|appliques?) /,
    no: / (secours|baes|exterieurs?) /,
  },
  {
    kind: "interrupteurs",
    unit: "u",
    yes: / (interrupteurs?|va et vient|boutons? poussoirs?|commandes? d eclairage) /,
    no: / (differentiels?|sectionneurs?|crepusculaires?) /,
  },
];

/**
 * Ouvrage d'une ligne du DPGF ; null si rien ne le dit sûrement. `apart` : la ligne en parle, mais
 * hors du marché de base ou hors des pièces (variante, terrasse…) : montrée, jamais comptée.
 */
export function controlKind(
  designation: string,
  unitLabel: string | null,
): { kind: RoomKind; apart: boolean } | null {
  const text = words(designation).replace(INCLUDED, " ");
  if (HEAD_APART.test(text)) return null;
  const unit = dpgfUnit(unitLabel);
  const measured = unit === "m" ? "ml" : unit;
  // L'unité départage : « carrelage et plinthes » au m² est un sol, au ml ce sont les plinthes.
  const rule = RULES.find((r) => r.unit === measured && r.yes.test(text) && !r.no?.test(text));
  if (!rule) return null;
  return { kind: rule.kind, apart: APART.test(words(designation)) };
}

/** Postes du métré de MENAO (planTakeoff) qui mesurent chaque ouvrage. */
const MEASURED_BY: Record<RoomKind, readonly string[]> = {
  sols: ["Carrelage de sol", "Parquet", "Sol souple"],
  carrelage: ["Carrelage de sol"],
  parquet: ["Parquet"],
  sol_souple: ["Sol souple"],
  plinthes: [],
  faience: ["Faïence murale"],
  plafonds: ["Peinture des plafonds"],
  murs: ["Peinture des murs"],
  murs_plafonds: ["Peinture des murs", "Peinture des plafonds"],
  portes: ["Blocs-portes intérieurs"],
  fenetres: ["Fenêtres et portes-fenêtres"],
  wc: ["WC"],
  lavabos: ["Lavabos et vasques"],
  douches: ["Douches"],
  baignoires: ["Baignoires"],
  eviers: ["Éviers"],
  points_lumineux: ["Points lumineux en plafond (DCL)", "Appliques"],
  spots: ["Spots encastrés"],
  prises: ["Prises de courant 16 A"],
  interrupteurs: ["Interrupteurs et poussoirs"],
  rj45: ["Prises RJ45 / TV"],
};

/**
 * Ouvrages du même lot : la ligne de l'un permet de signaler l'absence de l'autre. Les sols n'y sont
 * pas : le parquet et le carrelage vont souvent dans deux lots, dont l'artisan ne reçoit qu'un.
 */
const FAMILIES: readonly (readonly RoomKind[])[] = [
  ["murs", "plafonds"],
  ["wc", "lavabos", "douches", "baignoires", "eviers"],
  ["points_lumineux", "prises", "interrupteurs"],
];
type Floor = "carrelage" | "parquet" | "sol_souple";
const FLOORS: readonly Floor[] = ["carrelage", "parquet", "sol_souple"];

/** Sols que des plinthes accompagnent : leur matière, sinon leur lot ; null : toutes les pièces. */
function skirtingFloors(line: ControlLine): readonly Floor[] | null {
  const text = words(line.designation);
  if (/ (carrel\w*|gres|cerame|ceramique|faience) /.test(text)) return ["carrelage"];
  if (/ (bois|medium|mdf|sapin|chene|parquet|stratifiee?s?) /.test(text))
    return ["parquet", "sol_souple"];
  const lot = words(line.lot ?? "");
  const tiles = / carrel\w* /.test(lot);
  const others = / (parquets?|menuiseries?|sols? souples?|peintures?) /.test(lot);
  if (tiles === others) return null;
  return tiles ? ["carrelage"] : ["parquet", "sol_souple"];
}

/** Écart admis, en dix-millièmes : arrondis et façons de métrer ; un nombre doit être le même. */
function tolerance(kind: RoomKind, unit: ControlRow["unit"], source: TakeoffSource): number {
  if (unit === "u") return 0;
  const estimated = source === "estime" || source === "photo";
  // Murs : les ouvertures ne sont pas déduites par tous (petites baies, tableaux).
  const wide = kind === "murs" || kind === "murs_plafonds" || kind === "plinthes";
  return (wide ? 1000 : 500) + (estimated ? 500 : 0);
}

const WORST: readonly TakeoffSource[] = [
  "partiel",
  "photo",
  "estime",
  "compte_verif",
  "calcul",
  "trace",
  "saisi",
  "compte",
  "plan",
];

type Measure = { milli: number; source: TakeoffSource; detail: string };

function sum(measures: readonly Measure[]): Measure | null {
  if (measures.length === 0) return null;
  return {
    milli: measures.reduce((total, m) => total + m.milli, 0),
    source: WORST.find((s) => measures.some((m) => m.source === s)) ?? "calcul",
    detail: measures.map((m) => m.detail).join(" ; "),
  };
}

export type PlanControlInput = {
  lines: readonly ControlLine[];
  rooms: readonly TakeoffRoom[];
  counts: PlanCounts;
  symbols: TakeoffSymbols;
  /** Revêtement de sol connu pour chaque pièce : les sols se comparent alors un par un. */
  floorsKnown: boolean;
  /**
   * Bâtiment mesuré sur les plans (`buildingMeasures`) : le gros œuvre se compare aussi. Null : pas
   * encore tracé ; absent : la base ne le connaît pas.
   */
  building?: readonly BuildingMeasure[] | null;
};

const TRADES = ["carreleur", "peintre", "menuisier", "plombier", "electricien"].map((code) => ({
  code,
  label: code,
}));

/**
 * Contrôle du DPGF par les plans. Une option (F-414) complète l'offre de base (« terrasse ») ou en
 * remplace un ouvrage (« parquet au lieu du carrelage ») : l'offre de base se compare seule, puis
 * avec les options ; un ouvrage qui tombe juste dans un cas n'est pas un écart.
 */
export function planControl(input: PlanControlInput): PlanControl {
  const base = compareWithPlans({ ...input, lines: input.lines.filter((l) => !l.isOption) });
  if (!input.lines.some((l) => l.isOption)) return base;
  const settled = new Map(
    compareWithPlans(input)
      .rows.filter((row) => row.status === "ok")
      .map((row) => [row.kind, row] as const),
  );
  const rows = base.rows.map((row) => (row.status === "ok" ? row : (settled.get(row.kind) ?? row)));
  const checked = rows.reduce((n, row) => n + row.lines.length, 0);
  return { ...base, rows, unchecked: input.lines.length - checked };
}

function compareWithPlans(input: PlanControlInput): PlanControl {
  const outer = input.building?.length ? compareWithBuilding(input, input.building) : null;
  const inner = compareWithRooms(
    outer ? { ...input, lines: input.lines.filter((l) => !outer.lines.has(l)) } : input,
  );
  const rows = [...(outer?.rows ?? []), ...inner.rows];
  const checked = rows.reduce((n, r) => n + r.lines.length, 0);
  return {
    ...inner,
    rows,
    unchecked: input.lines.length - checked,
    buildingToDraw:
      input.building === null &&
      input.lines.some((l) => buildingKind(l.designation, l.unitLabel)?.apart === false),
  };
}

const asRow = (l: ControlLine): ControlRowLine => ({
  id: l.id,
  code: l.code,
  designation: l.designation,
  quantityMilli: l.quantityMilli,
});

/** Un écart au prix de l'artisan : moyenne de ses prix sur ces lignes ; null sans prix. */
function worth(own: readonly ControlLine[], gapMilli: number): number | null {
  const priced = own.filter((l) => l.unitPriceHtCents !== null && (l.quantityMilli ?? 0) > 0);
  const weight = priced.reduce((total, l) => total + (l.quantityMilli ?? 0), 0);
  if (!weight) return null;
  const sum = priced.reduce((t, l) => t + (l.unitPriceHtCents ?? 0) * (l.quantityMilli ?? 0), 0);
  return Math.round((Math.abs(gapMilli) * (sum / weight)) / 1000);
}

function compareWithRooms({
  lines,
  rooms,
  counts,
  symbols,
  floorsKnown,
}: PlanControlInput): Pick<PlanControl, "rows" | "floorsToChoose"> {
  const takeoffOf = (from: readonly TakeoffRoom[]) =>
    // Fenêtres comptées sur tous les plans : elles ne se déduisent pas d'une partie des pièces.
    planTakeoff(
      from,
      from === rooms ? counts : { ...counts, fenetres: null },
      TRADES,
      [],
      symbols,
    ).filter(
      (l): l is TakeoffLine & { quantityMilli: number; source: TakeoffSource } =>
        l.kind === "poste" &&
        l.quantityMilli !== null &&
        l.source !== null &&
        // Sans symboles comptés, les prises et les luminaires suivent un minimum de la norme : ce
        // n'est pas une mesure des plans, rien à comparer.
        (l.trade !== "electricien" || l.source === "compte" || l.source === "compte_verif"),
    );
  const whole = takeoffOf(rooms);
  let skirtingFloorsWanted: readonly Floor[] | null = null;
  const measureOf = (kind: RoomKind, from: readonly TakeoffRoom[]): Measure | null =>
    kind === "plinthes"
      ? skirtingFloorsWanted && skirtingOf(from, skirtingFloorsWanted)
      : sum(
          (from === rooms ? whole : takeoffOf(from))
            .filter((l) => MEASURED_BY[kind].includes(l.designation))
            .map((l) => ({
              milli: l.quantityMilli,
              source: l.source,
              detail: l.detail ?? "",
            })),
        );

  const groups = new Map<RoomKind, ControlLine[]>();
  const aside = new Map<RoomKind, ControlLine[]>();
  // Pièces dont parle chaque ligne ; null : toute la construction.
  const places = new Map<ControlLine, readonly TakeoffRoom[] | null>();
  // Ouvrages demandés pour un endroit que ces plans ne montrent pas : jamais annoncés absents.
  const elsewhere = new Set<RoomKind>();
  for (const line of lines) {
    const found = controlKind(line.designation, line.unitLabel);
    if (!found) continue;
    const counted = RULES.find((r) => r.kind === found.kind)?.unit === "u";
    const place = roomsOfPlace(line.designation, line.heading ?? null, rooms, counted);
    places.set(line, place);
    const off = place?.length === 0;
    if (off && !found.apart) elsewhere.add(found.kind);
    const into = found.apart || off ? aside : groups;
    into.set(found.kind, [...(into.get(found.kind) ?? []), line]);
  }
  const roomsFor = (own: readonly ControlLine[]): readonly TakeoffRoom[] => {
    const wanted = own.map((l) => places.get(l) ?? null);
    if (own.length === 0 || wanted.some((w) => w === null)) return rooms;
    const kept = rooms.filter((r) => wanted.some((w) => w?.includes(r)));
    return kept.length === rooms.length ? rooms : kept;
  };
  // Les appareils et les prises sont comptés sur tous les plans à la fois : demandés pour un seul
  // niveau, ils ne se comparent pas.
  for (const { kind, unit } of RULES) {
    const own = groups.get(kind);
    if (unit !== "u" || !own || roomsFor(own) === rooms) continue;
    groups.delete(kind);
    elsewhere.add(kind);
  }
  // Ouvrages réunis : une ligne « murs » d'un total « murs et plafonds » n'en mesure qu'une part.
  const mixed = new Set<RoomKind>();
  const merge = (from: readonly RoomKind[], into: RoomKind) => {
    if (from.some((k) => groups.has(k))) mixed.add(into);
    for (const map of [groups, aside]) {
      const all = [...from, into].flatMap((k) => map.get(k) ?? []);
      for (const k of from) map.delete(k);
      if (all.length) map.set(into, all);
    }
  };
  // Une ligne « murs et plafonds », ou des points lumineux sans distinguer les spots : le total
  // seul se compare.
  if (groups.has("murs_plafonds")) merge(["murs", "plafonds"], "murs_plafonds");
  const lights = groups.has("points_lumineux") !== groups.has("spots");
  if (lights) merge(["spots"], "points_lumineux");
  // Sols : un par un si le revêtement de chaque pièce est connu. Sinon le total, mais seulement
  // quand le DPGF couvre plusieurs revêtements : un lot carrelage seul ne dit rien du parquet.
  const floors = FLOORS.filter((k) => groups.has(k)).length;
  const floorsToChoose = !floorsKnown && !groups.has("sols") && floors === 1;
  if (floorsToChoose) {
    for (const k of FLOORS) groups.delete(k);
  } else if (groups.has("sols") || !floorsKnown) merge(FLOORS, "sols");

  const wanted = new Set<RoomKind>(groups.keys());
  for (const family of FAMILIES) {
    if (family.some((k) => groups.has(k))) for (const kind of family) wanted.add(kind);
  }
  // Plinthes : celles d'un lot carrelage ne sont pas celles de toute la maison. Sans le sol de
  // chaque pièce, seules des plinthes demandées partout se comparent.
  const floorLines = [...FLOORS, "sols" as const].flatMap((k) => groups.get(k) ?? []);
  const scopes = (groups.get("plinthes") ?? []).map(skirtingFloors);
  if (scopes.length === 0) {
    // Absentes seulement si aucune ligne de sol ne les comprend, et pour les sols du DPGF.
    const asked = groups.has("sols") ? FLOORS : FLOORS.filter((k) => groups.has(k));
    if (floorLines.length && !floorLines.some((l) => / plinthes? /.test(words(l.designation)))) {
      skirtingFloorsWanted = asked;
      wanted.add("plinthes");
    }
  } else if (scopes.some((x) => x === null)) {
    skirtingFloorsWanted = FLOORS;
  } else if (floorsKnown) {
    skirtingFloorsWanted = FLOORS.filter((k) => scopes.some((x) => x?.includes(k)));
  }
  const rows = ROOM_KINDS.filter((k) => wanted.has(k)).flatMap((kind): ControlRow[] => {
    const own = groups.get(kind) ?? [];
    if (own.length === 0 && elsewhere.has(kind)) return [];
    // Un ouvrage sans ligne se cherche là où ses voisins sont demandés : les plafonds de l'étage
    // si le DPGF ne peint que les murs de l'étage.
    const beside =
      kind === "plinthes"
        ? floorLines
        : (FAMILIES.find((f) => f.includes(kind)) ?? []).flatMap((k) => groups.get(k) ?? []);
    const from = roomsFor(own.length > 0 ? own : beside);
    const measure =
      kind === "points_lumineux" && lights
        ? sum(
            [measureOf(kind, from), measureOf("spots", from)].filter(
              (m): m is Measure => m !== null,
            ),
          )
        : measureOf(kind, from);
    if (!measure || (measure.milli === 0 && own.length === 0)) return [];
    const unit = RULES.find((r) => r.kind === kind)?.unit ?? "m2";
    const empty = own.some((l) => l.quantityMilli === null);
    const dpgf = own.reduce((total, l) => total + (l.quantityMilli ?? 0), 0);
    const gapMilli = empty ? 0 : measure.milli - dpgf;
    const limit = (dpgf * tolerance(kind, unit, measure.source)) / 10_000;
    const state = ((): ControlRow["status"] => {
      if (own.length === 0) return "absent";
      if (empty) return "vide";
      if (Math.abs(gapMilli) <= limit) return "ok";
      // Murs d'une partie des pièces : les fenêtres qui s'y trouvent expliquent peut-être l'écart.
      if (from !== rooms && (kind === "murs" || kind === "murs_plafonds")) {
        const openings = ((counts.fenetres ?? 0) * TAKEOFF_RULES.windowAreaCm2) / 10;
        if (gapMilli > 0 && gapMilli <= limit + openings) return "ok";
      }
      return gapMilli > 0 ? "manque" : "trop";
    })();
    // Total partiel (une pièce sans mesure) : il prouve un oubli, jamais un surplus.
    if (state === "trop" && measure.source === "partiel") return [];
    const takes = ((): ControlRow["takes"] => {
      if (state === "ok" || own.length === 0) return [];
      if (own.length === 1) return own.map((l) => ({ id: l.id, quantityMilli: measure.milli }));
      const spots = own.map((l) => places.get(l) ?? null);
      const shared = spots.flatMap((x) => x ?? []);
      if (mixed.has(kind) || spots.includes(null) || new Set(shared).size < shared.length)
        return [];
      return own.flatMap((l, i) => {
        const milli = measureOf(kind, spots[i] ?? [])?.milli ?? 0;
        // Cases vides seulement si c'est ce qui manque ; sinon les quantités qui diffèrent.
        const wanted = state === "vide" ? l.quantityMilli === null : l.quantityMilli !== milli;
        return wanted && milli > 0 ? [{ id: l.id, quantityMilli: milli }] : [];
      });
    })();
    return [
      {
        kind,
        unit,
        dpgfMilli: own.length && !empty ? dpgf : null,
        planMilli: measure.milli,
        gapMilli,
        status: state,
        takes,
        source: measure.source,
        detail: measure.detail,
        lines: own.map(asRow),
        apart: (aside.get(kind) ?? []).map(asRow),
        outside:
          own.length === 0 || from === rooms
            ? []
            : rooms
                .filter((room) => !from.includes(room) && (measureOf(kind, [room])?.milli ?? 0) > 0)
                .map((room) => room.name),
        valueHtCents: state === "ok" || state === "vide" ? null : worth(own, gapMilli),
      },
    ];
  });
  return { rows, floorsToChoose };
}

type OuterRule = {
  kind: BuildingControlKind;
  key: BuildingKey;
  unit: BuildingMeasure["unit"];
  yes: RegExp;
  no?: RegExp;
  /** Ouvrage partagé entre niveaux et pièces ; les autres n'ont qu'un endroit possible. */
  placed?: true;
};

/**
 * La ligne commence par l'ouvrage : « Murs en agglos », « Réalisation d'un dallage ». Le citer ne
 * suffit pas, « Peinture sur murs » ou « Isolant sous dallage » n'en montent pas un.
 */
const starts = (work: string) =>
  new RegExp(
    `^ (?:(?:fourniture|pose|realisation|execution|mise en oeuvre|construction|location|montage|travaux|refection|complete|et|de|d|du|des|la|le|les|l|un|une|variante|option|pse|[0-9]+) )*(?:${work}) `,
  );

const OUTER_RULES: readonly OuterRule[] = [
  { kind: "terre_vegetale", key: "decapage", unit: "m2", yes: starts("decapage .*terres?") },
  {
    kind: "fouilles",
    key: "fouilles",
    unit: "m3",
    yes: starts("fouilles?|terrassements? .*(rigoles?|fondations?|semelles?)"),
    no: / (puits|reseaux?|tranchees?|pleine masse|trous?|cuves?|regards?|massifs?) /,
  },
  {
    kind: "fondations",
    key: "fondations",
    unit: "ml",
    yes: starts("fondations?|semelles? filantes?"),
    no: / (longrines?|puits|pieux|micropieux|isolees?) /,
  },
  {
    kind: "releves",
    key: "releves",
    unit: "ml",
    yes: starts("releves? .*(etancheite|acroteres?|bitum\\w*)|etancheite .*(releves?|acroteres?)"),
  },
  {
    kind: "etancheite",
    key: "terrasse",
    unit: "m2",
    yes: starts(
      "etancheite .*(bicouche|monocouche|multicouche|bitum\\w*|elastomere|epdm|pvc|toitures?|toits?|terrasses?)|bicouche|membranes? (epdm|pvc|bitum\\w*)",
    ),
    no: / (murs?|enterres?|soubassements?|fondations?|carrelage|douches?|balcons?|bassins?|releves?|liquide) /,
  },
  {
    kind: "facades",
    key: "ravalement",
    unit: "m2",
    yes: starts(
      "ravalements?|enduits? .*(facades?|exterieurs?)|enduits? monocouche|peintures? .*facades?|facades? .*(enduits?|peintures?)",
    ),
    no: / (tableaux|soubassements?|isolation|ite|bardages?|bandeaux|appuis?|modenatures?|debords?|sous faces?|placards?|balcons?|loggias?) /,
    placed: true,
  },
  {
    kind: "echafaudage",
    key: "echafaudage",
    unit: "m2",
    yes: starts("echafaudages?"),
    no: / (roulants?|interieurs?) /,
  },
  {
    kind: "doublages",
    key: "doublage",
    unit: "m2",
    yes: starts("doublages?|contre cloisons?"),
    no: / (plafonds?|rampants?|combles?|gaines?|placards?|(et|ou) cloisons?) /,
    placed: true,
  },
  {
    kind: "cloisons",
    key: "cloisons",
    unit: "m2",
    yes: starts("cloisons?"),
    no: / (vitrees?|amovibles?|mobiles?|sanitaires?|douches?|separatives?|baignoires?|placards?|(et|ou) (contre cloisons?|doublages?)) /,
    placed: true,
  },
  {
    kind: "dallage",
    key: "dallage",
    unit: "m2",
    yes: starts("dallages?|dalles? (en )?(beton|portee|sur terre plein)"),
    no: / (gres|carrelage|pierres?|sable|paves?|terrasses?|exterieure?s?|plots?|etages?|allees?|trottoirs?|quartz) /,
  },
  {
    kind: "planchers",
    key: "plancher",
    unit: "m2",
    yes: starts("planchers?|dalles? hautes?"),
    no: / (bois|parquets?|chauffants?|rafraichissants?|techniques?|bas|osb|vide sanitaire|coupe feu|caillebotis|secs?|combles|solives|lambourdes|tole|phoniques?) /,
  },
  {
    kind: "charpente",
    key: "charpente",
    unit: "m2",
    yes: starts("charpentes?|fermettes?"),
    no: / (metalliques?|pergolas?|existante?s?) /,
  },
  {
    kind: "couverture",
    key: "couverture",
    unit: "m2",
    yes: starts("couvertures?|tuiles?|ardoises?|bacs? aciers?"),
    no: / (provisoire|bache|piscine|existante?s?|cassees?) /,
  },
  {
    kind: "gouttieres",
    key: "gouttieres",
    unit: "ml",
    yes: starts("gouttieres?|cheneaux?|cheneau"),
    no: / descentes? /,
  },
  {
    kind: "murs_exterieurs",
    key: "murs",
    unit: "m2",
    yes: starts(
      "murs?|maconneries?|elevations?|parpaings?|agglos?|agglomeres?|briques?|blocs? (de )?beton",
    ),
    no: / (peintures?|enduits?|refends?|soubassements?|soutenement|clotures?|interieure?s?|enterres?|vide sanitaire|murets?|papier|toile|faiences?|carrelage|revetements?|bardages?|piscine|rideaux?|lambris|cloisons?|apparentes?|impression|escaliers?|douches?|bassins?|claustras?|magnetique) /,
    placed: true,
  },
];

const OUTER_APART =
  /^ pse | (variante|option|optionnel|pse n|tranche|plus value|moins value|abris?|annexes?|piscine|pool house|garages?|carports?|auvents?|locaux? poubelles?) /;
/** Ouvrage à défaire, ou repris par endroits : la surface du bâtiment n'en dit rien. */
const OUTER_NOT = / (demoli\w*|deposer?|deposee?s?|remplacer|partielle?s?|reprises?|raccords?) /;
/** « Façade sud », « pignon ouest » : une face seulement. */
const ONE_SIDE =
  / (nord|sud|est|ouest|pignons?|facades? (principale|arriere|laterale|avant|rue|cour)) /;

/** Ouvrage de gros œuvre ou d'enveloppe d'une ligne du DPGF ; null si rien ne le dit sûrement. */
export function buildingKind(
  designation: string,
  unitLabel: string | null,
): { kind: BuildingControlKind; apart: boolean } | null {
  const text = words(designation).replace(INCLUDED, " ");
  if (OUTER_NOT.test(text)) return null;
  const unit = dpgfUnit(unitLabel);
  const measured = unit === "m" ? "ml" : unit;
  const rule = OUTER_RULES.find(
    (r) => r.unit === measured && r.yes.test(text) && !r.no?.test(text),
  );
  return rule ? { kind: rule.kind, apart: OUTER_APART.test(words(designation)) } : null;
}

/**
 * Ouvrages qu'un autre appelle toujours, souvent oubliés : signalés seulement si aucune ligne du
 * DPGF n'en parle, même « compris ».
 */
const FORGOTTEN: Partial<
  Record<BuildingControlKind, { after: BuildingControlKind; said: RegExp }>
> = {
  gouttieres: {
    after: "couverture",
    said: / (gouttieres?|cheneaux?|cheneau|zingueries?|nantaises?|eaux pluviales|eaux? de pluie|ep|descentes?) /,
  },
  releves: { after: "etancheite", said: / (releves?|acroteres?) / },
};

/** Arrondis et façons de métrer, en plus de la fourchette de chaque ouvrage. */
const OUTER_TOLERANCE = 0.05;

function compareWithBuilding(
  { lines, rooms }: PlanControlInput,
  building: readonly BuildingMeasure[],
): { rows: ControlRow[]; lines: ReadonlySet<ControlLine> } {
  const seen = new Set<ControlLine>();
  const groups = new Map<BuildingControlKind, ControlLine[]>();
  const aside = new Map<BuildingControlKind, ControlLine[]>();
  for (const line of lines) {
    const found = buildingKind(line.designation, line.unitLabel);
    if (!found) continue;
    seen.add(line);
    const into = found.apart ? aside : groups;
    into.set(found.kind, [...(into.get(found.kind) ?? []), line]);
  }
  const flat = rooms.map((r) => ({ ...r, level: null }));

  const rows = OUTER_RULES.flatMap(({ kind, key, unit, placed }): ControlRow[] => {
    const measure = building.find((m) => m.key === key);
    if (!measure) return [];
    const own = groups.get(kind) ?? [];
    const row = (status: ControlRow["status"], dpgfMilli: number | null): ControlRow => {
      const gapMilli = status === "vide" ? 0 : measure.milli - (dpgfMilli ?? 0);
      const [only] = own;
      return {
        kind,
        unit,
        dpgfMilli,
        planMilli: measure.milli,
        gapMilli,
        status,
        takes:
          only && own.length === 1 && status !== "ok"
            ? [{ id: only.id, quantityMilli: measure.milli }]
            : [],
        source: measure.highMilli === null ? "partiel" : "calcul",
        detail: measure.detail,
        lines: own.map(asRow),
        apart: (aside.get(kind) ?? []).map(asRow),
        outside: [],
        valueHtCents: status === "manque" || status === "trop" ? worth(own, gapMilli) : null,
      };
    };
    if (own.length === 0) {
      const link = FORGOTTEN[kind];
      return link &&
        groups.has(link.after) &&
        !lines.some((l) => link.said.test(words(l.designation)))
        ? [row("absent", null)]
        : [];
    }
    // Lignes d'une partie de la construction : leur total ne dit rien du reste.
    const places = own.map((l) =>
      roomsOfPlace(l.designation, l.heading ?? null, placed ? rooms : flat),
    );
    const partly =
      places.every((x) => x !== null) &&
      (rooms.length === 0 || new Set(places.flatMap((x) => x ?? [])).size < rooms.length);
    if (partly || own.some((l) => ONE_SIDE.test(words(l.designation)))) return [];
    if (own.some((l) => l.quantityMilli === null)) return [row("vide", null)];
    const total = own.reduce((sum, l) => sum + (l.quantityMilli ?? 0), 0);
    if (total < measure.lowMilli * (1 - OUTER_TOLERANCE)) return [row("manque", total)];
    if (total <= (measure.highMilli ?? measure.milli) * (1 + OUTER_TOLERANCE))
      return [row("ok", total)];
    // Un minimum ne prouve pas un surplus ; deux lignes couvrent peut-être la même surface.
    return measure.highMilli === null || own.length > 1 ? [] : [row("trop", total)];
  });
  return { rows, lines: seen };
}

/** Plinthes des pièces revêtues de ces sols, sauf celles faïencées. */
function skirtingOf(rooms: readonly TakeoffRoom[], floors: readonly Floor[]): Measure | null {
  const posts = planTakeoff(
    rooms
      .filter(
        (r) =>
          (floors as readonly string[]).includes(r.finishes.floor) &&
          r.finishes.walls !== "faience",
      )
      .map((r) => ({ ...r, finishes: { ...r.finishes, floor: "carrelage" as const } })),
    {} as PlanCounts,
    [{ code: "carreleur", label: "carreleur" }],
  );
  const post = posts.find((l) => l.designation === "Plinthes carrelage assorties");
  return post && post.quantityMilli !== null && post.source !== null
    ? { milli: post.quantityMilli, source: post.source, detail: post.detail ?? "" }
    : null;
}

/** Chiffres du contrôle : écarts à regarder et valeur de ce que le DPGF oublie. */
export function controlFigures(control: PlanControl) {
  const missing = control.rows.filter((r) => r.status === "manque" || r.status === "absent");
  return {
    checked: control.rows.reduce((n, r) => n + r.lines.length, 0),
    ok: control.rows.filter((r) => r.status === "ok").length,
    missing: missing.length,
    over: control.rows.filter((r) => r.status === "trop").length,
    empty: control.rows.filter((r) => r.status === "vide").length,
    missingHtCents: missing.reduce((n, r) => n + (r.valueHtCents ?? 0), 0),
  };
}
