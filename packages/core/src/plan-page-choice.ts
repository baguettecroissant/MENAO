// Plan à montrer pour un poste (F-407, ADR 0576) : le nom des pages, lu sur les plans, est rapproché
// de ce que le poste demande ; une page de garde ou une légende ne sert jamais à mesurer.

import { searchText } from "./catalogue-search";

/** Ce que dit le poste, et le nom des plans où il se voit, le plus utile d'abord. */
const THEMES: readonly (readonly [post: RegExp, pages: readonly RegExp[]])[] = [
  [
    /\b(?:toitures?|couvertures?|tuiles?|ardoises?|rampants?|charpentes?|chevrons?|liteaunages?|voligeages?|gouttieres?|cheneaux?|zinguerie|faitages?|noues?|solins?)\b/,
    [/\b(?:toitures?|toits?|couvertures?|charpentes?)\b/, /\b(?:masse|combles?)\b/, /\bfacades?\b/],
  ],
  [
    /\b(?:facades?|ravalements?|bardages?|crepis?|volets?|echafaudages?)\b/,
    [/\b(?:facades?|elevations?)\b/],
  ],
  [
    /\b(?:prises?|interrupteurs?|va et vient|luminaires?|spots?|appliques?|tableaux? electriques?|eclairages?|rj45|points? lumineux|convecteurs?|radiateurs?)\b/,
    [/\b(?:electricite|electriques?|courants?|eclairage)\b/],
  ],
  [
    /\b(?:lavabos?|vasques?|wc|douches?|baignoires?|eviers?|evacuations?|alimentations? eau|robinet\w*|chauffe eau|siphons?)\b/,
    [/\b(?:plomberie|sanitaires?|evacuations?|reseaux?)\b/],
  ],
  [
    /\b(?:fenetres?|portes?|baies?|menuiseries?|chassis|blocs? portes?|velux)\b/,
    [/\bmenuiseries?\b/],
  ],
  [/\b(?:depose|demolitions?|demontages?|curage|arrachage)\b/, [/\b(?:demolitions?|existants?)\b/]],
  [/\b(?:cloisons?|doublages?|contre cloisons?)\b/, [/\b(?:cloisons?|doublages?)\b/]],
  [/\b(?:faux plafonds?|plafonds?)\b/, [/\bplafonds?\b/]],
  [
    /\b(?:sols?|carrelages?|parquets?|chapes?|plinthes?|moquettes?)\b/,
    [/\b(?:sols?|revetements?)\b/],
  ],
  [
    /\b(?:terrassements?|decapages?|enrobes?|clotures?|tranchees?|voirie|gazon|plantations?|allees?)\b/,
    [/\b(?:masse|terrain|exterieurs?|vrd|amenagements? exterieurs?)\b/],
  ],
  [/\b(?:fondations?|semelles?|longrines?|radiers?)\b/, [/\bfondations?\b/]],
];
/** Toit, façades, terrain, fondations : les pièces du logement n'y servent à rien. */
const OUTSIDE =
  /\b(?:toitures?|couvertures?|tuiles?|ardoises?|charpentes?|gouttieres?|zinguerie|facades?|ravalements?|bardages?|terrassements?|enrobes?|clotures?|tranchees?|voirie|gazon|fondations?|semelles?|longrines?)\b/;
const NOT_A_PLAN = /\b(?:garde|sommaire|legendes?|cartouche|notices?|perspectives?)\b/;
const FLOOR_PLAN = /\b(?:plan|niveau|rdc|rez de chaussee|etage|logement)\b/;

/**
 * Pages où mesurer ce poste, la meilleure d'abord : celles de son sujet, puis les plans de niveau, puis
 * les autres. `themed` : combien parlent vraiment de lui ; `outside` : il est hors des pièces.
 */
export function planPagesFor(
  designation: string,
  pages: readonly { index: number; name: string }[],
): { indexes: number[]; themed: number; outside: boolean } {
  const post = searchText(designation);
  const wanted = THEMES.flatMap(([says, names]) => (says.test(post) ? names : []));
  const ranked = pages
    .map((p) => {
      const name = searchText(p.name);
      const theme = wanted.findIndex((w) => w.test(name));
      const rank = NOT_A_PLAN.test(name)
        ? wanted.length + 2
        : theme >= 0
          ? theme
          : wanted.length + (FLOOR_PLAN.test(name) ? 0 : 1);
      return { index: p.index, rank };
    })
    .sort((a, b) => a.rank - b.rank);
  return {
    indexes: ranked.map((r) => r.index),
    themed: ranked.filter((r) => r.rank < wanted.length).length,
    outside: OUTSIDE.test(post),
  };
}

/** Page montrée à l'ouverture d'un dossier : le premier plan de niveau, jamais la page de garde. */
export function firstPlanPage(pages: readonly { index: number; name: string }[]): number | null {
  const plans = pages
    .map((p) => ({ index: p.index, name: searchText(p.name) }))
    .filter((p) => !NOT_A_PLAN.test(p.name))
    .sort((a, b) => a.index - b.index);
  return (plans.find((p) => /\bniveau\b/.test(p.name)) ?? plans[0])?.index ?? null;
}
