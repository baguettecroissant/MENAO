import { describe, expect, it } from "vitest";
import {
  balanceRetentionCents,
  chantierPayments,
  netToPayCents,
  parseChantierMoneySummary,
  parseLinkPaymentView,
  parseMoneyOverview,
  parseRetention,
  remainingCents,
  retentionAlertDue,
  retentionOf,
  retentionPercentValid,
  retentionReleaseOn,
  retentionState,
  retentionWorkTtcCents,
  retentionsTotalCents,
  scheduleWithRetention,
  situationRetentionCents,
  type ChantierPaymentsInput,
  type SituationLine,
  quoteRetentionFrom,
} from "../src";

// Chantier fictif de la maquette du lot 114 : 6 000 € HT à 10 %, soit 6 600 € TTC, retenue de 5 %.
const lines: SituationLine[] = [
  { section: "Cloisons", totalHtCents: 300000, vatRateBp: 1000 },
  { section: "Peinture", totalHtCents: 300000, vatRateBp: 1000 },
];
const quoteVat = [{ rateBp: 1000, baseHtCents: 600000, tvaCents: 60000 }];
const TTC = 660000;

describe("retenue de garantie : taux et arrondis (lot 114)", () => {
  it("taux de 1 à 5 %, entier", () => {
    expect([0, 1, 3, 5, 6, 2.5].map(retentionPercentValid)).toEqual([
      false,
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it("taux × montant au centime le plus proche, la moitié vers le haut", () => {
    expect(retentionOf(TTC, 5)).toBe(33000);
    expect(retentionOf(333, 5)).toBe(17);
    expect(retentionOf(330, 5)).toBe(17);
    expect(retentionOf(10, 5)).toBe(1);
    expect(retentionOf(9, 5)).toBe(0);
    expect(retentionOf(-100, 5)).toBe(0);
    expect(retentionOf(1000, 7)).toBe(0);
  });
});

describe("retenue sur les situations et le solde", () => {
  it("maquette : 40 % des travaux → 132 €, le solde complète → 330 € au total", () => {
    const work = retentionWorkTtcCents({
      lines,
      quoteVat,
      quoteTotalTtcCents: TTC,
      progress: { Cloisons: 40, Peinture: 40 },
    });
    expect(work).toBe(264000);
    const s1 = situationRetentionCents({
      percent: 5,
      workTtcCents: work,
      creditsCents: 0,
      previousCents: 0,
      invoiceTtcCents: 184800,
    });
    expect(s1).toEqual({ cents: 13200, cumulativeCents: 13200 });
    const solde = balanceRetentionCents({
      percent: 5,
      contractTtcCents: TTC,
      previousCents: s1.cumulativeCents,
      balanceTtcCents: 316800,
    });
    expect(solde).toEqual({ cents: 19800, cumulativeCents: 33000, targetCents: 33000 });
    expect(netToPayCents(316800, solde.cents)).toBe(297000);
  });

  it("chaque situation retient la différence ; total exact malgré les arrondis", () => {
    const odd: SituationLine[] = [{ section: null, totalHtCents: 123457, vatRateBp: 550 }];
    const vat = [{ rateBp: 550, baseHtCents: 123457, tvaCents: 6790 }];
    const total = 130247;
    let previous = 0;
    for (const pct of [13, 37, 71]) {
      const work = retentionWorkTtcCents({
        lines: odd,
        quoteVat: vat,
        quoteTotalTtcCents: total,
        progress: { "": pct },
      });
      const r = situationRetentionCents({
        percent: 3,
        workTtcCents: work,
        creditsCents: 0,
        previousCents: previous,
        invoiceTtcCents: 1_000_000,
      });
      expect(r.cumulativeCents).toBe(retentionOf(work, 3));
      previous = r.cumulativeCents;
    }
    const solde = balanceRetentionCents({
      percent: 3,
      contractTtcCents: total,
      previousCents: previous,
      balanceTtcCents: 50000,
    });
    expect(solde.cumulativeCents).toBe(retentionOf(total, 3));
    expect(solde.cumulativeCents).toBe(3907);
  });

  it("avenants signés compris : plus-values avancées, moins-values en entier", () => {
    const work = retentionWorkTtcCents({
      lines,
      quoteVat,
      quoteTotalTtcCents: TTC,
      progress: { Cloisons: 50, Peinture: 0, "avenant:a1": 50 },
      amendments: [
        {
          key: "avenant:a1",
          label: "Avenant n° 1",
          plusLines: [{ vatRateBp: 1000, totalHtCents: 100000 }],
          moinsLines: [{ vatRateBp: 1000, totalHtCents: 20000 }],
          depositsTtcCents: 30000,
        },
      ],
    });
    // 150 000 (devis) + 50 000 (avenant) − 20 000 (moins-values) HT, TVA 10 %.
    expect(work).toBe(198000);
    const solde = balanceRetentionCents({
      percent: 5,
      contractTtcCents: TTC + 88000,
      previousCents: retentionOf(work, 5),
      balanceTtcCents: 500000,
    });
    expect(solde.cumulativeCents).toBe(retentionOf(748000, 5));
  });

  it("avoirs déduits des travaux facturés et du total", () => {
    expect(
      situationRetentionCents({
        percent: 5,
        workTtcCents: 264000,
        creditsCents: 64000,
        previousCents: 0,
        invoiceTtcCents: 184800,
      }).cents,
    ).toBe(10000);
    expect(
      balanceRetentionCents({
        percent: 5,
        contractTtcCents: TTC - 64000,
        previousCents: 10000,
        balanceTtcCents: 300000,
      }),
    ).toEqual({ cents: 19800, cumulativeCents: 29800, targetCents: 29800 });
  });

  it("jamais négative ni plus grande que la facture", () => {
    expect(
      situationRetentionCents({
        percent: 5,
        workTtcCents: 100000,
        creditsCents: 0,
        previousCents: 9000,
        invoiceTtcCents: 50000,
      }).cents,
    ).toBe(0);
    expect(
      balanceRetentionCents({
        percent: 5,
        contractTtcCents: TTC,
        previousCents: 0,
        balanceTtcCents: 1000,
      }).cents,
    ).toBe(1000);
  });
});

describe("échéance, alertes et état", () => {
  it("libérable un an après la réception ; 29 février → 28 février", () => {
    expect(retentionReleaseOn("2027-01-12")).toBe("2028-01-12");
    expect(retentionReleaseOn("2028-02-29")).toBe("2029-02-28");
    expect(retentionReleaseOn(null)).toBeNull();
    expect(retentionReleaseOn("12/01/2027")).toBeNull();
  });

  it("alerte 30 jours avant puis le jour J, une fois chacune, rien si payée ou bloquée", () => {
    const at = (today: string, extra: Partial<Parameters<typeof retentionAlertDue>[0]> = {}) =>
      retentionAlertDue({
        today,
        releaseOn: "2028-01-12",
        j30Sent: false,
        daySent: false,
        paid: false,
        blocked: false,
        ...extra,
      });
    expect(at("2027-12-12")).toBeNull();
    expect(at("2027-12-13")).toBe("j30");
    expect(at("2027-12-20", { j30Sent: true })).toBeNull();
    expect(at("2028-01-12", { j30Sent: true })).toBe("jour");
    expect(at("2028-01-20")).toBe("jour");
    expect(at("2028-01-20", { daySent: true })).toBeNull();
    expect(at("2028-01-12", { paid: true })).toBeNull();
    expect(at("2028-01-12", { blocked: true })).toBeNull();
    expect(at("2028-01-12", { releaseOn: null })).toBeNull();
  });

  it("état : payée, bloquée, réclamée, libérable, à venir, en cours", () => {
    const s = (extra: Partial<Parameters<typeof retentionState>[0]>) =>
      retentionState({
        today: "2028-01-12",
        releaseOn: "2028-01-12",
        claimed: false,
        blocked: false,
        paid: false,
        ...extra,
      });
    expect(s({ paid: true, blocked: true })).toBe("payee");
    expect(s({ blocked: true, claimed: true })).toBe("bloquee");
    expect(s({ claimed: true })).toBe("reclamee");
    expect(s({})).toBe("liberable");
    expect(s({ releaseOn: "2028-01-13" })).toBe("a_venir");
    expect(s({ releaseOn: null })).toBe("en_cours");
  });
});

const raw = {
  mode: "retenue",
  percent: 5,
  retained_cents: 13200,
  balance_retention_cents: 19800,
  total_cents: 33000,
  received_on: null,
  release_on: null,
  claimed_at: null,
  reserve: null,
  paid_at: null,
  in_progress: false,
  held_cents: 33000,
  state: "en_cours",
};

describe("lecture et argent du chantier", () => {
  it("lecture prudente de la retenue", () => {
    expect(parseRetention(null)).toBeNull();
    expect(parseRetention({ mode: "caution" })).toEqual({ mode: "caution" });
    expect(
      parseRetention({ ...raw, state: "inconnu", reserve: { text: "Porte", at: "x" } }),
    ).toMatchObject({
      mode: "retenue",
      totalCents: 33000,
      state: "en_cours",
      reserve: { text: "Porte", at: "x", liftedAt: null },
    });
  });

  it("situation et solde nets de la retenue, retenue à part et jamais un impayé", () => {
    const input: ChantierPaymentsInput = {
      status: "receptionne",
      balanceCents: 316800,
      quoteTotalTtcCents: TTC,
      quoteSignedAt: "2026-12-01T09:00:00Z",
      startedAt: "2026-12-08T08:00:00Z",
      receivedAt: "2027-01-12T10:00:00Z",
      schedule: [
        { trigger: "signature", amount_cents: 198000 },
        { trigger: "reception", amount_cents: 462000 },
      ],
      amendments: [],
      payments: [
        {
          id: "p1",
          kind: "acompte",
          status: "paye",
          amountCents: 198000,
          paidAt: "2026-12-02T10:00:00Z",
          amendmentId: null,
        },
      ],
      invoices: [
        {
          id: "s1",
          kind: "situation",
          numero: "FAC-2026-0052",
          issuedOn: "2026-12-20",
          totalTtcCents: 145200,
          paidOn: "2026-12-28",
          paymentId: null,
          amendmentId: null,
          creditedInvoiceId: null,
          situationNumber: 1,
          retentionCents: 13200,
        },
      ],
      retention: parseRetention({
        ...raw,
        received_on: "2027-01-12",
        release_on: "2028-01-12",
        state: "a_venir",
      }),
    };
    const r = chantierPayments(input);
    expect(r.lines.map((l) => [l.kind, l.state, l.amountCents])).toEqual([
      ["acompte", "paye", 198000],
      ["situation", "paye", 132000],
      ["solde", "demande", 297000],
      ["retenue", "a_venir", 33000],
    ]);
    expect(r.lines.at(-1)?.date).toBe("2028-01-12");
    expect(r.heldCents).toBe(33000);
    expect(r.collectedCents).toBe(330000);
    // 6 600 − 3 300 encaissés − 330 retenus = 2 970 à payer maintenant.
    expect(remainingCents({ ...r, collectedCents: 330000 })).toBe(297000);

    const claimed = chantierPayments({
      ...input,
      retention: parseRetention({ ...raw, state: "reclamee", claimed_at: "2028-01-12T09:00:00Z" }),
    });
    expect(claimed.lines.at(-1)).toMatchObject({ state: "demande", date: "2028-01-12T09:00:00Z" });
    expect(claimed.heldCents).toBe(0);

    const paid = chantierPayments({
      ...input,
      payments: [
        ...input.payments,
        {
          id: "p2",
          kind: "retenue",
          status: "paye",
          amountCents: 33000,
          paidAt: "2028-01-15T09:00:00Z",
          amendmentId: null,
        },
      ],
    });
    expect(paid.lines.at(-1)).toMatchObject({ kind: "retenue", state: "paye", amountCents: 33000 });
  });

  it("sans option : rien ne change", () => {
    const r = chantierPayments({
      status: "en_cours",
      balanceCents: 462000,
      quoteTotalTtcCents: TTC,
      quoteSignedAt: null,
      startedAt: null,
      receivedAt: null,
      schedule: [{ trigger: "signature", amount_cents: 198000 }],
      amendments: [],
      payments: [],
      invoices: [],
      retention: { mode: "caution" },
    });
    expect(r.lines.some((l) => l.kind === "retenue")).toBe(false);
    expect(r.heldCents).toBe(0);
  });

  it("résumé de la base : retenue et retenue de chaque facture", () => {
    const s = parseChantierMoneySummary({
      chantier_id: "c1",
      quote_id: "q1",
      status: "en_cours",
      retention: raw,
      invoices: [{ id: "i1", kind: "situation", retention_cents: 13200 }],
    });
    expect(s?.retention).toMatchObject({ mode: "retenue", totalCents: 33000 });
    expect(s?.invoices[0]?.retentionCents).toBe(13200);
  });

  it("lien : la retenue réclamée est une somme due, avec sa retenue", () => {
    const v = parseLinkPaymentView({
      company: "LB",
      due: { due_key: "retenue", tranche: "retenue", montant_cents: 41250 },
      retention: { ...raw, state: "reclamee" },
    });
    expect(v?.due).toMatchObject({ key: "retenue", kind: "retenue", amountCents: 41250 });
    expect(v?.retention).toMatchObject({ state: "reclamee" });
  });

  it("Argent : retenues de garantie et leur total", () => {
    const o = parseMoneyOverview({
      mois: {},
      retenues: [
        {
          ...raw,
          chantier_id: "c1",
          chantier: "Salle de bains",
          client: "M. Roux",
          total_cents: 41250,
        },
        { ...raw, chantier: "sans id" },
      ],
      a_encaisser: [{ chantier_id: "c1", tranche: "retenue", montant_cents: 41250 }],
    });
    expect(o?.retentions.map((r) => [r.chantier, r.client, r.totalCents])).toEqual([
      ["Salle de bains", "M. Roux", 41250],
    ]);
    expect(retentionsTotalCents(o?.retentions ?? [])).toBe(41250);
    expect(o?.open[0]?.kind).toBe("retenue");
  });

  it("échéancier du devis : réception nette, puis la retenue", () => {
    expect(
      scheduleWithRetention(
        [
          { trigger: "signature", percent: 30, amountCents: 198000 },
          { trigger: "reception", percent: 70, amountCents: 462000 },
        ],
        33000,
      ),
    ).toEqual([
      { trigger: "signature", percent: 30, amountCents: 198000 },
      { trigger: "reception", percent: 70, amountCents: 429000 },
      { trigger: "retenue", percent: null, amountCents: 33000 },
    ]);
    expect(
      scheduleWithRetention([{ trigger: "reception", percent: 100, amountCents: 1 }], 0),
    ).toHaveLength(1);
  });
});

describe("option lue dans la base (F-308)", () => {
  it("retenue avec un taux valide, caution sans taux, sinon aucune", () => {
    expect(quoteRetentionFrom("retenue", 5)).toEqual({ mode: "retenue", percent: 5 });
    expect(quoteRetentionFrom("retenue", 1)).toEqual({ mode: "retenue", percent: 1 });
    expect(quoteRetentionFrom("caution", null)).toEqual({ mode: "caution" });
    expect(quoteRetentionFrom("retenue", null)).toBeNull();
    expect(quoteRetentionFrom("retenue", 6)).toBeNull();
    expect(quoteRetentionFrom(null, 5)).toBeNull();
    expect(quoteRetentionFrom("autre", 5)).toBeNull();
  });
});
