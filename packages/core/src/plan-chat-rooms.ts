/**
 * Mesures du relevé pour « Demander à MENAO » (F-388, ADR 0557) : sols, plafonds, murs, plinthes et
 * volumes des pièces demandées, aux conventions du DPGF (une porte par pièce, fenêtres moyennes).
 * Le modèle dit quelles pièces ; ces fonctions additionnent. Une mesure absente est dite, jamais
 * devinée.
 */
import { TAKEOFF_RULES } from "./plan-takeoff";

export type MeasuredRoom = {
  name: string;
  level: string | null;
  areaCm2: number | null;
  perimeterMm: number | null;
  heightMm: number | null;
  /** Mesure estimée à l'échelle, tirée d'une photo ou incertaine. */
  estimated: boolean;
};

export type MeasureRequest = {
  /** Pièces demandées ; vide : toutes. */
  names: readonly string[];
  level: string | null;
  /** Hauteur donnée par l'artisan, à la place de celle du relevé. */
  heightMm: number | null;
  /** Fenêtres comptées sur les plans ; null quand elles ne le sont pas. */
  windows: number | null;
};

export type RoomMeasure = {
  nom: string;
  niveau: string | null;
  sol_m2: number | null;
  perimetre_ml: number | null;
  hauteur_m: number | null;
  murs_bruts_m2: number | null;
  /** Murs, une porte déduite. */
  murs_m2: number | null;
  plinthes_ml: number | null;
  volume_m3: number | null;
  estime: boolean;
};

export type RoomMeasures = {
  pieces: RoomMeasure[];
  totaux: {
    sol_m2: number | null;
    perimetre_ml: number | null;
    murs_bruts_m2: number | null;
    murs_m2: number | null;
    /** Murs moins les fenêtres : seulement pour tout le relevé, où leur nombre est connu. */
    murs_sans_fenetres_m2: number | null;
    plinthes_ml: number | null;
    volume_m3: number | null;
  };
  /** Pièces dont une mesure manque : elles ne sont pas dans le total correspondant. */
  manque: string[];
  /** Noms demandés qui ne correspondent à aucune pièce du relevé. */
  introuvables: string[];
  regles: string;
};

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bsdb\b/g, "salle de bain")
    .replace(/\bsde\b/g, "salle d eau")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/([a-z]{3,})s\b/g, "$1")
    .trim();

/** Pièces d'un nom demandé : la pièce exacte, sinon celles qui le contiennent (« chambres »). */
function roomsNamed<R extends { name: string }>(asked: string, rooms: readonly R[]): R[] {
  const wanted = plain(asked).replace(/^(?:toute |tou |le |la |les |l |une? |dan |au )+/, "");
  if (!wanted) return [];
  const exact = rooms.filter((r) => plain(r.name) === wanted);
  if (exact.length > 0) return exact;
  const has = (text: string, part: string) => ` ${text} `.includes(` ${part} `);
  return rooms.filter((r) => has(plain(r.name), wanted) || has(wanted, plain(r.name)));
}

/** Pièces du relevé pour des noms et un niveau, avec les noms restés sans pièce. */
export function findRooms<R extends { name: string; level: string | null }>(
  rooms: readonly R[],
  names: readonly string[],
  level: string | null = null,
): { rooms: R[]; unknown: string[] } {
  const at = level === null ? "" : plain(level);
  const within = at ? rooms.filter((r) => r.level !== null && plain(r.level) === at) : [...rooms];
  const unknown: string[] = at && within.length === 0 && level ? [level] : [];
  if (names.length === 0) return { rooms: within, unknown };
  const found = new Set<R>();
  for (const name of names) {
    const named = roomsNamed(name, within);
    if (named.length === 0) unknown.push(name);
    for (const room of named) found.add(room);
  }
  return { rooms: within.filter((r) => found.has(r)), unknown };
}

const DOOR_MM2 = TAKEOFF_RULES.doorWidthMm * TAKEOFF_RULES.doorHeightMm;
const r2 = (value: number) => Math.round(value * 100) / 100;

export function measureRooms(
  all: readonly MeasuredRoom[],
  { names, level, heightMm, windows }: MeasureRequest,
): RoomMeasures {
  const { rooms, unknown } = findRooms(all, names, level);
  const rows = rooms.map((room) => {
    const height = heightMm ?? room.heightMm;
    const { perimeterMm: perimeter, areaCm2: area } = room;
    const grossMm2 = perimeter !== null && height !== null ? perimeter * height : null;
    return {
      room,
      height,
      grossMm2,
      wallsMm2: grossMm2 === null ? null : Math.max(0, grossMm2 - DOOR_MM2),
      skirtingMm: perimeter === null ? null : Math.max(0, perimeter - TAKEOFF_RULES.doorWidthMm),
      volumeM3: area !== null && height !== null ? (area / 10_000) * (height / 1000) : null,
    };
  });
  const sum = (values: (number | null)[]) => {
    const known = values.filter((v): v is number => v !== null);
    return known.length > 0 ? known.reduce((a, b) => a + b, 0) : null;
  };
  const m2 = (mm2: number | null) => (mm2 === null ? null : r2(mm2 / 1_000_000));
  const ml = (mm: number | null) => (mm === null ? null : r2(mm / 1000));
  const walls = sum(rows.map((r) => r.wallsMm2));
  const whole = rooms.length === all.length;
  const area = sum(rooms.map((r) => r.areaCm2));
  const volume = sum(rows.map((r) => r.volumeM3));
  const lacks = rows.flatMap(({ room, height }) => {
    const missing = [
      room.areaCm2 === null ? "surface" : null,
      room.perimeterMm === null ? "périmètre" : null,
      height === null ? "hauteur" : null,
    ].filter(Boolean);
    return missing.length > 0 ? [`${room.name} : ${missing.join(", ")}`] : [];
  });
  return {
    pieces: rows.map(({ room, height, grossMm2, wallsMm2, skirtingMm, volumeM3 }) => ({
      nom: room.name,
      niveau: room.level,
      sol_m2: room.areaCm2 === null ? null : r2(room.areaCm2 / 10_000),
      perimetre_ml: ml(room.perimeterMm),
      hauteur_m: ml(height),
      murs_bruts_m2: m2(grossMm2),
      murs_m2: m2(wallsMm2),
      plinthes_ml: ml(skirtingMm),
      volume_m3: volumeM3 === null ? null : r2(volumeM3),
      estime: room.estimated,
    })),
    totaux: {
      sol_m2: area === null ? null : r2(area / 10_000),
      perimetre_ml: ml(sum(rooms.map((r) => r.perimeterMm))),
      murs_bruts_m2: m2(sum(rows.map((r) => r.grossMm2))),
      murs_m2: m2(walls),
      murs_sans_fenetres_m2:
        whole && walls !== null && windows !== null
          ? m2(Math.max(0, walls - windows * TAKEOFF_RULES.windowAreaCm2 * 100))
          : null,
      plinthes_ml: ml(sum(rows.map((r) => r.skirtingMm))),
      volume_m3: volume === null ? null : r2(volume),
    },
    manque: lacks,
    introuvables: unknown,
    regles:
      "Murs et plinthes : une porte de 0,83 × 2,04 m déduite par pièce. Fenêtres : 1,5 m² chacune, déduites du total de tout le relevé seulement. Plafond = sol.",
  };
}
