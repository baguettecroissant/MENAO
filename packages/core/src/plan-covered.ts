// Ce qu'un ouvrage écrit couvre déjà dans sa pièce (F-398, ADR 0567) : un sol, une faïence, une
// peinture. Le poste calculé d'office pour ce métier laisse alors cette pièce de côté : une surface
// ne se compte jamais deux fois.

/** Nom comparé sans accents, casse ni ponctuation. */
export const nameKey = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** « autre » : un revêtement de sol sans plus de précision. */
export type LaidFloor = "carrelage" | "parquet" | "sol_souple" | "autre";

/** L'ouvrage lui-même, sans ce qui l'accompagne (« carrelage 60 x 60 sur chape, y compris… »). */
const headOf = (text: string) =>
  text.split(/\b(?:y compris|compris|avec|sur|sous|pour)\b/)[0] ?? "";

const NOT_A_FLOOR =
  /\b(?:plinthes?|murs?|mural\w*|muraux|faiences?|credences?|ragreages?|chapes?|ponc\w*|vitrif\w*|nettoy\w*|reprises?|raccords?|repar\w*|deposes?|joints?|seuils?|barres?|nez|marches?|escaliers?|platre|plafonds?|portes?|panneaux?|meubles?|placards?|plans? de travail|fenetres?|tapis|isola\w*|peintures?)\b/;
const FLOORS: readonly [LaidFloor, RegExp][] = [
  ["parquet", /\b(?:parquets?|stratifies?|plancher (?:massif|contrecolle|flottant)|lames? bois)\b/],
  [
    "sol_souple",
    /\b(?:sols?|dalles?|lames?|revetements?) (?:souples?|pvc|vinyles?|vinyliques?|lvt|lino|caoutchouc|coules?|(?:en )?resine)\b|\b(?:moquettes?|linoleum|jonc de mer|beton cire)\b/,
  ],
  [
    "carrelage",
    /\b(?:carrelages?|carreaux?|gres|tomettes?|travertin|mosaiques?|terrazzo|granito)\b/,
  ],
  ["autre", /\brevetements? de sols?\b/],
];

/** Revêtement de sol posé par cet ouvrage ; null s'il ne couvre pas le sol. */
export function laidFloor(name: string): LaidFloor | null {
  const head = headOf(nameKey(name));
  if (NOT_A_FLOOR.test(head)) return null;
  return FLOORS.find(([, said]) => said.test(head))?.[0] ?? null;
}

/** Ce qui peut être déjà écrit pour une pièce. */
export type Covered =
  | "sol"
  | "ragreage"
  | "plinthes"
  | "poncage"
  | "nettoyage"
  | "faience"
  | "murs"
  | "plafond"
  | "faux_plafond";

/** Tout ce que l'ouvrage couvre : « carrelage, y compris ragréage et plinthes » en couvre trois. */
export function coveredBy(name: string): Set<Covered> {
  const text = nameKey(name).replace(/\b(?:hors|sans) (?:les? |la )?\w+/g, "");
  const head = headOf(text);
  const painted = /peind|peintures?|lasures?/.test(text);
  const covered = new Set<Covered>();
  const add = (what: Covered, is: boolean) => {
    if (is) covered.add(what);
  };
  if (painted) {
    add("murs", /\bmurs?\b|\bmura(?:l\w*|ux)\b/.test(text));
    add("plafond", /\bplafonds?\b/.test(text));
    return covered;
  }
  add("sol", laidFloor(text) !== null);
  add("ragreage", /\bragreages?\b/.test(text));
  add("plinthes", /\bplinthes?\b/.test(text));
  add("poncage", /\b(?:ponc|vitrif)/.test(head) && /parquet|plancher/.test(text));
  add(
    "nettoyage",
    /\b(?:nettoy|decap|remise en etat)/.test(head) && /\bsols?\b|carrel|tomette/.test(text),
  );
  add("faience", /\bfaiences?\b|carrel\w* mura\w*|carreaux mura\w*|carrel\w* des murs/.test(head));
  add("faux_plafond", /\bplafonds?\b/.test(head));
  return covered;
}
