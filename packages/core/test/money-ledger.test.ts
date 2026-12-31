import { describe, expect, it } from "vitest";
import {
  activityInputFromRows,
  activityYears,
  collectedMoney,
  dashboardActivity,
  marginInvoices,
  moneyEnsemble,
  moneyMonths,
  quoteDues,
  type LedgerInvoice,
  type LedgerPayment,
  type MoneyLedger,
} from "../src";

let serial = 0;
const invoice = (over: Partial<LedgerInvoice>): LedgerInvoice => ({
  id: `f${(serial += 1)}`,
  quote_id: null,
  kind: "libre",
  issued_on: "2026-12-02",
  paid_on: null,
  total_ht_cents: 100_000,
  total_ttc_cents: 120_000,
  retention_cents: 0,
  credited_invoice_id: null,
  amendment_id: null,
  stripe_refund_id: null,
  ...over,
});
const payment = (over: Partial<LedgerPayment>): LedgerPayment => ({
  quote_id: "q1",
  kind: "acompte",
  status: "paye",
  amount_cents: 30_000,
  paid_at: "2026-12-03T10:00:00Z",
  ...over,
});
const ledger = (over: Partial<MoneyLedger> = {}): MoneyLedger => ({
  payments: [],
  invoices: [],
  amendments: [],
  retentions: [],
  ...over,
});
const NOW = new Date("2026-12-20T10:00:00Z");
const QUOTE = { quote_id: "q1", total_ttc_cents: 1_000_000 };

describe("argent encaissé (même règle que app.money_month)", () => {
  it("paiements reçus, factures libres et situations réglées, nettes de retenue et d'avoirs", () => {
    const collected = collectedMoney(
      [payment({}), payment({ status: "en_cours", paid_at: null })],
      [
        invoice({ id: "libre", paid_on: "2026-12-10" }),
        invoice({
          id: "situation",
          kind: "situation",
          quote_id: "q1",
          paid_on: "2026-11-30",
          total_ttc_cents: 200_000,
          retention_cents: 10_000,
        }),
        // Avoir de 200 € sur la facture libre.
        invoice({ kind: "avoir", credited_invoice_id: "libre", total_ttc_cents: 20_000 }),
        invoice({ kind: "situation", quote_id: "q1" }),
      ],
    );
    expect(collected).toEqual([
      { amountCents: 30_000, paidAt: "2026-12-03T10:00:00Z" },
      { amountCents: 100_000, paidAt: "2026-12-10" },
      { amountCents: 190_000, paidAt: "2026-11-30" },
    ]);
  });

  it("jamais deux fois : la facture d'un paiement (acompte, solde) n'est pas ajoutée", () => {
    const collected = collectedMoney(
      [payment({})],
      [
        invoice({
          kind: "acompte",
          quote_id: "q1",
          paid_on: "2026-12-03",
          total_ttc_cents: 30_000,
        }),
        invoice({ kind: "solde", quote_id: "q1", paid_on: "2026-12-04" }),
      ],
    );
    expect(collected).toHaveLength(1);
  });

  it("une facture réglée puis annulée en entier ne compte pas", () => {
    expect(
      collectedMoney(
        [],
        [
          invoice({ id: "a", paid_on: "2026-12-10" }),
          invoice({ kind: "avoir", credited_invoice_id: "a", total_ttc_cents: 120_000 }),
        ],
      ),
    ).toEqual([]);
  });

  it("mois, graphique et années suivent le jour du règlement, à Paris", () => {
    const payments = collectedMoney(
      [],
      [invoice({ paid_on: "2026-12-01" }), invoice({ paid_on: "2025-12-31" })],
    );
    const e = moneyEnsemble({ payments, invoices: [], expenses: [] }, NOW);
    expect(e.monthCents).toBe(120_000);
    const past = moneyMonths({ payments, invoices: [], expenses: [] }, NOW, 2025);
    expect(past[11]?.collectedCents).toBe(120_000);
    expect(activityYears(payments, NOW)).toEqual([2026, 2025]);
  });
});

describe("marge : un avoir se retire", () => {
  it("dans le mois et dans le graphique", () => {
    const invoices = marginInvoices([
      invoice({ total_ht_cents: 100_000 }),
      invoice({ kind: "avoir", total_ht_cents: 40_000 }),
    ]);
    const expenses = [{ issuedOn: "2026-12-05", htCents: 10_000 }];
    expect(moneyEnsemble({ payments: [], invoices, expenses }, NOW).margin).toEqual({
      incomeCents: 60_000,
      expensesCents: 10_000,
      marginCents: 50_000,
    });
    expect(moneyMonths({ payments: [], invoices, expenses }, NOW)[11]?.marginCents).toBe(50_000);
  });
});

describe("reste dû d'un devis signé (même règle que app.quote_balance)", () => {
  it("devis moins paiements reçus ; la retenue payée n'y entre pas", () => {
    expect(
      quoteDues(QUOTE, ledger({ payments: [payment({}), payment({ kind: "retenue" })] })),
    ).toEqual({ contractCents: 1_000_000, dueCents: 970_000 });
  });

  it("avenants signés ajoutés, situations facturées retirées", () => {
    expect(
      quoteDues(
        QUOTE,
        ledger({
          amendments: [
            { quote_id: "q1", total_ttc_cents: 200_000 },
            { quote_id: "q2", total_ttc_cents: 999_000 },
          ],
          invoices: [invoice({ kind: "situation", quote_id: "q1", total_ttc_cents: 500_000 })],
        }),
      ),
    ).toEqual({ contractCents: 1_200_000, dueCents: 700_000 });
  });

  it("avoirs : déduits du solde, sauf sur une situation ou un remboursement par carte", () => {
    const situation = invoice({ id: "s", kind: "situation", quote_id: "q1", total_ttc_cents: 1 });
    const avoir = (over: Partial<LedgerInvoice>) =>
      invoice({ kind: "avoir", quote_id: "q1", total_ttc_cents: 50_000, ...over });
    const due = (extra: LedgerInvoice) =>
      quoteDues(QUOTE, ledger({ invoices: [situation, extra] })).dueCents;
    expect(due(avoir({ credited_invoice_id: "x" }))).toBe(949_999);
    expect(due(avoir({ credited_invoice_id: "s" }))).toBe(999_999);
    expect(due(avoir({ credited_invoice_id: "x", stripe_refund_id: "re_1" }))).toBe(999_999);
    // Avoir de trop-perçu d'un avenant : l'argent rendu revient dans le compte.
    expect(due(avoir({ amendment_id: "a1" }))).toBe(1_049_999);
  });

  it("retenue de garantie : ce que prendra le solde n'est pas encore dû", () => {
    const retentions = [{ id: "q1", retention_percent: 5 }];
    expect(quoteDues(QUOTE, ledger({ retentions })).dueCents).toBe(950_000);
    // Une situation en a déjà pris une part : le solde complète jusqu'à 5 % du total.
    expect(
      quoteDues(
        QUOTE,
        ledger({
          retentions,
          invoices: [
            invoice({
              kind: "situation",
              quote_id: "q1",
              total_ttc_cents: 400_000,
              retention_cents: 20_000,
            }),
          ],
        }),
      ).dueCents,
    ).toBe(600_000 - 30_000);
    // Solde facturé et payé net : plus rien n'est dû.
    expect(
      quoteDues(
        QUOTE,
        ledger({
          retentions,
          payments: [payment({ kind: "solde", amount_cents: 950_000 })],
          invoices: [
            invoice({
              kind: "solde",
              quote_id: "q1",
              total_ttc_cents: 1_000_000,
              retention_cents: 50_000,
            }),
          ],
        }),
      ).dueCents,
    ).toBe(0);
  });
});

describe("tableau de bord à partir des lignes de la base", () => {
  const chantier = (id: string, status: "en_cours" | "receptionne") => ({
    chantier_id: id,
    status,
    title: id,
    client_first_name: null,
    client_last_name: null,
    start_at: null,
  });
  const quote = (n: number, total: number) => ({
    quote_id: `q${n}`,
    chantier_id: `c${n}`,
    status: "signe",
    total_ttc_cents: total,
    sent_at: null,
    title: `c${n}`,
    client_name: null,
  });

  it("« à venir », « soldes à réclamer » et encaissé suivent les mêmes règles", () => {
    const input = activityInputFromRows({
      payments: [{ ...payment({}), chantier_id: "c1", kind: "acompte" }],
      quotes: [quote(1, 1_000_000), quote(2, 300_000), quote(3, 100_000)],
      chantiers: [
        chantier("c1", "en_cours"),
        chantier("c2", "receptionne"),
        chantier("c3", "en_cours"),
      ],
      invoices: [
        invoice({
          kind: "situation",
          quote_id: "q2",
          total_ttc_cents: 100_000,
          paid_on: "2026-12-08",
        }),
        invoice({ kind: "situation", quote_id: "q3", total_ttc_cents: 100_000 }),
      ],
      amendments: [{ quote_id: "q1", total_ttc_cents: 50_000 }],
      retentions: [],
    });
    const activity = dashboardActivity(input, 2026, NOW);
    expect(activity.upcomingCents).toBe(1_020_000);
    expect(activity.inProgress.map((c) => [c.totalCents, c.remainingCents])).toEqual([
      [1_050_000, 1_020_000],
      [100_000, 0],
    ]);
    expect(activity.toCollectCents).toBe(200_000);
    expect(activity.months[11]).toBe(130_000);
  });
});
