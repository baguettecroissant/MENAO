import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { money, winAnsi } from "../src/format.ts";
import { invoicePdfData, type InvoiceDocument } from "../src/invoice-data.ts";
import { invoiceDocumentModel } from "../src/invoice-model.ts";
import { renderInvoicePdf } from "../src/invoice-pdf.ts";
import { invoiceRetentionCents, invoicesCsv, type InvoiceCsvRow } from "../src/invoices-csv.ts";
import { quotePdfData, type QuoteDocument } from "../src/quote-data.ts";
import { quoteDocumentModel } from "../src/quote-model.ts";

// Retenue de garantie (lot 114, ADR 0492) : devis de 6 600,00 € TTC, retenue de 5 %.
const issuer: QuoteDocument["issuer"] = {
  raison_sociale: "ARTISAN EXEMPLE",
  nom_commercial: null,
  forme_juridique_code: "5710",
  siret: "00000002600013",
  tva_intracom: "FR00000000026",
  assujetti_tva: true,
  adresse_ligne: "4 RUE DE LA PAIX",
  code_postal: "75002",
  commune: "PARIS",
  email: "contact@example.test",
  phone: null,
  decennale: null,
};
const chantier = {
  title: "Hall d'entrée",
  adresse: "1 Rue de l'Exemple 06000 Nice",
  code_postal: "06000",
  ville_nom: "Nice",
};

const quoteDoc: QuoteDocument = {
  quote: {
    id: "ad000000-0000-4000-8000-000000000114",
    artisan_id: "ad400000-0000-4000-8000-000000000114",
    status: "envoye",
    numero: "DEVIS-2026-0114",
    version: 1,
    issued_on: "2026-12-16",
    total_ht_cents: 600_000,
    total_tva_cents: 60_000,
    total_ttc_cents: 660_000,
    vat_breakdown: [{ rateBp: 1000, baseHtCents: 600_000, tvaCents: 60_000 }],
  },
  lines: [],
  issuer,
  client: { first_name: "Camille", last_name: "Exemple" },
  chantier,
  terms: {
    valid_until: "2027-01-15",
    start_date: "2027-01-04",
    duration_days: 20,
    schedule: [
      { percent: 30, trigger: "signature", amount_cents: 198_000 },
      { percent: 70, trigger: "reception", amount_cents: 462_000 },
    ],
  },
};

describe("devis avec retenue de garantie (lot 114)", () => {
  it("sans option : échéancier et mentions inchangés", () => {
    const m = quoteDocumentModel(quotePdfData(quoteDoc));
    expect(m.scheduleLines).toEqual([
      winAnsi(`30 % à la signature du devis, soit ${money(198_000)}`),
      winAnsi(`70 % à la réception des travaux, soit ${money(462_000)}`),
    ]);
    expect(m.mentions.join(" ")).not.toContain("Retenue");
  });

  it("retenue : tranche de réception nette, puis la retenue un an après la réception", () => {
    const m = quoteDocumentModel(
      quotePdfData({
        ...quoteDoc,
        quote: {
          ...quoteDoc.quote,
          retention: { mode: "retenue", percent: 5, amount_cents: 33_000 },
        },
      }),
    );
    expect(m.scheduleLines).toEqual([
      winAnsi(`30 % à la signature du devis, soit ${money(198_000)}`),
      winAnsi(
        `70 % à la réception des travaux, soit ${money(429_000)}, retenue de garantie déduite`,
      ),
      winAnsi(
        `Retenue de garantie de 5 %, un an après la réception des travaux, soit ${money(33_000)}`,
      ),
    ]);
  });

  it("caution bancaire : mention, échéancier inchangé", () => {
    const m = quoteDocumentModel(
      quotePdfData({ ...quoteDoc, quote: { ...quoteDoc.quote, retention: { mode: "caution" } } }),
    );
    expect(m.scheduleLines).toHaveLength(2);
    expect(m.mentions).toContain(
      winAnsi("Retenue de garantie remplacée par une caution bancaire."),
    );
  });
});

const situation: InvoiceDocument = {
  invoice: {
    id: "ad000000-0000-4000-8000-000000000115",
    artisan_id: "ad400000-0000-4000-8000-000000000114",
    numero: "FAC-2027-0002",
    kind: "situation",
    issued_on: "2027-01-10",
    paid_on: null,
    total_ht_cents: 168_000,
    total_tva_cents: 16_800,
    total_ttc_cents: 184_800,
    vat_breakdown: [{ rateBp: 1000, baseHtCents: 168_000, tvaCents: 16_800 }],
    retention: {
      mode: "retenue",
      percent: 5,
      cents: 13_200,
      cumulative_cents: 13_200,
      final: false,
    },
  },
  quote: { numero: "DEVIS-2026-0114", total_ttc_cents: 660_000 },
  issuer,
  client: { first_name: "Camille", last_name: "Exemple" },
  chantier,
  situation: {
    number: 1,
    rows: [
      {
        title: null,
        ht_cents: 600_000,
        previous_percent: 0,
        percent: 40,
        period_ht_cents: 240_000,
      },
    ],
    work_ht_cents: 240_000,
    work_percent: 40,
  },
};

describe("facture de situation avec retenue (lot 114)", () => {
  it("total TTC gardé, retenue déduite, net à payer en dernier, mention cumulée", () => {
    const m = invoiceDocumentModel(invoicePdfData(situation));
    expect(m.totals.slice(-3)).toEqual([
      ["Total TTC", money(184_800)],
      [winAnsi("Retenue de garantie 5 % des travaux facturés"), winAnsi(`\u2013 ${money(13_200)}`)],
      [winAnsi("Net à payer"), money(171_600)],
    ]);
    expect(m.mentions).toContain(
      winAnsi(
        `Retenue de garantie cumulée : ${money(13_200)}, libérable un an après la réception des travaux.`,
      ),
    );
  });

  it("PDF produit", async () => {
    const bytes = await renderInvoicePdf(invoicePdfData(situation));
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
  });

  it("caution bancaire : mention seule, totaux inchangés", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({
        ...situation,
        invoice: { ...situation.invoice, retention: { mode: "caution" } },
      }),
    );
    expect(m.totals.at(-1)).toEqual(["Total TTC", money(184_800)]);
    expect(m.mentions).toContain(
      winAnsi("Retenue de garantie remplacée par une caution bancaire."),
    );
  });

  it("sans retenue : totaux et mentions d'avant", () => {
    const { retention: _, ...invoice } = situation.invoice;
    const m = invoiceDocumentModel(invoicePdfData({ ...situation, invoice }));
    expect(m.totals.at(-1)).toEqual(["Total TTC", money(184_800)]);
    expect(m.mentions.join(" ")).not.toContain("Retenue");
  });
});

const solde: InvoiceDocument = {
  invoice: {
    ...situation.invoice,
    id: "ad000000-0000-4000-8000-000000000116",
    numero: "FAC-2027-0003",
    kind: "solde",
    issued_on: "2027-01-20",
    total_ht_cents: 252_000,
    total_tva_cents: 25_200,
    total_ttc_cents: 277_200,
    vat_breakdown: [{ rateBp: 1000, baseHtCents: 252_000, tvaCents: 25_200 }],
    retention: {
      mode: "retenue",
      percent: 5,
      cents: 19_800,
      cumulative_cents: 33_000,
      final: true,
      base_cents: 660_000,
      release_on: "2028-01-12",
    },
  },
  quote: { numero: "DEVIS-2026-0114", total_ttc_cents: 660_000 },
  issuer,
  client: { first_name: "Camille", last_name: "Exemple" },
  chantier,
  lines: [
    {
      designation: "Travaux",
      quantity_milli: 1000,
      unit: "forfait",
      unit_price_ht_cents: 600_000,
      vat_rate_bp: 1000,
      total_ht_cents: 600_000,
    },
  ],
  quote_totals: {
    total_ht_cents: 600_000,
    total_tva_cents: 60_000,
    total_ttc_cents: 660_000,
    vat_breakdown: [{ rateBp: 1000, baseHtCents: 600_000, tvaCents: 60_000 }],
  },
  deposits: [
    { numero: "FAC-2027-0001", kind: "acompte", paid_on: "2027-01-02", total_ttc_cents: 198_000 },
    { numero: "FAC-2027-0002", kind: "situation", paid_on: "2027-01-12", total_ttc_cents: 184_800 },
  ],
};

describe("facture de solde avec retenue (lot 114)", () => {
  it("complément de retenue, net à payer, mention de la retenue totale et de sa date", () => {
    const m = invoiceDocumentModel(invoicePdfData(solde));
    expect(m.totals.slice(-3)).toEqual([
      [winAnsi("Solde TTC"), money(277_200)],
      [winAnsi("Retenue de garantie, complément"), winAnsi(`– ${money(19_800)}`)],
      [winAnsi("Net à payer"), money(257_400)],
    ]);
    expect(m.mentions).toContain(
      winAnsi(
        `Retenue de garantie totale : ${money(33_000)} (5 % de ${money(660_000)}), libérable le 12 janvier 2028 sauf réserve non levée.`,
      ),
    );
  });

  it("sans date de réception : libérable un an après la réception", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({
        ...solde,
        invoice: {
          ...solde.invoice,
          retention: {
            mode: "retenue",
            percent: 5,
            cents: 33_000,
            cumulative_cents: 33_000,
            final: true,
          },
        },
      }),
    );
    expect(m.totals.at(-2)?.[0]).toBe(winAnsi("Retenue de garantie 5 % des travaux facturés"));
    expect(m.mentions).toContain(
      winAnsi(
        `Retenue de garantie totale : ${money(33_000)} (5 %), libérable un an après la réception des travaux sauf réserve non levée.`,
      ),
    );
  });

  it("franchise de TVA : solde net, retenue, net à payer", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({ ...solde, issuer: { ...issuer, assujetti_tva: false } }),
    );
    expect(m.totals.slice(-3).map(([label]) => label)).toEqual([
      "Solde net",
      winAnsi("Retenue de garantie, complément"),
      winAnsi("Net à payer"),
    ]);
  });
});

describe("export comptable : colonne « Retenue de garantie » (lot 114)", () => {
  const row: InvoiceCsvRow = {
    numero: "FAC-2027-0002",
    issuedOn: "2027-01-10",
    kind: "Situation",
    client: "Camille Exemple",
    chantier: "Hall d'entrée",
    quoteNumero: "DEVIS-2026-0114",
    totalHtCents: 168_000,
    totalTvaCents: 16_800,
    totalTtcCents: 184_800,
    paidOn: "",
    paymentMode: "",
    amendment: "",
    retentionCents: invoiceRetentionCents({ invoice: situation.invoice }),
  };

  it("montant lu dans l'instantané, 0 sans retenue ou avec une caution", () => {
    expect(invoiceRetentionCents({ invoice: situation.invoice })).toBe(13_200);
    expect(invoiceRetentionCents({ invoice: { retention: { mode: "caution" } } })).toBe(0);
    expect(invoiceRetentionCents({})).toBe(0);
    expect(invoiceRetentionCents(null)).toBe(0);
  });

  it("dernière colonne avec l'option, vide sans retenue ; absente sans l'option", () => {
    const csv = invoicesCsv(
      ["N°", "Avenant", "Retenue de garantie"],
      [row, { ...row, retentionCents: 0 }],
      {
        amendmentColumn: true,
        retentionColumn: true,
      },
    ).split("\r\n");
    expect(csv[1]?.endsWith(';"";"132,00"')).toBe(true);
    expect(csv[2]?.endsWith(';"";""')).toBe(true);
    const without = invoicesCsv(["N°"], [row], { amendmentColumn: true }).split("\r\n");
    expect(without[1]?.includes("132,00")).toBe(false);
  });
});
