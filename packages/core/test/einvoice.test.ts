import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EINVOICE_TEXT_LIMITS,
  EXPENSE_LIMITS,
  EXPENSE_LINE_UNITS,
  type EInvoiceLineUnit,
  type ExpenseLineUnit,
  type ExpensePieceColumns,
  decimalToCents,
  decimalToMilli,
  EInvoiceError,
  einvoiceDate,
  einvoicePieceColumns,
  einvoiceRecord,
  parseEInvoiceXml,
  parseXml,
  sirenFrom,
  XmlError,
} from "../src";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/einvoice/${name}`, import.meta.url), "utf8");

describe("lecteur XML minimal (lot 119)", () => {
  it("garde le nom local, les attributs, le texte décodé et les CDATA", () => {
    const root = parseXml(
      '<?xml version="1.0"?><a:r xmlns:a="x"><a:b c="1 &amp; 2">x &lt; y<![CDATA[ <z> ]]></a:b><d/></a:r>',
    );
    expect(root.name).toBe("r");
    expect(root.children[0]).toMatchObject({ name: "b", attrs: { c: "1 & 2" }, text: "x < y <z>" });
    expect(root.children[1]?.name).toBe("d");
  });

  it("refuse un document mal formé ou avec une DTD", () => {
    expect(() => parseXml("<a><b></a>")).toThrow(XmlError);
    expect(() => parseXml("<a>")).toThrow(XmlError);
    expect(() => parseXml('<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>')).toThrow(XmlError);
    expect(() => parseXml("<a/><b/>")).toThrow(XmlError);
  });
});

describe("nombres, dates et SIREN", () => {
  it("convertit sans flottants, arrondi au plus proche", () => {
    expect(decimalToCents("1070.5")).toBe(107050);
    expect(decimalToCents("51.666")).toBe(5167);
    expect(decimalToCents("-9.60")).toBe(-960);
    expect(decimalToCents("0.10")).toBe(10);
    expect(decimalToCents("1,5")).toBeNull();
    expect(decimalToMilli("2.5")).toBe(2500);
  });

  it("lit les dates CII (102) et ISO, refuse une date impossible", () => {
    expect(einvoiceDate("20270112")).toBe("2027-01-12");
    expect(einvoiceDate("2027-02-11")).toBe("2027-02-11");
    expect(einvoiceDate("20270230")).toBeNull();
  });

  it("tire le SIREN d'un SIREN, d'un SIRET ou d'un numéro de TVA français", () => {
    expect(sirenFrom("000 000 035")).toBe("000000035");
    expect(sirenFrom("00000002700011")).toBe("000000027");
    expect(sirenFrom("FR12000000035")).toBe("000000035");
    expect(sirenFrom("DE123456789")).toBeNull();
  });
});

describe("facture CII (Factur-X)", () => {
  const invoice = parseEInvoiceXml(fixture("cii-facture.xml"));

  it("lit l'en-tête, le fournisseur, l'acheteur et les totaux", () => {
    expect(invoice).toMatchObject({
      syntax: "cii",
      isCreditNote: false,
      number: "FA-88213",
      issuedOn: "2027-01-12",
      dueOn: "2027-02-11",
      seller: { name: "Négoce Exemple", siren: "000000035", vatNumber: "FR12000000035" },
      buyer: { siren: "000000027" },
      buyerReference: "SEJOUR DUPONT",
      deliveryAddress: "12 rue Exemple, 06000 Nice",
      totalHtCents: 107050,
      totalTvaCents: 21410,
      totalTtcCents: 128460,
      dueCents: 128460,
      vat: [{ ratePercent: "20.00", baseCents: 107050, taxCents: 21410 }],
    });
  });

  it("lit les lignes, unités et prix ramenés à l'unité", () => {
    expect(invoice.lines).toEqual([
      {
        designation: "Plaque de plâtre BA13 2,50 m",
        reference: "BA13-250",
        quantityMilli: 60000,
        unit: "u",
        unitPriceHtCents: 742,
        totalHtCents: 44520,
      },
      {
        designation: "Rail R48 & montant M48",
        reference: null,
        quantityMilli: 122000,
        unit: "m",
        unitPriceHtCents: 513,
        totalHtCents: 62530,
      },
    ]);
  });

  it("donne une pièce « À vérifier » complète, chantier proposé d'après la référence", () => {
    expect(einvoicePieceColumns(invoice)).toMatchObject({
      is_read: true,
      supplier_name: "Négoce Exemple",
      reference: "FA-88213",
      kind: "facture",
      issued_on: "2027-01-12",
      due_on: "2027-02-11",
      paid: false,
      total_ht_cents: 107050,
      total_tva_cents: 21410,
      chantier_hint: { reference: "SEJOUR DUPONT", deliveryAddress: "12 rue Exemple, 06000 Nice" },
    });
    expect(einvoiceRecord(invoice)).toMatchObject({
      number: "FA-88213",
      supplier_siren: "000000035",
      buyer_siren: "000000027",
      total_ttc_cents: 128460,
    });
  });
});

describe("facture et avoir UBL", () => {
  it("facture déjà payée (reste à payer nul) : marquée payée", () => {
    const invoice = parseEInvoiceXml(fixture("ubl-facture.xml"));
    expect(invoice).toMatchObject({
      syntax: "ubl",
      number: "KL-20931",
      seller: { name: "Location Exemple SAS", siren: "000000043" },
      orderReference: "CMD-4471",
      dueOn: "2027-01-14",
      totalTtcCents: 18600,
    });
    expect(invoice.lines[0]).toMatchObject({
      unit: "jour",
      quantityMilli: 3000,
      unitPriceHtCents: 5167,
    });
    expect(einvoicePieceColumns(invoice)).toMatchObject({
      paid: true,
      chantier_hint: { reference: "CMD-4471" },
    });
  });

  it("avoir : dépense négative, facture citée, pas d'échéance", () => {
    const credit = parseEInvoiceXml(fixture("ubl-avoir.xml"));
    expect(credit).toMatchObject({
      isCreditNote: true,
      precedingInvoice: "FA-88213",
      totalTtcCents: 5760,
    });
    expect(einvoicePieceColumns(credit)).toMatchObject({
      kind: "avoir",
      total_ht_cents: -4800,
      total_tva_cents: -960,
      due_on: null,
      paid: false,
      chantier_hint: null,
    });
    expect(einvoicePieceColumns(credit).lines[0]).toMatchObject({ total_ht_cents: 4800 });
  });
});

describe("refus", () => {
  const code = (xml: string) => {
    try {
      parseEInvoiceXml(xml);
      return null;
    } catch (error) {
      return error instanceof EInvoiceError ? error.code : "autre";
    }
  };

  it("XML illisible, autre document, autre devise, totaux incohérents", () => {
    const ubl = fixture("ubl-facture.xml");
    expect(code("<Invoice>")).toBe("illisible");
    expect(code("<Order><ID>1</ID></Order>")).toBe("format");
    expect(
      code(ubl.replace("<cbc:DocumentCurrencyCode>EUR", "<cbc:DocumentCurrencyCode>USD")),
    ).toBe("devise");
    expect(
      code(ubl.replace(">186.00</cbc:TaxInclusiveAmount>", ">187.00</cbc:TaxInclusiveAmount>")),
    ).toBe("incomplete");
    expect(code(ubl.replace("<cbc:ID>KL-20931</cbc:ID>", ""))).toBe("incomplete");
  });
});

describe("copie des types des dépenses (fichier autonome pour Deno)", () => {
  it("limites et unités identiques à expense-reading", () => {
    for (const [key, value] of Object.entries(EINVOICE_TEXT_LIMITS)) {
      expect(EXPENSE_LIMITS[key as keyof typeof EXPENSE_LIMITS]).toBe(value);
    }
    const units: readonly EInvoiceLineUnit[] = EXPENSE_LINE_UNITS;
    const back: ExpenseLineUnit = "forfait" satisfies EInvoiceLineUnit;
    expect(units).toContain(back);
  });

  it("colonnes compatibles avec ExpensePieceColumns", () => {
    const columns: ExpensePieceColumns = einvoicePieceColumns(
      parseEInvoiceXml(fixture("ubl-avoir.xml")),
    );
    expect(columns.kind).toBe("avoir");
  });
});
