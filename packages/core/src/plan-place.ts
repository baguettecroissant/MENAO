// Endroit dont parle une ligne de DPGF (F-387, ADR 0556) : « Carrelage RDC », « Peinture des murs,
// chambres », ou un titre « Étage » au-dessus. La ligne ne se compare alors qu'à ces pièces-là.
import type { TakeoffRoom } from "./plan-takeoff";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+-]+/g, " ")
    .trim();
/** « Y compris le palier », « hors pièces humides » : pas l'endroit de la ligne. */
const ASIDE = /(^| )(y compris|compris|incluant|inclus|avec|sauf|hors|depuis|vers) .*$/;

const ORDINALS: readonly [RegExp, string][] = [
  [/\bpremier etage\b/, "1"],
  [/\b(second|deuxieme) etage\b/, "2"],
  [/\btroisieme etage\b/, "3"],
];

/** Niveaux nommés : « 0 » pour le rez-de-chaussée, « 1 », « -1 », « combles », ou « etage ». */
function levelsOf(text: string): string[] {
  const s = plain(text).replace(ASIDE, " ");
  const found = new Set<string>();
  if (/\b(rdc|rch|rdj|rez de (chaussee|jardin)|rez-de-(chaussee|jardin)|r ?\+ ?0)\b/.test(s))
    found.add("0");
  for (const m of s.matchAll(/\br ?([+-]) ?([1-9])\b/g))
    found.add(`${m[1] === "-" ? "-" : ""}${m[2]}`);
  for (const m of s.matchAll(/\b([1-9]) ?(?:er|ere|e|eme|nd|nde) etage\b/g)) found.add(m[1] ?? "");
  for (const m of s.matchAll(/\betage ([1-9])\b/g)) found.add(m[1] ?? "");
  for (const [pattern, level] of ORDINALS) if (pattern.test(s)) found.add(level);
  if (/\bsous[ -]sols?\b/.test(s) && ![...found].some((l) => l.startsWith("-"))) found.add("-1");
  if (/\b(combles?|grenier)\b/.test(s)) found.add("combles");
  if (/\betages?\b/.test(s) && ![...found].some((l) => /^[1-9]$/.test(l))) found.add("etage");
  return [...found];
}

const upstairs = (level: string) => /^[1-9]$/.test(level) || level === "combles";
const sameLevel = (wanted: string, level: string) =>
  wanted === level ||
  (wanted === "etage" && upstairs(level)) ||
  // « Étage » tout court sur les plans : la maison n'en a qu'un.
  (level === "etage" && wanted === "1");

type RoomRule = { said: RegExp; is: (name: string, room: TakeoffRoom) => boolean };
const named =
  (pattern: RegExp): RoomRule["is"] =>
  (name) =>
    pattern.test(name);
const same = (pattern: RegExp): RoomRule => ({ said: pattern, is: named(pattern) });

/** Pièces telles qu'elles s'écrivent dans un DPGF et sur un plan. */
const ROOM_RULES: readonly RoomRule[] = [
  same(/\b(cuisines?|kitchenettes?)\b/),
  same(/\b(sejours?|salons?|salles? a manger)\b/),
  { said: /\bpieces? de vie\b/, is: named(/\b(cuisine|kitchenette|sejour|salon|salle a manger)/) },
  same(/\b(sdb|sde|salles? de (bains?|douches?)|salles? d eau)\b/),
  same(/\b(wc|toilettes?|sanitaires?)\b/),
  same(/\b(halls?|entrees?|vestibules?)\b/),
  same(/\b(degagements?|dgt|couloirs?|paliers?)\b/),
  {
    said: /\bcirculations?\b/,
    is: named(/\b(circulation|degagement|dgt|couloir|palier|hall|entree)/),
  },
  same(/\b(bureaux?)\b/),
  same(/\b(garages?)\b/),
  same(/\b(celliers?|buanderies?|lingeries?)\b/),
  same(/\b(dressings?)\b/),
  { said: /\b(pieces?|locaux) humides?\b/, is: (_, room) => room.wet },
  { said: /\b(pieces?|locaux) sec(s|hes?)\b/, is: (_, room) => !room.wet },
];

/**
 * Chambres : « chambre 2 » n'est que la deuxième, « chambres » les prend toutes ; toutes aussi quand
 * les plans ne les numérotent pas.
 */
function bedrooms(text: string, rooms: readonly TakeoffRoom[]): RoomRule[] {
  const numbers = [...text.matchAll(/\b(?:chambres?|ch) ?([1-9])\b/g)].map((m) => m[1]);
  if (numbers.length > 0 && rooms.some((r) => /\b(chambre|ch) ?[1-9]\b/.test(plain(r.name)))) {
    const pattern = new RegExp(`\\b(chambre|ch) ?(${numbers.join("|")})\\b`);
    return [{ said: pattern, is: named(pattern) }];
  }
  return /\bchambres?\b/.test(text)
    ? [{ said: /\bchambres?\b/, is: named(/\b(chambres?|ch|suite|dortoir)\b/) }]
    : [];
}

function roomRules(text: string, rooms: readonly TakeoffRoom[]): RoomRule[] {
  const s = plain(text).replace(ASIDE, " ").replace(/[+-]/g, " ");
  return [...ROOM_RULES.filter((r) => r.said.test(s)), ...bedrooms(s, rooms)];
}

/**
 * Pièces des plans dont parle une ligne ; null quand elle ne nomme aucun endroit. Vide : l'endroit
 * n'est pas sur ces plans. `heading` : titre au-dessus de la ligne, pour ce qu'elle ne dit pas.
 * `levelsOnly` : pour un appareil, « lavabo de salle de bains » ne dit pas où il est compté.
 */
export function roomsOfPlace(
  designation: string,
  heading: string | null,
  rooms: readonly TakeoffRoom[],
  levelsOnly = false,
): readonly TakeoffRoom[] | null {
  const own = levelsOf(designation);
  const levels = own.length > 0 ? own : levelsOf(heading ?? "");
  const said = levelsOnly ? [] : roomRules(designation, rooms);
  const rules = levelsOnly || said.length > 0 ? said : roomRules(heading ?? "", rooms);
  const roomLevels = new Map(rooms.map((r) => [r, levelsOf(r.level ?? "")]));
  // Plans sans niveau écrit : ils n'en montrent le plus souvent qu'un, rien à restreindre.
  const byLevel = levels.length > 0 && [...roomLevels.values()].some((l) => l.length > 0);
  if (!byLevel && rules.length === 0) return null;
  return rooms.filter((room) => {
    const at = roomLevels.get(room) ?? [];
    if (byLevel && !levels.some((w) => at.some((l) => sameLevel(w, l)))) return false;
    const name = plain(room.name).replace(/[+-]/g, " ");
    return rules.length === 0 || rules.some((r) => r.is(name, room));
  });
}

type HeadedLine = {
  kind: "titre" | "poste";
  code: string | null;
  designation: string;
  lot: string | null;
};

/**
 * Titre au-dessus de chaque ligne. Un titre plus profond (« 3.1.2 » sous « 3.1 ») garde celui
 * d'avant ; au même rang, ou sans numéro, il le remplace.
 */
export function headingsOf(lines: readonly HeadedLine[]): (string | null)[] {
  const depth = (code: string | null) => (code ? code.split(/[.\s]+/).filter(Boolean).length : 0);
  let open: { depth: number; text: string }[] = [];
  let lot: string | null = null;
  return lines.map((line) => {
    if (line.lot !== lot) {
      lot = line.lot;
      open = [];
    }
    if (line.kind === "titre") {
      const at = depth(line.code);
      open = [
        ...open.filter((h) => h.depth > 0 && h.depth < at),
        { depth: at, text: line.designation },
      ];
      return null;
    }
    // Le titre le plus proche d'abord : c'est lui qui dit l'endroit s'il en nomme un.
    return open.length ? open.map((h) => h.text).join(" / ") : null;
  });
}
