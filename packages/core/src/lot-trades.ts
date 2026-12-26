/**
 * Métiers d'un lot d'architecte, d'après son nom (F-394, ADR 0563) : « LOT 05 - CARRELAGE FAÏENCE »
 * se chiffre avec la bibliothèque du carreleur, quel que soit le métier de l'entreprise qui répond.
 * Un nom qui ne dit rien (« Travaux divers ») rend une liste vide.
 */
import { searchText } from "./catalogue-search";
import { DEMOLITION_LOT } from "./plan-notes";

/** Mots qui nomment un métier dans un titre, sans accent ni majuscule. */
const NAMED: readonly (readonly [string, RegExp])[] = [
  [DEMOLITION_LOT, /\b(?:demolitions?|deconstructions?|curages?|deposes?|desamiantages?)\b/],
  [
    "terrassier",
    /\b(?:terrassements?|terrassiers?|vrd|voiries?|assainissements?|enrobes?|reseaux (?:divers|exterieurs?|enterres?)|amenagements? exterieurs?)\b/,
  ],
  [
    "macon",
    /\b(?:gros oeuvre|macon(?:nerie|s)?|betons?|fondations?|dallages?|chapes?|elevations?)\b/,
  ],
  [
    "couvreur",
    /\b(?:charpent(?:es?|iers?)|couvert(?:ures?)|couvreurs?|toitures?|zinguerie|ardoises?|tuiles?|bardages?)\b/,
  ],
  ["etancheur", /\b(?:etancheites?|etancheurs?|toitures? terrasses?)\b(?! a l air)/],
  [
    "facadier",
    /\b(?:facades?|facadiers?|ravalements?|enduits? (?:exterieurs?|de facades?|monocouches?)|ite|isolation (?:thermique )?(?:par l )?exterieure?|bardages?)\b/,
  ],
  [
    "menuisier",
    /\b(?:menuiseries?|menuisiers?|huisseries?|bloc portes?|portes?|fenetres?|parquets?|agencements?|fermetures?|occultations?|volets?|stores?|vitreries?|vitrages?|placards?)\b/,
  ],
  [
    "serrurier",
    /\b(?:serrureries?|serruriers?|metalleries?|metalliers?|ferronneries?|garde corps|metalliques?|portails?)\b/,
  ],
  [
    "plaquiste",
    /\b(?:cloisons?|cloisonnements?|doublages?|platreries?|platriers?|plaquistes?|faux plafonds?|plafonds? (?:suspendus?|acoustiques?|demontables?)|plaques? de platre|isolations?(?! (?:thermique )?(?:par l )?exterieure?)|staff)\b/,
  ],
  [
    "electricien",
    /\b(?:electricites?|electriciens?|electriques?|courants? (?:forts?|faibles?)|cfo|cfa|eclairages?|alarmes?|ssi|domotique|photovoltaiques?)\b/,
  ],
  [
    "plombier",
    /\b(?:plomberies?|plombiers?|sanitaires?|chauffages?|chauffagistes?|chaufferies?|eau chaude|ecs|gaz|cvc|genie climatique)\b/,
  ],
  [
    "climaticien",
    /\b(?:climatisations?|climaticiens?|ventilations?|vmc|cvc|genie climatique|traitement d air|pompes? a chaleur|pac|rafraichissements?|chauffages?)\b/,
  ],
  [
    "carreleur",
    /\b(?:carrelages?|carreleurs?|carreles?|faiences?|sols?(?! (?:sportifs?|exterieurs?))|gres cerame|revetements? (?:muraux|scelles?|colles?|durs?))\b/,
  ],
  ["peintre", /\b(?:peintures?|peintres?|papiers? peints?|revetements? muraux|sols? souples?)\b/],
  [
    "paysagiste",
    /\b(?:espaces? verts?|paysag(?:er|ere|ers|eres|istes?)|plantations?|clotures?|jardins?|arrosages?|engazonnements?|amenagements? exterieurs?)\b/,
  ],
];

/** « Peinture sur menuiseries », « Peinture des façades » : le travail, pas ce qu'il recouvre. */
const COVERED = /\b(?:peintures?|lasures?) (?:sur|des?|du) .*/;

export function lotTrades(title: string | null | undefined): string[] {
  const text = searchText(title ?? "").replace(COVERED, "peinture");
  return NAMED.filter(([, said]) => said.test(text)).map(([trade]) => trade);
}

type TitledRow = {
  kind: "titre" | "poste";
  lot: string | null;
  code: string | null;
  designation: string;
};

/** Numéro d'un titre : « 5 » vaut 1, « 5.2 » vaut 2, rien vaut null. */
const depthOf = (code: string | null) =>
  code && /^(?:[A-Z]|\d+)(?:[.-]\d+)*\.?$/i.test(code.trim())
    ? code.split(/[.-]/).filter(Boolean).length
    : null;
/** Titre sans numéro, sous un titre numéroté : le plus petit de tous. */
const DEEPEST = 99;

/**
 * Métiers de chaque ligne d'un DPGF, dans l'ordre : ceux de son lot, sinon ceux du titre le plus
 * large au-dessus d'elle (« 5 Carrelage » passe avant « 5.3 Murs et plafonds »).
 */
export function tradesOfRows(rows: readonly TitledRow[]): string[][] {
  let titles: { depth: number; coded: boolean; trades: string[] }[] = [];
  let lot: string | null = null;
  return rows.map((row) => {
    if (row.lot !== lot) titles = [];
    lot = row.lot;
    if (row.kind === "titre") {
      const number = depthOf(row.code);
      const depth = number ?? (titles[0]?.coded ? DEEPEST : 1);
      const trades = lotTrades(row.designation);
      // Un titre sans numéro ni métier (« Préparation ») reste dans la partie en cours.
      if (number !== null || trades.length > 0) {
        titles = [
          ...titles.filter((t) => t.depth < depth),
          { depth, coded: number !== null, trades },
        ];
      }
    }
    const own = lotTrades(row.lot);
    return own.length > 0 ? own : (titles.find((t) => t.trades.length > 0)?.trades ?? []);
  });
}

/**
 * Titres à garder quand une partie seulement des postes s'affiche (filtre « À chiffrer »…) : ceux
 * qui se trouvent au-dessus d'un poste affiché, du lot au plus petit. Rend les rangs des lignes.
 */
export function titlesAbove(
  rows: readonly TitledRow[],
  shown: (row: number) => boolean,
): Set<number> {
  const kept = new Set<number>();
  let open: { at: number; depth: number }[] = [];
  let lot: string | null = null;
  rows.forEach((row, at) => {
    if (row.lot !== lot) open = [];
    lot = row.lot;
    if (row.kind === "titre") {
      const depth = /^lot\b/i.test(row.code ?? row.designation)
        ? 0
        : (depthOf(row.code) ?? DEEPEST);
      const above = open.filter((title) => title.depth < depth);
      // Sans numéro : sous les titres qui le précèdent, à la place du dernier s'il a eu ses postes.
      // Un nom de métier (« Peinture ») ouvre une nouvelle partie.
      if (depth === DEEPEST && lotTrades(row.designation).length === 0) {
        const unnumbered = open.filter((title) => title.depth === DEEPEST);
        above.push(...(rows[at - 1]?.kind === "titre" ? unnumbered : unnumbered.slice(0, -1)));
      }
      open = [...above, { at, depth }];
    } else if (shown(at)) for (const title of open) kept.add(title.at);
  });
  return kept;
}
