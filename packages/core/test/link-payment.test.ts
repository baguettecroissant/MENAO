import { describe, expect, it } from "vitest";
import {
  chantierPayments,
  dueLines,
  dueNow,
  parseLinkPaymentView,
  remainingCents,
  type ChantierPaymentsInput,
} from "../src";

/** Devis de 6 600 € TTC : 30 % à la signature, 30 % au démarrage, 40 % à la réception. */
const base: ChantierPaymentsInput = {
  status: "devis_signe",
  balanceCents: 660000,
  quoteTotalTtcCents: 660000,
  quoteSignedAt: "2026-12-01T09:00:00Z",
  startedAt: null,
  receivedAt: null,
  schedule: [
    { trigger: "signature", amount_cents: 198000 },
    { trigger: "demarrage", amount_cents: 198000 },
    { trigger: "reception", amount_cents: 264000 },
  ],
  amendments: [],
  payments: [],
  invoices: [],
};

const acomptePaye = {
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

const situation = (id: string, issuedOn: string, totalTtcCents: number, paidOn: string | null) => ({
  id,
  kind: "situation",
  numero: `FAC-${id}`,
  issuedOn,
  totalTtcCents,
  paidOn,
  paymentId: null,
  amendmentId: null,
  creditedInvoiceId: null,
  situationNumber: 1,
});

describe("payer depuis le lien : la somme due maintenant (lot 113)", () => {
  it("devis signé : l'acompte du devis, puis rien tant que les travaux n'ont pas commencé", () => {
    expect(dueNow(chantierPayments(base))).toMatchObject({
      key: "acompte",
      kind: "acompte",
      amountCents: 198000,
    });
    const planned = chantierPayments({ ...base, ...acomptePaye, status: "planifie" });
    expect(dueNow(planned)).toBeNull();
  });

  it("travaux en cours : le démarrage avant une situation émise plus tard", () => {
    const r = chantierPayments({
      ...base,
      ...acomptePaye,
      status: "en_cours",
      startedAt: "2026-12-08T08:00:00Z",
      balanceCents: 462000 - 145200,
      invoices: [...acomptePaye.invoices, situation("sit1", "2026-12-15", 145200, null)],
    });
    expect(dueLines(r).map((l) => [l.key, l.amountCents])).toEqual([
      ["demarrage", 198000],
      ["situation:sit1", 145200],
    ]);
    expect(dueNow(r)?.key).toBe("demarrage");
  });

  it("acompte d'avenant signé avant une situation : l'avenant d'abord, une somme à la fois", () => {
    const r = chantierPayments({
      ...base,
      ...acomptePaye,
      status: "en_cours",
      startedAt: "2026-12-08T08:00:00Z",
      schedule: [
        { trigger: "signature", amount_cents: 198000 },
        { trigger: "reception", amount_cents: 462000 },
      ],
      balanceCents: 462000 + 110000 - 100000,
      amendments: [
        {
          id: "av1",
          number: 1,
          totalTtcCents: 110000,
          depositCents: 33000,
          signedAt: "2026-12-10T09:00:00Z",
        },
      ],
      invoices: [...acomptePaye.invoices, situation("sit1", "2026-12-20", 100000, null)],
    });
    expect(dueNow(r)).toMatchObject({
      key: "avenant:av1",
      kind: "acompte_avenant",
      amountCents: 33000,
      amendmentNumber: 1,
    });
    expect(dueLines(r).map((l) => l.key)).toEqual(["avenant:av1", "situation:sit1"]);
  });

  it("situation en partie annulée par un avoir : le reste dû seulement ; payée : plus due", () => {
    const credited = chantierPayments({
      ...base,
      ...acomptePaye,
      status: "en_cours",
      startedAt: "2026-12-08T08:00:00Z",
      schedule: [
        { trigger: "signature", amount_cents: 198000 },
        { trigger: "reception", amount_cents: 462000 },
      ],
      balanceCents: 362000,
      invoices: [
        ...acomptePaye.invoices,
        situation("sit1", "2026-12-15", 100000, null),
        {
          id: "av-1",
          kind: "avoir",
          numero: "AV-2026-0001",
          issuedOn: "2026-12-16",
          totalTtcCents: 40000,
          paidOn: null,
          paymentId: null,
          amendmentId: null,
          creditedInvoiceId: "sit1",
          situationNumber: null,
        },
      ],
    });
    expect(dueNow(credited)).toMatchObject({ key: "situation:sit1", amountCents: 60000 });

    const paid = chantierPayments({
      ...base,
      ...acomptePaye,
      status: "en_cours",
      startedAt: "2026-12-08T08:00:00Z",
      schedule: [
        { trigger: "signature", amount_cents: 198000 },
        { trigger: "reception", amount_cents: 462000 },
      ],
      balanceCents: 362000,
      invoices: [...acomptePaye.invoices, situation("sit1", "2026-12-15", 100000, "2026-12-18")],
    });
    expect(dueNow(paid)).toBeNull();
    expect(remainingCents(paid)).toBe(660000 - 198000 - 100000);
  });

  it("réception : la situation encore due passe avant le solde, puis le solde (avenants compris)", () => {
    const r = chantierPayments({
      ...base,
      ...acomptePaye,
      status: "receptionne",
      startedAt: "2026-12-08T08:00:00Z",
      receivedAt: "2027-01-20T08:00:00Z",
      schedule: [
        { trigger: "signature", amount_cents: 198000 },
        { trigger: "reception", amount_cents: 462000 },
      ],
      // 6 600 + 1 100 (avenant) − 1 980 − 1 000 (situation facturée).
      balanceCents: 472000,
      amendments: [
        {
          id: "av1",
          number: 1,
          totalTtcCents: 110000,
          depositCents: 33000,
          signedAt: "2026-12-10T09:00:00Z",
        },
      ],
      invoices: [...acomptePaye.invoices, situation("sit1", "2027-01-05", 100000, null)],
    });
    expect(dueLines(r).map((l) => [l.key, l.amountCents])).toEqual([
      ["situation:sit1", 100000],
      ["solde", 472000],
    ]);
    expect(dueNow(r)?.amendmentNumbers).toBeUndefined();
  });

  it("chantier soldé : rien à payer", () => {
    const r = chantierPayments({ ...base, ...acomptePaye, status: "cloture", balanceCents: 0 });
    expect(dueNow(r)).toBeNull();
  });
});

describe("lecture de la page de paiement du lien", () => {
  it("somme due, IBAN, référence et annonce", () => {
    expect(
      parseLinkPaymentView({
        company: "LB Plâtrerie",
        iban: "FR7630006000011234567890189",
        reference: "FAC-2026-0052",
        announced_at: null,
        card: true,
        due: {
          due_key: "situation:6f1c2f0e-0000-4000-8000-000000000001",
          tranche: "situation",
          montant_cents: 145200,
          depuis: "2026-12-15T09:00:00Z",
          echeance: "2027-01-14",
          numero: "FAC-2026-0052",
          situation: 1,
        },
      }),
    ).toEqual({
      company: "LB Plâtrerie",
      iban: "FR7630006000011234567890189",
      reference: "FAC-2026-0052",
      announcedAt: null,
      card: true,
      installments: false,
      retention: null,
      due: {
        key: "situation:6f1c2f0e-0000-4000-8000-000000000001",
        kind: "situation",
        amountCents: 145200,
        since: "2026-12-15T09:00:00Z",
        dueOn: "2027-01-14",
        invoiceNumero: "FAC-2026-0052",
        situationNumber: 1,
        amendmentNumber: null,
      },
    });
  });

  it("rien à payer, montant invalide ou réponse vide", () => {
    expect(parseLinkPaymentView(null)).toBeNull();
    expect(parseLinkPaymentView({ company: "X", due: null })?.due).toBeNull();
    expect(
      parseLinkPaymentView({
        company: "X",
        due: { due_key: "acompte", tranche: "acompte", montant_cents: -5 },
      })?.due,
    ).toBeNull();
  });
});
