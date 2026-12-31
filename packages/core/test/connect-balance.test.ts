import { describe, expect, it } from "vitest";
import {
  availableStep,
  balanceSince,
  balanceTotalCents,
  connectBalanceFromStripe,
  demoBalance,
  maskedIban,
  payoutAlert,
  payoutContent,
  payoutHeadline,
  payoutRequestCents,
  payoutScheduleParams,
  payoutsByMonth,
  payoutsToOpen,
  shortClient,
  type BalancePayout,
  type KnownPayment,
} from "../src/connect-balance";

const at = (day: string) => Date.parse(`${day}T09:00:00Z`) / 1000;
const eur = { currency: "eur" };
const charge = (intent: string, amount: number, fee: number, more = {}) => ({
  ...eur,
  type: "charge",
  amount,
  fee,
  net: amount - fee,
  status: "available",
  source: { object: "charge", payment_intent: intent },
  ...more,
});
// Virement réel d'un compte d'essai Stripe : trois paiements, 1 461,87 € versés.
const realPayout = [
  { ...eur, type: "payout", amount: -146187, fee: 0, net: -146187 },
  charge("pi_solde", 60409, 1928),
  charge("pi_demarrage", 45305, 1452),
  charge("pi_acompte", 45305, 1452),
];
const payout = (id: string, day: string, status: string, amount: number, more = {}) => ({
  ...eur,
  id,
  object: "payout",
  amount,
  arrival_date: at(day),
  status,
  automatic: true,
  ...more,
});
const known = new Map<string, KnownPayment>([
  [
    "pi_solde",
    {
      paymentIntent: "pi_solde",
      client: "Lucie Roussel",
      title: "Chauffe-eau",
      tranche: "solde",
      chantierId: "c1",
    },
  ],
]);
const account = {
  payouts_enabled: true,
  settings: { payouts: { schedule: { interval: "daily", delay_days: 7 } } },
  external_accounts: {
    data: [
      {
        object: "bank_account",
        bank_name: "CREDIT AGRICOLE",
        last4: "4417",
        country: "FR",
        ...eur,
        default_for_currency: true,
      },
    ],
  },
};
const read = (payouts: unknown[], more = {}) =>
  connectBalanceFromStripe({
    balance: { available: [{ ...eur, amount: 31495 }], pending: [{ ...eur, amount: 63015 }] },
    payouts,
    morePayouts: false,
    account,
    transactions: [],
    monthStart: at("2026-12-01"),
    contents: new Map(),
    known,
    ...more,
  });

describe("contenu d'un virement", () => {
  it("les lignes moins les frais font le montant versé", () => {
    const content = payoutContent(realPayout);
    expect(content.movements).toHaveLength(3);
    expect(content.feesCents).toBe(4832);
    expect(content.movements.reduce((t, m) => t + m.amountCents, 0) - content.feesCents).toBe(
      146187,
    );
  });

  it("frais prélevés à part, remboursement, litige et virement revenu", () => {
    const content = payoutContent([
      charge("pi_1", 100000, 1525),
      { ...eur, type: "stripe_fee", amount: -200, fee: 0, net: -200 },
      {
        ...eur,
        type: "refund",
        amount: -30000,
        fee: 0,
        net: -30000,
        source: { payment_intent: "pi_1" },
      },
      { ...eur, type: "adjustment", amount: -5000, fee: 2000, net: -7000, source: null },
      { ...eur, type: "payout_failure", amount: 8000, fee: 0, net: 8000, source: "po_1" },
      { currency: "usd", type: "charge", amount: 999, fee: 9 },
    ]);
    expect(content.movements.map((m) => [m.kind, m.paymentIntent, m.amountCents])).toEqual([
      ["paiement", "pi_1", 100000],
      ["remboursement", "pi_1", -30000],
      ["litige", null, -5000],
      ["retour", null, 8000],
    ]);
    expect(content.feesCents).toBe(1525 + 200 + 2000);
  });

  it("une réponse illisible donne un contenu vide", () => {
    expect(payoutContent(null)).toEqual({ movements: [], feesCents: 0 });
  });

  it("seuls les virements automatiques en euros se détaillent", () => {
    expect(
      payoutsToOpen([
        payout("a", "2026-12-20", "paid", 1),
        payout("b", "2026-12-20", "paid", 1, { automatic: false }),
        payout("c", "2026-12-20", "paid", 1, { currency: "usd" }),
      ]),
    ).toEqual(["a"]);
  });
});

describe("solde", () => {
  it("payé, disponible, en route : le total est la somme des trois", () => {
    const b = read([
      payout("po_2", "2027-01-05", "pending", 10000),
      payout("po_1", "2027-01-04", "in_transit", 165430),
      payout("po_0", "2026-12-22", "paid", 55135),
    ]);
    expect(b.onTheWayCents).toBe(175430);
    expect([b.arrivesOn, b.nextCents]).toEqual(["2027-01-04", 165430]);
    expect(balanceTotalCents(b)).toBe(31495 + 63015 + 175430);
    expect(b.bank).toEqual({ name: "CREDIT AGRICOLE", last4: "4417", country: "FR" });
    expect(b.refused).toBeNull();
    expect(b.nextCursor).toBeNull();
  });

  it("met le client sur ses paiements, garde les autres sans nom", () => {
    const b = read([payout("po_1", "2026-12-16", "paid", 146187)], {
      contents: new Map([["po_1", payoutContent(realPayout)]]),
    });
    const lines = b.payouts[0]?.lines ?? [];
    expect(lines[0]).toMatchObject({
      client: "Lucie Roussel",
      tranche: "solde",
      amountCents: 60409,
    });
    expect(lines[1]).toMatchObject({ kind: "paiement", client: null });
    expect(b.payouts[0]?.feesCents).toBe(4832);
  });

  it("virement lancé à la main : contenu inconnu, jamais vide", () => {
    const b = read([payout("po_1", "2026-12-31", "paid", 100, { automatic: false })]);
    expect(b.payouts[0]).toMatchObject({ automatic: false, lines: null });
  });

  it("date du premier paiement qui se libère, et frais du mois seulement", () => {
    const b = read([], {
      transactions: [
        charge("pi_1", 64000, 985, {
          status: "pending",
          available_on: at("2027-01-05"),
          created: at("2026-12-29"),
        }),
        charge("pi_2", 1000, 40, {
          status: "pending",
          available_on: at("2027-01-07"),
          created: at("2026-12-30"),
        }),
        charge("pi_0", 5000, 100, { created: at("2026-11-28") }),
      ],
    });
    expect([b.pendingOn, b.pendingMore]).toEqual(["2027-01-05", true]);
    expect(b.feesThisMonthCents).toBe(1025);
  });

  it("virement refusé : signalé jusqu'au prochain virement", () => {
    const failed = payout("po_1", "2027-01-04", "failed", 165430, {
      failure_code: "account_closed",
    });
    expect(read([failed]).refused).toEqual({ amountCents: 165430, refusal: "compte" });
    expect(read([payout("po_2", "2027-01-08", "pending", 165430), failed]).refused).toBeNull();
    expect(read([payout("po_2", "2027-01-08", "canceled", 165430), failed]).refused).not.toBeNull();
    expect(
      read([payout("po_1", "2027-01-04", "failed", 1, { failure_code: "declined" })]).refused
        ?.refusal,
    ).toBe("banque");
  });

  it("suite de la liste : dernier virement lu", () => {
    const list = [payout("po_2", "2027-01-04", "paid", 1), payout("po_1", "2026-12-20", "paid", 1)];
    expect(read(list, { morePayouts: true }).nextCursor).toBe("po_1");
  });

  it("réponses vides : rien ne casse", () => {
    const b = connectBalanceFromStripe({
      balance: null,
      payouts: null,
      morePayouts: false,
      account: null,
      transactions: null,
      monthStart: 0,
      contents: new Map(),
      known: new Map(),
    });
    expect(balanceTotalCents(b)).toBe(0);
    expect(b.payoutsEnabled).toBe(false);
  });

  it("mouvements lus sur trois semaines au moins", () => {
    const month = at("2027-01-01");
    expect(balanceSince(month, new Date("2027-01-02T09:00:00Z"))).toBe(at("2026-12-12"));
    expect(balanceSince(month, new Date("2027-01-31T09:00:00Z"))).toBe(month);
  });
});

describe("affichage", () => {
  const row = (id: string, arrivalDate: string): BalancePayout => ({
    id,
    arrivalDate,
    amountCents: 1,
    status: "paid",
    automatic: true,
    refusal: null,
    lines: null,
    feesCents: 0,
  });
  it("range par mois, le plus récent d'abord", () => {
    const months = payoutsByMonth([
      row("a", "2026-12-22"),
      row("b", "2027-01-04"),
      row("c", "2026-12-29"),
    ]);
    expect(months.map((m) => [m.month, m.payouts.map((p) => p.id)])).toEqual([
      ["2027-01", ["b"]],
      ["2026-12", ["c", "a"]],
    ]);
  });

  it("nomme un virement par ses clients", () => {
    const line = (client: string | null, title: string | null, kind = "paiement" as const) => ({
      kind,
      client,
      title,
      tranche: null,
      chantierId: null,
      amountCents: 1,
    });
    expect(payoutHeadline({ lines: [line("Marc", "Robinets")] })).toEqual({
      count: 1,
      clients: ["Marc"],
      title: "Robinets",
    });
    expect(
      payoutHeadline({ lines: [line("Paul", "Bain"), line("Lucie", "Ballon")] }),
    ).toMatchObject({ count: 2, clients: ["Paul", "Lucie"], title: null });
    expect(payoutHeadline({ lines: null })).toBeNull();
  });

  it("raccourcit un nom, jamais celui d'une société", () => {
    expect(
      ["Paul Mercier", "Élise", "SCI Tamaris", "Copropriété Le Miramar"].map(shortClient),
    ).toEqual(["Mercier", "Élise", "SCI Tamaris", "Copropriété Le Miramar"]);
  });

  it("dit ce qui va arriver à l'argent disponible", () => {
    const schedule = {
      interval: "weekly",
      delayDays: 7,
      weeklyAnchor: "monday",
      monthlyAnchor: null,
    } as const;
    const step = (availableCents: number, payoutsEnabled = true) =>
      availableStep({ availableCents, payoutsEnabled, schedule });
    expect([step(-5), step(0), step(5, false), step(5)]).toEqual([
      "negatif",
      "vide",
      "arrete",
      "weekly",
    ]);
  });

  it("masque l'IBAN", () => {
    expect(maskedIban({ last4: "4417", country: "FR" })).toBe("FR76 •••• •••• 4417");
    expect(maskedIban({ last4: "4417", country: "MC" })).toBe("MC •••• •••• 4417");
    expect(maskedIban({ last4: "4417", country: null })).toBe("•••• •••• 4417");
  });
});

describe("gérer ses virements", () => {
  it("garde le jour déjà choisi, sinon lundi ou le 1er", () => {
    expect(payoutScheduleParams("weekly", null)).toEqual({
      interval: "weekly",
      weekly_anchor: "monday",
    });
    expect(
      payoutScheduleParams("weekly", {
        interval: "weekly",
        delayDays: 7,
        weeklyAnchor: "friday",
        monthlyAnchor: null,
      }),
    ).toEqual({ interval: "weekly", weekly_anchor: "friday" });
    expect(payoutScheduleParams("monthly", null)).toEqual({
      interval: "monthly",
      monthly_anchor: 1,
    });
    expect(payoutScheduleParams("manual", null)).toEqual({ interval: "manual" });
    expect(payoutScheduleParams("toujours", null)).toBeNull();
  });

  it("ne vire jamais plus que le disponible", () => {
    expect(payoutRequestCents(31495, 31495)).toBe(31495);
    expect(payoutRequestCents(31496, 31495)).toBeNull();
    for (const wrong of [0, -1, 1.5, "100", null])
      expect(payoutRequestCents(wrong, 31495)).toBeNull();
  });
});

describe("alertes", () => {
  const po = (status: string, more = {}) =>
    payout("po_1", "2027-01-04", status, 165430, { destination: { last4: "4417" }, ...more });
  it("parti, arrivé, refusé", () => {
    expect(payoutAlert("payout.created", po("pending"))).toMatchObject({
      moment: "parti",
      amountCents: 165430,
      arrivalDate: "2027-01-04",
      last4: "4417",
    });
    expect(payoutAlert("payout.paid", po("paid"))?.moment).toBe("arrive");
    expect(
      payoutAlert("payout.failed", po("failed", { failure_code: "no_account" })),
    ).toMatchObject({ moment: "refuse", refusal: "compte" });
  });
  it("événement en retard ou étranger : rien", () => {
    expect(payoutAlert("payout.created", po("paid"))).toBeNull();
    expect(payoutAlert("payout.paid", po("failed"))).toBeNull();
    expect(payoutAlert("payout.updated", po("paid"))).toBeNull();
    expect(payoutAlert("payout.paid", { ...po("paid"), currency: "usd" })).toBeNull();
    expect(payoutAlert("payout.paid", null)).toBeNull();
  });
});

describe("comptes de démonstration", () => {
  const paid = (paidOn: string, amountCents: number) => ({
    paymentIntent: paidOn,
    client: "Paul",
    title: "Bain",
    tranche: "acompte",
    chantierId: "c1",
    amountCents,
    paidOn,
  });
  it("range les paiements d'exemple dans le chemin de l'argent", () => {
    const b = demoBalance(
      [
        paid("2027-01-03", 100000),
        paid("2026-12-27", 50000),
        paid("2026-12-10", 20000),
        paid("2027-02-01", 1),
      ],
      "2027-01-04",
    );
    expect(b.pendingCents).toBe(100000 - 1525);
    expect(b.pendingOn).toBe("2027-01-10");
    expect(b.payouts.map((p) => [p.arrivalDate, p.status])).toEqual([
      ["2027-01-05", "in_transit"],
      ["2026-12-21", "paid"],
    ]);
    expect(b.onTheWayCents).toBe(50000 - 775);
    expect(b.feesThisMonthCents).toBe(1525);
  });
  it("garde toujours un paiement en attente et un virement en route", () => {
    const old = [paid("2026-11-20", 100000), paid("2026-11-10", 50000), paid("2026-10-01", 20000)];
    const b = demoBalance(old, "2027-01-06");
    expect(b.pendingCents).toBe(100000 - 1525);
    expect([b.arrivesOn, b.nextCents]).toEqual(["2027-01-07", 50000 - 775]);
    expect(b.payouts).toHaveLength(2);
  });
  it("sans paiement : solde à zéro", () => {
    expect(balanceTotalCents(demoBalance([], "2027-01-04"))).toBe(0);
  });
});
