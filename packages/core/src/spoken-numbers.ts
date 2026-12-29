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
/** Entre un nombre et sa suite : « vingt-deux euros cinquante », « deux mètres cinquante ». */
const HUNDREDTHS = /^(euros?|€|e|metres?|m)$/;

const words = (text: string): string[] =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    // « 1 500,50 » : un seul nombre.
    .replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, "$1")
    .replace(/(\d)[.,](?=\d)/g, "$1.")
    .replace(/(\d)(?=[a-z€])/g, "$1 ")
    .replace(/([a-z€])(?=\d)/g, "$1 ")
    .replace(/[^a-z0-9.€]+/g, " ")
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

/** Tous les nombres d'un texte, en chiffres ou en lettres. */
export function spokenNumbers(text: string): number[] {
  const list = words(text);
  const found: number[] = [];
  let at = 0;

  /** Nombre qui commence ici ; `null` si le mot n'en est pas un. */
  function read(): number | null {
    const first = list[at] ?? "";
    if (/^\d+(\.\d+)?$/.test(first)) {
      at++;
      let value = Number(first);
      if (list[at] === "mille") {
        at++;
        value *= 1000;
      }
      return value;
    }
    let total = 0;
    let current = 0;
    let seen = false;
    for (; at < list.length; at++) {
      const word = list[at] ?? "";
      const next = list[at + 1] ?? "";
      if (word === "et") {
        // « vingt et un », « soixante et onze » ; sinon « et » sépare deux nombres.
        if (seen && /^(un|une|onze)$/.test(next) && current % 10 === 0 && current % 100 >= 20) {
          continue;
        }
        break;
      }
      const value = UNITS[word] ?? TENS[word];
      if (value !== undefined) {
        if (/^vingts?$/.test(word) && seen && current % 100 === 4) current += 76;
        else if (!seen) current = value;
        else if (current === 0 && total > 0) current = value;
        else if (joins(current, value)) current += value;
        else break;
        seen = true;
      } else if (/^cents?$/.test(word)) {
        if (current > 99) break;
        current = (current || 1) * 100;
        seen = true;
      } else if (word === "mille") {
        if (total % 1_000_000 !== 0) break;
        total += (current || 1) * 1000;
        current = 0;
        seen = true;
      } else if (/^millions?$/.test(word) && seen && total === 0) {
        total = (current || 1) * 1_000_000;
        current = 0;
      } else break;
    }
    return seen ? total + current : null;
  }

  while (at < list.length) {
    const start = at;
    let value = read();
    if (value === null) {
      at = start + 1;
      continue;
    }
    if (list[at] === "virgule" || list[at] === "point") {
      // « deux virgule cinq », « zéro virgule zéro cinq ».
      const mark = at;
      at++;
      let zeros = "";
      while (list[at] === "zero") {
        zeros += "0";
        at++;
      }
      const decimals = /^\d+$/.test(list[at] ?? "") ? (list[at++] ?? null) : read();
      if (decimals !== null) value = Number(`${value}.${zeros}${decimals}`);
      else if (!zeros) at = mark;
    } else if (list[at] === "et" && /^demie?$/.test(list[at + 1] ?? "")) {
      at += 2;
      value += 0.5;
    }
    found.push(value);
    if (Number.isInteger(value) && HUNDREDTHS.test(list[at] ?? "")) {
      const back = at;
      at++;
      const after = read();
      // « 22 euros 50 » : 22,50, en plus de 22 et de 50.
      if (after !== null && Number.isInteger(after) && after > 0 && after < 100) {
        found.push(after, Math.round(value * 100 + after) / 100);
      } else at = back + 1;
    }
  }
  return found;
}
