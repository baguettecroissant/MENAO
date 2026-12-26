/**
 * Prix proposé pour chaque poste d'un appel d'offres :
 * 1. une ligne de l'entreprise (bibliothèque, anciens devis) qui répond au poste ;
 * 2. à défaut, un ouvrage de la bibliothèque MENAO (F-378, ADR 0548), au prix de l'entreprise si
 *    elle l'a déjà chiffré sous un autre nom, sinon à ses réglages.
 * La source est toujours dite. Même règle pour le DPGF et pour le chat « Demander à MENAO » : un
 * ouvrage a le même prix partout (F-269).
 */
import { COMMON_TRADE, type PricedCatalogueWork } from "./catalogue";
import { indexWorks } from "./catalogue-search";
import type { DpgfUnit, PriceHistoryLine } from "./dpgf";
import { lotTrades } from "./lot-trades";
import { DEMOLITION_LOT } from "./plan-notes";
import { isRemoval, sameThing, spelledOut, thingOf, workFinder } from "./tender-catalogue";

export type PostToPrice = {
  designation: string;
  unit: DpgfUnit | null;
  /** Métier du lot, ou ses métiers, quand ils sont connus ; à défaut, ceux de l'entreprise. */
  trade?: string | readonly string[] | null;
};

export type TenderPrice = {
  unitPriceHtCents: number;
  /** Ouvrage ou ligne de devis dont vient le prix. */
  reference: string;
  source: "bibliotheque" | "devis" | "menao";
};

/**
 * Métiers dont le travail se recoupe : un lot de peinture comprend souvent les sols souples, que
 * le catalogue range chez le carreleur.
 */
const NEIGHBOURS: Readonly<Record<string, readonly string[]>> = {
  electricien: ["climaticien", "plombier"],
  plombier: ["climaticien", "electricien"],
  climaticien: ["plombier", "electricien"],
  macon: ["terrassier", "facadier", "carreleur", "plaquiste"],
  peintre: ["carreleur", "plaquiste", "facadier"],
  plaquiste: ["peintre", "menuisier"],
  carreleur: ["macon", "plombier"],
  menuisier: ["serrurier", "plaquiste", "carreleur"],
  couvreur: ["etancheur", "macon"],
  etancheur: ["couvreur", "macon"],
  facadier: ["macon", "peintre", "couvreur"],
  serrurier: ["menuisier", "paysagiste"],
  terrassier: ["macon", "paysagiste", "electricien"],
  paysagiste: ["terrassier", "macon", "menuisier", "serrurier"],
};
/** Le lot « Démolition » d'un plan (`DEMOLITION_LOT`) dépose les ouvrages de plusieurs métiers. */
const LOT_TRADES: Readonly<Record<string, readonly string[]>> = {
  [DEMOLITION_LOT]: [
    "macon",
    "plaquiste",
    "plombier",
    "carreleur",
    "menuisier",
    "electricien",
    "peintre",
  ],
};

/** Garde le résultat de chaque calcul : le même ouvrage revient d'un poste à l'autre. */
function once<K, V>(compute: (key: K) => V): (key: K) => V {
  const known = new Map<K, V>();
  return (key) => {
    const value = known.has(key) ? (known.get(key) as V) : compute(key);
    known.set(key, value);
    return value;
  };
}

/** Ligne d'un ouvrage détaillé dans un devis : une moitié du prix (`workQuoteLines`). */
const HALF = /\((?:fournitures|main d['’]œuvre)\)\s*$/i;

/**
 * Prépare les prix d'une entreprise. `history` : ses ouvrages et ses anciens devis ; `trades` : ses
 * métiers ; `worksOf` rend le catalogue MENAO d'un métier, chiffré avec ses réglages : il n'est
 * demandé qu'au besoin, une fois par métier.
 */
export function tenderPricer(
  history: readonly PriceHistoryLine[],
  trades: readonly string[],
  worksOf: (trade: string) => Promise<readonly PricedCatalogueWork[]>,
): (posts: readonly PostToPrice[]) => Promise<(TenderPrice | null)[]> {
  // À ressemblance égale : la bibliothèque de l'entreprise, puis le prix le plus récent.
  const inLibrary = (line: PriceHistoryLine) => line.source === "bibliotheque";
  const lines = history
    .filter((line) => line.unitPriceHtCents > 0 && !HALF.test(line.designation))
    .sort((a, b) => +inLibrary(b) - +inLibrary(a) || b.usedOn.localeCompare(a.usedOn));
  const ownLine = workFinder(
    indexWorks(
      lines.map((line) => ({
        designation: spelledOut(line.designation),
        unit: line.unit,
        essential: inLibrary(line),
        line,
      })),
    ),
    { own: true },
  );
  const lineThing = once((line: PriceHistoryLine) => thingOf(line.designation));
  const ownPrice = (line: PriceHistoryLine): TenderPrice => ({
    unitPriceHtCents: line.unitPriceHtCents,
    reference: line.designation,
    source: line.source ?? "devis",
  });

  const catalogues = new Map<string, Promise<readonly PricedCatalogueWork[]>>();
  const catalogue = (trade: string) => {
    const works = catalogues.get(trade) ?? worksOf(trade);
    catalogues.set(trade, works);
    return works;
  };
  /**
   * Prix d'un poste dans ces métiers. « Pose prise 16A » et « Prise de courant 2P+T 16 A » disent
   * le même ouvrage MENAO : si l'entreprise l'a déjà chiffré, sous son nom à elle, c'est son prix.
   */
  const prepare = async (codes: readonly string[], named: boolean) => {
    const works = (await Promise.all(codes.map(catalogue)))
      .flat()
      .filter((work) => (work.pricing.priceCents ?? 0) > 0);
    if (!works.length) return () => null;
    const find = once(workFinder(indexWorks(works, { described: false }), { named }));
    const priceOf = once((work: PricedCatalogueWork): TenderPrice => {
      const thing = thingOf(work.designation);
      const line = lines.find((l) => sameThing(lineThing(l), thing) && find(l) === work);
      if (line) return ownPrice(line);
      return {
        unitPriceHtCents: work.pricing.priceCents ?? 0,
        reference: work.designation,
        source: "menao",
      };
    });
    return (post: PostToPrice): TenderPrice | null => {
      const work = find(post);
      return work && priceOf(work);
    };
  };

  // Le lot en cours seulement : tous les métiers préparés ensemble pèseraient trop lourd.
  let current = "";
  const prepared = new Map<string, ReturnType<typeof prepare>>();
  const pricerOf = (lot: string, codes: readonly string[], named: boolean) => {
    if (lot !== current) prepared.clear();
    current = lot;
    const key = [named, ...codes].join(" ");
    const pricer = prepared.get(key) ?? prepare(codes, named);
    prepared.set(key, pricer);
    return pricer;
  };

  return async (posts) => {
    const prices = posts.map((post): TenderPrice | null => {
      const own = ownLine(post);
      return own && ownPrice(own.line);
    });
    const lots = new Map<string, number[]>();
    posts.forEach(({ trade }, at) => {
      const lot = [trade ?? []].flat().join(" ");
      if (!prices[at]) lots.set(lot, [...(lots.get(lot) ?? []), at]);
    });
    for (const [lot, ranks] of lots) {
      const search = async (codes: readonly string[], named: boolean, of = ranks) => {
        const left = of.filter((at) => !prices[at]);
        if (!left.length || !codes.length) return;
        const priceOf = await pricerOf(lot, codes, named);
        for (const at of left) {
          const post = posts[at];
          if (post) prices[at] = priceOf(post);
        }
      };
      const own = [
        ...new Set((lot ? lot.split(" ") : trades).flatMap((code) => LOT_TRADES[code] ?? [code])),
      ];
      const near = [...new Set(own.flatMap((code) => NEIGHBOURS[code] ?? []))];
      await search([...own, COMMON_TRADE], false);
      await search(
        near.filter((code) => !own.includes(code)),
        true,
      );
      // Le lot « Démolition - gros œuvre » dépose aussi la moquette, les portes et les lavabos.
      await search(
        Object.keys(NEIGHBOURS).filter((code) => !own.includes(code) && !near.includes(code)),
        true,
        ranks.filter((at) => isRemoval(posts[at]?.designation ?? "")),
      );
    }
    // Un DPGF qui ne nomme pas ses lots : « Peinture acrylique sur murs » dit assez son métier.
    const guessed = new Map<string, number[]>();
    posts.forEach(({ trade, designation }, at) => {
      const said = lotTrades(designation).join(" ");
      if (prices[at] || !said || [trade ?? []].flat().length > 0) return;
      guessed.set(said, [...(guessed.get(said) ?? []), at]);
    });
    for (const [lot, ranks] of guessed) {
      const codes = lot.split(" ").flatMap((code) => LOT_TRADES[code] ?? [code]);
      const priceOf = await pricerOf(`dit : ${lot}`, codes, false);
      for (const at of ranks) {
        const post = posts[at];
        if (post) prices[at] = priceOf(post);
      }
    }
    return prices;
  };
}
