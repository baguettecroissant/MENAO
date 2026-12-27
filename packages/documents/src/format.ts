/**
 * Mise en forme des valeurs du PDF (français) et compatibilité avec les polices standard du PDF
 * (encodage WinAnsi). Les imports portent leur extension : ce paquet est aussi chargé par Deno.
 */
import { firstOfMonth } from "../../core/src/french.ts";
import { formatQuantity, type QuoteUnit } from "../../core/src/quote.ts";

// Caractères de la plage 0x80–0x9F de WinAnsi (le reste du jeu suit Latin-1).
const WIN_ANSI_EXTRA = new Set(
  "\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178",
);

// Signes courants absents de WinAnsi (textes collés, dictés ou proposés par l'IA) : leur
// équivalent lisible, plutôt qu'un « ? » sur un devis (F-377).
const LOOKALIKES: Record<string, string> = {
  "\u2010": "-",
  "\u2011": "-",
  "\u2212": "-",
  "\u2192": ">",
  "\u2248": "~",
  "\u2264": "<=",
  "\u2265": ">=",
  "\u2032": "'",
  "\u2033": '"',
  "\u2116": "N\u00b0",
  "\u03bc": "\u00b5",
  "\u2205": "\u00d8",
  "\u2300": "\u00d8",
  "\ufb01": "fi",
  "\ufb02": "fl",
};

/**
 * Texte affichable avec Helvetica (WinAnsi), sur une seule ligne : espaces fines remplacées par
 * des insécables, caractères hors jeu (émojis, alphabets non latins) remplacés par « ? », retours
 * à la ligne remplacés par une espace.
 */
export const winAnsi = (text: string): string => winAnsiLines(text).replace(/ *\n+ */g, " ");

/**
 * Le même, en gardant les retours à la ligne : détail d'un ouvrage saisi sur plusieurs lignes, qui
 * s'imprimait avec un « ? » à chaque retour (F-377). Une ligne vide au plus.
 */
export function winAnsiLines(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[\u00ad\u200b\u200c\u2060\ufeff]|\u200d|\ufe0f/g, "")
    .replace(/[\u202f\u2007\u2009]/g, "\u00a0")
    .replace(/[\t\u2000-\u2006\u2008\u200a]/g, " ")
    .replace(
      /[^\n\u0020-\u007e\u00a0-\u00ff]/gu,
      (c) => LOOKALIKES[c] ?? (WIN_ANSI_EXTRA.has(c) ? c : "?"),
    );
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });

/** 123456 → « 1 234,56 € ». */
export const money = (cents: number) => winAnsi(euros.format(cents / 100));

/** « 2026-02-20 » → « 20 février 2026 », « 2026-12-01 » → « 1er décembre 2026 ». */
export const dateLong = (isoDate: string) =>
  winAnsi(firstOfMonth(longDate.format(new Date(`${isoDate.slice(0, 10)}T12:00:00Z`))));

/** 550 → « 5,5 % ». */
export const vatRate = (bp: number) => winAnsi(`${(bp / 100).toLocaleString("fr-FR")}\u00a0%`);

export const quantity = (milli: number) => winAnsi(formatQuantity(milli));

/** 1 → « 1 jour », 3 → « 3 jours ». */
export const days = (count: number) => (count === 1 ? "1 jour" : `${count} jours`);

/** « +33612345678 » → « 06 12 34 56 78 », jamais coupé en fin de ligne ; étrangers inchangés. */
export function phoneNumber(e164: string): string {
  const m = /^\+33([1-9])(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(e164);
  return m ? `0${m.slice(1).join("\u00a0")}` : e164;
}

const UNIT_LABELS: Record<QuoteUnit, string> = {
  u: "u",
  h: "h",
  jour: "jour",
  m: "m",
  ml: "ml",
  m2: "m\u00b2",
  m3: "m\u00b3",
  kg: "kg",
  l: "l",
  forfait: "forfait",
};

export const unit = (value: QuoteUnit) => UNIT_LABELS[value];

/** 550 → « 5,5 » (pourcentage en centièmes de point). */
export { formatPercentBp as percentBp } from "../../core/src/quote.ts";
