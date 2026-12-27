/**
 * Options, variantes et tranches d'un DPGF (F-414, ADR 0583) : l'architecte les fait chiffrer à part
 * de l'offre de base. Elles se chiffrent comme les autres postes, mais ne s'ajoutent pas au total.
 * MENAO les reconnaît à leurs titres ; le choix de l'artisan l'emporte toujours. Fonctions pures.
 */

export type OptionLine = {
  kind: "titre" | "poste";
  code: string | null;
  designation: string;
  lot?: string | null;
  /** Poste ajouté par l'artisan : dans son offre, même placé sous une option. */
  added?: boolean;
  /** Choix de l'artisan : en option (true), dans le total (false), ou laissé à MENAO (absent). */
  option?: boolean | null;
};

/** Minuscules sans accents, mots séparés par une espace, numérotation de tête retirée. */
const words = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^(?:lot (?:n )?\d+ |\d+ )+/, "");

const OPENING =
  /^(?:(?:en )?(?:options?|variantes?)\b|solutions? (?:variantes?|alternatives?)\b|prestations? supplementaires?\b|prestations? eventuelles?\b|travaux (?:optionnels?|eventuels?)\b|tranches? (?:optionnelles?|conditionnelles?)\b|pse(?: (?:facultatives?|obligatoires?))?$)/;
/** « PSE 1 », jamais « PSE 120 mm » ni « PSE 15 cm » : le même sigle dit aussi le polystyrène. */
const NUMBERED_PSE = /^pse (?:n |no |numero )?0?1?\d(?: (?!mm\b|cm\b|kg\b|x\b)|$)/;
/** « Variantes non autorisées », « Options : voir CCTP » : une consigne, pas un chapitre à chiffrer. */
const REMARK =
  /\b(?:non|pas|aucune?|interdite?s?|refusee?s?|comprise?s?|incluse?s?|voir|cf|cctp|sans objet|neant)\b/;
const CLOSING = /(?:^| )(?:(?:en )?option|(?:en )?variante)$/;
/** « avec option », « selon variante » : l'ouvrage reste celui de l'offre de base. */
const INCLUDED =
  /(?:^| )(?:avec|sans|selon|compris|comprise|inclus|ou|hors|de|toute) (?:option|variante)$/;
const TRANCHE = /^tranches? /;
const BASE =
  /^(?:base|(?:offre|solution|variante|prestations?|travaux) (?:de )?base|tranches? fermes?)\b/;

/** Repère de la colonne « N° » : « PSE 1 », « OPT.2 », « VAR 1 », « Option A ». */
const OPTION_CODE = /^(?:pse|opt|options?|var|variantes?)(?: ?(?:n )?(?:\d{1,2}|[a-z]))?$/;

/** La ligne annonce une option, une variante, une prestation éventuelle ou une tranche. */
function announces({ code, designation }: OptionLine): boolean {
  if (code && OPTION_CODE.test(words(code))) return true;
  const text = words(designation);
  if (BASE.test(text) || REMARK.test(text)) return false;
  return (
    OPENING.test(text) || NUMBERED_PSE.test(text) || (CLOSING.test(text) && !INCLUDED.test(text))
  );
}

/** « 7.3.1 » → [7, 3, 1] ; vide quand la ligne n'est pas numérotée en chiffres. */
function pathOf(line: OptionLine): number[] {
  const text =
    line.code?.trim() || (/^\d+(?:[.-]\d+)*(?=\s)/.exec(line.designation.trim())?.[0] ?? "");
  return /^\d+(?:[.\-/]\d+)*\.?$/.test(text)
    ? text
        .split(/[.\-/]/)
        .filter(Boolean)
        .map(Number)
    : [];
}

/** La numérotation est passée à la suite : 7.4, 7.4.1 ou 8 après 7.3. */
function isPast(path: readonly number[], opened: readonly number[]): boolean {
  for (let i = 0; i < Math.min(path.length, opened.length); i++) {
    if (path[i] !== opened[i]) return (path[i] ?? 0) > (opened[i] ?? 0);
  }
  return false;
}

/** Le poste suit immédiatement l'autre : 7.1.2 après 7.1.1. */
const isNext = (path: readonly number[], before: readonly number[]) =>
  path.length > 0 &&
  path.length === before.length &&
  path.every((n, i) => n === (before[i] ?? 0) + (i === path.length - 1 ? 1 : 0));

/**
 * Lignes que leurs titres placent hors de l'offre de base, sans tenir compte des choix de l'artisan.
 * Une option s'arrête au lot suivant, à la suite de la numérotation ou à « Offre de base » ; une
 * tranche court sur plusieurs lots.
 */
export function detectedOptions(lines: readonly OptionLine[]): boolean[] {
  let open: { path: number[]; lot: string | null; tranche: boolean } | null = null;
  let lastPost: number[] = [];
  const found = lines.map((line, at) => {
    if (line.added) return line.kind === "poste" && announces(line);
    const path = pathOf(line);
    if (line.kind === "poste") {
      // « 4 » sous le chapitre 3 peut être le quatrième poste : seul « 4.1 » en sort.
      if (open && path.length > 1 && isPast(path, open.path)) open = null;
      lastPost = path;
      return open !== null || announces(line);
    }
    const text = words(line.designation);
    if (announces(line)) {
      const next = lines[at + 1];
      // Une remarque glissée entre deux postes (« Option : receveur extra-plat ») n'ouvre rien.
      const remark =
        /^(?:option|variante)\s*:/i.test(line.designation.trim()) &&
        next?.kind === "poste" &&
        isNext(pathOf(next), lastPost);
      if (!remark) open = { path, lot: line.lot ?? null, tranche: TRANCHE.test(text) };
      return !remark;
    }
    if (!open) return false;
    const otherLot =
      /^\s*lot\b/i.test(line.designation) ||
      /^\s*lot\b/i.test(line.code ?? "") ||
      (!!line.lot && line.lot !== open.lot);
    if (BASE.test(text) || isPast(path, open.path) || (otherLot && !open.tranche)) open = null;
    return open !== null;
  });
  // Tout le DPGF en option : l'architecte ne demanderait aucune offre. Rien n'est écarté.
  return lines.every((line, i) => line.kind === "titre" || line.added || found[i])
    ? lines.map(() => false)
    : found;
}

/**
 * Lignes hors du total, choix de l'artisan compris. Un titre l'est quand tous les postes qui le
 * suivent, jusqu'au titre d'après, le sont.
 */
export function tenderOptions(lines: readonly OptionLine[]): boolean[] {
  const detected = detectedOptions(lines);
  const posts = lines.map(
    (line, i) => line.kind === "poste" && (line.option ?? detected[i] ?? false),
  );
  return lines.map((line, i) => {
    if (line.kind === "poste") return posts[i] ?? false;
    let own = 0;
    for (let next = i + 1; next < lines.length; next++) {
      const row = lines[next];
      if (!row) break;
      if (row.kind === "titre") {
        if (own > 0) break;
        // Un titre sans poste à lui ne suit que ce que MENAO a reconnu.
        if (!detected[i]) return false;
        continue;
      }
      if (row.added) continue;
      if (!posts[next]) return false;
      own++;
    }
    return own > 0;
  });
}

/** Les mêmes lignes, celles en option repérées : `tenderTotals` les laisse hors du total. */
export function markOptions<T extends OptionLine>(
  lines: readonly T[],
): (T & { isOption: boolean })[] {
  const options = tenderOptions(lines);
  return lines.map((line, i) => ({ ...line, isOption: options[i] ?? false }));
}

export type OptionGroup = {
  /** Titre de l'option, ou désignation du poste quand il est seul. */
  name: string;
  /** Rang du titre qui l'annonce ; null : un poste seul. */
  title: number | null;
  /** Rang des postes dans le DPGF. */
  posts: number[];
};

/** Options et variantes une par une, dans l'ordre du DPGF : l'architecte lit le prix de chacune. */
export function tenderOptionGroups(lines: readonly OptionLine[]): OptionGroup[] {
  const options = tenderOptions(lines);
  const detected = detectedOptions(lines);
  const groups = new Map<number, OptionGroup>();
  // Titre qui annonce l'option en cours, sinon le titre écarté par l'artisan.
  let heading: number | null = null;
  lines.forEach((line, at) => {
    if (line.kind === "titre") {
      if (!options[at]) heading = null;
      // Un titre intérieur (« Préparation ») reste dans l'option que MENAO a reconnue.
      else if (heading === null || !detected[at] || announces(line)) heading = at;
      return;
    }
    if (!options[at]) return;
    const key = heading ?? at;
    const title = lines[key] ?? line;
    const group = groups.get(key) ?? {
      name: [title.code, title.designation].filter(Boolean).join(" "),
      title: heading,
      posts: [],
    };
    group.posts.push(at);
    groups.set(key, group);
  });
  return [...groups.values()];
}
