import { describe, expect, it } from "vitest";
import { monthBounds, monthFileText } from "../src/month-file";

describe("le mois du comptable (F-510)", () => {
  it("trouve le mois, jamais un mois à venir", () => {
    expect(monthBounds("2027-02", "2027-03-05")).toEqual({
      from: "2027-02-01",
      to: "2027-02-28",
      label: "février 2027",
    });
    expect(monthBounds("2027-04", "2027-03-05")).toBeNull();
    expect(monthBounds("2027-13", "2027-03-05")).toBeNull();
    expect(monthBounds(3, "2027-03-05")).toBeNull();
  });

  it("déduit les avoirs et dit ce qui manque, pièce par pièce", () => {
    const text = monthFileText(
      "février 2027",
      [
        {
          kind: "libre",
          total_ht_cents: 100_000,
          total_tva_cents: 20_000,
          total_ttc_cents: 120_000,
        },
        { kind: "avoir", total_ht_cents: 10_000, total_tva_cents: 2_000, total_ttc_cents: 12_000 },
      ],
      [
        {
          titre: "Raccords",
          fournisseur: "Grossiste du port",
          le: "2027-02-03",
          ht: 2_400,
          tva: 0,
          ttc: 2_400,
          piece: false,
        },
        {
          titre: "Péage",
          fournisseur: null,
          le: "2027-02-04",
          ht: 900,
          tva: 0,
          ttc: 900,
          piece: true,
        },
        {
          titre: "Tubes",
          fournisseur: null,
          le: "2027-02-05",
          ht: 1_000,
          tva: 200,
          ttc: 1_200,
          piece: true,
        },
      ],
    ).replaceAll(/[\u00a0\u202f]/g, " ");
    expect(text).toContain("1 facture, 1 avoir déduit, 900 € HT, 180 € de TVA, 1 080 € TTC");
    expect(text).toContain("3 dépenses, 43 € HT, 2 € de TVA, 45 € TTC");
    expect(text).toContain(
      "Dépenses sans ticket ni facture (1) :\n- mercredi 3 février | Grossiste du port, Raccords | 24 € TTC",
    );
    expect(text).toContain("sans TVA notée, à vérifier (1) :\n- jeudi 4 février | Péage | 9 € TTC");
    expect(monthFileText("mars 2027", [], [])).toContain("aucune facture");
  });
});
