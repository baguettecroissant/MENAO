import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { money } from "../src/format.ts";
import { invoicePdfData, invoicePdfFilename, type InvoiceDocument } from "../src/invoice-data.ts";
import { invoiceDocumentModel } from "../src/invoice-model.ts";
import { renderInvoicePdf } from "../src/invoice-pdf.ts";
import { JPEG_LOGO, drawnImages } from "./logo-fixtures.ts";

// Réponse de invoice_document : acompte de 30 % sur un devis de 330 € TTC (TVA 10 %).
const doc: InvoiceDocument = {
  invoice: {
    id: "ad000000-0000-4000-8000-000000000001",
    artisan_id: "ad400000-0000-4000-8000-000000000001",
    numero: "FAC-2026-0001",
    kind: "acompte",
    issued_on: "2026-10-10",
    paid_on: "2026-10-10",
    total_ht_cents: 9000,
    total_tva_cents: 900,
    total_ttc_cents: 9900,
    vat_breakdown: [{ rateBp: 1000, baseHtCents: 9000, tvaCents: 900 }],
  },
  quote: { numero: "DEVIS-2026-0001", total_ttc_cents: 33000, deposit_percent: 30 },
  issuer: {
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
    decennale: {
      assureur: "Assurances Exemple",
      numero: "DEC-123",
      couverture: "France métropolitaine",
      date_fin: "2027-01-31",
    },
  },
  client: { first_name: "Camille", last_name: "Exemple" },
  chantier: {
    title: "Installation de prises",
    adresse: "1 Rue de l'Exemple 06000 Nice",
    code_postal: "06000",
    ville_nom: "Nice",
  },
};

describe("facture d'acompte (F-35)", () => {
  it("titre, références, artisan, client, ligne d'acompte, totaux, paiement, mentions", () => {
    const m = invoiceDocumentModel(invoicePdfData(doc));
    expect(m.title).toBe("FACTURE D'ACOMPTE");
    expect(m.numberLine).toBe("N° FAC-2026-0001");
    expect(m.dateLine).toBe("Date : 10 octobre 2026");
    expect(m.quoteLine).toBe("Devis n° DEVIS-2026-0001");
    expect(m.issuerLines).toContain("SIRET : 00000002600013");
    expect(m.clientLines).toEqual(["Camille Exemple", "1 Rue de l'Exemple", "06000 Nice"]);
    expect(m.insuranceLine).toContain("Assurances Exemple, contrat n° DEC-123");
    expect(m.rows).toEqual([
      {
        designation: `Acompte de 30 % sur le devis n° DEVIS-2026-0001 (montant total TTC : ${money(33000)})`,
        total: money(9000),
      },
    ]);
    expect(m.totals.map(([label]) => label)).toEqual([
      "Total HT",
      expect.stringMatching(/^TVA 10/),
      "Total TTC",
    ]);
    expect(m.totals.at(-1)?.[1]).toBe(money(9900));
    expect(m.paymentLine).toBe(
      "Payée le 10 octobre 2026, par paiement en ligne (Stripe), directement à l'entreprise.",
    );
    const virement = invoiceDocumentModel(
      invoicePdfData({ ...doc, invoice: { ...doc.invoice, payment: { method: "virement" } } }),
    );
    expect(virement.paymentLine).toBe(
      "Payée le 10 octobre 2026, par virement, directement à l'entreprise.",
    );
    expect(m.mentions).toEqual([
      "Nature de l'opération : prestation de services.",
      "Le montant de cet acompte sera déduit de la facture de solde.",
    ]);
    expect(invoicePdfFilename(invoicePdfData(doc))).toBe("FAC-2026-0001.pdf");
  });

  it("franchise en base : total net, mention de l'article 293 B", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({
        ...doc,
        issuer: { ...doc.issuer, assujetti_tva: false, tva_intracom: null },
        invoice: {
          ...doc.invoice,
          total_ht_cents: 9900,
          total_tva_cents: 0,
          vat_breakdown: [{ rateBp: 0, baseHtCents: 9900, tvaCents: 0 }],
        },
      }),
    );
    expect(m.totals).toEqual([
      ["Total HT", money(9900)],
      ["Total net", money(9900)],
    ]);
    expect(m.mentions).toContain("TVA non applicable, art. 293 B du CGI");
  });

  it("PDF : une page, métadonnées de la facture", async () => {
    const bytes = await renderInvoicePdf(invoicePdfData(doc));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toBe("Facture FAC-2026-0001");
  });

  it("PDF : logo de l'entreprise en tête, s'il y en a un (ADR 0038)", async () => {
    const bytes = await renderInvoicePdf(invoicePdfData(doc), { logo: JPEG_LOGO });
    expect(await drawnImages(bytes)).toEqual([{ width: 60, height: 24 }]);
    expect(await drawnImages(await renderInvoicePdf(invoicePdfData(doc)))).toEqual([]);
  });

  it("paiement au démarrage : facture d'acompte de la tranche, déduite du solde (F-146)", () => {
    const start: InvoiceDocument = {
      ...doc,
      invoice: {
        ...doc.invoice,
        numero: "FAC-2026-0002",
        kind: "demarrage",
        total_ht_cents: 12000,
        total_tva_cents: 1200,
        total_ttc_cents: 13200,
        vat_breakdown: [{ rateBp: 1000, baseHtCents: 12000, tvaCents: 1200 }],
      },
      quote: { ...doc.quote, tranche_percent: 40 },
    };
    const m = invoiceDocumentModel(invoicePdfData(start));
    expect(m.title).toBe("FACTURE D'ACOMPTE");
    expect(m.rows).toEqual([
      {
        designation: `Acompte de 40 % au démarrage des travaux, sur le devis n° DEVIS-2026-0001 (montant total TTC : ${money(33000)})`,
        total: money(12000),
      },
    ]);
    expect(m.mentions).toContain("Le montant de cet acompte sera déduit de la facture de solde.");
    const solde = invoiceDocumentModel(
      invoicePdfData({
        ...doc,
        invoice: { ...doc.invoice, numero: "FAC-2026-0003", kind: "solde" },
        lines: [],
        quote_totals: {
          total_ht_cents: 30000,
          total_tva_cents: 3000,
          total_ttc_cents: 33000,
          vat_breakdown: [{ rateBp: 1000, baseHtCents: 30000, tvaCents: 3000 }],
        },
        deposits: [
          {
            numero: "FAC-2026-0001",
            kind: "acompte",
            paid_on: "2026-10-10",
            total_ttc_cents: 9900,
          },
          {
            numero: "FAC-2026-0002",
            kind: "demarrage",
            paid_on: "2026-10-20",
            total_ttc_cents: 13200,
          },
        ],
      }),
    );
    expect(solde.totals.map(([label]) => label)).toContain(
      "Acompte versé au démarrage (facture FAC-2026-0002)",
    );
    expect(solde.totals.map(([label]) => label)).toContain("Acompte versé (facture FAC-2026-0001)");
  });

  it("facture de solde : lignes du devis, totaux des travaux, acompte déduit, solde", async () => {
    const solde: InvoiceDocument = {
      ...doc,
      invoice: {
        ...doc.invoice,
        numero: "FAC-2026-0002",
        kind: "solde",
        total_ht_cents: 21000,
        total_tva_cents: 2100,
        total_ttc_cents: 23100,
        vat_breakdown: [{ rateBp: 1000, baseHtCents: 21000, tvaCents: 2100 }],
      },
      lines: [
        {
          type: "materiel",
          designation: "Prise de courant",
          description: null,
          quantity_milli: 4000,
          unit: "u",
          unit_price_ht_cents: 2250,
          vat_rate_bp: 1000,
          total_ht_cents: 9000,
        },
        {
          type: "main_oeuvre",
          designation: "Pose",
          description: null,
          quantity_milli: 3500,
          unit: "h",
          unit_price_ht_cents: 6000,
          vat_rate_bp: 1000,
          total_ht_cents: 21000,
        },
      ],
      quote_totals: {
        total_ht_cents: 30000,
        total_tva_cents: 3000,
        total_ttc_cents: 33000,
        vat_breakdown: [{ rateBp: 1000, baseHtCents: 30000, tvaCents: 3000 }],
      },
      deposits: [{ numero: "FAC-2026-0001", paid_on: "2026-10-10", total_ttc_cents: 9900 }],
    };
    const m = invoiceDocumentModel(invoicePdfData(solde));
    expect(m.title).toBe("FACTURE DE SOLDE");
    expect(m.rows).toEqual([
      { designation: `Prise de courant (4 u × ${money(2250)} HT)`, total: money(9000) },
      { designation: `Pose (3,5 h × ${money(6000)} HT)`, total: money(21000) },
    ]);
    expect(m.totals.map(([label]) => label)).toEqual([
      "Total HT des travaux",
      expect.stringMatching(/^TVA 10/),
      "Total TTC des travaux",
      "Acompte versé (facture FAC-2026-0001)",
      "Solde HT",
      expect.stringMatching(/^TVA 10.* sur le solde$/),
      "Solde TTC",
    ]);
    expect(m.totals[3]?.[1]).toBe(`\u2013 ${money(9900)}`);
    expect(m.totals.at(-1)?.[1]).toBe(money(23100));
    expect(m.mentions).toContain(
      "Facture de solde : les acomptes versés sont déduits du total des travaux.",
    );
    const pdf = await PDFDocument.load(await renderInvoicePdf(invoicePdfData(solde)));
    expect(pdf.getPageCount()).toBe(1);
  });
});

describe("facture libre et avoir (lot 111 C2a)", () => {
  const free: InvoiceDocument = {
    ...doc,
    invoice: {
      ...doc.invoice,
      numero: "FAC-2026-0007",
      kind: "libre",
      title: "Dépannage plafond",
      paid_on: null,
      due_on: "2026-11-09",
      total_ht_cents: 11500,
      total_tva_cents: 1400,
      total_ttc_cents: 12900,
      vat_breakdown: [
        { rateBp: 1000, baseHtCents: 9000, tvaCents: 900 },
        { rateBp: 2000, baseHtCents: 2500, tvaCents: 500 },
      ],
    },
    quote: { numero: null, total_ttc_cents: 12900, deposit_percent: null },
    client: {
      first_name: "Marc",
      last_name: "Exemple",
      company: "SCI LES OLIVIERS",
      siren: "123456789",
      adresse: "2 rue du Test",
      code_postal: "06000",
      ville_nom: "Nice",
    },
    chantier: {
      title: "Dépannage plafond",
      adresse: "2 rue du Test",
      code_postal: "06000",
      ville_nom: "Nice",
    },
    lines: [
      {
        designation: "Main d'œuvre",
        quantity_milli: 1500,
        unit: "h",
        unit_price_ht_cents: 6000,
        vat_rate_bp: 1000,
        total_ht_cents: 9000,
      },
      {
        designation: "Plaque de plâtre",
        quantity_milli: 2000,
        unit: "u",
        unit_label: "la plaque",
        unit_price_ht_cents: 1250,
        vat_rate_bp: 2000,
        total_ht_cents: 2500,
      },
    ],
  };

  it("facture libre à régler : lignes, client professionnel, échéance et pénalités", () => {
    const m = invoiceDocumentModel(invoicePdfData(free));
    expect(m.title).toBe("FACTURE");
    expect(m.quoteLine).toBeNull();
    expect(m.clientLines).toEqual([
      "SCI LES OLIVIERS",
      "Marc Exemple",
      "2 rue du Test",
      "06000 Nice",
      "SIREN 123456789",
    ]);
    expect(m.rows).toHaveLength(2);
    expect(m.rows[1]?.designation).toContain("la plaque");
    expect(m.totals.at(-1)?.[1]).toBe(money(12900));
    expect(m.paymentLine).toBe("À régler au plus tard le 9 novembre 2026.");
    expect(m.mentions.some((x) => x.includes("40"))).toBe(true);
  });

  it("facture libre réglée : moyen du règlement, sans pénalités", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({
        ...free,
        invoice: { ...free.invoice, paid_on: "2026-10-12", payment: { method: "cheque" } },
      }),
    );
    expect(m.paymentLine).toBe("Payée le 12 octobre 2026, par chèque, directement à l'entreprise.");
    expect(m.mentions.some((x) => x.includes("40"))).toBe(false);
  });

  it("facture à régler avec l'IBAN de l'entreprise (lot 113) : virement, référence = numéro", () => {
    const iban = "FR7630006000011234567890189";
    const due = invoiceDocumentModel(
      invoicePdfData({ ...free, invoice: { ...free.invoice, iban } }),
    );
    expect(due.transferLine?.replaceAll("\u00a0", " ")).toBe(
      `Règlement par virement : IBAN FR76 3000 6000 0112 3456 7890 189, référence ${free.invoice.numero}.`,
    );
    // Insécable d'un bout à l'autre : l'IBAN n'est jamais coupé en fin de ligne (F-377).
    expect(due.transferLine).toContain("IBAN\u00a0FR76\u00a03000\u00a0");
    const paid = invoiceDocumentModel(
      invoicePdfData({
        ...free,
        invoice: { ...free.invoice, iban, paid_on: "2026-10-12", payment: { method: "stripe" } },
      }),
    );
    expect(paid.transferLine).toBeNull();
    expect(paid.paymentLine).toBe(
      "Payée le 12 octobre 2026, par paiement en ligne (Stripe), directement à l'entreprise.",
    );
    expect(invoiceDocumentModel(invoicePdfData(free)).transferLine).toBeNull();
  });

  it("avoir : facture annulée, motif, montants", async () => {
    const credit: InvoiceDocument = {
      ...doc,
      invoice: {
        ...doc.invoice,
        numero: "AV-2026-0001",
        kind: "avoir",
        paid_on: null,
        reason: "Bloc-porte non posé",
        credited: {
          id: "ad000000-0000-4000-8000-000000000001",
          numero: "FAC-2026-0001",
          issued_on: "2026-10-10",
          total_ttc_cents: 9900,
        },
        total_ht_cents: 1000,
        total_tva_cents: 100,
        total_ttc_cents: 1100,
        vat_breakdown: [{ rateBp: 1000, baseHtCents: 1000, tvaCents: 100 }],
      },
    };
    const data = invoicePdfData(credit);
    const m = invoiceDocumentModel(data);
    expect(m.title).toBe("AVOIR");
    expect(m.numberLine).toBe("N° AV-2026-0001");
    expect(m.rows).toEqual([
      {
        designation:
          "Avoir sur la facture n° FAC-2026-0001 du 10 octobre 2026 : Bloc-porte non posé",
        total: money(1000),
      },
    ]);
    expect(m.paymentLine).toBeNull();
    expect(m.mentions.some((x) => x.startsWith("Cet avoir"))).toBe(true);
    const pdf = await PDFDocument.load(await renderInvoicePdf(data));
    expect(pdf.getPageCount()).toBe(1);
    expect(invoicePdfFilename(data)).toBe("AV-2026-0001.pdf");
  });

  it("facture de solde : l'avoir est déduit comme un acompte", () => {
    const m = invoiceDocumentModel({
      ...invoicePdfData(doc),
      kind: "solde",
      lines: [{ designation: "Travaux", detail: "", totalHtCents: 30000 }],
      quoteTotals: {
        totalHtCents: 30000,
        totalTvaCents: 3000,
        totalTtcCents: 33000,
        vat: [{ rateBp: 1000, baseHtCents: 30000, tvaCents: 3000 }],
      },
      deposits: [
        { numero: "FAC-2026-0001", kind: "acompte", paidOn: "2026-10-10", totalTtcCents: 9900 },
        { numero: "AV-2026-0001", kind: "avoir", paidOn: null, totalTtcCents: 1100 },
      ],
    });
    expect(m.totals.map(([label]) => label)).toContain("Avoir AV-2026-0001");
  });
});

describe("facture de situation (lot 111 C2b)", () => {
  // Situation n° 2 du test pgTAP 230 : 9 840 € HT de travaux, acompte de 30 % repris (× 0,7).
  const situation: InvoiceDocument = {
    ...doc,
    invoice: {
      ...doc.invoice,
      numero: "FAC-2026-0031",
      kind: "situation",
      paid_on: null,
      due_on: "2027-01-14",
      total_ht_cents: 688_800,
      total_tva_cents: 68_880,
      total_ttc_cents: 757_680,
      vat_breakdown: [{ rateBp: 1000, baseHtCents: 688_800, tvaCents: 68_880 }],
    },
    quote: { numero: "DEVIS-2026-0031", total_ttc_cents: 2_428_800 },
    situation: {
      number: 2,
      rows: [
        {
          title: "Cloisons",
          ht_cents: 960_000,
          previous_percent: 50,
          percent: 100,
          period_ht_cents: 480_000,
        },
        {
          title: "Doublage",
          ht_cents: 720_000,
          previous_percent: 25,
          percent: 75,
          period_ht_cents: 360_000,
        },
        {
          title: "Faux plafonds",
          ht_cents: 360_000,
          previous_percent: 0,
          percent: 40,
          period_ht_cents: 144_000,
        },
        {
          title: "Finitions",
          ht_cents: 168_000,
          previous_percent: 0,
          percent: 0,
          period_ht_cents: 0,
        },
      ],
      work_ht_cents: 1_644_000,
      work_percent: 74,
    },
  };

  it("titre numéroté, une ligne par partie avancée, reprise des acomptes, échéance", async () => {
    const data = invoicePdfData(situation);
    const m = invoiceDocumentModel(data);
    expect(m.title).toBe("FACTURE DE SITUATION N° 2");
    expect(m.quoteLine).toBe("Devis n° DEVIS-2026-0031");
    expect(m.rows.map((r) => r.designation)).toEqual([
      "Cloisons : avancement de 50 % à 100 %",
      "Doublage : avancement de 25 % à 75 %",
      "Faux plafonds : avancement de 0 % à 40 %",
      "Remise du devis et acomptes repris au prorata",
    ]);
    expect(m.rows.at(-1)?.total).toBe(`– ${money(295_200)}`);
    expect(m.totals.at(-1)?.[1]).toBe(money(757_680));
    expect(m.paymentLine).toBe("À régler au plus tard le 14 janvier 2027.");
    expect(m.mentions.some((x) => x.startsWith("Travaux réalisés à ce jour"))).toBe(true);
    const pdf = await PDFDocument.load(await renderInvoicePdf(data));
    expect(pdf.getPageCount()).toBe(1);
  });

  it("facture de solde : la situation est déduite", () => {
    const m = invoiceDocumentModel({
      ...invoicePdfData(doc),
      kind: "solde",
      lines: [{ designation: "Travaux", detail: "", totalHtCents: 30000 }],
      quoteTotals: {
        totalHtCents: 30000,
        totalTvaCents: 3000,
        totalTtcCents: 33000,
        vat: [{ rateBp: 1000, baseHtCents: 30000, tvaCents: 3000 }],
      },
      deposits: [{ numero: "FAC-2026-0031", kind: "situation", paidOn: null, totalTtcCents: 9900 }],
    });
    expect(m.totals.map(([label]) => label)).toContain("Situation (facture FAC-2026-0031)");
  });
});

describe("facture de solde avec avenants (lot 112 F1)", () => {
  // Devis de 330 € TTC, acompte de 99 €, avenant n° 1 de +255,20 € et n° 2 de −28,60 € TTC.
  const solde: InvoiceDocument = {
    ...doc,
    invoice: {
      ...doc.invoice,
      numero: "FAC-2026-0002",
      kind: "solde",
      total_ht_cents: 43960,
      total_tva_cents: 4396,
      total_ttc_cents: 48356,
      vat_breakdown: [{ rateBp: 1000, baseHtCents: 43960, tvaCents: 4396 }],
    },
    lines: [
      {
        type: "materiel",
        designation: "Prise de courant",
        description: null,
        quantity_milli: 4000,
        unit: "u",
        unit_price_ht_cents: 7500,
        vat_rate_bp: 1000,
        total_ht_cents: 30000,
      },
    ],
    quote_totals: {
      total_ht_cents: 30000,
      total_tva_cents: 3000,
      total_ttc_cents: 33000,
      vat_breakdown: [{ rateBp: 1000, baseHtCents: 30000, tvaCents: 3000 }],
    },
    deposits: [{ numero: "FAC-2026-0001", paid_on: "2026-10-10", total_ttc_cents: 9900 }],
    quote_signed_on: "2026-10-09",
    amendments: [
      {
        numero: 1,
        signed_on: "2026-10-15",
        total_ht_cents: 23200,
        total_tva_cents: 2320,
        total_ttc_cents: 25520,
        lines: [
          {
            direction: "plus",
            type: "main_oeuvre",
            designation: "Faïence",
            description: null,
            quantity_milli: 6000,
            unit: "m2",
            unit_price_ht_cents: 5200,
            vat_rate_bp: 1000,
            total_ht_cents: 31200,
          },
          {
            direction: "moins",
            type: "materiel",
            designation: "Plinthes",
            description: null,
            quantity_milli: 4000,
            unit: "ml",
            unit_price_ht_cents: 2000,
            vat_rate_bp: 1000,
            total_ht_cents: 8000,
          },
        ],
      },
      {
        numero: 2,
        signed_on: "2026-10-20",
        total_ht_cents: -2600,
        total_tva_cents: -260,
        total_ttc_cents: -2860,
        lines: null,
      },
    ],
    contract_total_ttc_cents: 55660,
  };

  it("devis signé, chaque avenant, total des travaux, acompte déduit, solde", () => {
    const m = invoiceDocumentModel(invoicePdfData(solde));
    expect(m.totals.slice(0, 5)).toEqual([
      ["DEVIS-2026-0001 signé le 9 octobre 2026", money(33000)],
      ["Avenant n° 1 signé le 15 octobre 2026", `+ ${money(25520)}`],
      ["Avenant n° 2 signé le 20 octobre 2026", `– ${money(2860)}`],
      ["Total des travaux TTC", money(55660)],
      ["Acompte versé (facture FAC-2026-0001)", `– ${money(9900)}`],
    ]);
    expect(m.totals.slice(5).map(([label]) => label)).toEqual([
      "Solde HT",
      expect.stringMatching(/^TVA 10.* sur le solde$/),
      "Solde TTC",
    ]);
    expect(m.totals.at(-1)?.[1]).toBe(money(48356));
  });

  it("lignes : celles du devis, puis celles des avenants (HT signé)", () => {
    const m = invoiceDocumentModel(invoicePdfData(solde));
    expect(m.rows).toEqual([
      { designation: `Prise de courant (4 u × ${money(7500)} HT)`, total: money(30000) },
      {
        designation: `Avenant n° 1, plus-value : Faïence (6 m² × ${money(5200)} HT)`,
        total: `+ ${money(31200)}`,
      },
      {
        designation: `Avenant n° 1, moins-value : Plinthes (4 ml × ${money(2000)} HT)`,
        total: `– ${money(8000)}`,
      },
      { designation: "Avenant n° 2", total: `– ${money(2600)}` },
    ]);
  });

  it("franchise en base : total des travaux, solde net ; PDF d'une page", async () => {
    const m = invoiceDocumentModel(
      invoicePdfData({
        ...solde,
        issuer: { ...solde.issuer, assujetti_tva: false, tva_intracom: null },
        quote_signed_on: null,
      }),
    );
    expect(m.totals.map(([label]) => label)).toEqual([
      "DEVIS-2026-0001 signé",
      "Avenant n° 1 signé le 15 octobre 2026",
      "Avenant n° 2 signé le 20 octobre 2026",
      "Total des travaux",
      "Acompte versé (facture FAC-2026-0001)",
      "Solde net",
    ]);
    const pdf = await PDFDocument.load(await renderInvoicePdf(invoicePdfData(solde)));
    expect(pdf.getPageCount()).toBe(1);
  });

  it("sans avenant : la facture de solde ne change pas", () => {
    const { amendments: _a, contract_total_ttc_cents: _c, ...plain } = solde;
    const m = invoiceDocumentModel(invoicePdfData(plain));
    expect(m.totals[0]?.[0]).toBe("Total HT des travaux");
    expect(m.rows).toHaveLength(1);
  });
});

describe("facture électronique, lot A (lot 118)", () => {
  it("anciennes factures : mentions inchangées", () => {
    const m = invoiceDocumentModel(invoicePdfData(doc));
    expect(m.mentions[0]).toBe("Nature de l'opération : prestation de services.");
    expect(m.mentions.join(" ")).not.toMatch(/débits/);
    expect(m.issuerName).toBe("ARTISAN EXEMPLE");
  });

  it("EI, immatriculation, capital et option sur les débits", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({
        ...doc,
        issuer: {
          ...doc.issuer,
          raison_sociale: "LUDOVIC BERNARD",
          forme_juridique_code: "1000",
          immatriculation: "RM de Nice 000 000 026",
          capital_social_cents: 500000,
          tva_sur_debits: true,
        },
      }),
    );
    expect(m.issuerName).toBe("LUDOVIC BERNARD EI");
    expect(m.issuerLines).toContain("RM de Nice 000 000 026");
    expect(m.issuerLines).toContain(`Capital social : ${money(500000)}`);
    expect(m.mentions).toContain("Option pour le paiement de la taxe d'après les débits");
  });

  it("pas d'option sur les débits sans TVA", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({
        ...doc,
        issuer: { ...doc.issuer, assujetti_tva: false, tva_sur_debits: true },
      }),
    );
    expect(m.mentions.join(" ")).not.toMatch(/débits/);
  });

  it("fournitures seules : livraison de biens", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({ ...doc, invoice: { ...doc.invoice, operation_category: "biens" } }),
    );
    expect(m.mentions[0]).toBe("Nature de l'opération : livraison de biens.");
  });

  it("client professionnel : SIREN et numéro de TVA", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({
        ...doc,
        client: {
          ...doc.client,
          company: "Riviera Gestion",
          siren: "834112907",
          vat_number: "FR61834112907",
        },
      }),
    );
    expect(m.clientLines).toContain("SIREN 834112907");
    expect(m.clientLines).toContain("TVA FR61834112907");
  });
});
