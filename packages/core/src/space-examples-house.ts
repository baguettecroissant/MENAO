/**
 * Maison d'exemple (F-436, ADR 0603) : un relevé de plans dont le bâtiment est tracé, et le DPGF de
 * son architecte, à contrôler sur ces plans. Les postes, le DPGF et les écarts viennent des mêmes
 * calculs qu'un vrai dossier ; rien n'est enregistré, tout tient dans l'adresse de la page.
 */
import {
  BUILDING_KEYS,
  buildingMeasures,
  buildingPosts,
  parseSavedBuilding,
  partitionsOf,
  type SavedBuilding,
} from "./plan-building";
import type { PlanControlInput } from "./plan-control";
import {
  EXAMPLE_HOUSE_DOOR,
  EXAMPLE_HOUSE_DOORS,
  EXAMPLE_HOUSE_ROOMS,
  EXAMPLE_HOUSE_SHEET,
  EXAMPLE_HOUSE_WINDOWS,
} from "./plan-example-data";
import { contourText, markPoints } from "./plan-measure";
import { normalizePlanCounts } from "./plan-reading";
import { planTakeoff, type TakeoffRoom } from "./plan-takeoff";
import { exampleTenders, type ExampleTender, type ExampleTenderLine } from "./space-examples";
import {
  examplePlanPx,
  examplePlanTrace,
  exampleRoomSize,
  type ExamplePlanLine,
  type ExamplePlanRoomRow,
  type ExamplePlanWorkRow,
} from "./space-examples-plan";

const PREFIX = "00000000-0000-4000-8000-00000000e";
/** Relevé des plans de la maison, puis DPGF de l'architecte relié à ces plans. */
export const EXAMPLE_HOUSE_TENDER_ID = `${PREFIX}9b0`;
export const EXAMPLE_HOUSE_DPGF_ID = `${PREFIX}9c0`;
const rowId = (start: string, i: number) =>
  `${PREFIX}${start}${String(i + 1).padStart(3 - start.length, "0")}`;

/** Métiers du dossier, dans l'ordre des lots, et leur libellé. */
export const EXAMPLE_HOUSE_TRADES = [
  { code: "terrassier", label: "Terrassier" },
  { code: "macon", label: "Maçon" },
  { code: "couvreur", label: "Couvreur" },
  { code: "facadier", label: "Façadier" },
  { code: "plaquiste", label: "Plaquiste" },
] as const;

const ROOM_MM = 2500;
const DUE_DAYS = 16;
const COUNTS = {
  portes: EXAMPLE_HOUSE_DOORS.filter((d) => !d.entrance).length,
  fenetres: EXAMPLE_HOUSE_WINDOWS.length,
};
const { inside, wall, pxPerCm } = EXAMPLE_HOUSE_SHEET;
const MM_PER_PX = 10 / pxPerCm;

const trace = () => examplePlanTrace(1, EXAMPLE_HOUSE_ROOMS, EXAMPLE_HOUSE_SHEET);

/** Bâtiment écrit sur le plan : contour des murs, hauteurs, ouvertures et toiture. */
function drawnBuilding(): SavedBuilding {
  const [long, short] = [inside.width + 2 * wall, inside.height + 2 * wall];
  const corners = [
    [-wall, -wall],
    [inside.width + wall, -wall],
    [inside.width + wall, inside.height + wall],
    [-wall, inside.height + wall],
  ] as const;
  const outside = EXAMPLE_HOUSE_DOORS.filter((d) => d.entrance).length;
  const opened =
    EXAMPLE_HOUSE_WINDOWS.reduce((sum, w) => sum + w.size * w.height, 0) +
    outside * EXAMPLE_HOUSE_DOOR.width * EXAMPLE_HOUSE_DOOR.height;
  return {
    building: {
      areaCm2: long * short,
      perimeterMm: 20 * (long + short),
      sidesMm: [long * 10, short * 10],
      wallMm: wall * 10,
      levels: 1,
      facadeMm: 2800,
      roomMm: ROOM_MM,
      // Au centième de mètre carré, comme à l'écran.
      openingsCm2: Math.round(opened / 100) * 100,
      partitionsMm: partitionsOf([
        {
          file: 1,
          page: 1,
          mmPerPx: MM_PER_PX,
          contours: trace().rooms.map((r) => markPoints(r.contour)),
        },
      ]),
      roof: "pente",
      slopeValue: 35,
      slopeUnit: "pourcent",
      pans: 2,
      overhangMm: 300,
      guttersMm: null,
      trenchWidthMm: 500,
      trenchDepthMm: 800,
    },
    contour: { file: 1, page: 1, mmPerPx: MM_PER_PX, points: corners.map(examplePlanPx) },
    off: [],
  };
}

/** Mesures écrites dans l'adresse, dans cet ordre. */
const FIELDS = [
  "areaCm2",
  "perimeterMm",
  "wallMm",
  "levels",
  "facadeMm",
  "roomMm",
  "openingsCm2",
  "partitionsMm",
  "roof",
  "slopeValue",
  "slopeUnit",
  "pans",
  "overhangMm",
  "guttersMm",
  "trenchWidthMm",
  "trenchDepthMm",
] as const;

function written({ building, contour, off }: SavedBuilding): string {
  return [
    ...FIELDS.map((key) => building[key] ?? ""),
    building.sidesMm?.join("-") ?? "",
    off.map((key) => BUILDING_KEYS.indexOf(key)).join("-"),
    contour ? `${contour.mmPerPx}~${contourText(contour.points).replace(/ /g, "~")}` : "",
  ].join("_");
}

/**
 * Bâtiment modifié pendant la démonstration (`savedBuildingRow`), écrit pour l'adresse ; vide s'il
 * n'a pas changé ou ne se lit pas.
 */
export function exampleHouseChoices(saved: unknown): string {
  const read = parseSavedBuilding(saved);
  const text = read ? written(read) : "";
  return text === written(drawnBuilding()) ? "" : text;
}

/** Bâtiment lu dans l'adresse ; celui du plan si elle n'en dit rien de lisible. */
export function exampleHouseBuilding(text: string | null | undefined): SavedBuilding {
  const parts = (text ?? "").slice(0, 600).split("_");
  if (parts.length !== FIELDS.length + 3) return drawnBuilding();
  const value = (part: string) => (/^\d+(\.\d+)?$/.test(part) ? Number(part) : part || null);
  const [sides = "", off = "", contour = ""] = parts.slice(FIELDS.length);
  const [mmPerPx, ...points] = contour.split("~");
  return (
    parseSavedBuilding({
      ...Object.fromEntries(FIELDS.map((key, i) => [key, value(parts[i] ?? "")])),
      sidesMm: sides.split("-").map(Number),
      off: off.split("-").map((i) => (i ? BUILDING_KEYS[Number(i)] : null)),
      contour: { file: 1, page: 1, mmPerPx: Number(mmPerPx), points: points.join(" ") },
    }) ?? drawnBuilding()
  );
}

export function exampleHouseRooms(): ExamplePlanRoomRow[] {
  return EXAMPLE_HOUSE_ROOMS.map((room, i) => {
    const { areaCm2, perimeterMm } = exampleRoomSize(room.points);
    return {
      id: rowId("d", i),
      level: null,
      name: room.name,
      area_cm2: areaCm2,
      perimeter_mm: perimeterMm,
      height_mm: ROOM_MM,
      wet: !!room.wet,
      habitable: true,
      source: "plan",
      file_index: 1,
      page: 1,
      uncertain: false,
      floor: room.floor === "Parquet" ? "parquet" : "carrelage",
      walls: "peinture",
      ceiling: "plaque",
      tile_height_mm: null,
      floor_note: room.floor,
      walls_note: null,
      ceiling_note: null,
    };
  });
}

/** Postes du bâtiment gardés par l'artisan, comme ils seraient au relevé. */
export function exampleHouseWorks({ building, off }: SavedBuilding): ExamplePlanWorkRow[] {
  return buildingPosts(
    building,
    EXAMPLE_HOUSE_TRADES.map((t) => t.code),
  ).flatMap((post, i) =>
    post.quantityMilli === null || off.includes(post.key)
      ? []
      : [
          {
            id: rowId("e", i),
            name: post.name,
            kind: post.kind,
            quantity_milli: post.quantityMilli,
            source: "calcul" as const,
            detail: post.detail,
            trade_code: post.trade,
            file_index: 1,
            page: 1,
            uncertain: false,
            room: null,
            removal: false,
            building: post.key,
          },
        ],
  );
}

const takeoffRooms = (): TakeoffRoom[] =>
  exampleHouseRooms().map((r) => ({
    name: r.name,
    level: r.level,
    areaCm2: r.area_cm2,
    perimeterMm: r.perimeter_mm,
    heightMm: r.height_mm,
    wet: r.wet,
    habitable: r.habitable,
    source: r.source,
    uncertain: r.uncertain,
    finishes: { floor: r.floor, walls: r.walls, ceiling: r.ceiling, tileHeightMm: null },
  }));

type Price = readonly [start: string, cents: number, reference: string];

/** Prix de la bibliothèque MENAO, par le début de la désignation. */
const PRICES: readonly Price[] = [
  ["Décapage", 390, "Décapage de la terre végétale sur 20 cm à la pelle"],
  ["Fouilles", 9143, "Fouille en rigole à la mini-pelle pour semelles"],
  ["Semelles", 6735, "Semelle filante en béton armé de 50 x 25 cm"],
  ["Dallage", 10796, "Dallage complet sur terre-plein, hérisson et dalle armée"],
  ["Murs", 6656, "Mur en blocs béton creux de 20 cm, monté au mortier"],
  ["Chape", 3308, "Chape traditionnelle de 5 cm au mortier de ciment"],
  ["Charpente", 12668, "Charpente traditionnelle en sapin, deux pans"],
  ["Couverture", 8338, "Couverture neuve en tuiles romanes, écran et liteaux compris"],
  ["Gouttières", 6234, "Gouttière demi-ronde en zinc, développé 33 cm"],
  ["Enduit", 4305, "Enduit monocouche projeté à la machine sur mur neuf"],
  ["Échafaudage", 1899, "Échafaudage de façade, montage, location et démontage"],
  ["Doublage", 6151, "Doublage sur fourrures, laine de verre 120 mm et plaque BA13"],
  ["Cloisons", 4575, "Cloison de distribution 72/48, une plaque BA13 par face"],
  ["Faux plafond", 5085, "Faux plafond suspendu en plaques de plâtre BA13"],
];

const priced = (designation: string) => {
  const found = PRICES.find(([start]) => designation.startsWith(start));
  return {
    unit_price_ht_cents: found?.[1] ?? null,
    price_source: found ? ("menao" as const) : null,
    price_reference: found?.[2] ?? null,
  };
};
const UNPRICED = { unit_price_ht_cents: null, price_source: null, price_reference: null };

/** DPGF de la maison, tiré du relevé et chiffré avec la bibliothèque MENAO. */
export function exampleHouseLines(saved: SavedBuilding): ExamplePlanLine[] {
  return planTakeoff(
    takeoffRooms(),
    normalizePlanCounts(COUNTS),
    EXAMPLE_HOUSE_TRADES,
    exampleHouseWorks(saved).map((w) => ({
      name: w.name,
      kind: w.kind,
      quantityMilli: w.quantity_milli,
      source: w.source,
      detail: w.detail,
      trade: w.trade_code,
      page: w.page,
      uncertain: w.uncertain,
      building: true,
    })),
  ).map((line, i) => ({
    id: rowId("f", i),
    kind: line.kind,
    lot: line.lot,
    code: line.code,
    designation: line.designation,
    unit_label: line.unitLabel,
    architect_quantity_milli: null,
    quantity_milli: line.quantityMilli,
    ...(line.kind === "poste" ? priced(line.designation) : UNPRICED),
    quantity_source: line.source,
    quantity_detail: line.detail,
  }));
}

/** Le relevé lui-même : ses échéances, et ce que la lecture des plans aurait enregistré. */
export function exampleHouseTender(now: Date = new Date()) {
  const [model] = exampleTenders(now).tenders as [ExampleTender, ...ExampleTender[]];
  return {
    ...model,
    id: EXAMPLE_HOUSE_TENDER_ID,
    due_on: new Date(now.getTime() + DUE_DAYS * 86_400_000).toISOString().slice(0, 10),
    name: "Construction d'une maison de plain-pied",
    plan_trades: EXAMPLE_HOUSE_TRADES.map((t) => t.code) as string[],
    plan_lots_idle: [] as string[],
    plan_symbols: [],
    plan_symbol_legend: [],
    plan_page_labels: [{ file: 1, page: 1, label: "plan du rez-de-chaussée", role: "projet" }],
    plan_checks: {},
    plan_counts: COUNTS,
    plan_scale: "1/50",
    plan_pages: [],
    plan_levels: [],
    plan_traces: [trace()],
    plan_marks: [],
  };
}

type Asked = readonly [designation: string, unit: string, milli: number | null];

/**
 * DPGF de l'architecte : les pignons oubliés dans les murs, le toit compté à plat, deux quantités
 * laissées vides et aucune gouttière.
 */
const ASKED: readonly (readonly [lot: string, posts: readonly Asked[]])[] = [
  [
    "Terrassement",
    [
      ["Décapage de la terre végétale", "m²", 110_000],
      ["Fouilles en rigole pour fondations", "m³", 17_000],
    ],
  ],
  [
    "Gros œuvre",
    [
      ["Semelles filantes en béton armé", "ml", 42_000],
      ["Dallage en béton armé sur hérisson", "m²", 104_000],
      ["Murs en blocs de béton de 20 cm", "m²", 98_760],
    ],
  ],
  [
    "Charpente et couverture",
    [
      ["Charpente traditionnelle en sapin", "m²", 120_960],
      ["Couverture en tuiles de terre cuite", "m²", 120_960],
    ],
  ],
  [
    "Plâtrerie",
    [
      ["Doublage des murs extérieurs, isolant de 120 mm", "m²", null],
      ["Cloisons de 72 mm en plaques de plâtre", "m²", 88_000],
      ["Faux plafond en plaques de plâtre sur ossature", "m²", 92_000],
    ],
  ],
  ["Façades", [["Enduit de façade monocouche", "m²", null]]],
];

export function exampleHouseDpgf(now: Date = new Date()): {
  tender: ExampleTender;
  lines: ExampleTenderLine[];
} {
  const { id: _, name, ...dates } = exampleHouseTender(now);
  return {
    tender: {
      id: EXAMPLE_HOUSE_DPGF_ID,
      name: `${name}, DPGF de l'architecte`,
      client_name: dates.client_name,
      due_on: dates.due_on,
      status: dates.status,
      created_at: dates.created_at,
    },
    lines: ASKED.flatMap(([lot, posts], l) => {
      const code = String(l + 1);
      return [
        {
          id: rowId(`c${l}`, 0),
          kind: "titre" as const,
          lot: code,
          code,
          designation: lot,
          unit_label: null,
          architect_quantity_milli: null,
          quantity_milli: null,
          ...UNPRICED,
        },
        ...posts.map(([designation, unit, milli], i) => ({
          id: rowId(`c${l}`, i + 1),
          kind: "poste" as const,
          lot: code,
          code: `${code}.${i + 1}`,
          designation,
          unit_label: unit,
          architect_quantity_milli: milli,
          quantity_milli: milli,
          ...priced(designation),
        })),
      ];
    }),
  };
}

/** Ce que les plans de la maison mesurent, pour contrôler le DPGF de l'architecte. */
export function exampleHouseMeasures(): Omit<PlanControlInput, "lines"> {
  return {
    rooms: takeoffRooms(),
    counts: normalizePlanCounts(COUNTS),
    symbols: {},
    floorsKnown: true,
    building: buildingMeasures(drawnBuilding().building),
  };
}
