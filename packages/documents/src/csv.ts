/** Un nom qui commence comme une formule serait calculé par Excel : il est rendu à du texte. */
const FORMULA = /^[=+@]|^-(?!\d[\d\s.,]*$)/;

const cell = (value: string) =>
  `"${(FORMULA.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

/** Tableau CSV ouvert tel quel par Excel en français : « ; », marque d'ordre des octets. */
export const csvFile = (rows: readonly (readonly string[])[]): string =>
  `${String.fromCharCode(0xfeff)}${rows.map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;
