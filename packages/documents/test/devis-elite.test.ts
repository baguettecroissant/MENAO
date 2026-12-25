import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { invoicePdfData, type InvoiceDocument } from "../src/invoice-data.ts";
import { quotePdfData, type QuoteDocument } from "../src/quote-data.ts";
import { QUOTE_TEXTS, quoteDocumentModel } from "../src/quote-model.ts";
import { renderQuotePdf } from "../src/quote-pdf.ts";

// Lot 111 · A (F-284) : parties, options, unité libre, remise et note du devis sur le document.
const line = (designation: string, qty: number, price: number, extra: object = {}) => ({
  type: "autre" as const,
  designation,
  description: null,
  quantity_milli: qty * 1000,
  unit: "forfait" as const,
  unit_price_ht_cents: price,
  vat_rate_bp: 1000,
  total_ht_cents: qty * price,
  ...extra,
});

const doc: QuoteDocument = {
  quote: {
    id: "q",
    artisan_id: "a",
    status: "brouillon",
    numero: null,
    version: 1,
    issued_on: "2026-12-14",
    total_ht_cents: 600_000,
    total_tva_cents: 60_000,
    total_ttc_cents: 660_000,
    vat_breakdown: [{ rateBp: 1000, baseHtCents: 600_000, tvaCents: 60_000 }],
    discount_ht_cents: 15_200,
    discount_percent_bp: null,
  },
  lines: [
    line("Protection des sols", 1, 12_000, { section: "Préparation" }),
    line("Dépose du plafond", 1, 44_800, { section: "Préparation" }),
    line("Faux plafond", 1, 558_400, { section: "Faux plafond", unit_label: "la pièce" }),
    line("Six spots LED", 6, 4_500, { section: "Faux plafond", is_option: true }),
  ],
  issuer: {
    raison_sociale: "LB PLATRERIE",
    nom_commercial: null,
    forme_juridique_code: "5710",
    siret: "00000000000000",
    tva_intracom: null,
    assujetti_tva: true,
    adresse_ligne: "1 RUE EXEMPLE",
    code_postal: "06000",
    commune: "NICE",
    email: null,
    phone: null,
    decennale: null,
  },
  client: { first_name: "Hélène", last_name: "Exemple" },
  chantier: {
    title: "Rénovation du séjour",
    adresse: null,
    code_postal: "06000",
    ville_nom: "Nice",
  },
  note: "Fournitures garanties 2 ans.",
  quote_note: "Peintures non comprises.",
  terms: null,
} as QuoteDocument;

describe("devis élite : document", () => {
  const m = quoteDocumentModel(quotePdfData(doc));

  it("titre et sous-total pour chaque partie, options à part", () => {
    expect(m.rows.map((r) => [r.kind ?? "ligne", r.designation])).toEqual([
      ["section", "Préparation"],
      ["ligne", "Protection des sols"],
      ["ligne", "Dépose du plafond"],
      ["subtotal", "Sous-total Préparation"],
      ["section", "Faux plafond"],
      ["ligne", "Faux plafond"],
      ["option", "Option : Six spots LED"],
      ["subtotal", "Sous-total Faux plafond"],
    ]);
    expect(m.rows[3]?.total).toMatch(/^568,00/);
    // Sous-total sans l'option.
    expect(m.rows[7]?.total).toMatch(/^5.584,00/);
    expect(m.rows[6]?.total).toMatch(/^\(270,00/);
    expect(m.rows[5]?.unit).toBe("la pièce");
  });

  it("remise : total des lignes, remise, puis les totaux habituels", () => {
    expect(m.totals.map(([label]) => label.replace(/\s/g, " "))).toEqual([
      QUOTE_TEXTS.totalLines,
      "Remise",
      "Total HT",
      "TVA 10 %",
      "Total TTC",
    ]);
    expect(m.totals[0]?.[1]).toMatch(/^6.152,00/);
    expect(m.totals[1]?.[1]).toMatch(/^\u2013\s152,00/);
    const pct = quoteDocumentModel(
      quotePdfData({ ...doc, quote: { ...doc.quote, discount_percent_bp: 250 } }),
    );
    expect(pct.totals[1]?.[0]).toBe("Remise (2,5 %)");
  });

  it("note du devis avant celle de l'entreprise ; mention des options", () => {
    expect(m.quoteNote).toBe("Peintures non comprises.");
    expect(m.note).toBe("Note : Fournitures garanties 2 ans.");
    expect(m.mentions[0]).toBe(QUOTE_TEXTS.optionsMention);
  });

  it("un devis sans partie, option ni remise garde exactement ses lignes", () => {
    const plain = quoteDocumentModel(
      quotePdfData({
        ...doc,
        quote: { ...doc.quote, discount_ht_cents: undefined },
        lines: [line("Pose", 1, 10_000)],
        quote_note: undefined,
      }),
    );
    expect(plain.rows).toEqual([
      {
        designation: "Pose",
        description: null,
        quantity: "1",
        unit: "forfait",
        unitPrice: expect.stringMatching(/^100,00/),
        vat: expect.stringMatching(/^10\s%$/),
        total: expect.stringMatching(/^100,00/),
      },
    ]);
    expect(plain.totals[0]?.[0]).toBe("Total HT");
    expect(plain.quoteNote).toBeNull();
  });

  it("le PDF se dessine avec parties et options", async () => {
    const bytes = await renderQuotePdf(quotePdfData(doc));
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
  });
});

describe("devis élite : facture de solde", () => {
  it("options non facturées, remise en ligne", () => {
    const solde = {
      invoice: {
        id: "i",
        numero: "FAC-2026-0002",
        kind: "solde",
        issued_on: "2026-12-20",
        paid_on: "2026-12-20",
        total_ht_cents: 600_000,
        total_tva_cents: 60_000,
        total_ttc_cents: 660_000,
        vat_breakdown: [{ rateBp: 1000, baseHtCents: 600_000, tvaCents: 60_000 }],
      },
      quote: { numero: "DEVIS-2026-0041", total_ttc_cents: 660_000, deposit_percent: 0 },
      issuer: doc.issuer,
      client: doc.client,
      chantier: doc.chantier,
      lines: doc.lines,
      quote_totals: {
        total_ht_cents: 600_000,
        total_tva_cents: 60_000,
        total_ttc_cents: 660_000,
        vat_breakdown: [{ rateBp: 1000, baseHtCents: 600_000, tvaCents: 60_000 }],
      },
      deposits: [],
    } as unknown as InvoiceDocument;
    const lines = invoicePdfData(solde).lines ?? [];
    expect(lines.map((l) => [l.designation, l.totalHtCents])).toEqual([
      ["Protection des sols", 12_000],
      ["Dépose du plafond", 44_800],
      ["Faux plafond", 558_400],
      ["Remise", -15_200],
    ]);
    expect(lines[2]?.detail).toContain("la pièce");
  });
});
