import { describe, expect, it } from "vitest";
import {
  AMENDMENT_OPEN_STATUSES,
  amendmentLinesFromVoice,
  amendmentPayment,
  amendmentTotals,
  canAmend,
  chantierTotalTtcCents,
  type AmendmentLine,
} from "../src/amendment";

const plus = (q: number, p: number, vat = 1000): AmendmentLine => ({
  direction: "plus",
  type: "materiel",
  designation: "Ligne en plus",
  quantityMilli: q * 1000,
  unit: "u",
  unitPriceHtCents: p,
  vatRateBp: vat,
});
const moins = (q: number, p: number, vat = 1000): AmendmentLine => ({
  ...plus(q, p, vat),
  direction: "moins",
  designation: "Ligne en moins",
});

describe("totaux de l'avenant", () => {
  it("additionne les plus-values et retire les moins-values (maquette du lot 112)", () => {
    const t = amendmentTotals([
      { ...plus(6, 5200), unit: "m2" },
      plus(4, 4500),
      { ...moins(4, 6500), unit: "ml" },
    ]);
    expect(t.plusHtCents).toBe(49_200);
    expect(t.moinsHtCents).toBe(26_000);
    expect(t.totalHtCents).toBe(23_200);
    expect(t.totalTvaCents).toBe(2_320);
    expect(t.totalTtcCents).toBe(25_520);
    expect(t.vat).toEqual([{ rateBp: 1000, baseHtCents: 23_200, tvaCents: 2_320 }]);
  });

  it("calcule la TVA par taux, y compris négative", () => {
    const t = amendmentTotals([plus(1, 10_000, 2000), moins(1, 5_005, 550)]);
    expect(t.vat).toEqual([
      { rateBp: 550, baseHtCents: -5_005, tvaCents: -275 },
      { rateBp: 2000, baseHtCents: 10_000, tvaCents: 2_000 },
    ]);
    expect(t.totalTtcCents).toBe(10_000 - 5_005 + 2_000 - 275);
  });

  it("une moins-value seule fait baisser le total", () => {
    const t = amendmentTotals([moins(2, 15_000)]);
    expect(t.totalHtCents).toBe(-30_000);
    expect(t.totalTtcCents).toBe(-33_000);
  });

  it("arrondit la TVA négative comme la positive (moitié loin de zéro)", () => {
    expect(amendmentTotals([plus(1, 5, 1000)]).totalTvaCents).toBe(1);
    expect(amendmentTotals([moins(1, 5, 1000)]).totalTvaCents).toBe(-1);
  });
});

describe("total du chantier et paiement", () => {
  it("total = devis signé + avenants signés", () => {
    expect(chantierTotalTtcCents(660_000, [25_520, -10_000])).toBe(675_520);
  });

  it("ajouté au solde par défaut", () => {
    expect(amendmentPayment(25_520, { mode: "solde" })).toEqual({
      depositCents: 0,
      toBalanceCents: 25_520,
    });
  });

  it("acompte en option, au centime inférieur comme l'échéancier, le reste au solde", () => {
    expect(amendmentPayment(25_520, { mode: "acompte", depositPercent: 30 })).toEqual({
      depositCents: 7_656,
      toBalanceCents: 17_864,
    });
  });

  it("une moins-value n'a jamais d'acompte", () => {
    expect(amendmentPayment(-33_000, { mode: "acompte", depositPercent: 30 })).toEqual({
      depositCents: 0,
      toBalanceCents: -33_000,
    });
  });
});

describe("statuts du chantier", () => {
  it("avenant possible entre la signature et la réception", () => {
    expect(canAmend("devis_signe")).toBe(true);
    expect(canAmend("en_cours")).toBe(true);
    expect(canAmend("travaux_termines")).toBe(true);
    expect(canAmend("devis_envoye")).toBe(false);
    expect(canAmend("reserves_a_lever")).toBe(false);
    expect(canAmend("receptionne")).toBe(false);
    expect(AMENDMENT_OPEN_STATUSES).not.toContain("cloture");
  });
});

describe("dictée de l'avenant", () => {
  const signed = [
    {
      id: "l1",
      type: "materiel" as const,
      designation: "Corniche lumineuse en plâtre",
      quantityMilli: 9000,
      unit: "ml" as const,
      unitPriceHtCents: 6500,
      vatRateBp: 1000,
    },
    {
      id: "l2",
      type: "autre" as const,
      designation: "Nettoyage de fin de chantier",
      quantityMilli: 1000,
      unit: "forfait" as const,
      unitPriceHtCents: 15_000,
      vatRateBp: 1000,
    },
  ];
  const voice = (over: Record<string, unknown>) => ({
    type: "materiel" as const,
    designation: "Cloison de placard",
    description: "",
    quantityMilli: 6000,
    unit: "m2" as const,
    unitPriceHtCents: 5200,
    vatRateBp: 1000,
    ...over,
  });

  it("une nouvelle ligne devient une plus-value", () => {
    expect(amendmentLinesFromVoice(signed, [voice({})], [])).toEqual([
      {
        direction: "plus",
        type: "materiel",
        designation: "Cloison de placard",
        description: null,
        quantityMilli: 6000,
        unit: "m2",
        unitPriceHtCents: 5200,
        vatRateBp: 1000,
        quoteLineId: null,
      },
    ]);
  });

  it("une quantité réduite devient une moins-value de la différence, au prix du devis", () => {
    const [line] = amendmentLinesFromVoice(
      signed,
      [
        voice({
          designation: "Corniche lumineuse",
          quantityMilli: 5000,
          unit: "ml",
          unitPriceHtCents: 0,
          replaces: 0,
          keepPrice: true,
          keepVat: true,
        }),
      ],
      [],
    );
    expect(line).toMatchObject({
      direction: "moins",
      designation: "Corniche lumineuse en plâtre : 9 → 5 ml",
      quantityMilli: 4000,
      unit: "ml",
      unitPriceHtCents: 6500,
      quoteLineId: "l1",
    });
  });

  it("une quantité augmentée devient une plus-value de la différence", () => {
    const [line] = amendmentLinesFromVoice(
      signed,
      [voice({ quantityMilli: 11_500, unit: "ml", replaces: 0, keepPrice: true, keepVat: true })],
      [],
    );
    expect(line).toMatchObject({ direction: "plus", quantityMilli: 2500, unitPriceHtCents: 6500 });
  });

  it("un nouveau prix retire l'ancienne ligne et ajoute la nouvelle", () => {
    const lines = amendmentLinesFromVoice(
      signed,
      [
        voice({
          quantityMilli: 9000,
          unit: "ml",
          unitPriceHtCents: 7000,
          replaces: 0,
          keepVat: true,
        }),
      ],
      [],
    );
    expect(lines.map((l) => [l.direction, l.quantityMilli, l.unitPriceHtCents])).toEqual([
      ["moins", 9000, 6500],
      ["plus", 9000, 7000],
    ]);
  });

  it("une ligne retirée devient une moins-value complète ; rien si rien ne change", () => {
    const lines = amendmentLinesFromVoice(
      signed,
      [voice({ quantityMilli: 9000, unit: "ml", replaces: 0, keepPrice: true, keepVat: true })],
      [1],
    );
    expect(lines).toEqual([
      expect.objectContaining({
        direction: "moins",
        designation: "Nettoyage de fin de chantier",
        quantityMilli: 1000,
        unitPriceHtCents: 15_000,
        quoteLineId: "l2",
      }),
    ]);
  });
});
