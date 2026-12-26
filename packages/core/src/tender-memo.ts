/**
 * Mémoire technique d'un appel d'offres (F-401, ADR 0570) : ce que le dossier dit déjà (lots,
 * ouvrages retenus, temps, exigences du CCTP), rangé pour être écrit dans un document Word. Aucun
 * prix n'en sort : un mémoire technique n'en porte pas.
 */
import { addDays, weekdayOf } from "./agenda";
import { searchText } from "./catalogue-search";
import { type CctpArticle, cctpAsks } from "./cctp";
import { tradesOfRows } from "./lot-trades";
import { MEMO_STANDARDS, MEMO_TRADES, type MemoTrade } from "./memo-trades";
import { lineTotalHtCents } from "./quote";

/** Heures de travail d'une journée de chantier (semaine de 35 heures). */
export const MEMO_DAY_HOURS = 7;
export const MEMO_MAX_WORKERS = 50;
/** Au-delà, le mémoire renvoie au DPGF : personne ne lit un tableau de dix pages. */
const LOT_WORKS = 8;
const REQUIREMENTS = 40;

export type MemoLine = {
  id: string;
  kind: "titre" | "poste";
  lot: string | null;
  code: string | null;
  designation: string;
  unitLabel: string | null;
  quantityMilli: number | null;
  unitPriceHtCents: number | null;
  /** Ouvrage de la bibliothèque repris pour le prix, s'il est encore celui du poste. */
  work: string | null;
  /** Temps de pose de cet ouvrage, pour une unité, en millièmes d'heure. */
  hoursMilli: number | null;
};

export type MemoWork = {
  designation: string;
  quantityMilli: number | null;
  unitLabel: string | null;
  /** Ouvrage retenu, quand il précise le poste. */
  work: string | null;
};

export type MemoLot = {
  /** Clé du lot dans le DPGF ; vide s'il n'est pas dit. */
  key: string;
  name: string;
  trades: string[];
  posts: number;
  /** Heures connues, en millièmes ; `untimed` : postes dont le temps ne l'est pas. */
  hoursMilli: number;
  untimed: number;
  /** Ouvrages principaux, du plus important au moins important ; `more` : postes restants. */
  works: MemoWork[];
  more: number;
};

const tradeOf = (code: string | undefined): MemoTrade | undefined =>
  code === undefined ? undefined : MEMO_TRADES[code];

/** Rang d'un lot sur le chantier ; un métier inconnu passe après le second œuvre. */
const phaseOf = (trades: readonly string[]) => tradeOf(trades[0])?.phase ?? 8.5;

type Counted = MemoWork & { weight: number; posts: number };
type Draft = Omit<MemoLot, "works" | "more"> & { works: Map<string, Counted> };
const said = (a: string, b: string) => searchText(a) === searchText(b);

/**
 * Lots de l'offre, dans l'ordre du chantier. `companyTrades` : métiers de l'entreprise, repris pour
 * un lot dont l'intitulé ne dit pas le métier quand elle n'en a qu'un.
 */
export function memoLots(
  lines: readonly MemoLine[],
  companyTrades: readonly string[] = [],
): MemoLot[] {
  const trades = tradesOfRows(lines);
  const names = new Map<string, string>();
  const lots = new Map<string, Draft>();
  lines.forEach((line, at) => {
    const key = line.lot?.trim() ?? "";
    if (line.kind === "titre") {
      if (!names.has(key) && line.designation.trim()) names.set(key, line.designation.trim());
      return;
    }
    const lot: Draft = lots.get(key) ?? {
      key,
      name: key,
      trades: [],
      posts: 0,
      hoursMilli: 0,
      untimed: 0,
      works: new Map(),
    };
    lots.set(key, lot);
    lot.posts++;
    for (const trade of trades[at] ?? []) if (!lot.trades.includes(trade)) lot.trades.push(trade);
    const quantity = line.quantityMilli;
    if (line.hoursMilli === null || quantity === null) lot.untimed++;
    else lot.hoursMilli += Math.round((line.hoursMilli * quantity) / 1000);
    const weight =
      quantity === null || line.unitPriceHtCents === null
        ? -1
        : lineTotalHtCents(quantity, line.unitPriceHtCents);
    // Le même ouvrage revient à chaque niveau ou logement : une seule ligne, quantités ajoutées.
    const same = searchText(`${line.designation} ${line.unitLabel ?? ""}`);
    const known = lot.works.get(same);
    if (known) {
      known.posts++;
      known.weight += Math.max(0, weight);
      known.quantityMilli =
        known.quantityMilli === null || quantity === null ? null : known.quantityMilli + quantity;
    } else {
      lot.works.set(same, {
        designation: line.designation,
        quantityMilli: quantity,
        unitLabel: line.unitLabel,
        work: line.work && !said(line.work, line.designation) ? line.work : null,
        weight,
        posts: 1,
      });
    }
  });
  const only = companyTrades.length === 1 ? [...companyTrades] : [];
  return [...lots.values()]
    .map((lot): MemoLot => {
      const shown = [...lot.works.values()]
        .map((work, at) => ({ work, at }))
        .sort((a, b) => b.work.weight - a.work.weight || a.at - b.at)
        .slice(0, LOT_WORKS)
        .map(({ work }) => work);
      return {
        ...lot,
        name: names.get(lot.key) ?? lot.name,
        trades: lot.trades.length > 0 ? lot.trades : only,
        works: shown.map(({ designation, quantityMilli, unitLabel, work }) => ({
          designation,
          quantityMilli,
          unitLabel,
          work,
        })),
        more: lot.posts - shown.reduce((sum, work) => sum + work.posts, 0),
      };
    })
    .map((lot, at) => ({ lot, at, phase: phaseOf(lot.trades) }))
    .sort((a, b) => a.phase - b.phase || a.at - b.at)
    .map(({ lot }) => lot);
}

/**
 * Lots que l'entreprise défend, à défaut de choix : ceux de ses métiers quand le dossier les
 * compte tous, sinon tout le DPGF. Rend leurs clés.
 */
export function memoOwnLots(
  lots: readonly Pick<MemoLot, "key" | "trades">[],
  companyTrades: readonly string[],
): string[] {
  const own = lots.filter((lot) => lot.trades.some((trade) => companyTrades.includes(trade)));
  return (own.length > 0 ? own : lots).map((lot) => lot.key);
}

/** Jours d'un lot pour une équipe ; null quand aucun de ses temps n'est connu. */
export function memoLotDays(
  { hoursMilli }: Pick<MemoLot, "hoursMilli">,
  workers: number,
): number | null {
  if (hoursMilli <= 0) return null;
  return Math.max(1, Math.ceil(hoursMilli / 1000 / (Math.max(1, workers) * MEMO_DAY_HOURS)));
}

export type MemoPlanRow = {
  name: string;
  /** Rang du premier jour ouvré ; null : durée à écrire. */
  start: number | null;
  days: number | null;
};

/** Planning indicatif : la même équipe, un lot après l'autre. */
export function memoPlanning(lots: readonly { name: string; days: number | null }[]): {
  rows: MemoPlanRow[];
  days: number;
} {
  let start = 0;
  const rows = lots.map(({ name, days }): MemoPlanRow => {
    if (!days) return { name, start: null, days: null };
    const row = { name, start, days };
    start += days;
    return row;
  });
  return { rows, days: start };
}

/** Dernier jour d'un travail de `days` jours ouvrés, du lundi au vendredi. */
export function memoLastDay(startsOn: string, days: number): string {
  let date = startsOn;
  let left = Math.max(1, days);
  for (;;) {
    if (weekdayOf(date) <= 5) left--;
    if (left <= 0) return date;
    date = addDays(date, 1);
  }
}

/** Étapes et contrôles de chaque lot : ceux de ses métiers, deux au plus. */
export function memoMethod(lot: Pick<MemoLot, "trades">): { steps: string[]; checks: string[] } {
  const found = lot.trades.slice(0, 2).flatMap((code) => tradeOf(code) ?? []);
  return {
    steps: found.flatMap((trade) => trade.steps),
    checks: found.flatMap((trade) => trade.checks),
  };
}

/** Outils proposés pour un métier ou un autre : les autres sont propres à l'entreprise. */
const TRADE_EQUIPMENT = new Set(Object.values(MEMO_TRADES).flatMap((trade) => trade.equipment));
export const memoOwnEquipment = (items: readonly string[]) =>
  items.filter((item) => !TRADE_EQUIPMENT.has(item));

/** Matériel courant des métiers du dossier, à cocher ; sans métier connu, celui de l'entreprise. */
export function memoEquipment(
  lots: readonly Pick<MemoLot, "trades">[],
  companyTrades: readonly string[] = [],
): string[] {
  const codes = lots.flatMap((lot) => lot.trades);
  const all = (codes.length > 0 ? codes : companyTrades).flatMap(
    (code) => tradeOf(code)?.equipment ?? [],
  );
  return [...new Set(all)];
}

export type MemoStandard = { number: string; title: string | null; cited: boolean };

/** Normes citées par une pièce écrite : « NF DTU 52.2 », « NF C 15-100 », « NF EN 12004 ». */
export function standardsIn(text: string): string[] {
  const dtu = [...text.matchAll(/\bDTU\s*(?:n\s*[°º]\s*)?(\d{2}(?:\.\d{1,3})?)(?![\d.]*\d)/gi)].map(
    (m) => `NF DTU ${m[1]}`,
  );
  const norms = [
    ...text.matchAll(/\bNF\s+(?:(EN)(?:\s+(ISO))?|([CPDS]))\s*(\d{2,5}(?:-\d{1,3}){0,2})\b/g),
  ].map((m) => ["NF", m[1] ?? m[3], m[2], m[4]].filter(Boolean).join(" "));
  return [...new Set([...dtu, ...norms])];
}

/**
 * Normes de mise en œuvre du dossier : celles que le CCTP cite, puis les usuelles de ses ouvrages,
 * dans la même liste. `cited` dit d'où elles viennent.
 */
export function memoStandards(lines: readonly MemoLine[], cctpText = ""): MemoStandard[] {
  const trades = tradesOfRows(lines);
  const cited = standardsIn(cctpText);
  const usual = new Set<string>();
  lines.forEach((line, at) => {
    if (line.kind !== "poste") return;
    const text = searchText(line.designation);
    for (const standard of MEMO_STANDARDS) {
      if (standard.trades && !standard.trades.some((trade) => trades[at]?.includes(trade)))
        continue;
      if (standard.says?.test(text)) usual.add(standard.number);
    }
  });
  const order = (number: string) => {
    const [, major = "999", minor = "0"] = /DTU (\d+)(?:\.(\d+))?/.exec(number) ?? [];
    return Number(major) * 1000 + Number(minor);
  };
  return [...new Set([...cited, ...usual])]
    .sort((a, b) => order(a) - order(b) || a.localeCompare(b))
    .map((number) => ({
      number,
      title: MEMO_STANDARDS.find((s) => s.number === number)?.title ?? null,
      cited: cited.includes(number),
    }));
}

export type MemoRequirement = {
  /** Article du CCTP : numéro et titre. */
  article: string;
  page: number | null;
  /** Postes du DPGF que l'article décrit. */
  posts: string[];
  /** Phrases du CCTP qui engagent l'entreprise. */
  asks: string[];
};

/**
 * Exigences du CCTP, une ligne par article : ce qu'il demande (marque, performance, échantillon) et
 * les postes concernés. Un article qui ne demande rien n'y figure pas.
 */
export function memoRequirements(
  lines: readonly MemoLine[],
  articleOf: (lineId: string) => { article: CctpArticle; page: number | null } | undefined,
): { rows: MemoRequirement[]; more: number } {
  const found = new Map<CctpArticle, MemoRequirement>();
  for (const line of lines) {
    if (line.kind !== "poste") continue;
    const hit = articleOf(line.id);
    if (!hit) continue;
    const row = found.get(hit.article) ?? {
      article: [hit.article.code, hit.article.title].filter(Boolean).join(" "),
      page: hit.page,
      posts: [],
      asks: cctpAsks(hit.article.text),
    };
    row.posts.push(line.designation);
    found.set(hit.article, row);
  }
  const rows = [...found.values()].filter((row) => row.asks.length > 0);
  return { rows: rows.slice(0, REQUIREMENTS), more: Math.max(0, rows.length - REQUIREMENTS) };
}
