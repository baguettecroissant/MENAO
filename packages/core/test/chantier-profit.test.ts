import { describe, expect, it } from "vitest";
import {
  LOW_MARGIN_PERCENT,
  PROFIT_LIST_MAX,
  chantierProfit,
  chantierProfitList,
  parseChantierProfits,
  profitClientName,
} from "../src/chantier-profit";

describe("chantierProfit (F-301)", () => {
  it("marge réelle = devis signé HT (avenants compris) − dépenses HT", () => {
    const profit = chantierProfit({
      signedHtCents: 600_000,
      expensesHtCents: 184_410,
      expenseCount: 5,
      plannedPurchasesCents: null,
    });
    expect(profit.marginCents).toBe(415_590);
    expect(profit.marginPercent).toBe(69);
    expect(profit.tone).toBe("good");
    expect(profit.planned).toBeNull();
  });

  it("chantier sans dépense : toute la somme signée, 100 %", () => {
    const profit = chantierProfit({
      signedHtCents: 250_000,
      expensesHtCents: 0,
      expenseCount: 0,
      plannedPurchasesCents: null,
    });
    expect(profit).toMatchObject({ marginCents: 250_000, marginPercent: 100, tone: "good" });
  });

  it("marge négative : à perte", () => {
    const profit = chantierProfit({
      signedHtCents: 300_000,
      expensesHtCents: 324_000,
      expenseCount: 9,
      plannedPurchasesCents: null,
    });
    expect(profit.marginCents).toBe(-24_000);
    expect(profit.marginPercent).toBe(-8);
    expect(profit.tone).toBe("loss");
  });

  it("marge faible sous le seuil, bonne à partir du seuil", () => {
    const at = (expenses: number) =>
      chantierProfit({
        signedHtCents: 100_000,
        expensesHtCents: expenses,
        expenseCount: 1,
        plannedPurchasesCents: null,
      });
    expect(at(76_000)).toMatchObject({ marginPercent: 24, tone: "low" });
    expect(at(100_000 - LOW_MARGIN_PERCENT * 1000)).toMatchObject({
      marginPercent: LOW_MARGIN_PERCENT,
      tone: "good",
    });
    expect(at(100_000)).toMatchObject({ marginCents: 0, marginPercent: 0, tone: "low" });
  });

  it("devis signé à 0 € : pas de pourcentage", () => {
    expect(
      chantierProfit({
        signedHtCents: 0,
        expensesHtCents: 0,
        expenseCount: 0,
        plannedPurchasesCents: null,
      }),
    ).toMatchObject({ marginCents: 0, marginPercent: null, tone: "low" });
    expect(
      chantierProfit({
        signedHtCents: 0,
        expensesHtCents: 5_000,
        expenseCount: 1,
        plannedPurchasesCents: null,
      }),
    ).toMatchObject({ marginCents: -5_000, marginPercent: null, tone: "loss" });
  });

  it("avenant en moins-value : le devis signé baisse, la marge suit", () => {
    // 6 000 € de devis, avenant signé de − 1 000 € : 5 000 € signés.
    const profit = chantierProfit({
      signedHtCents: 600_000 - 100_000,
      expensesHtCents: 200_000,
      expenseCount: 2,
      plannedPurchasesCents: null,
    });
    expect(profit).toMatchObject({
      signedHtCents: 500_000,
      marginCents: 300_000,
      marginPercent: 60,
    });
  });

  it("achats prévus au devis : écart en plus", () => {
    const { planned } = chantierProfit({
      signedHtCents: 600_000,
      expensesHtCents: 184_410,
      expenseCount: 5,
      plannedPurchasesCents: 162_000,
    });
    expect(planned).toEqual({
      plannedCents: 162_000,
      actualCents: 184_410,
      gapCents: 22_410,
      direction: "over",
      plannedShare: 162_000 / 184_410,
      actualShare: 1,
    });
  });

  it("achats prévus au devis : écart en moins, ou pile", () => {
    const under = chantierProfit({
      signedHtCents: 600_000,
      expensesHtCents: 100_000,
      expenseCount: 2,
      plannedPurchasesCents: 162_000,
    }).planned;
    expect(under).toMatchObject({
      gapCents: 62_000,
      direction: "under",
      plannedShare: 1,
      actualShare: 100_000 / 162_000,
    });
    const equal = chantierProfit({
      signedHtCents: 600_000,
      expensesHtCents: 162_000,
      expenseCount: 2,
      plannedPurchasesCents: 162_000,
    }).planned;
    expect(equal).toMatchObject({ gapCents: 0, direction: "equal" });
  });

  it("aucun coût saisi dans le devis (null ou 0) : pas d'achats prévus", () => {
    for (const plannedPurchasesCents of [null, 0]) {
      expect(
        chantierProfit({
          signedHtCents: 600_000,
          expensesHtCents: 100_000,
          expenseCount: 2,
          plannedPurchasesCents,
        }).planned,
      ).toBeNull();
    }
  });
});

describe("parseChantierProfits (F-301)", () => {
  it("lit les lignes de la base, écarte ce qui est invalide", () => {
    expect(
      parseChantierProfits([
        {
          chantier_id: "c1",
          signed_at: "2027-01-05T10:00:00Z",
          signed_ht_cents: 600000,
          expenses_ht_cents: 184410,
          expense_count: 5,
          planned_purchases_cents: 162000,
        },
        {
          chantier_id: "c2",
          signed_at: null,
          signed_ht_cents: "300000",
          expenses_ht_cents: null,
          expense_count: null,
          planned_purchases_cents: null,
        },
        { signed_ht_cents: 1 },
        "x",
      ]),
    ).toEqual([
      {
        chantierId: "c1",
        signedAt: "2027-01-05T10:00:00Z",
        signedHtCents: 600000,
        expensesHtCents: 184410,
        expenseCount: 5,
        plannedPurchasesCents: 162000,
      },
      {
        chantierId: "c2",
        signedAt: null,
        signedHtCents: 300000,
        expensesHtCents: 0,
        expenseCount: 0,
        plannedPurchasesCents: null,
      },
    ]);
    expect(parseChantierProfits(null)).toEqual([]);
    expect(parseChantierProfits({})).toEqual([]);
  });
});

describe("chantierProfitList (F-301)", () => {
  const row = (chantierId: string, signedAt: string, expenses: number, count: number) => ({
    chantierId,
    signedAt,
    signedHtCents: 100_000,
    expensesHtCents: expenses,
    expenseCount: count,
    plannedPurchasesCents: null,
  });
  const chantiers = [
    {
      chantier_id: "a",
      title: "Rénovation du séjour. Deux pièces.",
      client_first_name: "Hélène",
      client_last_name: "Garcia",
    },
    {
      chantier_id: "b",
      title: "Hall d'entrée",
      client_first_name: "SCI Les Pins",
      client_last_name: null,
    },
    { chantier_id: "c", title: "Salle de bains", client_first_name: null, client_last_name: null },
  ];

  it("chantiers avec au moins une dépense, du devis signé le plus récent au plus ancien", () => {
    const list = chantierProfitList(
      [
        row("a", "2027-01-02T00:00:00Z", 31_000, 5),
        row("c", "2027-01-09T00:00:00Z", 124_000, 9),
        row("b", "2027-01-05T00:00:00Z", 76_000, 12),
        row("sans-depense", "2027-01-10T00:00:00Z", 0, 0),
        row("inconnu", "2027-01-11T00:00:00Z", 1_000, 1),
      ],
      chantiers,
    );
    expect(list.map((l) => l.chantierId)).toEqual(["c", "b", "a"]);
    expect(list[0]).toMatchObject({
      title: "Salle de bains",
      clientName: null,
      expenseCount: 9,
      marginCents: -24_000,
      tone: "loss",
    });
    expect(list[1]).toMatchObject({ clientName: "SCI Les Pins", marginPercent: 24, tone: "low" });
    expect(list[2]).toMatchObject({
      title: "Rénovation du séjour",
      clientName: "Hélène G.",
      marginPercent: 69,
      tone: "good",
    });
  });

  it("limite le nombre de lignes", () => {
    const many = Array.from({ length: PROFIT_LIST_MAX + 3 }, (_, i) =>
      row("a", `2027-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`, 1_000, 1),
    );
    expect(chantierProfitList(many, chantiers)).toHaveLength(PROFIT_LIST_MAX);
    expect(chantierProfitList(many, chantiers, 2)).toHaveLength(2);
  });
});

describe("profitClientName (F-301)", () => {
  it("prénom et initiale du nom ; l'un ou l'autre seul ; rien", () => {
    expect(profitClientName("Hélène", "Garcia")).toBe("Hélène G.");
    expect(profitClientName("SCI Les Pins", null)).toBe("SCI Les Pins");
    expect(profitClientName(null, "Roux")).toBe("Roux");
    expect(profitClientName(" ", null)).toBeNull();
  });
});
