/**
 * Actions de « Demander à MENAO » (F-388, ADR 0557) : « passe les chambres en parquet », « mets
 * 69,7 m² au 5.2 », « ajoute trois prises au lot électricité ». Le modèle propose, MENAO montre
 * l'avant et l'après, l'artisan applique : rien ne change sans lui. Tout est contrôlé ici, une
 * première fois quand le modèle propose, une seconde quand l'artisan applique.
 */
import { dpgfUnit, type DpgfUnit } from "./dpgf";
import { findRooms } from "./plan-chat-rooms";
import { type Covered, coveredBy } from "./plan-covered";
import {
  CEILING_FINISHES,
  type CeilingFinish,
  FLOOR_FINISHES,
  type FloorFinish,
  WALL_FINISHES,
  type WallFinish,
} from "./plan-takeoff";

/** Ligne du DPGF, telle qu'elle est aujourd'hui. */
export type ActionLine = {
  id: string;
  /** Rang dans le DPGF : le modèle la désigne par lui (« #12 »). */
  rank: number;
  code: string | null;
  designation: string;
  unit: DpgfUnit | null;
  unitLabel: string | null;
  lot: string | null;
  quantityMilli: number | null;
  unitPriceCents: number | null;
};

export type ActionRoom = {
  id: string;
  name: string;
  level: string | null;
  areaCm2: number | null;
  perimeterMm: number | null;
  heightMm: number | null;
  floor: FloorFinish | null;
  walls: WallFinish | null;
  ceiling: CeilingFinish | null;
  tileHeightMm: number | null;
};

/** Prix d'un ouvrage de la bibliothèque, repris tel quel quand le modèle en cite le code. */
export type ActionPrice = {
  cents: number;
  /** Ouvrage dont vient le prix. */
  reference: string;
  source: "bibliotheque" | "devis" | "menao";
};

export type ActionState = {
  lines: readonly ActionLine[];
  /** Pièces du relevé ; vide quand le dossier n'a pas de plans à lui. */
  rooms: readonly ActionRoom[];
  /** Lots où ajouter un ouvrage : ceux du DPGF, sinon les métiers de l'appel d'offres. */
  lots: readonly { key: string; label: string }[];
  /** Unités possibles d'un ouvrage ajouté ; sans cette liste, toutes. */
  units?: readonly DpgfUnit[];
  /** Prix des ouvrages par code ; le modèle ne retape jamais un prix de la bibliothèque. */
  priceOf?: (code: string) => ActionPrice | null;
};

type PriceOrigin = Pick<ActionPrice, "reference" | "source">;
type LineValues = { quantite_milli: number | null; prix_centimes: number | null };
type RoomValues = {
  surface_cm2: number | null;
  perimetre_mm: number | null;
  hauteur_mm: number | null;
  sol: FloorFinish | null;
  murs: WallFinish | null;
  plafond: CeilingFinish | null;
  faience_mm: number | null;
};

export type ChatAction =
  | {
      type: "poste";
      id: string;
      code: string | null;
      libelle: string;
      unite: string | null;
      avant: LineValues;
      apres: LineValues;
      /** Origine du nouveau prix, quand il vient d'une bibliothèque. */
      origine: PriceOrigin | null;
    }
  | { type: "piece"; id: string; libelle: string; avant: RoomValues; apres: RoomValues }
  | {
      /** Tous les prix d'un lot, ou du DPGF, multipliés : marge, remise, hausse. */
      type: "coefficient";
      /** Lot visé ; null : tout le DPGF. */
      lot: string | null;
      lot_libelle: string | null;
      coefficient: number;
      postes: number;
      avant_centimes: number;
      apres_centimes: number;
    }
  | {
      type: "ajout";
      lot: string;
      lot_libelle: string;
      ouvrages: {
        libelle: string;
        unite: DpgfUnit;
        quantite_milli: number;
        prix_centimes: number | null;
        origine: PriceOrigin | null;
        detail: string | null;
        piece: string | null;
      }[];
    };

export const MAX_CHAT_ACTIONS = 200;
const MAX_ADDED = 100;

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObj) : []);
const given = (v: unknown) => v !== undefined && v !== null && v !== "";
const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null;
const text = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim().slice(0, max) : null;
const plain = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, " ")
    .trim();

function findLine(value: unknown, lines: readonly ActionLine[]): ActionLine | string {
  const said = typeof value === "number" ? `#${value}` : (text(value, 120) ?? "");
  const rank = /^#\s*(\d+)$/.exec(said);
  if (rank) {
    return lines.find((l) => l.rank === Number(rank[1])) ?? `poste ${said} introuvable`;
  }
  const wanted = plain(said);
  const coded = lines.filter((l) => l.code !== null && plain(l.code) === wanted);
  const found = coded.length ? coded : lines.filter((l) => plain(l.designation) === wanted);
  if (found.length > 1) {
    return `plusieurs postes « ${said} » : ${found
      .slice(0, 5)
      .map((l) => `#${l.rank} ${l.designation.slice(0, 40)}`)
      .join(" ; ")}. Précise le numéro #.`;
  }
  return found[0] ?? `poste « ${said} » introuvable : donne son numéro #`;
}

export function findLot(
  value: unknown,
  lots: readonly { key: string; label: string }[],
): { key: string; label: string } | null {
  if (lots.length === 1 && !given(value)) return lots[0] ?? null;
  const wanted = plain(text(value, 300) ?? "");
  if (!wanted) return null;
  return (
    lots.find((l) => plain(l.key) === wanted || plain(l.label) === wanted) ??
    lots.find((l) => plain(l.label).includes(wanted) || wanted.includes(plain(l.label))) ??
    null
  );
}

const oneOf = <T extends string>(all: readonly T[], v: unknown): T | null =>
  all.find((x) => x === v) ?? null;

const roomValues = (r: ActionRoom): RoomValues => ({
  surface_cm2: r.areaCm2,
  perimetre_mm: r.perimeterMm,
  hauteur_mm: r.heightMm,
  sol: r.floor,
  murs: r.walls,
  plafond: r.ceiling,
  faience_mm: r.tileHeightMm,
});
const scaled = (cents: number | null, factor: number) => Math.round((cents ?? 0) * factor);
/** « LOT 03 PEINTRE » d'un DPGF calculé des plans et le métier « Peintre » : le même lot. */
const lotName = (lot: string | null) => plain((lot ?? "").replace(/^LOT\s+\d+\s+/i, ""));
const inLot = (line: ActionLine, lot: string | null) =>
  lot === null || (line.lot ?? "") === lot || lotName(line.lot) === lotName(lot);
const lotLines = <L extends ActionLine>(lines: readonly L[], lot: string | null) =>
  lines.filter((l) => l.unitPriceCents !== null && inLot(l, lot));
const amountOf = (quantityMilli: number | null, cents: number | null) =>
  Math.round(((quantityMilli ?? 0) * (cents ?? 0)) / 1000);
const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Actions demandées par le modèle, rapprochées du dossier : ce qui change vraiment, avec l'avant et
 * l'après. Ce qui ne se trouve pas, ou ne veut rien dire, revient en erreurs claires.
 */
export function resolveChatActions(
  input: unknown,
  state: ActionState,
): { actions: ChatAction[]; errors: string[] } {
  const v = isObj(input) ? input : {};
  const errors: string[] = [];
  const actions: ChatAction[] = [];
  // Prix d'un ouvrage cité par son code, sinon celui que donne l'artisan ; undefined : pas de prix.
  const priced = (item: Record<string, unknown>) => {
    const code = text(item.code_ouvrage, 80);
    const known = code ? (state.priceOf?.(code) ?? null) : null;
    if (code && !known) errors.push(`ouvrage « ${code} » : sans prix, cherche-le d'abord`);
    if (known) {
      return { cents: known.cents, from: { reference: known.reference, source: known.source } };
    }
    return given(item.prix_unitaire_centimes)
      ? { cents: num(item.prix_unitaire_centimes, 0, 100_000_000), from: null }
      : { cents: undefined, from: null };
  };

  for (const item of list(v.postes)) {
    const line = findLine(item.poste, state.lines);
    if (typeof line === "string") {
      errors.push(line);
      continue;
    }
    const quantity = given(item.quantite) ? num(item.quantite, 0, 1_000_000) : undefined;
    const { cents: price, from } = priced(item);
    if (quantity === null || price === null || (quantity === undefined && price === undefined)) {
      errors.push(`poste ${line.code ?? `#${line.rank}`} : quantité ou prix invalide`);
      continue;
    }
    const before = { quantite_milli: line.quantityMilli, prix_centimes: line.unitPriceCents };
    const after = {
      quantite_milli: quantity === undefined ? line.quantityMilli : Math.round(quantity * 1000),
      prix_centimes: price === undefined ? line.unitPriceCents : Math.round(price),
    };
    if (same(before, after)) {
      errors.push(`poste ${line.code ?? `#${line.rank}`} : déjà à cette valeur`);
      continue;
    }
    actions.push({
      type: "poste",
      id: line.id,
      code: line.code,
      libelle: line.designation,
      unite: line.unitLabel ?? line.unit,
      avant: before,
      apres: after,
      origine: from,
    });
  }

  for (const item of list(v.coefficients)) {
    const all = !given(item.lot);
    const lot = all ? null : findLot(item.lot, state.lots);
    const factor = num(item.coefficient, 0.1, 10);
    if (!all && !lot) {
      errors.push(`lot « ${text(item.lot, 80) ?? "?"} » inconnu`);
      continue;
    }
    // Le lot d'un relevé de plans est un métier ; ses lignes portent le nom du métier.
    const key = lot && (state.lines.some((l) => (l.lot ?? "") === lot.key) ? lot.key : lot.label);
    const lines = lotLines(state.lines, key);
    if (factor === null || factor === 1 || lines.length === 0) {
      errors.push(
        lines.length === 0 ? "aucun poste avec un prix à changer" : "coefficient invalide",
      );
      continue;
    }
    actions.push({
      type: "coefficient",
      lot: key,
      lot_libelle: lot?.label ?? null,
      coefficient: factor,
      postes: lines.length,
      avant_centimes: lines.reduce((s, l) => s + amountOf(l.quantityMilli, l.unitPriceCents), 0),
      apres_centimes: lines.reduce(
        (s, l) => s + amountOf(l.quantityMilli, scaled(l.unitPriceCents, factor)),
        0,
      ),
    });
  }

  if (state.rooms.length === 0 && list(v.pieces).length > 0) {
    errors.push("les pièces se changent dans le relevé des plans, pas dans ce DPGF");
  }
  for (const item of state.rooms.length > 0 ? list(v.pieces) : []) {
    const name = text(item.piece, 120);
    if (!name) continue;
    const { rooms, unknown } = findRooms(state.rooms, [name], text(item.niveau, 80));
    if (rooms.length === 0) {
      errors.push(`pièce introuvable : ${unknown.join(", ") || name}`);
      continue;
    }
    const measured = given(item.surface_m2) || given(item.perimetre_m) || given(item.hauteur_m);
    if (rooms.length > 1 && (given(item.surface_m2) || given(item.perimetre_m))) {
      errors.push(
        `« ${name} » désigne ${rooms.length} pièces : une mesure se donne pièce par pièce`,
      );
      continue;
    }
    const area = given(item.surface_m2) ? num(item.surface_m2, 0.1, 100_000) : undefined;
    const perimeter = given(item.perimetre_m) ? num(item.perimetre_m, 0.5, 10_000) : undefined;
    const height = given(item.hauteur_m) ? num(item.hauteur_m, 1.5, 20) : undefined;
    const tile = given(item.hauteur_faience_m) ? num(item.hauteur_faience_m, 0.1, 5) : undefined;
    const floor = given(item.sol) ? oneOf(FLOOR_FINISHES, item.sol) : undefined;
    const walls = given(item.murs) ? oneOf(WALL_FINISHES, item.murs) : undefined;
    const ceiling = given(item.plafond) ? oneOf(CEILING_FINISHES, item.plafond) : undefined;
    if ([area, perimeter, height, tile, floor, walls, ceiling].some((x) => x === null)) {
      errors.push(`${name} : valeur invalide`);
      continue;
    }
    const finished = [floor, walls, ceiling, tile].some((x) => x !== undefined);
    if (!measured && !finished) continue;
    let changed = false;
    for (const room of rooms) {
      const before = roomValues(room);
      // Une hauteur de faïence dit que les murs sont en faïence.
      const wall = walls ?? (tile === undefined ? room.walls : "faience");
      const after: RoomValues = {
        surface_cm2: area === undefined ? room.areaCm2 : Math.round((area ?? 0) * 10_000),
        perimetre_mm:
          perimeter === undefined ? room.perimeterMm : Math.round((perimeter ?? 0) * 1000),
        hauteur_mm: height === undefined ? room.heightMm : Math.round((height ?? 0) * 1000),
        sol: floor ?? room.floor,
        murs: wall,
        plafond: ceiling ?? room.ceiling,
        faience_mm:
          wall !== "faience" ? null : tile ? Math.round(tile * 1000) : (room.tileHeightMm ?? 2100),
      };
      if (same(before, after)) continue;
      changed = true;
      actions.push({
        type: "piece",
        id: room.id,
        libelle: room.level ? `${room.name} (${room.level})` : room.name,
        avant: before,
        apres: after,
      });
    }
    if (!changed) errors.push(`${name} : déjà ainsi`);
  }

  for (const item of list(v.ajouts)) {
    const lot = findLot(item.lot, state.lots);
    if (!lot) {
      errors.push(
        `lot « ${text(item.lot, 80) ?? "?"} » inconnu. Lots : ${state.lots.map((l) => l.label).join(" ; ") || "aucun"}`,
      );
      continue;
    }
    const works = list(item.ouvrages).flatMap((w) => {
      const name = text(w.designation, 500);
      const unit = dpgfUnit(typeof w.unite === "string" ? w.unite : undefined);
      const quantity = num(w.quantite, 0.001, 1_000_000);
      const { cents, from } = priced(w);
      const price = cents ?? null;
      if (!name || !unit || quantity === null) {
        errors.push(`ajout « ${name ?? "?"} » : désignation, unité ou quantité invalide`);
        return [];
      }
      if (state.units && !state.units.includes(unit)) {
        errors.push(`ajout « ${name} » : ce DPGF compte en ${state.units.join(", ")}`);
        return [];
      }
      return [
        {
          libelle: name,
          unite: unit,
          quantite_milli: Math.round(quantity * 1000),
          prix_centimes: price === null ? null : Math.round(price),
          origine: from,
          detail: text(w.detail, 300),
          piece: text(w.piece, 80),
        },
      ];
    });
    if (works.length > 0) {
      actions.push({
        type: "ajout",
        lot: lot.key,
        lot_libelle: lot.label,
        ouvrages: works.slice(0, MAX_ADDED),
      });
    }
  }
  if (actions.length > MAX_CHAT_ACTIONS) errors.push(`${MAX_CHAT_ACTIONS} changements au plus`);
  return { actions: actions.slice(0, MAX_CHAT_ACTIONS), errors };
}

const targetOf = (action: ChatAction) =>
  action.type === "poste" || action.type === "piece"
    ? `${action.type}:${action.id}`
    : `${action.type}:${action.lot ?? ""}`;

/**
 * Changements préparés en plusieurs fois : le même poste, la même pièce ou le même ouvrage ajouté
 * prend sa dernière valeur, le reste s'ajoute.
 */
export function mergeChatActions(
  before: readonly ChatAction[],
  next: readonly ChatAction[],
): ChatAction[] {
  const merged = new Map(before.map((a) => [targetOf(a), a]));
  for (const action of next) {
    const key = targetOf(action);
    const old = merged.get(key);
    if (old?.type === "ajout" && action.type === "ajout") {
      const again = (w: (typeof old.ouvrages)[number]) =>
        action.ouvrages.some((x) => x.libelle === w.libelle && x.piece === w.piece);
      merged.set(key, {
        ...action,
        ouvrages: [...old.ouvrages.filter((w) => !again(w)), ...action.ouvrages].slice(
          0,
          MAX_ADDED,
        ),
      });
    } else merged.set(key, action);
  }
  return [...merged.values()].slice(0, MAX_CHAT_ACTIONS);
}

const FINISH_KEYS = ["sol", "murs", "plafond", "faience_mm"] as const;
const MEASURE_KEYS = ["surface_cm2", "perimetre_mm", "hauteur_mm"] as const;

type PriceFrom = { priceSource: ActionPrice["source"] | null; priceReference: string | null };
const priceFrom = (origin: PriceOrigin | null): PriceFrom => ({
  priceSource: origin?.source ?? null,
  priceReference: origin?.reference ?? null,
});

/** Ce qu'il faut enregistrer pour des actions choisies, sur le dossier d'aujourd'hui. */
export type ChatChanges = {
  lines: ({
    id: string;
    quantityMilli: number | null;
    unitPriceHtCents: number | null;
  } & PriceFrom)[];
  finishes: {
    id: string;
    floor: FloorFinish;
    walls: WallFinish;
    ceiling: CeilingFinish;
    tileHeightMm: number | null;
  }[];
  /** Pièces dont une mesure change : la nouvelle valeur seulement. */
  measures: {
    id: string;
    areaCm2: number | null;
    perimeterMm: number | null;
    heightMm: number | null;
  }[];
  added: ({
    lot: string;
    /** Sans la pièce, dite à part. */
    name: string;
    designation: string;
    unit: DpgfUnit;
    quantityMilli: number;
    unitPriceHtCents: number | null;
    detail: string | null;
    room: string | null;
  } & PriceFrom)[];
  /** Postes ou pièces qui n'existent plus. */
  gone: string[];
};

/**
 * Traduit les actions en enregistrements. Seul ce que l'action change est repris : une valeur
 * modifiée entre-temps par l'artisan à côté reste la sienne.
 */
export function chatChanges(
  actions: readonly ChatAction[],
  state: Pick<ActionState, "lines" | "rooms">,
): ChatChanges {
  const changes: ChatChanges = { lines: [], finishes: [], measures: [], added: [], gone: [] };
  const lines = new Map(state.lines.map((l) => [l.id, l]));
  // Un poste changé puis multiplié : le second changement part du premier.
  const changed = new Map<string, ChatChanges["lines"][number]>();
  const rooms = new Map(state.rooms.map((r) => [r.id, r]));
  for (const action of actions) {
    if (action.type === "ajout") {
      for (const w of action.ouvrages) {
        changes.added.push({
          lot: action.lot,
          name: w.libelle,
          designation: w.piece ? `${w.libelle} — ${w.piece}`.slice(0, 500) : w.libelle,
          unit: w.unite,
          quantityMilli: w.quantite_milli,
          unitPriceHtCents: w.prix_centimes,
          detail: w.detail,
          room: w.piece,
          ...priceFrom(w.origine),
        });
      }
      continue;
    }
    if (action.type === "poste") {
      const line = lines.get(action.id);
      if (!line) {
        changes.gone.push(action.libelle);
        continue;
      }
      const { avant, apres } = action;
      changed.set(line.id, {
        id: line.id,
        quantityMilli:
          avant.quantite_milli === apres.quantite_milli ? line.quantityMilli : apres.quantite_milli,
        unitPriceHtCents:
          avant.prix_centimes === apres.prix_centimes ? line.unitPriceCents : apres.prix_centimes,
        ...priceFrom(action.origine),
      });
      continue;
    }
    if (action.type === "coefficient") {
      const priced = state.lines.filter(
        (l) =>
          (changed.get(l.id)?.unitPriceHtCents ?? l.unitPriceCents) !== null &&
          inLot(l, action.lot),
      );
      if (priced.length === 0) changes.gone.push(action.lot_libelle ?? "DPGF");
      for (const line of priced) {
        const now = changed.get(line.id);
        changed.set(line.id, {
          id: line.id,
          quantityMilli: now ? now.quantityMilli : line.quantityMilli,
          unitPriceHtCents: scaled(
            now?.unitPriceHtCents ?? line.unitPriceCents,
            action.coefficient,
          ),
          ...priceFrom(null),
        });
      }
      continue;
    }
    const room = rooms.get(action.id);
    if (!room) {
      changes.gone.push(action.libelle);
      continue;
    }
    const now = roomValues(room);
    const next = { ...now };
    const take = <K extends keyof RoomValues>(key: K) => {
      if (action.avant[key] !== action.apres[key]) next[key] = action.apres[key];
    };
    [...FINISH_KEYS, ...MEASURE_KEYS].forEach(take);
    if (FINISH_KEYS.some((k) => action.avant[k] !== action.apres[k])) {
      changes.finishes.push({
        id: room.id,
        floor: next.sol ?? "aucun",
        walls: next.murs ?? "aucun",
        ceiling: next.plafond ?? "aucun",
        tileHeightMm: next.murs === "faience" ? (next.faience_mm ?? 2100) : null,
      });
    }
    if (MEASURE_KEYS.some((k) => action.avant[k] !== action.apres[k])) {
      changes.measures.push({
        id: room.id,
        areaCm2: next.surface_cm2,
        perimeterMm: next.perimetre_mm,
        heightMm: next.hauteur_mm,
      });
    }
  }
  changes.lines.push(...changed.values());
  return changes;
}

/**
 * Ce que les changements ajoutent au total HT du DPGF. Null quand il faut le recalculer : une pièce
 * change, un ouvrage y remplace un revêtement, ou un coefficient passe après un autre changement.
 */
export function chatActionsDelta(actions: readonly ChatAction[]): number | null {
  if (actions.some((a) => a.type === "piece")) return null;
  // Un sol ou une faïence posés dans une pièce y remplacent le revêtement prévu.
  const replaces = (w: { libelle: string; piece: string | null }) =>
    w.piece !== null && ["sol", "faience"].some((x) => coveredBy(w.libelle).has(x as Covered));
  if (actions.some((a) => a.type === "ajout" && a.ouvrages.some(replaces))) return null;
  if (actions.length > 1 && actions.some((a) => a.type === "coefficient")) return null;
  return actions.reduce((sum, a) => {
    if (a.type === "coefficient") return sum + a.apres_centimes - a.avant_centimes;
    if (a.type === "ajout") {
      return a.ouvrages.reduce((s, w) => s + amountOf(w.quantite_milli, w.prix_centimes), sum);
    }
    if (a.type !== "poste") return sum;
    return (
      sum +
      amountOf(a.apres.quantite_milli, a.apres.prix_centimes) -
      amountOf(a.avant.quantite_milli, a.avant.prix_centimes)
    );
  }, 0);
}

/** Une action en une phrase, pour le modèle et pour relire la conversation. */
export function describeChatAction(action: ChatAction): string {
  const n = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 4 });
  const change = (label: string, a: string, b: string) => (a === b ? null : `${label} ${a} → ${b}`);
  if (action.type === "poste") {
    const q = (v: number | null) => (v === null ? "vide" : `${n(v / 1000)} ${action.unite ?? ""}`);
    const p = (v: number | null) => (v === null ? "sans prix" : `${n(v / 100)} €`);
    return `${action.code ? `${action.code} ` : ""}${action.libelle} : ${[
      change(
        "quantité",
        q(action.avant.quantite_milli).trim(),
        q(action.apres.quantite_milli).trim(),
      ),
      change("prix", p(action.avant.prix_centimes), p(action.apres.prix_centimes)),
    ]
      .filter(Boolean)
      .join(", ")}`;
  }
  if (action.type === "coefficient") {
    const e = (cents: number) => `${n(cents / 100)} €`;
    return `Prix ${action.lot_libelle ? `du lot ${action.lot_libelle}` : "de tout le DPGF"} × ${n(action.coefficient)} : ${action.postes} postes, ${e(action.avant_centimes)} → ${e(action.apres_centimes)}`;
  }
  if (action.type === "ajout") {
    return `Ajout au lot ${action.lot_libelle} : ${action.ouvrages
      .map((w) => `${w.libelle} ${n(w.quantite_milli / 1000)} ${w.unite}`)
      .join(" ; ")}`;
  }
  const { avant: a, apres: b } = action;
  const m = (v: number | null, by: number, unit: string) =>
    v === null ? "vide" : `${n(v / by)} ${unit}`;
  return `${action.libelle} : ${[
    change("sol", a.sol ?? "vide", b.sol ?? "vide"),
    change("murs", a.murs ?? "vide", b.murs ?? "vide"),
    change("plafond", a.plafond ?? "vide", b.plafond ?? "vide"),
    change("faïence", m(a.faience_mm, 1000, "m"), m(b.faience_mm, 1000, "m")),
    change("surface", m(a.surface_cm2, 10_000, "m²"), m(b.surface_cm2, 10_000, "m²")),
    change("périmètre", m(a.perimetre_mm, 1000, "ml"), m(b.perimetre_mm, 1000, "ml")),
    change("hauteur", m(a.hauteur_mm, 1000, "m"), m(b.hauteur_mm, 1000, "m")),
  ]
    .filter(Boolean)
    .join(", ")}`;
}
