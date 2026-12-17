import {
  parseRetention,
  situationAmounts,
  type ChantierPaymentLine,
  type ChantierPayments,
  type SituationLine,
} from "@menao/core";
import { describe, expect, it } from "vitest";
import {
  clientRetention,
  hasDetailedPayments,
  invoiceNetText,
  retentionReserveValid,
  situationRetentionInputs,
  situationRetentionPreview,
} from "./retention-view";

// Espaces insécables du format français ramenés à des espaces simples.
const plain = (text: string | null) => text?.replace(/[\u00a0\u202f]/g, " ") ?? null;

const money = (lines: ChantierPaymentLine["kind"][], amendmentCount = 0): ChantierPayments => ({
  quoteTotalCents: 660000,
  amendmentsTotalCents: 0,
  totalCents: 660000,
  amendmentCount,
  collectedCents: 0,
  balanceCents: 0,
  heldCents: 0,
  lines: lines.map((kind) => ({
    key: kind,
    kind,
    state: "a_venir",
    amountCents: 1000,
    date: null,
    invoiceNumero: null,
  })),
});

// Chantier fictif de la maquette du lot 114 : 6 000 € HT à 10 %, soit 6 600 € TTC, 5 %.
const lines: SituationLine[] = [
  { section: "Cloisons", totalHtCents: 300000, vatRateBp: 1000 },
  { section: "Peinture", totalHtCents: 300000, vatRateBp: 1000 },
];
const quoteVat = [{ rateBp: 1000, baseHtCents: 600000, tvaCents: 60000 }];
const TTC = 660000;

// Retenue lue dans chantier_money_summary (clé `retention`).
const raw = {
  mode: "retenue",
  percent: 5,
  retained_cents: 33000,
  balance_retention_cents: 0,
  total_cents: 33000,
  received_on: "2027-01-12",
  release_on: "2028-01-12",
  claimed_at: null,
  reserve: null,
  paid_at: null,
  in_progress: false,
  held_cents: 33000,
  state: "a_venir",
};

describe("paiements ligne par ligne (comme hasDetailedPayments du site)", () => {
  it("avec des avenants, des situations, des acomptes d'avenant ou une retenue", () => {
    expect(hasDetailedPayments(null)).toBe(false);
    expect(hasDetailedPayments(undefined)).toBe(false);
    expect(hasDetailedPayments(money(["acompte", "solde"]))).toBe(false);
    expect(hasDetailedPayments(money(["acompte", "solde"], 1))).toBe(true);
    expect(hasDetailedPayments(money(["acompte", "situation", "solde"]))).toBe(true);
    expect(hasDetailedPayments(money(["acompte_avenant", "solde"]))).toBe(true);
    expect(hasDetailedPayments(money(["acompte", "solde", "retenue"]))).toBe(true);
  });
});

describe("retenue vue par le client", () => {
  it("rien sans retenue, avec une caution, à 0 ou déjà payée", () => {
    expect(clientRetention(null)).toBeNull();
    expect(clientRetention(undefined)).toBeNull();
    expect(clientRetention({ mode: "caution" })).toBeNull();
    expect(clientRetention(parseRetention({ ...raw, total_cents: 0 }))).toBeNull();
    expect(
      clientRetention(parseRetention({ ...raw, state: "payee", paid_at: "2028-01-15" })),
    ).toBeNull();
  });

  it("à venir : réserve possible, rien à payer", () => {
    expect(clientRetention(parseRetention(raw))).toEqual({
      amountCents: 33000,
      canPay: false,
      claimed: false,
      inProgress: false,
      reserveAt: null,
      canReport: true,
    });
  });

  it("réclamée : à payer (le retenu), sauf paiement en cours", () => {
    const claimed = { ...raw, state: "reclamee", claimed_at: "2028-01-12T09:00:00Z" };
    expect(
      clientRetention(parseRetention({ ...claimed, retained_cents: 32000, total_cents: 33000 })),
    ).toMatchObject({ amountCents: 32000, canPay: true, claimed: true, canReport: true });
    expect(clientRetention(parseRetention({ ...claimed, in_progress: true }))).toMatchObject({
      canPay: false,
      inProgress: true,
      claimed: true,
    });
  });

  it("réserve en cours : affichée à la place du formulaire, rien à payer", () => {
    const blocked = parseRetention({
      ...raw,
      state: "bloquee",
      claimed_at: "2028-01-12T09:00:00Z",
      reserve: { text: "Joint de la douche", at: "2028-01-13T10:00:00Z", lifted_at: null },
    });
    expect(clientRetention(blocked)).toMatchObject({
      canPay: false,
      claimed: false,
      reserveAt: "2028-01-13T10:00:00Z",
      canReport: false,
    });
  });

  it("réserve de 3 à 1 000 caractères, espaces retirés", () => {
    expect(retentionReserveValid("  ok ")).toBe(false);
    expect(retentionReserveValid("Joint")).toBe(true);
    expect(retentionReserveValid("x".repeat(1000))).toBe(true);
    expect(retentionReserveValid("x".repeat(1001))).toBe(false);
  });
});

describe("factures avec retenue", () => {
  it("net à payer et retenue, rien sans retenue", () => {
    expect(plain(invoiceNetText(184800, 13200))).toBe("Net à payer 1 716,00 € · retenue 132,00 €");
    expect(invoiceNetText(184800, 0)).toBeNull();
    expect(invoiceNetText(184800, null)).toBeNull();
    expect(invoiceNetText(184800, undefined)).toBeNull();
  });
});

describe("retenue d'une situation (aperçu, comme app.invoice_retention)", () => {
  it("retenues déjà prises (situations, solde) et avoirs hors avenants", () => {
    expect(
      situationRetentionInputs([
        { kind: "situation", totalTtcCents: 184800, retentionCents: 13200, amendmentId: null },
        { kind: "situation", totalTtcCents: 99000, retentionCents: 9900, amendmentId: null },
        { kind: "solde", totalTtcCents: 50000, retentionCents: 0, amendmentId: null },
        { kind: "avoir", totalTtcCents: 66000, retentionCents: 0, amendmentId: null },
        { kind: "avoir", totalTtcCents: 12000, retentionCents: 0, amendmentId: "a1" },
        { kind: "acompte", totalTtcCents: 198000, retentionCents: 0, amendmentId: null },
      ]),
    ).toEqual({ previousCents: 23100, creditsCents: 66000 });
  });

  it("maquette du lot 114 : situation à 40 %, acompte de 30 % repris", () => {
    const progress = { Cloisons: 40, Peinture: 40 };
    const amounts = situationAmounts({
      lines,
      quoteVat,
      quoteTotalTtcCents: TTC,
      depositsTtcCents: 198000,
      progress,
      previous: [],
    });
    expect(amounts.totalTtcCents).toBe(184800);
    const preview = situationRetentionPreview({
      retention: { mode: "retenue", percent: 5 },
      work: { lines, quoteVat, quoteTotalTtcCents: TTC, progress },
      creditsCents: 0,
      previousCents: 0,
      invoiceTtcCents: amounts.totalTtcCents,
    });
    expect(preview).toEqual({ mode: "retenue", percent: 5, cents: 13200, netCents: 171600 });
  });

  it("la situation suivante retient la différence, avoirs déduits", () => {
    const work = {
      lines,
      quoteVat,
      quoteTotalTtcCents: TTC,
      progress: { Cloisons: 70, Peinture: 70 },
    };
    // 5 % × 4 620 € = 231 € cumulés, 132 € déjà retenus.
    expect(
      situationRetentionPreview({
        retention: { mode: "retenue", percent: 5 },
        work,
        creditsCents: 0,
        previousCents: 13200,
        invoiceTtcCents: 138600,
      }),
    ).toMatchObject({ cents: 9900, netCents: 128700 });
    // Avoir de 660 € : 5 % × 3 960 € = 198 €, soit 66 € de plus.
    expect(
      situationRetentionPreview({
        retention: { mode: "retenue", percent: 5 },
        work,
        creditsCents: 66000,
        previousCents: 13200,
        invoiceTtcCents: 138600,
      }),
    ).toMatchObject({ cents: 6600 });
  });

  it("jamais plus que la facture ; caution et sans option", () => {
    const work = { lines, quoteVat, quoteTotalTtcCents: TTC, progress: { Cloisons: 100 } };
    expect(
      situationRetentionPreview({
        retention: { mode: "retenue", percent: 5 },
        work,
        creditsCents: 0,
        previousCents: 0,
        invoiceTtcCents: 5000,
      }),
    ).toEqual({ mode: "retenue", percent: 5, cents: 5000, netCents: 0 });
    const base = { work, creditsCents: 0, previousCents: 0, invoiceTtcCents: 5000 };
    expect(situationRetentionPreview({ ...base, retention: { mode: "caution" } })).toEqual({
      mode: "caution",
    });
    expect(situationRetentionPreview({ ...base, retention: null })).toBeNull();
  });
});
