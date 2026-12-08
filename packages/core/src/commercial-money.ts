/**
 * Argent qui attend le conseiller (ADR 0452) : un relevé sans facture ne sera pas viré. Si le RIB
 * ou les informations de facturation manquent, la facture ne peut pas être préparée : ce sont eux
 * à faire d'abord. Sinon, la facture du plus ancien relevé en attente.
 */
export type CommercialMoneyStatement = {
  id: string;
  period_end: string;
  total_cents: number;
  /** « preparee » ou « deposee » ; null tant qu'aucune facture n'est émise. */
  invoice_mode: string | null;
  paid_at: string | null;
};

export type CommercialMoneyTodo = {
  kind: "infos" | "facture";
  /** Total des relevés sans facture, en centimes HT. */
  amountCents: number;
  /** Le plus ancien relevé sans facture. */
  statementId: string;
  missing: ("rib" | "facturation")[];
};

export function commercialMoneyTodo(input: {
  ribDone: boolean;
  billingDone: boolean;
  statements: readonly CommercialMoneyStatement[];
}): CommercialMoneyTodo | null {
  const waiting = input.statements
    .filter((s) => !s.invoice_mode && !s.paid_at && s.total_cents > 0)
    .sort((a, b) => a.period_end.localeCompare(b.period_end));
  const first = waiting[0];
  if (!first) return null;
  const amountCents = waiting.reduce((sum, s) => sum + s.total_cents, 0);
  const missing: CommercialMoneyTodo["missing"] = [];
  if (!input.ribDone) missing.push("rib");
  if (!input.billingDone) missing.push("facturation");
  return {
    kind: missing.length ? "infos" : "facture",
    amountCents,
    statementId: first.id,
    missing,
  };
}
