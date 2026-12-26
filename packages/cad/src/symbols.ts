import type { SymbolKind } from "@menao/core";

/** Nom de bloc ou de calque réduit à des mots : « PC_16A+T » → « pc 16 a t ». */
const words = (text: string) =>
  text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/([a-z])(?=\d)|(\d)(?=[a-z])/g, "$1$2 ")
    .trim();

/** Calque d'électricité : il lève le doute sur un nom de bloc court (« SA », « PC », « TV »). */
const ELECTRICAL_LAYER = /\b(elec\w*|el|courants?|cfo|cfa|eclairage|lumi\w*|prises?|inter\w*)\b/;

/** Un symbole n'est jamais une légende, ni une arrivée d'eau ou d'air. */
const NOT_A_SYMBOL =
  /\b(legende|cartouche|nomenclature|etiquette|texte)\b|\bprises? (d )?(eau|air|terre)\b|\bportes? (serviettes?|manteaux?|parapluies?|velos?)\b/;

type Rule = [kind: SymbolKind, sure: RegExp, onElectricalLayer?: RegExp];

/** Du plus précis au plus général : le premier qui convient l'emporte. */
const RULES: readonly Rule[] = [
  [
    "prise_rj45_tv",
    /\brj ?(45|11)\b|\b(prises?|socles?) (tv|tel\w*|informatiques?|reseaux?|data|hdmi)\b/,
    /\b(tv|tel|telephone|data|reseau|hdmi)\b/,
  ],
  [
    "commande_volet",
    /\b(inter\w*|cde|commande|bp|bouton) (de )?(volets?|vr|stores?)\b/,
    /\b(volets?|vr)\b/,
  ],
  [
    "tableau",
    /\b(tgbt|gtl|tableau (elec\w*|de repartition|divisionnaire|de protection))\b/,
    /\b(tableau|td|coffret)\b/,
  ],
  ["detecteur", /\b(daaf|detecteurs?|detection)\b/],
  [
    "prise_specialisee",
    /\b(pc|prises?|socles?|sortie( de)? cables?) (\w+ )?(20|32) ?a?\b|\b(pc|prises?) (speciali\w*|four|plaques?|cuisson|lave \w+|ll|lv|sl|seche \w+|congel\w*|frigo|hotte|chaudiere)\b|\bsortie( de)? cables?\b/,
  ],
  ["prise", /\b(prises?|socket|outlet)\b|\bpc (\d+ ?)?(16|10) ?a?\b|\b2 ?p ?t\b/, /\b(pc|socle)\b/],
  [
    "interrupteur",
    /\b(inter|inters|interrupteurs?|va et vient|simple allumage|double allumage|boutons? poussoirs?|poussoirs?|variateurs?|switch)\b/,
    /\b(vv|v et v|sa|da|bp|allumage|commande)\b/,
  ],
  ["spot", /\b(spots?|downlights?)\b/, /\bencastres?\b/],
  ["applique", /\bappliques?\b/],
  [
    "point_lumineux",
    /\b(dcl|points? lumineux|luminaires?|plafonniers?|suspensions?|lustres?|hublots?|reglettes?)\b/,
    /\b(pl|lum|lampes?|ampoules?|light)\b/,
  ],
  ["wc", /\b(wc|w c|cuvettes?|toilettes?)\b/],
  ["lavabo", /\b(lavabos?|vasques?|lave mains?)\b/],
  ["douche", /\b(douches?|receveurs?)\b/],
  ["baignoire", /\bbaignoires?\b/],
  ["evier", /\beviers?\b/],
  [
    "fenetre",
    /\b(portes? fenetres?|fenetres?|baies? (vitrees?|coulissantes?)|velux|portes? (d )?entree|portes? (de )?garage)\b/,
  ],
  ["porte", /\b(portes?|blocs? portes?)\b/],
];

/** Type du symbole qu'un bloc représente, d'après son nom et son calque ; null sinon. */
export function symbolKind(block: string, layer: string): SymbolKind | null {
  const name = words(block);
  if (!name || NOT_A_SYMBOL.test(name)) return null;
  const electrical = ELECTRICAL_LAYER.test(words(layer));
  for (const [kind, sure, onLayer] of RULES) {
    if (sure.test(name) || (electrical && onLayer?.test(name))) return kind;
  }
  return null;
}
