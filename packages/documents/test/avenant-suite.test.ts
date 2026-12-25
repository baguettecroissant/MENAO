import { PDFDocument } from "pdf-lib";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { accountantArchive, amendmentsCsv } from "../src/accountant-export.ts";
import { amendmentPdfData, type AmendmentDocument } from "../src/amendment-data.ts";
import { amendmentDocumentModel } from "../src/amendment-model.ts";
import { money } from "../src/format.ts";
import { invoicePdfData, type InvoiceDocument } from "../src/invoice-data.ts";
import { invoiceDocumentModel } from "../src/invoice-model.ts";
import { renderInvoicePdf } from "../src/invoice-pdf.ts";
import { invoiceAmendmentLabel, invoicesCsv } from "../src/invoices-csv.ts";

// Lot 112 F2 (F-296, ADR 0489) : suite de l'avenant. Données fictives, aucune donnée personnelle.
const base: InvoiceDocument = {
  invoice: {
    id: "f2000000-0000-4000-8000-000000000001",
    artisan_id: "f2400000-0000-4000-8000-000000000001",
    numero: "FAC-2026-0040",
    kind: "acompte_avenant",
    issued_on: "2026-12-16",
    paid_on: "2026-12-16",
    total_ht_cents: 6960,
    total_tva_cents: 696,
    total_ttc_cents: 7656,
    vat_breakdown: [{ rateBp: 1000, baseHtCents: 6960, tvaCents: 696 }],
  },
  quote: { numero: "DEVIS-2026-0041", total_ttc_cents: 484_000, deposit_percent: 30 },
  amendment: {
    id: "f2a00000-0000-4000-8000-000000000001",
    number: 2,
    signed_on: "2026-12-15",
    total_ht_cents: 23200,
    total_tva_cents: 2320,
    total_ttc_cents: 25520,
    deposit_percent: 30,
  },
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
    decennale: null,
  },
  client: { first_name: "Client", last_name: "Test" },
  chantier: {
    title: "Salle d'eau",
    adresse: "1 Rue de l'Exemple 06000 Nice",
    code_postal: "06000",
    ville_nom: "Nice",
  },
};

describe("facture d'acompte d'un avenant (lot 112 F2)", () => {
  it("titre, mention de l'avenant au devis, ligne d'acompte, déduite du solde", async () => {
    const data = invoicePdfData(base);
    const m = invoiceDocumentModel(data);
    expect(m.title).toBe("FACTURE D'ACOMPTE");
    expect(m.quoteLine).toBe("Avenant n° 2 au DEVIS-2026-0041");
    expect(m.rows).toEqual([
      {
        designation: `Acompte de 30 % sur l'avenant n° 2 du 15 décembre 2026 au devis n° DEVIS-2026-0041 (montant de l'avenant TTC : ${money(25520)})`,
        total: money(6960),
      },
    ]);
    expect(m.totals.at(-1)).toEqual(["Total TTC", money(7656)]);
    expect(m.mentions).toContain("Le montant de cet acompte sera déduit de la facture de solde.");
    const pdf = await PDFDocument.load(await renderInvoicePdf(data));
    expect(pdf.getPageCount()).toBe(1);
  });

  it("facture d'acompte du devis : inchangée (pas de mention d'avenant)", () => {
    const { amendment: _a, ...plain } = base;
    const m = invoiceDocumentModel(
      invoicePdfData({ ...plain, invoice: { ...plain.invoice, kind: "acompte" } }),
    );
    expect(m.quoteLine).toBe("Devis n° DEVIS-2026-0041");
    expect(m.rows[0]?.designation).toMatch(/^Acompte de 30 % sur le devis n° DEVIS-2026-0041/);
  });
});

describe("avoir de trop-perçu (lot 112 F2)", () => {
  // Scénario de la maquette : reste 1 120,00 € ; avenant de −1 637,90 € TTC ; avoir 517,90 €.
  const avoir: InvoiceDocument = {
    ...base,
    invoice: {
      ...base.invoice,
      numero: "AV-2026-0003",
      kind: "avoir",
      paid_on: null,
      reason: "Trop-perçu après l'avenant n° 2",
      total_ht_cents: 47082,
      total_tva_cents: 4708,
      total_ttc_cents: 51790,
      vat_breakdown: [{ rateBp: 1000, baseHtCents: 47082, tvaCents: 4708 }],
      credited: {
        id: "f2000000-0000-4000-8000-000000000002",
        numero: "FAC-2026-0038",
        issued_on: "2026-12-01",
        total_ttc_cents: 145_200,
      },
      overpayment: true,
    },
    amendment: {
      id: "f2a00000-0000-4000-8000-000000000001",
      number: 2,
      signed_on: "2026-12-15",
      total_ttc_cents: -163_790,
    },
  };

  it("motif, facture créditée, avenant, remboursement au client", async () => {
    const data = invoicePdfData(avoir);
    const m = invoiceDocumentModel(data);
    expect(m.title).toBe("AVOIR");
    expect(m.quoteLine).toBe("Avenant n° 2 au DEVIS-2026-0041");
    expect(m.rows).toEqual([
      {
        designation:
          "Avoir sur la facture n° FAC-2026-0038 du 1er décembre 2026 : Trop-perçu après l'avenant n° 2",
        total: money(47082),
      },
    ]);
    expect(m.totals.at(-1)).toEqual(["Total TTC", money(51790)]);
    expect(m.mentions).toContain(
      "Avoir émis après l'avenant n° 2 signé le 15 décembre 2026 : la moins-value dépasse ce qui restait à régler. Le trop-perçu est remboursé au client par l'entreprise.",
    );
    const pdf = await PDFDocument.load(await renderInvoicePdf(data));
    expect(pdf.getPageCount()).toBe(1);
  });

  it("facture créditée pas encore payée : montant déduit de ce qui reste dû, rien à rembourser (F-297)", () => {
    const m = invoiceDocumentModel(
      invoicePdfData({ ...avoir, invoice: { ...avoir.invoice, refund_status: null } }),
    );
    expect(m.mentions).toContain(
      "Avoir émis après l'avenant n° 2 signé le 15 décembre 2026 : la moins-value dépasse ce qui restait à facturer. Son montant est déduit de ce qui reste dû sur la facture n° FAC-2026-0038.",
    );
    expect(m.mentions.some((x) => x.includes("remboursé au client"))).toBe(false);
    const refund = invoiceDocumentModel(
      invoicePdfData({ ...avoir, invoice: { ...avoir.invoice, refund_status: "a_rembourser" } }),
    );
    expect(refund.mentions.some((x) => x.includes("remboursé au client"))).toBe(true);
  });

  it("avoir commercial (sans avenant) : inchangé", () => {
    const { amendment: _a, ...plain } = avoir;
    const m = invoiceDocumentModel(
      invoicePdfData({ ...plain, invoice: { ...plain.invoice, overpayment: undefined } }),
    );
    expect(m.quoteLine).toBe("Devis n° DEVIS-2026-0041");
    expect(m.mentions.some((x) => x.includes("trop-perçu"))).toBe(false);
  });
});

describe("facture de solde : acompte d'avenant et avoir de trop-perçu (lot 112 F2)", () => {
  it("acompte d'avenant déduit, avoir de trop-perçu rajouté", () => {
    const m = invoiceDocumentModel({
      ...invoicePdfData(base),
      kind: "solde",
      lines: [{ designation: "Travaux", detail: "", totalHtCents: 30000 }],
      quoteTotals: {
        totalHtCents: 30000,
        totalTvaCents: 3000,
        totalTtcCents: 33000,
        vat: [{ rateBp: 1000, baseHtCents: 30000, tvaCents: 3000 }],
      },
      amendment: null,
      deposits: [
        { numero: "FAC-2026-0001", kind: "acompte", paidOn: null, totalTtcCents: 9900 },
        {
          numero: "FAC-2026-0040",
          kind: "acompte_avenant",
          paidOn: null,
          totalTtcCents: 7656,
          amendmentNumber: 2,
        },
        {
          numero: "AV-2026-0003",
          kind: "avoir",
          paidOn: null,
          totalTtcCents: -1000,
          amendmentNumber: 3,
        },
      ],
    });
    expect(m.totals).toEqual(
      expect.arrayContaining([
        ["Acompte versé (facture FAC-2026-0001)", `– ${money(9900)}`],
        ["Acompte avenant n° 2 versé (facture FAC-2026-0040)", `– ${money(7656)}`],
        [
          "Avoir AV-2026-0003 : trop-perçu de l'avenant n° 3, remboursé au client",
          `+ ${money(1000)}`,
        ],
      ]),
    );
  });

  it("données de la base : numéro de l'avenant et montant négatif repris", () => {
    const data = invoicePdfData({
      ...base,
      invoice: { ...base.invoice, kind: "solde" },
      lines: [],
      quote_totals: {
        total_ht_cents: 30000,
        total_tva_cents: 3000,
        total_ttc_cents: 33000,
        vat_breakdown: [],
      },
      deposits: [
        {
          numero: "AV-2026-0003",
          kind: "avoir",
          paid_on: null,
          total_ttc_cents: -1000,
          avenant: 3,
        },
      ],
    });
    expect(data.amendment).toBeUndefined();
    expect(data.deposits).toEqual([
      {
        numero: "AV-2026-0003",
        kind: "avoir",
        paidOn: null,
        totalTtcCents: -1000,
        amendmentNumber: 3,
      },
    ]);
  });
});

describe("facture de situation avec avenants (lot 112 F2)", () => {
  const situation: InvoiceDocument = {
    ...base,
    amendment: undefined,
    invoice: {
      ...base.invoice,
      numero: "FAC-2026-0050",
      kind: "situation",
      paid_on: null,
      due_on: "2027-01-15",
      total_ht_cents: 52000,
      total_tva_cents: 5200,
      total_ttc_cents: 57200,
      vat_breakdown: [{ rateBp: 1000, baseHtCents: 52000, tvaCents: 5200 }],
    },
    situation: {
      number: 1,
      rows: [
        {
          title: "Gros œuvre",
          ht_cents: 100_000,
          previous_percent: 0,
          percent: 50,
          period_ht_cents: 50_000,
        },
      ],
      work_ht_cents: 55_000,
      work_percent: 50,
      amendments: [
        {
          id: "f2a00000-0000-4000-8000-000000000001",
          key: "avenant:f2a00000-0000-4000-8000-000000000001",
          number: 1,
          signed_on: "2026-12-10",
          ht_cents: 20_000,
          previous_percent: 0,
          percent: 25,
          period_ht_cents: 5_000,
          work_ht_cents: 5_000,
          moins_ht_cents: 3_000,
          moins_period_ht_cents: 3_000,
          deposit_ttc_cents: 0,
        },
      ],
      moins_period_ht_cents: 3_000,
      amendment_deposits_ttc_cents: 0,
    },
  };

  it("partie de l'avenant (avancement, fait HT), moins-values déduites, sans écart", async () => {
    const data = invoicePdfData(situation);
    const m = invoiceDocumentModel(data);
    expect(m.quoteLine).toBe("Devis n° DEVIS-2026-0041");
    expect(m.rows).toEqual([
      { designation: "Gros œuvre : avancement de 0 % à 50 %", total: money(50_000) },
      {
        designation: `Avenant n° 1 du 10 décembre 2026 : avancement de 0 % à 25 % (fait : ${money(5_000)} HT sur ${money(20_000)} HT)`,
        total: money(5_000),
      },
      {
        designation: "Avenant n° 1 du 10 décembre 2026 : moins-values déduites",
        total: `– ${money(3_000)}`,
      },
    ]);
    expect(m.mentions).toContain(
      `Travaux réalisés à ce jour : ${money(55_000)} HT, soit 50 % du devis et des avenants signés.`,
    );
    const pdf = await PDFDocument.load(await renderInvoicePdf(data));
    expect(pdf.getPageCount()).toBe(1);
  });

  it("situation sans avenant : lignes et mention inchangées", () => {
    if (!situation.situation) throw new Error("situation attendue");
    const { amendments: _a, moins_period_ht_cents: _m, ...plain } = situation.situation;
    const m = invoiceDocumentModel(
      invoicePdfData({
        ...situation,
        situation: plain,
        invoice: { ...situation.invoice, total_ht_cents: 50_000 },
      }),
    );
    expect(m.rows.map((r) => r.designation)).toEqual(["Gros œuvre : avancement de 0 % à 50 %"]);
    expect(m.mentions).toContain(
      `Travaux réalisés à ce jour : ${money(55_000)} HT, soit 50 % du devis.`,
    );
  });
});

describe("avenant : paiement par acompte (lot 112 F2)", () => {
  const amendment: AmendmentDocument = {
    amendment: {
      id: "f2a00000-0000-4000-8000-000000000001",
      artisan_id: "f2400000-0000-4000-8000-000000000001",
      number: 2,
      issued_on: "2026-12-12",
      extra_days: 0,
      payment: "acompte",
      payment_mode: "acompte",
      deposit_percent: 30,
      deposit_cents: 7656,
      to_balance_cents: 17864,
      lines: [
        {
          direction: "plus",
          type: "main_oeuvre",
          designation: "Faïence",
          description: null,
          quantity_milli: 1000,
          unit: "u",
          unit_price_ht_cents: 23200,
          vat_rate_bp: 1000,
          total_ht_cents: 23200,
        },
      ],
      plus_ht_cents: 23200,
      moins_ht_cents: 0,
      total_ht_cents: 23200,
      total_tva_cents: 2320,
      total_ttc_cents: 25520,
      vat_breakdown: [{ rateBp: 1000, baseHtCents: 23200, tvaCents: 2320 }],
    },
    quote: {
      id: "f2b00000-0000-4000-8000-000000000001",
      numero: "DEVIS-2026-0041",
      signed_on: "2026-12-01",
      total_ht_cents: 440_000,
      total_tva_cents: 44_000,
      total_ttc_cents: 484_000,
    },
    contract: {
      quote_ttc_cents: 484_000,
      signed_amendments_ttc_cents: 0,
      before_ttc_cents: 484_000,
      after_ttc_cents: 509_520,
    },
    issuer: base.issuer,
    client: base.client,
    chantier: base.chantier,
  };

  it("ligne de paiement : acompte à la signature, le reste au solde", () => {
    expect(amendmentDocumentModel(amendmentPdfData(amendment)).paymentLine).toBe(
      `Paiement : acompte de 30 % à la signature (${money(7656)}), le reste (${money(17864)}) ajouté au solde, à la réception des travaux.`,
    );
  });

  it("avenant ajouté au solde (et avenants figés avant F2) : ligne inchangée", () => {
    const solde = amendmentPdfData({
      ...amendment,
      amendment: { ...amendment.amendment, payment: "solde", deposit_percent: null },
    });
    expect(amendmentDocumentModel(solde).paymentLine).toBe(
      "Paiement : ajouté au solde, à la réception des travaux.",
    );
  });
});

describe("export comptable avec avenants (lot 112 F2)", () => {
  const invoice = (numero: string, kind: string, document: unknown) => ({
    numero,
    issuedOn: "2026-12-16",
    kind,
    document,
    totalHtCents: 1_000,
    totalTvaCents: 100,
    totalTtcCents: 1_100,
    pdf: null,
  });

  it("colonne « Avenant » : n° de l'avenant, ou des avenants d'une situation ou d'un solde", () => {
    expect(invoiceAmendmentLabel({ amendment: { number: 2 } })).toBe("n° 2");
    expect(invoiceAmendmentLabel({ amendments: [{ numero: 2 }, { numero: 1 }] })).toBe(
      "n° 1, n° 2",
    );
    expect(invoiceAmendmentLabel({ situation: { amendments: [{ number: 3 }] } })).toBe("n° 3");
    expect(invoiceAmendmentLabel({ quote: { numero: "D-1" } })).toBe("");
    expect(invoiceAmendmentLabel(null)).toBe("");
  });

  it("factures.csv : colonne « Avenant » en dernier ; avenants.csv des avenants signés", () => {
    const files = unzipSync(
      accountantArchive({
        company: "Entreprise Exemple",
        period: "décembre 2026",
        invoices: [
          invoice("FAC-2026-0040", "acompte_avenant", {
            quote: { numero: "DEVIS-2026-0041" },
            amendment: { number: 2 },
            invoice: { paid_on: "2026-12-16" },
          }),
          invoice("FAC-2026-0041", "acompte", { quote: { numero: "DEVIS-2026-0041" } }),
        ],
        amendments: [
          {
            signedOn: "2026-12-15",
            number: 2,
            quoteNumero: "DEVIS-2026-0041",
            totalHtCents: 23_200,
            totalTvaCents: 2_320,
            totalTtcCents: 25_520,
            paymentMode: "acompte",
            depositPercent: 30,
            creditNotes: [],
          },
          {
            signedOn: "2026-12-16",
            number: 3,
            quoteNumero: "DEVIS-2026-0041",
            totalHtCents: -148_900,
            totalTvaCents: -14_890,
            totalTtcCents: -163_790,
            paymentMode: "solde",
            depositPercent: null,
            creditNotes: ["AV-2026-0003"],
          },
        ],
        expenses: null,
      }),
    );
    expect(Object.keys(files).sort()).toEqual(["LISEZ-MOI.txt", "avenants.csv", "factures.csv"]);
    const factures = strFromU8(files["factures.csv"] as Uint8Array).split("\r\n");
    expect(factures[0]?.endsWith(';"Mode d\'encaissement";"Avenant";"Retenue de garantie"')).toBe(
      true,
    );
    expect(factures[1]).toBe(
      '"FAC-2026-0040";"2026-12-16";"Acompte d\'avenant";"";"";"DEVIS-2026-0041";"10,00";"1,00";"11,00";"2026-12-16";"Paiement en ligne (Stripe)";"n° 2";""',
    );
    expect(factures[2]?.endsWith(';"";"";""')).toBe(true);
    const avenants = strFromU8(files["avenants.csv"] as Uint8Array).split("\r\n");
    expect(avenants.slice(0, 4)).toEqual([
      '"Signé le";"Avenant";"Devis";"HT";"TVA";"TTC";"Paiement"',
      '"2026-12-15";"n° 2";"DEVIS-2026-0041";"232,00";"23,20";"255,20";"Acompte 30 %"',
      '"2026-12-16";"n° 3";"DEVIS-2026-0041";"-1489,00";"-148,90";"-1637,90";"Avoir AV-2026-0003"',
      "",
    ]);
    expect(strFromU8(files["LISEZ-MOI.txt"] as Uint8Array)).toContain(
      "Avenants signés : 2 (avenants.csv",
    );
  });

  it("sans avenant : ni avenants.csv ni ligne dans la note, colonne « Avenant » vide", () => {
    const files = unzipSync(
      accountantArchive({
        company: "Entreprise Exemple",
        period: "décembre 2026",
        invoices: [invoice("FAC-2026-0041", "solde", {})],
        amendments: [],
        expenses: null,
      }),
    );
    expect(Object.keys(files).sort()).toEqual(["LISEZ-MOI.txt", "factures.csv"]);
    expect(strFromU8(files["LISEZ-MOI.txt"] as Uint8Array)).not.toContain("Avenants");
  });

  it("export des factures du site et de l'application : sans l'option, aucune colonne en plus", () => {
    const row = {
      numero: "F-1",
      issuedOn: "2026-12-16",
      kind: "Solde",
      client: "",
      chantier: "",
      quoteNumero: "",
      totalHtCents: 0,
      totalTvaCents: 0,
      totalTtcCents: 0,
      paidOn: "",
      paymentMode: "",
      amendment: "n° 1",
    };
    expect(invoicesCsv(["A"], [row])).not.toContain("n° 1");
    expect(invoicesCsv(["A"], [row], { amendmentColumn: true })).toContain(';"n° 1"');
    expect(amendmentsCsv([]).slice(1)).toBe(
      '"Signé le";"Avenant";"Devis";"HT";"TVA";"TTC";"Paiement"\r\n',
    );
  });
});
