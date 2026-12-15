import { describe, expect, it } from "vitest";
import { chantierPayments, parseChantierMoneySummary, type ChantierPaymentsInput } from "../src";

/** Devis de 6 600 € TTC : 30 % à la signature, 30 % au démarrage, 40 % à la réception. */
const base: ChantierPaymentsInput = {
  status: "en_cours",
  balanceCents: 462000,
  quoteTotalTtcCents: 660000,
  quoteSignedAt: "2026-12-01T09:00:00Z",
  startedAt: "2026-12-08T08:00:00Z",
  receivedAt: null,
  schedule: [
    { trigger: "signature", amount_cents: 198000 },
    { trigger: "demarrage", amount_cents: 198000 },
    { trigger: "reception", amount_cents: 264000 },
  ],
  amendments: [],
  payments: [
    {
      id: "p-acompte",
      kind: "acompte",
      status: "paye",
      amountCents: 198000,
      paidAt: "2026-12-02T10:00:00Z",
      amendmentId: null,
    },
  ],
  invoices: [
    {
      id: "f-acompte",
      kind: "acompte",
      numero: "FAC-2026-0040",
      issuedOn: "2026-12-02",
      totalTtcCents: 198000,
      paidOn: null,
      paymentId: "p-acompte",
      amendmentId: null,
      creditedInvoiceId: null,
      situationNumber: null,
    },
  ],
};

describe("paiements du chantier (lot 112 F2)", () => {
  it("sans avenant : acompte payé, démarrage demandé, solde à venir (total − déjà payé − dû)", () => {
    const r = chantierPayments(base);
    expect(r.totalCents).toBe(660000);
    expect(r.amendmentCount).toBe(0);
    expect(r.collectedCents).toBe(198000);
    expect(r.lines.map((l) => [l.kind, l.state, l.amountCents, l.date, l.invoiceNumero])).toEqual([
      ["acompte", "paye", 198000, "2026-12-02T10:00:00Z", "FAC-2026-0040"],
      ["demarrage", "demande", 198000, "2026-12-08T08:00:00Z", null],
      ["solde", "a_venir", 264000, null, null],
    ]);
  });

  it("avec deux avenants : situation payée, acompte d'avenant demandé, avenants compris au solde", () => {
    const r = chantierPayments({
      ...base,
      balanceCents: 332420,
      amendments: [
        {
          id: "av1",
          number: 1,
          totalTtcCents: 25520,
          depositCents: 0,
          signedAt: "2026-12-10T09:00:00Z",
        },
        {
          id: "av2",
          number: 2,
          totalTtcCents: 174900,
          depositCents: 52470,
          signedAt: "2027-01-06T09:00:00Z",
        },
      ],
      payments: [
        ...base.payments,
        {
          id: "p-demarrage",
          kind: "demarrage",
          status: "paye",
          amountCents: 198000,
          paidAt: "2026-12-08T10:00:00Z",
          amendmentId: null,
        },
        // Paiement par carte ouvert puis abandonné : toujours demandé.
        {
          id: "p-av2",
          kind: "acompte_avenant",
          status: "en_attente",
          amountCents: 52470,
          paidAt: null,
          amendmentId: "av2",
        },
      ],
      invoices: [
        ...base.invoices,
        {
          id: "f-demarrage",
          kind: "demarrage",
          numero: "FAC-2026-0047",
          issuedOn: "2026-12-08",
          totalTtcCents: 198000,
          paidOn: null,
          paymentId: "p-demarrage",
          amendmentId: null,
          creditedInvoiceId: null,
          situationNumber: null,
        },
        {
          id: "f-sit1",
          kind: "situation",
          numero: "FAC-2027-0001",
          issuedOn: "2027-01-02",
          totalTtcCents: 132000,
          paidOn: "2027-01-05",
          paymentId: null,
          amendmentId: null,
          creditedInvoiceId: null,
          situationNumber: 1,
        },
      ],
    });
    expect(r.totalCents).toBe(660000 + 25520 + 174900);
    expect(r.amendmentCount).toBe(2);
    expect(r.collectedCents).toBe(198000 + 198000 + 132000);
    expect(r.lines.map((l) => [l.kind, l.state, l.amountCents, l.invoiceNumero])).toEqual([
      ["acompte", "paye", 198000, "FAC-2026-0040"],
      ["demarrage", "paye", 198000, "FAC-2026-0047"],
      ["situation", "paye", 132000, "FAC-2027-0001"],
      ["acompte_avenant", "demande", 52470, null],
      // 8 604,20 − 5 280,00 encaissés − 524,70 demandés.
      ["solde", "a_venir", 279950, null],
    ]);
    expect(r.lines[2]).toMatchObject({ situationNumber: 1, date: "2027-01-05" });
    expect(r.lines[3]).toMatchObject({ amendmentNumber: 2, date: "2027-01-06T09:00:00Z" });
    expect(r.lines[4]?.amendmentNumbers).toEqual([1, 2]);
  });

  it("acompte d'avenant payé : facture liée, encaissé ; situation pas encore payée : demandée", () => {
    const r = chantierPayments({
      ...base,
      balanceCents: 439000,
      amendments: [
        {
          id: "av1",
          number: 1,
          totalTtcCents: 110000,
          depositCents: 33000,
          signedAt: "2026-12-12T09:00:00Z",
        },
      ],
      payments: [
        ...base.payments,
        {
          id: "p-av1",
          kind: "acompte_avenant",
          status: "paye",
          amountCents: 33000,
          paidAt: "2026-12-13T09:00:00Z",
          amendmentId: "av1",
        },
      ],
      invoices: [
        ...base.invoices,
        {
          id: "f-av1",
          kind: "acompte_avenant",
          numero: "FAC-2026-0050",
          issuedOn: "2026-12-13",
          totalTtcCents: 33000,
          paidOn: null,
          paymentId: "p-av1",
          amendmentId: "av1",
          creditedInvoiceId: null,
          situationNumber: null,
        },
        {
          id: "f-sit1",
          kind: "situation",
          numero: "FAC-2026-0051",
          issuedOn: "2026-12-20",
          totalTtcCents: 100000,
          paidOn: null,
          paymentId: null,
          amendmentId: null,
          creditedInvoiceId: null,
          situationNumber: 1,
        },
      ],
    });
    expect(r.collectedCents).toBe(198000 + 33000);
    expect(r.lines.map((l) => [l.kind, l.state, l.amountCents, l.invoiceNumero])).toEqual([
      ["acompte", "paye", 198000, "FAC-2026-0040"],
      ["demarrage", "demande", 198000, null],
      ["acompte_avenant", "paye", 33000, "FAC-2026-0050"],
      ["situation", "demande", 100000, "FAC-2026-0051"],
      // 7 700 − 1 980 − 330 − 1 000 (situation facturée) − 1 980 (démarrage demandé).
      ["solde", "a_venir", 241000, null],
    ]);
  });

  it("réceptionné : démarrage et acompte d'avenant non réglés compris dans le solde, demandé", () => {
    const r = chantierPayments({
      ...base,
      balanceCents: 572000,
      status: "receptionne",
      receivedAt: "2027-02-01T09:00:00Z",
      amendments: [
        {
          id: "av1",
          number: 1,
          totalTtcCents: 110000,
          depositCents: 33000,
          signedAt: "2026-12-12T09:00:00Z",
        },
      ],
    });
    expect(r.lines.map((l) => [l.kind, l.state, l.amountCents, l.date])).toEqual([
      ["acompte", "paye", 198000, "2026-12-02T10:00:00Z"],
      ["solde", "demande", 660000 + 110000 - 198000, "2027-02-01T09:00:00Z"],
    ]);
  });

  it("solde payé ; avant le démarrage, le paiement au démarrage est à venir", () => {
    const paid = chantierPayments({
      ...base,
      balanceCents: 0,
      status: "cloture",
      payments: [
        ...base.payments,
        {
          id: "p-solde",
          kind: "solde",
          status: "paye",
          amountCents: 462000,
          paidAt: "2027-02-03T09:00:00Z",
          amendmentId: null,
        },
      ],
    });
    expect(paid.lines.at(-1)).toMatchObject({ kind: "solde", state: "paye", amountCents: 462000 });
    expect(paid.collectedCents).toBe(660000);
    const before = chantierPayments({ ...base, status: "planifie", startedAt: null });
    expect(before.lines.map((l) => [l.kind, l.state, l.date])).toEqual([
      ["acompte", "paye", "2026-12-02T10:00:00Z"],
      ["demarrage", "a_venir", null],
      ["solde", "a_venir", null],
    ]);
  });

  it("situation annulée par un avoir ignorée, solde jamais négatif", () => {
    const r = chantierPayments({
      ...base,
      balanceCents: 0,
      schedule: [
        { trigger: "signature", amount_cents: 198000 },
        { trigger: "reception", amount_cents: 462000 },
      ],
      amendments: [
        {
          id: "av1",
          number: 1,
          totalTtcCents: -500000,
          depositCents: 0,
          signedAt: "2026-12-12T09:00:00Z",
        },
      ],
      invoices: [
        ...base.invoices,
        {
          id: "f-sit1",
          kind: "situation",
          numero: "FAC-2026-0051",
          issuedOn: "2026-12-10",
          totalTtcCents: 50000,
          paidOn: null,
          paymentId: null,
          amendmentId: null,
          creditedInvoiceId: null,
          situationNumber: 1,
        },
        {
          id: "f-av-sit1",
          kind: "avoir",
          numero: "AV-2026-0001",
          issuedOn: "2026-12-11",
          totalTtcCents: 50000,
          paidOn: null,
          paymentId: null,
          amendmentId: null,
          creditedInvoiceId: "f-sit1",
          situationNumber: null,
        },
        {
          id: "f-trop",
          kind: "avoir",
          numero: "AV-2026-0002",
          issuedOn: "2026-12-12",
          totalTtcCents: 38000,
          paidOn: null,
          paymentId: null,
          amendmentId: "av1",
          creditedInvoiceId: "f-acompte",
          situationNumber: null,
        },
      ],
    });
    expect(r.totalCents).toBe(160000);
    expect(r.lines.map((l) => [l.kind, l.state, l.amountCents])).toEqual([
      ["acompte", "paye", 198000],
      ["solde", "a_venir", 0],
    ]);
    expect(r.lines.at(-1)?.amendmentNumbers).toEqual([1]);
  });

  it("scénario réel de staging : avenant n° 1 avec acompte payé, situation n° 1, avenant n° 2 en moins, avoir sur la situation", () => {
    const r = chantierPayments({
      status: "en_cours",
      balanceCents: 0,
      quoteTotalTtcCents: 413600,
      quoteSignedAt: "2026-12-05T09:00:00Z",
      startedAt: "2026-12-10T08:00:00Z",
      receivedAt: null,
      schedule: [
        { trigger: "signature", amount_cents: 124080 },
        { trigger: "reception", amount_cents: 289520 },
      ],
      amendments: [
        {
          id: "av1",
          number: 1,
          totalTtcCents: 74800,
          depositCents: 22440,
          signedAt: "2026-12-15T09:00:00Z",
        },
        {
          id: "av2",
          number: 2,
          totalTtcCents: -220000,
          depositCents: 0,
          signedAt: "2026-12-15T10:00:00Z",
        },
      ],
      payments: [
        {
          id: "p0",
          kind: "acompte_avenant",
          status: "annule",
          amountCents: 22440,
          paidAt: null,
          amendmentId: "av1",
        },
        {
          id: "p1",
          kind: "acompte",
          status: "paye",
          amountCents: 124080,
          paidAt: "2026-12-05T20:45:00Z",
          amendmentId: null,
        },
        {
          id: "p2",
          kind: "acompte_avenant",
          status: "paye",
          amountCents: 22440,
          paidAt: "2026-12-15T15:41:26Z",
          amendmentId: "av1",
        },
      ],
      invoices: [
        {
          id: "f1",
          kind: "acompte",
          numero: "FAC-2026-0018",
          issuedOn: "2026-12-05",
          totalTtcCents: 124080,
          paidOn: null,
          paymentId: "p1",
          amendmentId: null,
          creditedInvoiceId: null,
          situationNumber: null,
        },
        {
          id: "f2",
          kind: "acompte_avenant",
          numero: "FAC-2026-0025",
          issuedOn: "2026-12-15",
          totalTtcCents: 22440,
          paidOn: null,
          paymentId: "p2",
          amendmentId: "av1",
          creditedInvoiceId: null,
          situationNumber: null,
        },
        {
          id: "f3",
          kind: "situation",
          numero: "FAC-2026-0026",
          issuedOn: "2026-12-15",
          totalTtcCents: 170940,
          paidOn: null,
          paymentId: null,
          amendmentId: null,
          creditedInvoiceId: null,
          situationNumber: 1,
        },
        {
          id: "f4",
          kind: "avoir",
          numero: "AV-2026-0001",
          issuedOn: "2026-12-15",
          totalTtcCents: 49060,
          paidOn: null,
          paymentId: null,
          amendmentId: "av2",
          creditedInvoiceId: "f3",
          situationNumber: null,
        },
      ],
    });
    expect(r.totalCents).toBe(268400);
    expect(r.collectedCents).toBe(146520);
    expect(r.balanceCents).toBe(0);
    expect(r.lines.map((l) => [l.kind, l.state, l.amountCents, l.invoiceNumero])).toEqual([
      ["acompte", "paye", 124080, "FAC-2026-0018"],
      ["situation", "demande", 121880, "FAC-2026-0026"],
      ["acompte_avenant", "paye", 22440, "FAC-2026-0025"],
      ["solde", "a_venir", 0, null],
    ]);
  });

  it("lecture de la réponse de chantier_money_summary : clés de la base, valeurs invalides écartées", () => {
    expect(parseChantierMoneySummary(null)).toBeNull();
    expect(
      parseChantierMoneySummary({ chantier_id: "c", quote_id: "q", status: "inconnu" }),
    ).toBeNull();
    const s = parseChantierMoneySummary({
      chantier_id: "c",
      quote_id: "q",
      quote_numero: "DEVIS-2026-0041",
      status: "en_cours",
      balance_cents: 0,
      quote_total_cents: 413600,
      quote_signed_at: "2026-12-05T09:00:00Z",
      started_at: null,
      received_at: null,
      schedule: [{ trigger: "signature", percent: 30, amount_cents: 124080 }],
      amendments: [
        { id: "av1", number: 1, total_ttc_cents: 74800, deposit_cents: 22440, signed_at: null },
        "x",
      ],
      payments: [
        {
          id: "p1",
          kind: "acompte",
          status: "paye",
          amount_cents: 124080,
          paid_at: "2026-12-05",
          amendment_id: null,
        },
      ],
      invoices: [
        {
          id: "f3",
          kind: "situation",
          numero: "FAC-2026-0026",
          issued_on: "2026-12-15",
          total_ttc_cents: 170940,
          paid_on: null,
          payment_id: null,
          amendment_id: null,
          credited_invoice_id: null,
          situation_number: 1,
        },
      ],
    });
    expect(s).toMatchObject({
      chantierId: "c",
      quoteNumero: "DEVIS-2026-0041",
      quoteTotalTtcCents: 413600,
      schedule: [{ trigger: "signature", amount_cents: 124080 }],
      amendments: [
        { id: "av1", number: 1, totalTtcCents: 74800, depositCents: 22440, signedAt: null },
      ],
      invoices: [{ id: "f3", situationNumber: 1, paidOn: null }],
    });
    if (!s) throw new Error("résumé attendu");
    const r = chantierPayments(s);
    expect([r.quoteTotalCents, r.amendmentsTotalCents, r.totalCents]).toEqual([
      413600, 74800, 488400,
    ]);
  });
});
