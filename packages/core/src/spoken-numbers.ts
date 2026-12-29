/**
 * Nombres dits par une personne (F-458, ADR 0620) : en chiffres ou en toutes lettres (« douze cents
 * euros », « vingt-deux euros cinquante », « deux mètres cinquante »). Sert à vérifier qu'un prix ou
 * une quantité a bien été dit par l'artisan avant de l'écrire dans un devis. Sans import.
 */

const UNITS: Record<string, number> = {
  zero: 0,
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
};
const TENS: Record<string, number> = {
  vingt: 20,
  vingts: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
  septante: 70,
  huitante: 80,
  octante: 80,
  nonante: 90,
};
/** « Une dizaine de prises », « deux centaines d'euros ». */
const COLLECTIVE: Record<string, number> = {
  dizaine: 10,
  douzaine: 12,
  quinzaine: 15,
  vingtaine: 20,
  trentaine: 30,
  quarantaine: 40,
  cinquantaine: 50,
  soixantaine: 60,
  centaine: 100,
  millier: 1000,
};
const collective = (word = "") => COLLECTIVE[word.replace(/s$/, "")];
/** Entre un nombre et sa suite : « vingt-deux euros cinquante », « deux mètres cinquante ». */
const HUNDREDTHS = /^(euros?|€|e|metres?|m)$/;
const EUROS = /^(euros?|€|e)$/;

const words = (text: string): string[] =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    // « 55 l'heure » n'est pas en litres.
    .replace(/\bl['\u2019]/g, "la ")
    // « 1 500,50 », « 2'500 », « 1.200,50 » : un seul nombre.
    .replace(
      /(^|\D)(\d{1,3}(?:[ \u00a0\u202f'\u2019]\d{3})+)(?!\d)/g,
      (_, before, n) => `${before}${String(n).replace(/\D/g, "_")}`,
    )
    .replace(
      /(^|\D)(\d{1,3}(?:\.\d{3})+)(?=,\d{1,2}(?!\d))/g,
      (_, before, n) => `${before}${String(n).replace(/\D/g, "_")}`,
    )
    // « 1.200 » : mille deux cents pour l'un, un virgule deux pour l'autre.
    .replace(/(^|[^\d.,])(\d{1,3})\.(\d{3})(?![\d.,]*\d)/g, "$1$2~$3")
    .replace(/(\d)[.,](?=\d)/g, "$1.")
    .replace(/%/g, " pourcent ")
    .replace(/(\d)(?=[a-z€])/g, "$1 ")
    .replace(/([a-z€])(?=\d)/g, "$1 ")
    .replace(/[^a-z0-9.€_~]+/g, " ")
    .split(" ")
    .map((w) => w.replace(/^\.+|\.+$/g, ""))
    .filter(Boolean);

/** Un mot de moins de cent s'ajoute-t-il à ce qui précède ? « soixante » + « douze », pas « deux » + « trois ». */
function joins(current: number, value: number): boolean {
  const rest = current % 100;
  if (rest === 0) return current > 0;
  if (value >= 20) return false;
  if (rest === 60 || rest === 80) return value < 20;
  if (rest % 10 !== 0) return false;
  return rest === 10 ? value >= 7 && value <= 9 : value < 10;
}

/** Nombre lu dans une phrase : sa place, et ses autres lectures possibles. */
type Spoken = {
  value: number;
  /** « deux mille cinq » : 2 005, ou 2 500. */
  others: number[];
  from: number;
  to: number;
  /** Lu avec son unité : « 22 euros 50 », « 2 mètres 50 ». */
  unit?: "euros" | "metres";
};

function scan(list: readonly string[]): Spoken[] {
  const found: Spoken[] = [];
  let at = 0;
  const word = (offset = 0) => list[at + offset] ?? "";

  /** Nombre qui commence ici ; `null` si le mot n'en est pas un. */
  function read(): { value: number; others: number[] } | null {
    const first = word();
    const others: number[] = [];
    if (/^\d[\d_]*(\.\d+)?$/.test(first) || /^\d+~\d{3}$/.test(first)) {
      at++;
      let value = Number(first.replace("~", ".").replace(/_/g, ""));
      if (first.includes("~")) others.push(Number(first.replace("~", "")));
      // « le lot 3 200 euros » : le lot 3, à 200 euros.
      if (/^\d{1,2}_\d{3}$/.test(first) && LABEL.test(list[at - 2] ?? "")) {
        others.push(Number(first.split("_")[1]));
      }
      if (word() === "mille" || /^k(€|e|euros?)?$/.test(word())) {
        const short = word() !== "mille";
        at++;
        value *= 1000;
        // « 2 mille 500 », « 3k5 ».
        if (/^\d{3}$/.test(word())) value += Number(list[at++]);
        else if (short && /^\d$/.test(word())) value += Number(list[at++]) * 100;
      }
      return { value, others };
    }
    let total = 0;
    let current = 0;
    let seen = false;
    for (; at < list.length; at++) {
      const said = word();
      const next = word(1);
      if (said === "et") {
        // « vingt et un », « soixante et onze » ; sinon « et » sépare deux nombres.
        if (seen && /^(un|une|onze)$/.test(next) && current % 10 === 0 && current % 100 >= 20) {
          continue;
        }
        break;
      }
      const value = UNITS[said] ?? TENS[said];
      if (value !== undefined) {
        if (/^vingts?$/.test(said) && seen && current % 100 === 4) current += 76;
        else if (!seen) current = value;
        else if (current === 0 && total > 0) current = value;
        else if (joins(current, value)) current += value;
        else break;
        seen = true;
      } else if (/^cents?$/.test(said)) {
        if (current > 99) break;
        current = (current || 1) * 100;
        seen = true;
      } else if (said === "mille") {
        if (total % 1_000_000 !== 0) break;
        total += (current || 1) * 1000;
        current = 0;
        seen = true;
      } else if (/^millions?$/.test(said) && seen && total === 0) {
        total = (current || 1) * 1_000_000;
        current = 0;
      } else break;
    }
    if (!seen) return null;
    // « deux mille cinq » se dit aussi pour 2 500.
    if (total >= 1000 && total < 1_000_000 && current > 0 && current < 10) {
      others.push(total + current * 100);
    }
    return { value: total + current, others };
  }

  while (at < list.length) {
    const from = at;
    const group = collective(word());
    if (group) {
      at++;
      found.push({ value: group, others: [], from, to: at });
      continue;
    }
    const number = read();
    if (number === null) {
      at = from + 1;
      continue;
    }
    let { value } = number;
    const { others } = number;
    const times = collective(word());
    if (times) {
      at++;
      value *= times;
    } else if (/^une?$/.test(list[from] ?? "") && at === from + 1 && /^demie?$/.test(word())) {
      at++;
      value = 0.5;
    } else if (word() === "virgule" || word() === "point") {
      // « deux virgule cinq », « zéro virgule zéro cinq ».
      const mark = at;
      at++;
      let zeros = "";
      while (word() === "zero") {
        zeros += "0";
        at++;
      }
      const decimals = /^\d+$/.test(word()) ? (list[at++] ?? null) : read()?.value;
      if (decimals !== null && decimals !== undefined)
        value = Number(`${value}.${zeros}${decimals}`);
      else if (!zeros) at = mark;
    } else if (word() === "et" && /^demie?$/.test(word(1))) {
      at += 2;
      value += 0.5;
    }
    const unit = EUROS.test(word()) ? "euros" : HUNDREDTHS.test(word()) ? "metres" : undefined;
    found.push({ value, others, from, to: at, ...(unit ? { unit } : {}) });
    if (Number.isInteger(value) && unit) {
      const back = at + 1;
      at = back;
      // « 65 euros et 50 centimes ».
      const joined = word() === "et";
      if (joined) at++;
      const start = at;
      const after = read()?.value ?? null;
      const small = after !== null && Number.isInteger(after) && after > 0 && after < 100;
      if (small && (!joined || /^centimes?$/.test(word()))) {
        found.push({ value: after, others: [], from: start, to: at });
        const whole = Math.round(value * 100 + after) / 100;
        found.push({ value: whole, others: [], from, to: at, unit });
      } else at = back;
    }
  }
  return found;
}

/** Tous les nombres d'un texte, en chiffres ou en lettres. */
export const spokenNumbers = (text: string): number[] =>
  scan(words(text)).flatMap(({ value, others }) => [value, ...others]);

// ---------------------------------------------------------------------------
// Prix
// ---------------------------------------------------------------------------

/** Ce qui se compte ou se mesure, ou une date : « 45 m² », « 8 h », « le 12 janvier ». */
const NOT_A_PRICE =
  /^(m[23]?|ml|cm|mm|km|(?:centi|milli|kilo)?metres?|h|heures?|min|minutes?|jours?|semaines?|mois|ans?|annees?|kg|kilos?|g|grammes?|l|litres?|t|tonnes?|degres?|pieces|unites|fois|pourcent|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|rue|avenue|boulevard|chemin|impasse|place|allee|route|bis|ter)$/;
const PRICE = /^(euros?|€|e|ht|ttc|hors|balles?|net)$/;
const LABEL =
  /^(lots?|chambres?|salles?|phases?|tranches?|etages?|niveaux?|batiments?|portes?|appartements?|numeros?|n|ligne|postes?|zones?)$/;
const PHONE = /(?:\+33|\b0)[ .\u00a0-]*[1-9](?:[ .\u00a0-]*\d{2}){4}(?!\d)/g;
const DATE = /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\b\d{4}-\d{2}-\d{2}\b/g;

/**
 * Nombres d'une phrase qui peuvent être un prix : ni une surface, ni une durée, ni une heure, ni une
 * date, ni un numéro de téléphone. Un doute compte comme un prix : l'artisan relit la carte.
 */
export function spokenPrices(text: string): number[] {
  const list = words(text.replace(PHONE, " ; ").replace(DATE, " ; "));
  const all = scan(list);
  const found: number[] = [];
  for (const [index, n] of all.entries()) {
    const after = list[n.to] ?? "";
    const before = list[n.from - 1] ?? "";
    const first = list[n.from] ?? "";
    const said = n.unit === "euros" || PRICE.test(after);
    if (!said) {
      if (n.unit === "metres" || NOT_A_PRICE.test(after)) continue;
      // « vingt pour cent ».
      if (
        after === "pour" &&
        /^cents?$/.test(list[n.to + 1] ?? "") &&
        !PRICE.test(list[n.to + 2] ?? "")
      ) {
        continue;
      }
      // « une porte », « 8 h 30 », « en 2027 », « 06200 ».
      if (/^une?$/.test(first) && n.to === n.from + 1) continue;
      if (/^h(eures?)?$/.test(before) && /\d$/.test(list[n.from - 2] ?? "")) continue;
      if (
        /^20\d\d$/.test(first) &&
        /^(en|annee|fin|debut|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)$/.test(
          before,
        )
      )
        continue;
      if (/^0\d+$/.test(first)) continue;
    }
    if (!n.unit && after.startsWith("centime")) found.push(n.value / 100);
    else found.push(n.value, ...n.others);
    // « soixante-cinq cinquante le mètre », « 22 50 du m² ».
    const next = all[index + 1];
    if (next?.from === n.to && Number.isInteger(n.value) && n.value > 0 && n.value < 1000) {
      const cents = next.value;
      if (Number.isInteger(cents) && cents >= 10 && cents < 100) found.push(n.value + cents / 100);
    }
  }
  return found.filter((value) => value > 0 && value < 10_000_000);
}
