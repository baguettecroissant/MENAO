// Dossier de plans qui se complète (F-392, ADR 0561) : ce qu'un plan ajouté après coup apporte au
// relevé, ce qu'il change, et les pages encore à lire en détail. Rien n'est écrasé : une surface
// déjà au relevé reste, et la nouvelle est proposée à l'artisan. Aucun import : ce fichier est aussi
// lu par Deno (tender-sheet).

/** Pages lues en détail (notes, symboles) par passage de la fonction, qui a 150 s au plus. */
export const PLAN_PAGES_PER_PASS = 6;
/** Pages lues en détail par dossier : au-delà, elles sont dites « pas lues en détail ». */
export const MAX_DETAILED_PAGES = 30;
/** Tracés gardés par dossier, tous passages confondus. */
export const MAX_KEPT_TRACES = 12;

const key = (text: string | null | undefined) =>
  (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+-]+/g, " ")
    .trim();
const nameKey = (name: string | null | undefined) =>
  key(name)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Étages nommés dans un texte (« Sols RDC et R+1 » → « 0 », « 1 »), sans répétition. */
export function levelsIn(text: string | null | undefined): string[] {
  const words = key(text);
  const found: { at: number; level: string }[] = [];
  const add = (pattern: RegExp, level: (m: RegExpExecArray) => string) => {
    for (const m of words.matchAll(pattern)) found.push({ at: m.index, level: level(m) });
  };
  add(/\br ?\+ ?(\d{1,2})\b/g, (m) => String(Number(m[1])));
  add(/\br ?- ?(\d)\b/g, (m) => `-${m[1]}`);
  add(/\brdc\b|\brez[ -]de[ -]chaussee/g, () => "0");
  add(/\bsous[ -]?sol(?: ?(\d))?/g, (m) => `-${m[1] ?? 1}`);
  add(/\b(\d{1,2}) ?(?:er|ere|e|eme|nd|nde)? ?etage/g, (m) => String(Number(m[1])));
  add(/\betage ?(\d{1,2})\b/g, (m) => String(Number(m[1])));
  add(/\bpremier etage/g, () => "1");
  add(/\b(?:deuxieme|second) etage/g, () => "2");
  return [...new Set(found.sort((a, b) => a.at - b.at).map((f) => f.level))];
}

/**
 * Niveau ramené à l'essentiel, pour rapprocher deux plans : « RDC » et « Rez-de-chaussée » donnent
 * « 0 », « R+1 », « 1er étage » et « Étage » donnent « 1 », « Sous-sol » donne « -1 ».
 */
export function planLevelKey(level: string | null | undefined): string | null {
  const text = key(level);
  if (!text) return null;
  const named = levelsIn(text)[0];
  if (named !== undefined) return named;
  const numbered = /^(?:plan )?(?:niveau|niv|n) ?(-?\d{1,2})$/.exec(text);
  if (numbered) return String(Number(numbered[1]));
  return text === "etage" ? "1" : text;
}

const sameLevel = (a: string | null, b: string | null) => a === null || b === null || a === b;

// ---------------------------------------------------------------------------------------------
// Pièces
// ---------------------------------------------------------------------------------------------

export type RoomOnFile = {
  id: string;
  level: string | null;
  name: string;
  areaCm2: number | null;
  perimeterMm: number | null;
  heightMm: number | null;
  file: number | null;
  page: number | null;
};
export type RoomRead = Omit<RoomOnFile, "id">;

/** Mesures qui manquaient au relevé et que le plan ajouté donne. */
export type RoomFill = {
  id: string;
  areaCm2: number | null;
  perimeterMm: number | null;
  heightMm: number | null;
};
/** Ce que le plan ajouté dit d'autre d'une pièce ; surface null : elle n'y est plus. */
export type RoomRevision = {
  id: string;
  areaCm2: number | null;
  perimeterMm: number | null;
  file: number | null;
  page: number | null;
};

/** Deux surfaces écrites pour la même pièce se valent à 1 % ou 0,1 m² près (arrondis). */
const sameArea = (a: number, b: number) => Math.abs(a - b) <= Math.max(1000, Math.max(a, b) / 100);

/**
 * Pièces d'un plan ajouté, comparées au relevé. Même nom et même niveau (ou niveau inconnu) : c'est
 * la même pièce. Elle garde sa surface ; ce qui manquait est rempli, une surface différente est
 * proposée (`revisions`). Les autres pièces sont nouvelles. Quand le plan ajouté est une nouvelle
 * version d'une page déjà lue (au moins la moitié de ses pièces, avec au moins un changement), les
 * pièces de cette page qu'il ne montre plus sont signalées.
 */
export function mergeAddedRooms<T extends RoomRead>(
  current: readonly RoomOnFile[],
  added: readonly T[],
): { rooms: T[]; fills: RoomFill[]; revisions: RoomRevision[] } {
  const pairs: { at: number; to: number; gap: number }[] = [];
  added.forEach((room, at) => {
    const name = nameKey(room.name);
    const level = planLevelKey(room.level);
    current.forEach((known, to) => {
      if (nameKey(known.name) !== name || !sameLevel(planLevelKey(known.level), level)) return;
      const both = room.areaCm2 !== null && known.areaCm2 !== null;
      // Niveaux écrits et égaux d'abord, puis la surface la plus proche, puis l'ordre de lecture.
      const doubt = planLevelKey(known.level) === level ? 0 : 1e12;
      const gap = both ? Math.abs((room.areaCm2 ?? 0) - (known.areaCm2 ?? 0)) : 1e10;
      pairs.push({ at, to, gap: doubt + gap });
    });
  });
  pairs.sort((a, b) => a.gap - b.gap || a.at - b.at || a.to - b.to);
  const match = new Map<number, number>();
  const taken = new Set<number>();
  for (const { at, to } of pairs) {
    if (match.has(at) || taken.has(to)) continue;
    match.set(at, to);
    taken.add(to);
  }

  const rooms: T[] = [];
  const fills: RoomFill[] = [];
  const revisions: RoomRevision[] = [];
  added.forEach((room, at) => {
    const known = current[match.get(at) ?? -1];
    if (!known) {
      rooms.push(room);
      return;
    }
    if (known.areaCm2 !== null && room.areaCm2 !== null && !sameArea(known.areaCm2, room.areaCm2)) {
      revisions.push({
        id: known.id,
        areaCm2: room.areaCm2,
        perimeterMm: room.perimeterMm,
        file: room.file,
        page: room.page,
      });
      return;
    }
    const fill = {
      id: known.id,
      areaCm2: known.areaCm2 === null ? room.areaCm2 : null,
      perimeterMm: known.perimeterMm === null ? room.perimeterMm : null,
      heightMm: known.heightMm === null ? room.heightMm : null,
    };
    if (fill.areaCm2 !== null || fill.perimeterMm !== null || fill.heightMm !== null) {
      fills.push(fill);
    }
  });

  // Pages déjà lues dont une page ajoutée est une nouvelle version.
  const pageOf = (r: RoomRead) => (r.file === null ? null : `${r.file}:${r.page ?? 1}`);
  for (const page of new Set(added.map(pageOf))) {
    if (page === null) continue;
    const onPage = added.flatMap((room, at) => (pageOf(room) === page ? [{ room, at }] : []));
    const known = new Map<string, number[]>();
    for (const { at } of onPage) {
      const to = match.get(at);
      const before = to === undefined ? null : pageOf(current[to] as RoomOnFile);
      if (to !== undefined && before !== null)
        known.set(before, [...(known.get(before) ?? []), to]);
    }
    for (const [before, matched] of known) {
      const all = current.flatMap((room, to) => (pageOf(room) === before ? [to] : []));
      const changed = onPage.some(
        ({ at }) =>
          match.get(at) === undefined ||
          revisions.some((r) => r.id === current[match.get(at) ?? -1]?.id),
      );
      if (!changed || matched.length < 2 || matched.length * 2 < all.length) continue;
      const place = onPage[0]?.room;
      for (const to of all) {
        const gone = current[to];
        if (!gone || taken.has(to)) continue;
        // Un même plan peut montrer deux étages : seul celui de la page ajoutée est concerné.
        const level = planLevelKey(gone.level);
        if (!onPage.some(({ room }) => sameLevel(planLevelKey(room.level), level))) continue;
        revisions.push({
          id: gone.id,
          areaCm2: null,
          perimeterMm: null,
          file: place?.file ?? null,
          page: place?.page ?? null,
        });
      }
    }
  }
  return { rooms, fills, revisions };
}

/** Pièces déjà relevées, dites au modèle avec un plan ajouté : il reprend les mêmes noms. */
export function knownRoomsText(rooms: readonly Pick<RoomOnFile, "level" | "name">[]): string {
  const levels = new Map<string, string[]>();
  for (const room of rooms) {
    const level = room.level?.trim() ?? "";
    levels.set(level, [...(levels.get(level) ?? []), room.name]);
  }
  return [...levels]
    .map(([level, names]) => `${level ? `${level} : ` : ""}${names.join(", ")}`)
    .join(" ; ")
    .slice(0, 6000);
}

// ---------------------------------------------------------------------------------------------
// Ouvrages
// ---------------------------------------------------------------------------------------------

export type WorkOnFile = {
  id: string;
  name: string;
  quantityMilli: number | null;
  trade: string | null;
  room: string | null;
  removal: boolean;
};
export type WorkRead = {
  name: string;
  quantityMilli: number | null;
  trade: string | null;
  file: number | null;
  page: number | null;
  room?: string | null;
  removal?: boolean;
  /** « unite » : une unité par note, rien d'écrit ; « calcul » d'une pièce : suit sa surface. */
  source?: string;
};
export type WorkRevision = {
  id: string;
  quantityMilli: number;
  file: number | null;
  page: number | null;
};

const MARK = /^([A-Za-z]{1,4}[- ]?\d{1,3}[A-Za-z]?) · /;
/** Un ouvrage se reconnaît à son nom, sa pièce et sa dépose ; une menuiserie, à son repère. */
function workKey(work: { name: string; room?: string | null; removal?: boolean }): string {
  const mark = MARK.exec(work.name)?.[1];
  const removal = work.removal ? "depose" : "";
  if (mark) return [removal, "repere", nameKey(mark).replace(/ /g, "")].join("|");
  return [removal, nameKey(work.name), nameKey(work.room)].join("|");
}

/**
 * Ouvrages d'une nouvelle lecture, comparés à ceux du relevé : le même ouvrage n'est pas ajouté deux
 * fois ; écrit avec une autre quantité, elle est proposée.
 */
export function mergeAddedWorks<T extends WorkRead>(
  current: readonly WorkOnFile[],
  added: readonly T[],
): { works: T[]; revisions: WorkRevision[] } {
  const known = new Map<string, WorkOnFile>();
  for (const work of current) if (!known.has(workKey(work))) known.set(workKey(work), work);
  const seen = new Set<string>();
  const works: T[] = [];
  const revisions: WorkRevision[] = [];
  for (const work of added) {
    const id = workKey(work);
    // Deux métiers peuvent avoir chacun leur ligne du même nom (« Nettoyage »).
    if (seen.has(`${id}|${work.trade}`)) continue;
    seen.add(`${id}|${work.trade}`);
    const same = known.get(id);
    if (!same) {
      works.push(work);
      continue;
    }
    const read = work.source !== "unite" && !(work.source === "calcul" && work.room);
    const [before, after] = [same.quantityMilli, read ? work.quantityMilli : null];
    if (after !== null && (before === null || Math.abs(after - before) * 100 > before)) {
      revisions.push({ id: same.id, quantityMilli: after, file: work.file, page: work.page });
    }
  }
  return { works, revisions };
}

// ---------------------------------------------------------------------------------------------
// Éléments comptés
// ---------------------------------------------------------------------------------------------

type Counts = Readonly<Record<string, number | null | undefined>>;

/**
 * Éléments comptés après un plan ajouté : un étage de plus s'ajoute au compte ; un plan du même
 * étage ne remplit que ce qui manquait.
 */
export function mergeAddedCounts(
  current: Counts,
  added: Counts,
  newLevel: boolean,
): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const name of new Set([...Object.keys(current), ...Object.keys(added)])) {
    const [before, more] = [current[name] ?? null, added[name] ?? null];
    out[name] =
      before === null || more === null ? (before ?? more) : newLevel ? before + more : before;
  }
  return out;
}

/** Vrai si une pièce du plan ajouté est à un étage que le relevé n'a pas. */
export function addsLevel(
  current: readonly { level: string | null }[],
  added: readonly { level: string | null }[],
): boolean {
  const known = new Set(current.map((r) => planLevelKey(r.level)));
  if (known.has(null) || known.size === 0) return false;
  return added.some((r) => r.level !== null && !known.has(planLevelKey(r.level)));
}

/** Étages dont les pièces sont dessinées sur chaque page (« 1:3 » → « 0 »). */
export function pageLevels(
  rooms: readonly { level: string | null; file: number | null; page: number | null }[],
): (file: number, page: number) => string[] {
  const levels = new Map<string, Set<string>>();
  for (const room of rooms) {
    const level = planLevelKey(room.level);
    if (level === null || room.file === null) continue;
    const at = `${room.file}:${room.page ?? 1}`;
    levels.set(at, (levels.get(at) ?? new Set()).add(level));
  }
  return (file, page) => [...(levels.get(`${file}:${page}`) ?? [])].sort();
}

/**
 * Compte d'un appareil sur tout le projet : les plans d'un même étage le répètent, donc le plus
 * complet compte ; les étages s'additionnent. Une page dont l'étage est inconnu ne s'ajoute à rien.
 */
export function countAcrossLevels(
  pages: readonly { levels: readonly string[]; count: number }[],
): number {
  const single = new Map<string, number>();
  for (const page of pages) {
    const level = page.levels.length === 1 ? page.levels[0] : undefined;
    if (level !== undefined) single.set(level, Math.max(single.get(level) ?? 0, page.count));
  }
  const without = (levels: readonly string[]) =>
    [...single].reduce((sum, [level, n]) => (levels.includes(level) ? sum : sum + n), 0);
  let best = without([]);
  for (const page of pages) {
    if (page.levels.length === 1) continue;
    best = Math.max(best, page.count + (page.levels.length > 1 ? without(page.levels) : 0));
  }
  return best;
}

/** Éléments comptés sur tout le projet, à partir de ceux de chaque page ; rien de nul. */
export function countsAcrossLevels(
  pages: readonly { levels: readonly string[]; counts: Counts }[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const name of new Set(pages.flatMap((p) => Object.keys(p.counts)))) {
    const n = countAcrossLevels(
      pages.map((p) => ({ levels: p.levels, count: p.counts[name] ?? 0 })),
    );
    if (n > 0) out[name] = n;
  }
  return out;
}

/**
 * Éléments comptés mis à jour après un passage : un compte vide, ou égal à celui que MENAO avait
 * calculé avant, suit le nouveau calcul ; un compte corrigé par l'artisan reste.
 */
export function followCounts(current: Counts, before: Counts, after: Counts) {
  const out: Record<string, number | null> = {};
  for (const name of new Set([...Object.keys(current), ...Object.keys(after)])) {
    const now = current[name] ?? null;
    const next = after[name] ?? null;
    out[name] = next && (!now || now === (before[name] ?? null)) ? next : now;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Pages lues, pages à lire
// ---------------------------------------------------------------------------------------------

export type PlanPagePlace = { file: number; page: number };
type FileWithPages = {
  kind: string;
  pages?: readonly { page: number }[];
  /** Pages du PDF, y compris celles que le navigateur n'a pas rendues en images. */
  pageCount?: number | null;
};

const samePlace = (a: PlanPagePlace, b: PlanPagePlace) => a.file === b.file && a.page === b.page;

/** Pages que MENAO peut lire en détail : les photos, et les pages de PDF rendues en images. */
export function planPagePlaces(files: readonly FileWithPages[]): PlanPagePlace[] {
  return files.flatMap((f, i) =>
    f.kind === "pdf"
      ? (f.pages ?? []).map((p) => ({ file: i + 1, page: p.page }))
      : [{ file: i + 1, page: 1 }],
  );
}

/**
 * Pages dont la lecture donne le type, ramenées à celles qui existent : le modèle se trompe parfois
 * de numéro. Une photo ou un PDF d'une page n'a que sa page 1.
 */
export function existingPages<T extends PlanPagePlace>(
  pages: readonly T[],
  files: readonly FileWithPages[],
): T[] {
  const out: T[] = [];
  for (const p of pages) {
    const file = files[p.file - 1];
    if (!file) continue;
    const count = file.kind === "pdf" ? (file.pageCount ?? Infinity) : 1;
    const place = count === 1 ? { ...p, page: 1 } : p;
    if (place.page <= count && !out.some((x) => samePlace(x, place))) out.push(place);
  }
  return out;
}

/** Pages encore à lire en détail, dans l'ordre, sans dépasser `MAX_DETAILED_PAGES` au total. */
export function pagesToRead(
  files: readonly FileWithPages[],
  read: readonly PlanPagePlace[],
): PlanPagePlace[] {
  const places = planPagePlaces(files);
  const done = places.filter((p) => read.some((r) => samePlace(p, r))).length;
  return places
    .filter((p) => !read.some((r) => samePlace(p, r)))
    .slice(0, Math.max(0, MAX_DETAILED_PAGES - done));
}

/** Ce que MENAO a lu des plans : fichiers non lus, pages lues en détail, et celles qui restent. */
export function planCoverage(
  files: readonly FileWithPages[],
  filesRead: number,
  read: readonly PlanPagePlace[],
) {
  const known = files.slice(0, filesRead);
  const total = known.reduce(
    (sum, f) => sum + (f.kind === "pdf" ? Math.max(f.pageCount ?? 0, f.pages?.length ?? 0) : 1),
    0,
  );
  const places = planPagePlaces(known);
  const done = places.filter((p) => read.some((r) => samePlace(p, r))).length;
  const next = pagesToRead(known, read);
  return {
    /** Numéros des fichiers déposés mais pas lus. */
    unread: files.slice(filesRead).map((_, i) => filesRead + i + 1),
    total,
    read: done,
    /** Pages que MENAO peut encore lire en détail. */
    left: next.length,
    /** Pages que MENAO ne lira pas en détail (dossier très long, PDF sans image). */
    beyond: Math.max(0, total - done - next.length),
  };
}

// ---------------------------------------------------------------------------------------------
// Symboles
// ---------------------------------------------------------------------------------------------

type PlacedSymbol = PlanPagePlace & { type: string; x: number; y: number };
type SymbolPage = PlanPagePlace & { width: number; height: number };

/**
 * Pages de symboles déjà comptées qu'une page ajoutée remplace : même format, et au moins 60 % de
 * leurs symboles au même endroit. Sans cela, un plan d'électricité renvoyé corrigé compterait tout
 * en double.
 */
export function replacedSymbolPages(
  current: { pages: readonly SymbolPage[]; symbols: readonly PlacedSymbol[] },
  added: { pages: readonly SymbolPage[]; symbols: readonly PlacedSymbol[] },
): PlanPagePlace[] {
  return current.pages.filter((old) => {
    const before = current.symbols.filter((s) => samePlace(s, old));
    if (before.length < 3) return false;
    return added.pages.some((next) => {
      if (Math.abs(next.width / next.height - old.width / old.height) > 0.03) return false;
      const scale = next.width / old.width;
      const near = next.width * 0.02;
      const after = added.symbols.filter((s) => samePlace(s, next));
      const kept = before.filter((s) =>
        after.some(
          (a) =>
            a.type === s.type &&
            Math.abs(a.x - s.x * scale) <= near &&
            Math.abs(a.y - s.y * scale) <= near,
        ),
      );
      return kept.length >= before.length * 0.6;
    });
  });
}
