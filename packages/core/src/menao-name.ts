/**
 * Le nom MENAO, toujours bien écrit (F-458, ADR 0620). La transcription vocale l'entend et l'écrit
 * comme elle peut (« Ménahaut », « Ménao », « Mé nao ») ; la règle le remet d'aplomb partout où un
 * texte est dicté ou écrit par l'assistante. Les adresses (menao.fr, …@menao.fr) restent en
 * minuscules ; les vrais mots et les noms de famille voisins (meneau, Ménaut, Ménault, ménage) ne
 * bougent pas. Sans import : les fonctions Deno le lisent directement.
 */

const FIRST = "m(?:[eéèêë]|ai|ei|ey|ay|ée|es)";
/** « nao », « nahaut », « naho », « nahau » : collé, le « h » distingue du nom de famille Ménaut. */
const LAST = "n{1,2}a(?:h(?:o|ô|os|ot|au|aut|aud|ault|aux|eau)|ô|o|oh|ow)";

const HEARD = new RegExp(
  `(?<![\\p{L}\\p{N}_@/.-])(?:${FIRST}[ \\u00a0-]?${LAST}|m[ai]nao|mais[ \\u00a0-]nao|ména[ \\u00a0-][oô])(?![\\p{L}\\p{N}_@]|-\\p{L})`,
  "giu",
);
/** « ménao.fr », « contact@ménao.fr » : l'adresse, sans accent ni majuscule. */
const ADDRESS = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${FIRST}[ \\u00a0-]?${LAST}|m[ai]nao)(?=\\s?(?:\\.|point )\\s?fr(?![\\p{L}\\p{N}]))`,
  "giu",
);

const IN_ADDRESS = /^\s?(?:\.|point )\s?fr(?![\p{L}\p{N}])/iu;

/** Remet « MENAO » à la place de ce que la dictée ou le modèle a cru entendre. */
export function spellMenao(text: string): string {
  const addressed = text.replace(ADDRESS, "menao");
  return addressed.replace(HEARD, (found, at: number) =>
    // Une adresse déjà remise en minuscules reste telle quelle.
    IN_ADDRESS.test(addressed.slice(at + found.length)) ? found : "MENAO",
  );
}

/**
 * Même règle dans une valeur JSON : textes d'un geste ou d'une carte. « menao » seul est un code
 * (origine d'un prix, d'un client), jamais une phrase : il ne bouge pas.
 */
export function spellMenaoIn<T>(value: T): T {
  if (typeof value === "string") return (value === "menao" ? value : spellMenao(value)) as T;
  if (Array.isArray(value)) return value.map((item) => spellMenaoIn(item)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, spellMenaoIn(item)]),
    ) as T;
  }
  return value;
}

/**
 * Mots que la transcription doit reconnaître : le nom de la maison d'abord, puis le vocabulaire du
 * bâtiment que les modèles de parole écorchent (« play-cote », « ragrèche »).
 */
export const DICTATION_VOCABULARY: readonly string[] = [
  "MENAO",
  "Manon",
  "TVA",
  "HT",
  "TTC",
  "SIRET",
  "décennale",
  "acompte",
  "avenant",
  "réception",
  "placo",
  "BA13",
  "plaquiste",
  "ragréage",
  "chape",
  "hourdis",
  "parpaing",
  "coffrage",
  "banché",
  "semelle",
  "ferraillage",
  "Delta MS",
  "enduit",
  "bitumineux",
  "drain",
  "ballast",
  "remblai",
  "crépine",
  "ravalement",
  "ITE",
  "VMC",
  "PER",
  "multicouche",
  "nourrice",
  "mitigeur",
  "bonde",
  "siphon",
  "receveur",
  "évier",
  "chauffe-eau",
  "chaudière",
  "pompe à chaleur",
  "tableau électrique",
  "disjoncteur",
  "différentiel",
  "goulotte",
  "faïence",
  "crédence",
  "plinthe",
  "huisserie",
  "galandage",
  "zinguerie",
  "faîtage",
  "chéneau",
  "écran sous-toiture",
  "treillis soudé",
  "IPN",
  "linteau",
  "Point P",
  "Cedeo",
];
