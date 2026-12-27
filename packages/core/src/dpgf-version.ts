/**
 * Nouvelle version d'un DPGF (F-396, ADR 0565) : l'architecte renvoie son tableau modifié. Chaque
 * poste de la version d'avant est retrouvé dans la nouvelle, avec son prix ; ce qui a changé est
 * marqué, ce qui a disparu est listé. Fonctions pures.
 */
import type { DpgfRow, DpgfUnit } from "./dpgf";

/** Ligne du DPGF déjà chiffrée par l'entreprise. */
export type PricedDpgfLine = {
  id: string;
  kind: "titre" | "poste";
  lot: string | null;
  code: string | null;
  designation: string;
  unit: DpgfUnit | null;
  unitLabel: string | null;
  /** Quantité de l'architecte. */
  architectQuantityMilli: number | null;
  /** Quantité retenue par l'entreprise. */
  quantityMilli: number | null;
  unitPriceHtCents: number | null;
  priceSource: string | null;
  priceReference: string | null;
  /** Poste ajouté par l'entreprise. */
  added?: boolean;
  /** Choix de l'artisan : en option ou dans le total (F-414). */
  option?: boolean | null;
};

/** Ce qui a changé sur un poste depuis la version d'avant. */
export type DpgfRevision = {
  /** Le poste n'existait pas. */
  new?: true;
  /** Quantité de l'architecte dans la version d'avant (null : la case était vide). */
  quantityMilli?: number | null;
  /** Quantité que l'entreprise avait retenue à sa place. */
  ownQuantityMilli?: number;
  designation?: string;
  unitLabel?: string | null;
};

export type DpgfVersionLine = {
  /** Ligne d'avant dont le prix est repris ; null pour une ligne nouvelle. */
  previousId: string | null;
  kind: "titre" | "poste";
  lot: string | null;
  code: string | null;
  designation: string;
  unit: DpgfUnit | null;
  unitLabel: string | null;
  architectQuantityMilli: number | null;
  quantityMilli: number | null;
  unitPriceHtCents: number | null;
  priceSource: string | null;
  priceReference: string | null;
  sheetRow: number | null;
  added: boolean;
  /** Choix de l'artisan sur la ligne d'avant, gardé par la base (F-414). */
  option?: boolean | null;
  revision: DpgfRevision | null;
};

export type DpgfVersion = {
  lines: DpgfVersionLine[];
  /** Postes de l'architecte qui ne sont plus dans son DPGF. */
  removed: PricedDpgfLine[];
  /** Postes de la nouvelle version : repris sans changement, modifiés et nouveaux. */
  counts: { same: number; changed: number; new: number };
};

const STOP = new Set(
  "a au aux avec ce de des du d en et l la le les ou par pour sur un une y compris fourniture pose".split(
    " ",
  ),
);
const wordsOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/[×*]/g, "x")
    .replace(/(\d)\s*x\s*(?=\d)/g, "$1x")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
/** Même texte à la casse, aux accents et à la ponctuation près. */
const keyOf = (text: string | null) => wordsOf(text ?? "").join(" ");
const codeOf = (code: string | null) => (code ?? "").replace(/\s+/g, "").replace(/\.+$/, "");
const unitOf = (line: { unit: DpgfUnit | null; unitLabel: string | null }) =>
  // « m » et « ml » : la même mesure.
  line.unit === "m" ? "ml" : (line.unit ?? keyOf(line.unitLabel));

/** Part des mots en commun, de 0 à 1. */
function likeness(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const left = [...b];
  let common = 0;
  for (const word of a) {
    const at = left.indexOf(word);
    if (at < 0) continue;
    left.splice(at, 1);
    common++;
  }
  return (2 * common) / (a.length + b.length);
}

type Entry = {
  text: string;
  words: string[];
  code: string;
  unit: string;
  lot: string;
  /** Titre au-dessus du poste : une pièce, un ouvrage. */
  heading: string;
};

function entriesOf(
  lines: readonly {
    kind: "titre" | "poste";
    lot: string | null;
    code: string | null;
    designation: string;
    unit: DpgfUnit | null;
    unitLabel: string | null;
  }[],
): Entry[] {
  let heading = "";
  return lines.map((line) => {
    if (line.kind === "titre") heading = keyOf(line.designation);
    const words = wordsOf(line.designation);
    return {
      text: words.join(" "),
      words: words.filter((word) => !STOP.has(word)),
      code: codeOf(line.code),
      unit: unitOf(line),
      lot: keyOf(line.lot),
      heading,
    };
  });
}

/** Au-delà, deux textes différents décrivent le même poste : sous le même n°, puis sans lui. */
const SAME_CODE = 0.5;
const SAME_TEXT = 0.7;

/**
 * Compare la nouvelle version du DPGF (`after`) à celle déjà chiffrée (`before`). Un poste se
 * retrouve à son texte, même renuméroté ou déplacé, puis à son n° et à un texte proche. Son prix est
 * repris, sauf si l'unité change ; la quantité retenue par l'entreprise aussi, sauf si l'architecte a
 * changé la sienne. Les postes ajoutés par l'entreprise restent à la fin de leur lot.
 */
export function compareDpgf(
  before: readonly PricedDpgfLine[],
  after: readonly DpgfRow[],
): DpgfVersion {
  const old = entriesOf(before);
  const now = entriesOf(after);
  const pairOf = new Map<number, number>();
  const free = new Set(before.flatMap((line, i) => (line.kind === "poste" ? [i] : [])));
  const open = new Set(after.flatMap((row, i) => (row.kind === "poste" ? [i] : [])));
  const pair = (o: number, n: number) => {
    pairOf.set(n, o);
    free.delete(o);
    open.delete(n);
  };
  // Même texte : du repère le plus précis au plus large, chacun dans l'ordre du document.
  const keys: ((e: Entry) => string)[] = [
    (e) => [e.text, e.unit, e.lot, e.heading, e.code].join("|"),
    (e) => [e.text, e.unit, e.lot, e.heading].join("|"),
    (e) => [e.text, e.unit, e.lot, e.code].join("|"),
    (e) => [e.text, e.unit, e.heading].join("|"),
    (e) => [e.text, e.unit, e.lot].join("|"),
    (e) => [e.text, e.unit].join("|"),
    (e) => [e.text, e.lot, e.heading].join("|"),
    (e) => e.text,
  ];
  for (const key of keys) {
    const waiting = new Map<string, number[]>();
    for (const i of free) {
      const entry = old[i];
      if (!entry?.text) continue;
      const name = key(entry);
      waiting.set(name, [...(waiting.get(name) ?? []), i]);
    }
    for (const n of [...open]) {
      const entry = now[n];
      const o = entry?.text ? waiting.get(key(entry))?.shift() : undefined;
      if (o !== undefined) pair(o, n);
    }
  }
  // Texte réécrit : les plus proches d'abord, dans le même lot. Un poste ajouté par l'entreprise
  // n'est repris par l'architecte que mot pour mot.
  const close: { o: number; n: number; score: number }[] = [];
  for (const n of open) {
    const b = now[n];
    if (!b) continue;
    for (const o of free) {
      const a = old[o];
      if (!a || before[o]?.added || a.lot !== b.lot) continue;
      const score = likeness(a.words, b.words);
      const coded = a.code !== "" && a.code === b.code;
      if (score >= (coded ? SAME_CODE : SAME_TEXT)) {
        const bonus = (coded ? 0.3 : 0) + (a.heading === b.heading ? 0.1 : 0);
        close.push({ o, n, score: score + bonus + (a.unit === b.unit ? 0.1 : 0) });
      }
    }
  }
  close.sort((a, b) => b.score - a.score || a.n - b.n || a.o - b.o);
  for (const { o, n } of close) if (free.has(o) && open.has(n)) pair(o, n);

  const counts = { same: 0, changed: 0, new: 0 };
  const lines = after.map((row, n): DpgfVersionLine => {
    const line = {
      kind: row.kind,
      lot: row.lot,
      code: row.code,
      designation: row.designation,
      unit: row.unit,
      unitLabel: row.unitLabel,
      architectQuantityMilli: row.quantityMilli,
      quantityMilli: row.quantityMilli,
      unitPriceHtCents: null,
      priceSource: null,
      priceReference: null,
      sheetRow: row.sheetRow,
      added: false,
    };
    if (row.kind === "titre") return { ...line, previousId: null, revision: null };
    const o = pairOf.get(n);
    const from = o === undefined ? undefined : before[o];
    if (o === undefined || !from) {
      counts.new++;
      return { ...line, previousId: null, revision: { new: true } };
    }
    const revision: DpgfRevision = {};
    const sameUnit = old[o]?.unit === now[n]?.unit;
    // Un poste que l'entreprise avait ajouté n'avait pas de quantité de l'architecte.
    const sameQuantity = !from.added && from.architectQuantityMilli === row.quantityMilli;
    if (!sameUnit) revision.unitLabel = from.unitLabel;
    if (old[o]?.text !== now[n]?.text) revision.designation = from.designation;
    if (!sameQuantity && !from.added) {
      revision.quantityMilli = from.architectQuantityMilli;
    }
    const kept = sameQuantity || row.quantityMilli === null ? from.quantityMilli : null;
    if (
      kept === null &&
      from.quantityMilli !== null &&
      from.quantityMilli !== from.architectQuantityMilli &&
      from.quantityMilli !== row.quantityMilli
    ) {
      revision.ownQuantityMilli = from.quantityMilli;
    }
    const changed = Object.keys(revision).length > 0;
    counts[changed ? "changed" : "same"]++;
    return {
      ...line,
      previousId: from.id,
      ...(typeof from.option === "boolean" && { option: from.option }),
      quantityMilli: sameUnit ? (kept ?? row.quantityMilli) : row.quantityMilli,
      ...(sameUnit && {
        unitPriceHtCents: from.unitPriceHtCents,
        priceSource: from.priceSource,
        priceReference: from.priceReference,
      }),
      revision: changed ? revision : null,
    };
  });

  // Postes de l'entreprise : à la fin de leur lot, sinon du DPGF.
  const own = [...free].filter((i) => before[i]?.added);
  const lots = [...new Set(own.map((i) => old[i]?.lot ?? ""))];
  for (const lot of lots) {
    let at = lines.length;
    if (lot)
      for (let i = 0; i < lines.length; i++) if (keyOf(lines[i]?.lot ?? null) === lot) at = i + 1;
    const last = lines[at - 1];
    const named = lot !== "" && keyOf(last?.lot ?? null) === lot ? (last?.lot ?? null) : null;
    lines.splice(
      at,
      0,
      ...own
        .filter((i) => (old[i]?.lot ?? "") === lot)
        .flatMap((i): DpgfVersionLine[] => {
          const line = before[i];
          if (!line) return [];
          const { id, ...rest } = line;
          return [
            { ...rest, previousId: id, lot: named, sheetRow: null, added: true, revision: null },
          ];
        }),
    );
  }
  return {
    lines,
    removed: [...free].flatMap((i) => (before[i] && !before[i].added ? [before[i]] : [])),
    counts,
  };
}

/** Part des postes d'avant retrouvés ; sous la moitié, ce fichier est sans doute un autre projet. */
export function dpgfVersionShare(before: readonly PricedDpgfLine[], version: DpgfVersion): number {
  const posts = before.filter((line) => line.kind === "poste" && !line.added).length;
  return posts === 0 ? 1 : 1 - version.removed.length / posts;
}
