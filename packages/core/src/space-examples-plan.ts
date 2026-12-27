/**
 * Appel d'offres d'exemple tiré de plans (F-420, ADR 0588) : la rénovation d'un appartement de
 * 3 pièces, tous corps d'état. Les surfaces viennent des contours, le DPGF du même calcul que pour
 * un vrai dossier, et les réponses de « Demander à MENAO » des mêmes fonctions que le vrai chat :
 * rien n'est recopié à la main, tout se recoupe d'un écran à l'autre.
 */
import {
  EXAMPLE_PLAN_ROOMS,
  EXAMPLE_PLAN_SHEET,
  EXAMPLE_PLAN_SYMBOLS,
  type ExamplePlanRoom,
} from "./plan-example-data";
import type { ChatAction } from "./plan-chat-actions";
import { contourText, polygonAreaPx, polygonPerimeterPx, type PlanTrace } from "./plan-measure";
import { DEMOLITION_LOT } from "./plan-notes";
import { normalizePlanCounts } from "./plan-reading";
import { symbolCounts, symbolsInRooms, type PlanSymbol } from "./plan-symbols";
import {
  CEILING_FINISHES,
  FLOOR_FINISHES,
  planTakeoff,
  TAKEOFF_RULES,
  WALL_FINISHES,
  type RoomFinishes,
  type TakeoffLine,
} from "./plan-takeoff";
import { exampleTenders, type ExampleTender, type ExampleTenderLine } from "./space-examples";

const PREFIX = "00000000-0000-4000-8000-00000000e";
/** Identifiant du dossier d'exemple tiré de plans. */
export const EXAMPLE_PLAN_TENDER_ID = `${PREFIX}9a0`;
const roomId = (i: number) => `${PREFIX}a${String(i + 1).padStart(2, "0")}`;
const workId = (i: number) => `${PREFIX}b${String(i + 1).padStart(2, "0")}`;
const lineId = (i: number) => `${PREFIX}c${String(i + 1).padStart(2, "0")}`;

const HEIGHT_MM = 2500;
const { pxPerCm, origin, width, height } = EXAMPLE_PLAN_SHEET;
/** Place d'un point sur la planche ; tous les plans d'exemple ont la même échelle et origine. */
export const examplePlanPx = ([x, y]: readonly [number, number]) => ({
  x: origin.x + x * pxPerCm,
  y: origin.y + y * pxPerCm,
});

export type ExamplePlanRoomRow = {
  id: string;
  level: string | null;
  name: string;
  area_cm2: number;
  perimeter_mm: number;
  height_mm: number;
  wet: boolean;
  habitable: boolean;
  source: "plan";
  file_index: number;
  page: number;
  uncertain: boolean;
  floor: RoomFinishes["floor"];
  walls: RoomFinishes["walls"];
  ceiling: RoomFinishes["ceiling"];
  tile_height_mm: number | null;
  floor_note: string;
  walls_note: string | null;
  ceiling_note: string | null;
};

export type ExamplePlanWorkRow = {
  id: string;
  name: string;
  kind: "surface" | "lineaire" | "volume" | "nombre";
  quantity_milli: number;
  source: "calcul" | "unite" | "compte";
  detail: string | null;
  trade_code: string | null;
  file_index: number;
  page: number;
  uncertain: boolean;
  room: string | null;
  removal: boolean;
  /** Poste tiré du contour du bâtiment (F-434). */
  building?: string;
};

/** Métiers du dossier, dans l'ordre des lots, et leur libellé. */
export const EXAMPLE_PLAN_TRADES = [
  { code: "electricien", label: "Électricien" },
  { code: "plombier", label: "Plombier" },
  { code: "carreleur", label: "Carreleur" },
  { code: "menuisier", label: "Menuisier" },
  { code: "peintre", label: "Peintre" },
] as const;

/** Ouvrages écrits sur le plan : nom, pièce, métier (null : dépose), nombre ou surface de sol. */
const WORKS: readonly (readonly [string, string | null, string | null, number | "sol"])[] = [
  ["Dépose du carrelage et de la faïence", "Salle de bains", null, "sol"],
  ["Dépose des appareils sanitaires", "Salle de bains", null, 3],
  ["Dépose de la moquette", "Chambre 2", null, "sol"],
  ["Receveur de douche extra-plat 90 × 140 cm", "Salle de bains", "plombier", 1],
  ["Paroi de douche fixe", "Salle de bains", "plombier", 1],
  ["Meuble double vasque 120 cm", "Salle de bains", "plombier", 1],
  ["WC suspendu avec bâti-support", "WC", "plombier", 1],
  ["Évier avec mitigeur", "Cuisine", "plombier", 1],
  ["Sèche-serviettes électrique", "Salle de bains", "electricien", 1],
  ["Placard coulissant 2 vantaux", "Chambre 1", "menuisier", 1],
];

/** Surface et périmètre d'une pièce, d'après son contour en centimètres. */
export function exampleRoomSize(list: ExamplePlanRoom["points"]) {
  const points = list.map(([x, y]) => ({ x, y }));
  return {
    areaCm2: Math.round(polygonAreaPx(points)),
    perimeterMm: Math.round(polygonPerimeterPx(points) * 10),
  };
}

/** Tracé d'une planche d'exemple : ses pièces, tirées du dessin AutoCAD. */
export const examplePlanTrace = (
  file: number,
  rooms: readonly ExamplePlanRoom[],
  size: { width: number; height: number },
): PlanTrace => ({
  file,
  page: 1,
  width: size.width,
  height: size.height,
  umPerPx: Math.round(10_000 / pxPerCm),
  spreadBp: 0,
  anchors: [],
  origin: "dwg",
  rooms: rooms.map((room) => ({
    name: room.name,
    contour: contourText(room.points.map(examplePlanPx)),
    ...exampleRoomSize(room.points),
  })),
});

/** Tracés des deux planches de l'appartement : mêmes pièces. */
export const examplePlanTraces = (): PlanTrace[] =>
  [1, 2].map((file) => examplePlanTrace(file, EXAMPLE_PLAN_ROOMS, { width, height }));

/** Revêtements écrits sur le plan d'exemple, pièce par pièce. */
const WRITTEN: readonly RoomFinishes[] = EXAMPLE_PLAN_ROOMS.map((room) => {
  const tile = /h (\d),(\d\d) m/.exec(room.walls ?? "");
  return {
    floor: /parquet/i.test(room.floor) ? "parquet" : "carrelage",
    walls: room.walls ? "faience" : "peinture",
    ceiling: "peinture",
    tileHeightMm: tile ? Number(tile[1]) * 1000 + Number(tile[2]) * 10 : null,
  };
});

/**
 * Choix faits pendant la démonstration : revêtements changés (par rang de pièce) et coefficient du
 * lot peinture. Ils ne tiennent que dans l'adresse de la page : rien n'est enregistré.
 */
export type ExamplePlanChoices = { finishes: Record<number, RoomFinishes>; paintBp: number };

const FULL_BP = 10_000;
const same = (a: RoomFinishes, b: RoomFinishes) =>
  a.floor === b.floor &&
  a.walls === b.walls &&
  a.ceiling === b.ceiling &&
  (a.walls !== "faience" || a.tileHeightMm === b.tileHeightMm);

/** Choix lus dans l'adresse ; tout ce qui n'y a pas sa place est ignoré. */
export function examplePlanChoices(text: string | null | undefined): ExamplePlanChoices {
  const choices: ExamplePlanChoices = { finishes: {}, paintBp: FULL_BP };
  for (const part of (text ?? "").slice(0, 200).split(".")) {
    const paint = /^p(\d{4,5})$/.exec(part);
    if (paint) choices.paintBp = Math.min(20_000, Math.max(5000, Number(paint[1])));
    const room = /^(\d)(\d)(\d)(\d)(?:h(\d{3,4}))?$/.exec(part);
    if (!room) continue;
    const [index, floor, walls, ceiling, tile] = room.slice(1).map(Number);
    const finishes = {
      floor: FLOOR_FINISHES[floor ?? -1],
      walls: WALL_FINISHES[walls ?? -1],
      ceiling: CEILING_FINISHES[ceiling ?? -1],
    };
    if (index === undefined || !WRITTEN[index]) continue;
    if (!finishes.floor || !finishes.walls || !finishes.ceiling) continue;
    choices.finishes[index] = {
      floor: finishes.floor,
      walls: finishes.walls,
      ceiling: finishes.ceiling,
      tileHeightMm:
        finishes.walls === "faience"
          ? Math.min(HEIGHT_MM, tile || TAKEOFF_RULES.bathTileHeightMm)
          : null,
    };
  }
  return choices;
}

/** Choix écrits pour l'adresse ; vide quand rien n'a changé. */
export function examplePlanChoicesText({ finishes, paintBp }: ExamplePlanChoices): string {
  const parts = WRITTEN.flatMap((written, i) => {
    const f = finishes[i];
    if (!f || same(f, written)) return [];
    const codes = [
      FLOOR_FINISHES.indexOf(f.floor),
      WALL_FINISHES.indexOf(f.walls),
      CEILING_FINISHES.indexOf(f.ceiling),
    ];
    return [`${i}${codes.join("")}${f.walls === "faience" ? `h${f.tileHeightMm}` : ""}`];
  });
  return [...parts, ...(paintBp === FULL_BP ? [] : [`p${paintBp}`])].join(".");
}

/** Revêtements choisis à l'écran (par identifiant de pièce) ajoutés aux choix déjà faits. */
export function withExampleFinishes(
  text: string,
  changed: readonly ({ id: string } & RoomFinishes)[],
): string {
  const choices = examplePlanChoices(text);
  // Pièces d'un autre dossier d'exemple : ses choix ne sont pas ceux de l'appartement.
  if (!changed.some(({ id }) => EXAMPLE_PLAN_ROOMS.some((_, i) => roomId(i) === id))) return text;
  for (const { id, ...finishes } of changed) {
    const index = EXAMPLE_PLAN_ROOMS.findIndex((_, i) => roomId(i) === id);
    if (index >= 0) choices.finishes[index] = finishes;
  }
  return examplePlanChoicesText(choices);
}

/** Changements du chat d'exemple appliqués : revêtements d'une pièce, coefficient de peinture. */
export function withExampleActions(text: string, actions: readonly ChatAction[]): string {
  const choices = examplePlanChoices(
    withExampleFinishes(
      text,
      actions.flatMap((a) =>
        a.type === "piece" && a.apres.sol && a.apres.murs && a.apres.plafond
          ? [
              {
                id: a.id,
                floor: a.apres.sol,
                walls: a.apres.murs,
                ceiling: a.apres.plafond,
                tileHeightMm: a.apres.faience_mm,
              },
            ]
          : [],
      ),
    ),
  );
  for (const a of actions) {
    if (a.type === "coefficient")
      choices.paintBp = Math.min(20_000, Math.round(choices.paintBp * a.coefficient));
  }
  return examplePlanChoicesText(choices);
}

export function examplePlanRooms(choices = examplePlanChoices("")): ExamplePlanRoomRow[] {
  return EXAMPLE_PLAN_ROOMS.map((room, i) => {
    const written = WRITTEN[i] as RoomFinishes;
    const { floor, walls, ceiling, tileHeightMm } = choices.finishes[i] ?? written;
    const { areaCm2, perimeterMm } = exampleRoomSize(room.points);
    return {
      id: roomId(i),
      level: null,
      name: room.name,
      area_cm2: areaCm2,
      perimeter_mm: perimeterMm,
      height_mm: HEIGHT_MM,
      wet: !!room.wet,
      habitable: true,
      source: "plan",
      file_index: 1,
      page: 1,
      uncertain: false,
      floor,
      walls,
      ceiling,
      tile_height_mm: tileHeightMm,
      floor_note: room.floor,
      walls_note: room.walls ?? null,
      ceiling_note: null,
    };
  });
}

export function examplePlanWorks(): ExamplePlanWorkRow[] {
  const rooms = examplePlanRooms();
  return WORKS.map(([name, room, trade, amount], i) => {
    const area = rooms.find((r) => r.name === room)?.area_cm2 ?? 0;
    return {
      id: workId(i),
      name,
      kind: amount === "sol" ? "surface" : "nombre",
      quantity_milli: amount === "sol" ? Math.round(area / 10) : amount * 1000,
      source: amount === "sol" ? "calcul" : "unite",
      detail: amount === "sol" ? `Surface de la pièce : ${room}` : null,
      trade_code: trade,
      file_index: 1,
      page: 1,
      uncertain: false,
      room,
      removal: trade === null,
    };
  });
}

/** Symboles du plan d'électricité, rangés dans leur pièce par les contours. */
export function examplePlanSymbols(): PlanSymbol[] {
  const placed = EXAMPLE_PLAN_SYMBOLS.flatMap(([type, places]) =>
    places.map((place) => ({
      file: 2,
      page: 1,
      type,
      ...examplePlanPx(place),
      room: null as string | null,
      doubt: false,
    })),
  );
  return symbolsInRooms(placed, examplePlanTraces());
}

export const EXAMPLE_PLAN_COUNTS = { portes: 8, fenetres: 4 } as const;

type Priced = readonly [
  cents: number | null,
  source: "menao" | "bibliotheque" | "devis" | "manuel" | null,
  reference: string | null,
];

/** Prix de chaque poste, par le début de sa désignation ; sans prix : à chiffrer par l'artisan. */
const PRICES: readonly (readonly [string, Priced])[] = [
  [
    "Dépose du carrelage",
    [2796, "menao", "Dépose de carrelage et de faïence, évacuation comprise"],
  ],
  ["Dépose des appareils", [5788, "menao", "Dépose d'un appareil sanitaire"]],
  ["Dépose de la moquette", [1202, "menao", "Dépose d'une moquette collée"]],
  ["Points lumineux", [10080, "menao", "Création d'un point lumineux en plafond"]],
  ["Spots", [5560, "bibliotheque", "Spot LED encastré"]],
  ["Appliques", [9490, "menao", "Applique LED murale"]],
  ["Prises de courant", [7350, "bibliotheque", "Prise de courant 16 A encastrée"]],
  ["Prises spécialisées", [23595, "menao", "Circuit spécialisé 20 A encastré"]],
  ["Interrupteurs", [6800, "bibliotheque", "Interrupteur va-et-vient encastré"]],
  ["Prises RJ45", [13920, "menao", "Prise réseau RJ45 catégorie 6"]],
  ["Tableau électrique", [89000, "menao", "Tableau électrique T2 ou T3, 3 rangées équipées"]],
  ["Sèche-serviettes", [31070, "menao", "Sèche-serviettes électrique 500 W"]],
  ["Production d'eau chaude", [72942, "manuel", null]],
  ["Alimentations et évacuations", [null, null, null]],
  ["Receveur", [68649, "menao", "Receveur de douche extra-plat 140 × 90 cm en résine"]],
  ["Paroi", [44921, "menao", "Paroi de douche fixe de 120 cm, verre de 8 mm"]],
  ["Meuble", [129412, "menao", "Meuble de 120 cm à double vasque, avec deux mitigeurs"]],
  ["WC suspendu", [113400, "devis", "DEV-EXEMPLE-0002"]],
  ["Évier", [45779, "menao", "Évier inox avec égouttoir et mitigeur"]],
  ["Ragréage", [1925, "bibliotheque", "Ragréage autolissant de 5 mm"]],
  ["Carrelage de sol", [7800, "bibliotheque", "Grès cérame 60 × 60 cm, double encollage"]],
  ["Plinthes carrelage", [2271, "menao", "Plinthes en grès cérame assorties"]],
  ["Faïence", [7927, "menao", "Faïence murale 30 × 60 cm, collée"]],
  ["Parquet", [8900, "devis", "DEV-EXEMPLE-0002"]],
  ["Plinthes bois", [1179, "menao", "Plinthe en médium prépeinte de 100 mm"]],
  ["Blocs-portes", [34794, "menao", "Bloc-porte intérieur prépeint"]],
  ["Placard", [108775, "menao", "Placard à portes coulissantes, aménagement compris"]],
  ["Sol souple", [4153, "menao", "Sol souple PVC en rouleau, collé"]],
  ["Ponçage", [4451, "menao", "Ponçage et huilage de parquet, deux couches"]],
  ["Faux plafond", [5085, "menao", "Faux plafond en plaques de plâtre BA13 sur ossature"]],
  ["Peinture des plafonds", [2400, "bibliotheque", "Plafond, impression et deux couches mates"]],
  ["Peinture des murs", [2604, "menao", "Murs en rénovation, finition velours"]],
  ["Peinture des portes", [11031, "menao", "Porte intérieure plane, deux faces"]],
];

/** Postes calculés que l'artisan a retirés : le chauffage et les fenêtres sont conservés. */
const KEPT_AS_IS = [
  "Émetteurs de chauffage",
  "Générateur de chaleur",
  "Fenêtres et portes-fenêtres",
];

/** Métré du dossier, par le même calcul que pour un vrai relevé. */
export function examplePlanTakeoff(choices = examplePlanChoices("")): TakeoffLine[] {
  const lines = planTakeoff(
    examplePlanRooms(choices).map((r) => ({
      name: r.name,
      level: r.level,
      areaCm2: r.area_cm2,
      perimeterMm: r.perimeter_mm,
      heightMm: r.height_mm,
      wet: r.wet,
      habitable: r.habitable,
      source: r.source,
      uncertain: r.uncertain,
      finishes: {
        floor: r.floor,
        walls: r.walls,
        ceiling: r.ceiling,
        tileHeightMm: r.tile_height_mm,
      },
    })),
    normalizePlanCounts(EXAMPLE_PLAN_COUNTS),
    [{ code: DEMOLITION_LOT, label: "Démolition" }, ...EXAMPLE_PLAN_TRADES],
    examplePlanWorks().map((w) => ({
      name: w.name,
      kind: w.kind,
      quantityMilli: w.quantity_milli,
      source: w.source,
      detail: w.detail,
      trade: w.trade_code,
      page: w.page,
      uncertain: w.uncertain,
      room: w.room,
      removal: w.removal,
    })),
    symbolCounts(examplePlanSymbols()),
  ).filter((l) => !KEPT_AS_IS.includes(l.designation));
  // Numéros à la suite, comme après le retrait d'un poste.
  let rank = 0;
  return lines.map((line) => {
    rank = line.kind === "titre" ? 0 : rank + 1;
    return line.kind === "titre" ? line : { ...line, code: `${line.code.split(".")[0]}.${rank}` };
  });
}

export type ExamplePlanLine = ExampleTenderLine & {
  quantity_source: TakeoffLine["source"];
  quantity_detail: string | null;
  option?: boolean;
};

/** DPGF du dossier, chiffré ; le sèche-serviettes est proposé en option. */
export function examplePlanLines(choices = examplePlanChoices("")): ExamplePlanLine[] {
  return examplePlanTakeoff(choices).map((line, i) => {
    const [cents, source, reference] = PRICES.find(([start]) =>
      line.designation.startsWith(start),
    )?.[1] ?? [null, null, null];
    const post = line.kind === "poste";
    return {
      id: lineId(i),
      kind: line.kind,
      lot: line.lot,
      code: line.code,
      designation: line.designation,
      unit_label: line.unitLabel,
      architect_quantity_milli: null,
      quantity_milli: line.quantityMilli,
      unit_price_ht_cents:
        post && cents !== null && line.designation.startsWith("Peinture")
          ? Math.round((cents * choices.paintBp) / FULL_BP)
          : post
            ? cents
            : null,
      price_source: post ? source : null,
      price_reference: post ? reference : null,
      quantity_source: line.source,
      quantity_detail: line.detail,
      ...(line.designation.startsWith("Sèche-serviettes") && { option: true }),
    };
  });
}

/** Le dossier lui-même : ses échéances, et tout ce que la lecture des plans aurait enregistré. */
export function examplePlanTender(now: Date = new Date()) {
  const [model] = exampleTenders(now).tenders as [ExampleTender, ...ExampleTender[]];
  return {
    ...model,
    id: EXAMPLE_PLAN_TENDER_ID,
    name: "Rénovation d'un appartement de 3 pièces",
    plan_trades: [DEMOLITION_LOT, ...EXAMPLE_PLAN_TRADES.map((t) => t.code)] as string[],
    plan_lots_idle: [] as string[],
    plan_symbols: examplePlanSymbols(),
    plan_symbol_legend: [{ file: 2, page: 1, width, height, lines: [] as string[] }],
    plan_page_labels: [
      { file: 1, page: 1, label: "plan projet", role: "projet" },
      { file: 2, page: 1, label: "plan d'électricité", role: "projet" },
    ],
    plan_checks: {},
    plan_counts: EXAMPLE_PLAN_COUNTS,
    plan_scale: "1/50",
    plan_pages: [],
    plan_levels: [],
    plan_traces: examplePlanTraces(),
    plan_marks: [],
  };
}
