/**
 * Trouver un prix pour un poste resté « à chiffrer » (F-400, ADR 0569) : MENAO montre les ouvrages
 * qui s'en approchent, l'artisan choisit. La recherche est plus large que celle du prix proposé
 * d'office (`tenderPricer`) : ici, un ouvrage à côté du sujet ne coûte qu'un coup d'œil.
 */
import {
  relevantWorks,
  type SearchableWork,
  searchText,
  type WorkIndex,
  workWords,
} from "./catalogue-search";
import { lineTotalHtCents } from "./quote";

/** Part de l'intitulé, au poids de ses mots, qu'un ouvrage proche nomme ; puis un peu plus loin. */
const CLOSE_SHARE = 0.55;
const FAR_SHARE = 0.2;

/** Intitulés généraux d'un DPGF, et les ouvrages qui y répondent. */
const SAID_OTHERWISE: readonly (readonly [RegExp, string])[] = [
  [/\beau chaude\b|\becs\b/, "chauffe-eau"],
  [/\bemetteurs?\b/, "radiateur"],
  [/\b(?:generateur|production) de chaleur\b/, "chaudière pompe à chaleur"],
  [/\bgroupe exterieur\b/, "climatiseur"],
];

/** Un DPGF demande des ouvrages neufs : dépannage et entretien passent après, sauf s'il en parle. */
const UPKEEP =
  /\b(?:remplacement|reparation|refection|depannage|diagnostic|equilibrage|desembouage|suppression|detartrage|debouchage|depose|entretien|recherche|reglage|remise en|reprise)\b/;

/** « Fourniture et pose d'un radiateur » parle d'un radiateur ; « Trépied pour chauffe-eau », non. */
const LAYING =
  /^(?:(?:fourniture|pose|creation|ajout|installation|mise en place|et|de|d|des|du|un|une|la|le|l)\b[\s']*)+/;

/** Un appareil posé seul se compte à l'unité ou au forfait. */
const sameUnit = (a: string, b: string) =>
  a === b || (["u", "forfait"].includes(a) && ["u", "forfait"].includes(b));

export type PostToFind = {
  designation: string;
  unit: string | null;
  /** Métiers de son lot : leurs ouvrages passent devant. */
  trades?: readonly string[];
};

/**
 * Ouvrages proches d'un poste : ceux du métier de son lot, le neuf avant l'entretien, puis ceux de
 * son unité, les plus ressemblants en tête. `strict` : seulement ceux qui nomment l'essentiel du poste.
 */
export function worksNearPost<W extends SearchableWork & { unit: string; trade?: string | null }>(
  index: WorkIndex<W>,
  { designation, unit, trades = [] }: PostToFind,
  max: number,
  { strict = false }: { strict?: boolean } = {},
): W[] {
  const text = searchText(designation);
  const texts = [
    designation,
    ...SAID_OTHERWISE.filter(([said]) => said.test(text)).map(([, words]) => words),
  ];
  const near = (share: number) =>
    texts.flatMap((words) => relevantWorks(index, words, max, false, share));
  const found = [...new Set([...near(CLOSE_SHARE), ...(strict ? [] : near(FAR_SHARE))])];
  const asked = new Set(texts.flatMap(workWords));
  const upkeep = (work: W) => !UPKEEP.test(text) && UPKEEP.test(searchText(work.designation));
  const itself = (work: W) => {
    const [first] = workWords(searchText(work.designation).replace(LAYING, ""));
    return first !== undefined && asked.has(first);
  };
  const rank = (work: W) =>
    (trades.length > 0 && !trades.includes(work.trade ?? "") ? 8 : 0) +
    (upkeep(work) ? 4 : 0) +
    (unit && !sameUnit(work.unit, unit) ? 2 : 0) +
    (itself(work) || work.essential ? 0 : 1) +
    // Un receveur (u) avant la salle de bains complète (forfait), pour un poste compté à l'unité.
    (unit && work.unit !== unit ? 0.5 : 0);
  return found
    .filter((work) => !strict || !upkeep(work))
    .map((work, at) => ({ work, at, rank: rank(work) }))
    .sort((a, b) => a.rank - b.rank || a.at - b.at)
    .slice(0, max)
    .map(({ work }) => work);
}

/**
 * Prix d'une unité du poste, fait d'un ou de plusieurs ouvrages : « Douches » vaut un receveur, une
 * paroi de 1,2 m² et un mitigeur. Chaque quantité est celle d'UNE unité du poste.
 */
export const composedPriceCents = (
  parts: readonly { quantityMilli: number; unitPriceHtCents: number }[],
): number =>
  parts.reduce((sum, p) => sum + lineTotalHtCents(p.quantityMilli, p.unitPriceHtCents), 0);
