/**
 * Un mois pour le comptable (F-510, ADR 0669) : factures, dépenses, et ce qui manque avant l'envoi.
 * Montants en centimes ; un avoir est enregistré positif et se retranche.
 */
import { agentEuros } from "./agent-quote";
import { agentDay } from "./space-agent-values";

export type MonthInvoice = {
  kind: string;
  total_ht_cents: number;
  total_tva_cents: number;
  total_ttc_cents: number;
};
export type MonthExpense = {
  titre: string;
  fournisseur: string | null;
  le: string;
  ht: number;
  tva: number;
  ttc: number;
  piece: boolean;
};

const MONTH = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "long", year: "numeric" });

/** Premier et dernier jour d'un mois AAAA-MM ; `null` : mois illisible ou à venir. */
export function monthBounds(
  month: unknown,
  today: string,
): { from: string; to: string; label: string } | null {
  const said = typeof month === "string" ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month.trim()) : null;
  if (!said || said[0] > today.slice(0, 7)) return null;
  const last = new Date(Date.UTC(Number(said[1]), Number(said[2]), 0)).getUTCDate();
  return {
    from: `${said[0]}-01`,
    to: `${said[0]}-${last}`,
    label: MONTH.format(new Date(`${said[0]}-15T12:00:00Z`)),
  };
}

const sum = <T>(rows: readonly T[], of: (row: T) => number) =>
  rows.reduce((total, row) => total + of(row), 0);
const SHOWN = 40;

/** Le mois en texte court, pour l'assistante. */
export function monthFileText(
  label: string,
  invoices: readonly MonthInvoice[],
  expenses: readonly MonthExpense[],
): string {
  const sign = (i: MonthInvoice) => (i.kind === "avoir" ? -1 : 1);
  const credits = invoices.filter((i) => i.kind === "avoir").length;
  const bills = invoices.length - credits;
  const plural = (count: number, one: string, many = `${one}s`) =>
    `${count || "aucune"} ${count > 1 ? many : one}`;
  const line = (e: MonthExpense) =>
    `- ${[agentDay(e.le), [e.fournisseur, e.titre].filter(Boolean).join(", "), `${agentEuros(e.ttc)} TTC`].join(" | ")}`;
  const list = (title: string, rows: readonly MonthExpense[]) =>
    rows.length
      ? `${title} (${rows.length}) :\n${rows.slice(0, SHOWN).map(line).join("\n")}${rows.length > SHOWN ? `\n(${rows.length - SHOWN} autres)` : ""}`
      : `${title} : aucune`;
  return [
    `Mois de ${label}`,
    `Factures : ${plural(bills, "facture")}${credits ? `, ${credits} avoir${credits > 1 ? "s" : ""} déduit${credits > 1 ? "s" : ""}` : ""}, ${agentEuros(sum(invoices, (i) => sign(i) * i.total_ht_cents))} HT, ${agentEuros(sum(invoices, (i) => sign(i) * i.total_tva_cents))} de TVA, ${agentEuros(sum(invoices, (i) => sign(i) * i.total_ttc_cents))} TTC`,
    `Dépenses : ${plural(expenses.length, "dépense")}, ${agentEuros(sum(expenses, (e) => e.ht))} HT, ${agentEuros(sum(expenses, (e) => e.tva))} de TVA, ${agentEuros(sum(expenses, (e) => e.ttc))} TTC`,
    list(
      "Dépenses sans ticket ni facture",
      expenses.filter((e) => !e.piece),
    ),
    list(
      "Dépenses avec leur pièce, mais sans TVA notée, à vérifier",
      expenses.filter((e) => e.piece && e.tva === 0),
    ),
  ].join("\n");
}
