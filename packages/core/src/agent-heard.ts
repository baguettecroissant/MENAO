/**
 * Ce que l'assistante a entendu (F-458, ADR 0620). Un prix n'entre dans un devis que s'il vient de
 * la bouche de l'artisan, de ses propres documents ou d'un ouvrage cité par son code : un nombre lu
 * dans le message d'un client, une surface ou une date n'y suffisent pas. Nombres en euros.
 */
import { numbersIn } from "./plan-chat-check";
import { spokenNumbers, spokenPrices } from "./spoken-numbers";

export type AgentHeard = {
  /** Prix dits par l'artisan. */
  prices: Set<number>;
  /** Tous les nombres qu'il a dits : un pourcentage, une remise. */
  numbers: Set<number>;
  /** Montants de ses propres devis et factures : repris, mais montrés comme à vérifier. */
  owned: Set<number>;
  /** Tout ce qui a été dit ou lu : assez pour une quantité. */
  measures: Set<number>;
  /** Il a joint un fichier : un prix lu dessus entre, à vérifier (F-466). */
  files?: boolean;
};
export const emptyAgentHeard = (): AgentHeard => ({
  prices: new Set(),
  numbers: new Set(),
  owned: new Set(),
  measures: new Set(),
});

const near = (a: number, b: number) => Math.abs(a - b) < 0.0051;
/** Ce nombre a-t-il été entendu ? Au demi-centime près. */
export const wasHeard = (value: number, among: ReadonlySet<number>): boolean =>
  among.has(value) || [...among].some((known) => near(known, value));

const add = (set: Set<number>, values: Iterable<number>) => {
  for (const value of values) set.add(value);
};

/** Montants écrits par MENAO : « 1 200 € », « 65,50 € ». */
function euros(text: string): number[] {
  return [
    ...text.matchAll(/(\d{1,3}(?:[\u00a0\u202f]\d{3})+|\d+)(?:,(\d{1,2}))?[\u00a0\u202f ]?€/g),
  ].map((m) => Number(`${(m[1] ?? "").replace(/\D/g, "")}.${m[2] ?? "0"}`));
}

/** Lu par un outil, ou écrit par l'assistante : une quantité peut en venir, jamais un prix. */
export function hearMeasures(heard: AgentHeard, text: string): void {
  numbersIn(text, heard.measures);
}

/** Devis, factures et cartes de l'artisan : leurs montants sont les siens. */
export function hearOwned(heard: AgentHeard, text: string): void {
  add(heard.owned, euros(text));
  hearMeasures(heard, text);
}

const AGREES =
  /(?:^| )(?:oui|ouais|ok|okay|d accord|vas y|allez y|allons y|pareil|meme prix|meme tarif|ca marche|ca me va|parfait|c est bon|c est ca|exact|voila|banco|entendu|garde|gardez|mets ca|va pour)(?: |$)/;
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Une phrase de l'artisan. Un accord sans autre prix (« oui, mets ça ») vaut pour les prix que
 * l'assistante vient de lui proposer (`offered`).
 */
export function hearArtisan(heard: AgentHeard, text: string, offered = ""): void {
  const prices = spokenPrices(text);
  add(heard.prices, prices);
  add(heard.numbers, spokenNumbers(text));
  add(heard.measures, spokenNumbers(text));
  numbersIn(text, heard.measures);
  if (offered && prices.length === 0 && AGREES.test(plain(text))) add(heard.prices, euros(offered));
}
