import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  amendmentPdfData,
  amendmentPdfFilename,
  withdrawalDataFromAmendment,
  type AmendmentDocument,
} from "../src/amendment-data.ts";
import { amendmentDocumentModel, signedMoney } from "../src/amendment-model.ts";
import { renderAmendmentPdf } from "../src/amendment-pdf.ts";
import { money } from "../src/format.ts";
import { SIGNATURE_TAGS } from "../src/quote-pdf.ts";
import { withdrawalModel } from "../src/withdrawal-model.ts";

const NBSP = "\u00a0";

// Avenant de la maquette (lot 112) : +6 m² × 52 €, +4 u × 45 €, −4 ml × 65 €, TVA 10 % →
// 232,00 € HT, 23,20 € de TVA, 255,20 € TTC, ajouté à un devis signé de 4 840,00 € TTC.
const doc: AmendmentDocument = {
  amendment: {
    id: "a0000000-0000-4000-8000-000000000001",
    artisan_id: "a4000000-0000-4000-8000-000000000001",
    number: 1,
    issued_on: "2026-12-12",
    extra_days: 2,
    payment: "solde",
    lines: [
      {
        direction: "plus",
        type: "main_oeuvre",
        designation: "Faïence murale, pose collée",
        description: null,
        quantity_milli: 6000,
        unit: "m2",
        unit_price_ht_cents: 5200,
        vat_rate_bp: 1000,
        total_ht_cents: 31200,
      },
      {
        direction: "plus",
        type: "materiel",
        designation: "Spots encastrés",
        description: "Blanc, IP65",
        quantity_milli: 4000,
        unit: "u",
        unit_price_ht_cents: 4500,
        vat_rate_bp: 1000,
        total_ht_cents: 18000,
      },
      {
        direction: "moins",
        type: "materiel",
        designation: "Plinthes bois",
        description: null,
        quantity_milli: 4000,
        unit: "ml",
        unit_price_ht_cents: 6500,
        vat_rate_bp: 1000,
        total_ht_cents: 26000,
      },
    ],
    plus_ht_cents: 49200,
    moins_ht_cents: 26000,
    total_ht_cents: 23200,
    total_tva_cents: 2320,
    total_ttc_cents: 25520,
    vat_breakdown: [{ rateBp: 1000, baseHtCents: 23200, tvaCents: 2320 }],
  },
  quote: {
    id: "a1000000-0000-4000-8000-000000000001",
    numero: "DEVIS-2026-0041",
    signed_on: "2026-12-02",
    total_ht_cents: 440000,
    total_tva_cents: 44000,
    total_ttc_cents: 484000,
  },
  contract: {
    quote_ttc_cents: 484000,
    signed_amendments_ttc_cents: 0,
    before_ttc_cents: 484000,
    after_ttc_cents: 509520,
  },
  issuer: {
    raison_sociale: "LB PLATRERIE",
    nom_commercial: "LB Plâtrerie",
    forme_juridique_code: "5710",
    siret: "00000002600013",
    tva_intracom: "FR00000000026",
    assujetti_tva: true,
    adresse_ligne: "4 rue de la Paix",
    code_postal: "06000",
    commune: "Nice",
    email: "contact@example.test",
    phone: null,
    decennale: {
      assureur: "Assurances Exemple",
      numero: "DEC-123",
      couverture: "France métropolitaine",
      date_fin: "2027-06-30",
    },
  },
  client: { first_name: "Camille", last_name: "Exemple" },
  chantier: {
    title: "Rénovation de la salle de bains",
    adresse: "1 Rue de l'Exemple 06000 Nice",
    code_postal: "06000",
    ville_nom: "Nice",
  },
  state: {
    status: "envoye",
    sent_at: "2026-12-12T09:00:00Z",
    signed_at: null,
    refused_at: null,
    cancelled_at: null,
    signed_pdf_path: null,
  },
};

describe("avenant (lot 112 F1)", () => {
  it("titre, numéro, devis signé de référence, date", () => {
    const m = amendmentDocumentModel(amendmentPdfData(doc));
    expect(m.title).toBe("AVENANT");
    expect(m.numberLine).toBe("N° 1");
    expect(m.quoteLine).toBe("Au devis n° DEVIS-2026-0041 signé le 2 décembre 2026");
    expect(m.dateLine).toBe("Date : 12 décembre 2026");
    expect(m.clientLines[0]).toBe("Camille Exemple");
    expect(m.subjectLine).toBe("Objet : Rénovation de la salle de bains");
  });

  it("lignes : plus-values et moins-values, quantités et totaux signés", () => {
    const m = amendmentDocumentModel(amendmentPdfData(doc));
    expect(m.rows.map((r) => [r.kind, r.quantity, r.total])).toEqual([
      ["Plus-value", "+6", `+${NBSP}${money(31200)}`],
      ["Plus-value", "+4", `+${NBSP}${money(18000)}`],
      ["Moins-value", "–4", `–${NBSP}${money(26000)}`],
    ]);
    expect(m.rows[0]?.unit).toBe("m²");
    expect(m.rows[1]?.description).toBe("Blanc, IP65");
  });

  it("totaux : plus-values, moins-values, avenant HT, TVA, TTC (exemple de la maquette)", () => {
    const m = amendmentDocumentModel(amendmentPdfData(doc));
    expect(m.totals).toEqual([
      ["Plus-values HT", signedMoney(49200)],
      ["Moins-values HT", signedMoney(-26000)],
      ["Avenant HT", signedMoney(23200)],
      [`TVA 10${NBSP}%`, signedMoney(2320)],
      ["Avenant TTC", signedMoney(25520)],
    ]);
  });

  it("chantier avant et après, planning, paiement au solde, devis inchangé", () => {
    const m = amendmentDocumentModel(amendmentPdfData(doc));
    expect(m.contract).toEqual([
      ["Devis signé DEVIS-2026-0041", money(484000)],
      ["Avenant n° 1", signedMoney(25520)],
      ["Nouveau total du chantier", money(509520)],
    ]);
    expect(m.planningLine).toBe("Effet sur le planning : 2 jours de travaux en plus.");
    expect(m.paymentLine).toBe("Paiement : ajouté au solde, à la réception des travaux.");
    expect(m.mentions[0]).toBe("Les autres lignes et conditions du devis restent inchangées.");
    expect(m.confidential).toContain("Camille Exemple");
  });

  it("moins-value seule, avenants déjà signés, planning raccourci", () => {
    const moins: AmendmentDocument = {
      ...doc,
      amendment: {
        ...doc.amendment,
        number: 3,
        extra_days: -1,
        lines: doc.amendment.lines.slice(2),
        plus_ht_cents: 0,
        moins_ht_cents: 26000,
        total_ht_cents: -26000,
        total_tva_cents: -2600,
        total_ttc_cents: -28600,
        vat_breakdown: [{ rateBp: 1000, baseHtCents: -26000, tvaCents: -2600 }],
      },
      contract: {
        quote_ttc_cents: 484000,
        signed_amendments_ttc_cents: 25520,
        before_ttc_cents: 509520,
        after_ttc_cents: 480920,
      },
    };
    const m = amendmentDocumentModel(amendmentPdfData(moins));
    expect(m.totals.map(([label]) => label)).toEqual([
      "Moins-values HT",
      "Avenant HT",
      `TVA 10${NBSP}%`,
      "Avenant TTC",
    ]);
    expect(m.totals.at(-1)?.[1]).toBe(`–${NBSP}${money(28600)}`);
    expect(m.contract).toEqual([
      ["Devis signé DEVIS-2026-0041", money(484000)],
      ["Avenants déjà signés", signedMoney(25520)],
      ["Avenant n° 3", signedMoney(-28600)],
      ["Nouveau total du chantier", money(480920)],
    ]);
    expect(m.planningLine).toBe("Effet sur le planning : 1 jour de travaux en moins.");
  });

  it("brouillon : aperçu, numéro à l'envoi, sans filigrane confidentiel", () => {
    const draft = amendmentPdfData({
      ...doc,
      amendment: { ...doc.amendment, number: null, extra_days: 0 },
      state: {
        ...(doc.state as NonNullable<AmendmentDocument["state"]>),
        status: "brouillon",
        sent_at: null,
      },
    });
    const m = amendmentDocumentModel(draft);
    expect(draft.preview).toBe(true);
    expect(m.numberLine).toBe("Aperçu : numéro attribué à l'envoi");
    expect(m.contract[1]?.[0]).toBe("Cet avenant");
    expect(m.planningLine).toBeNull();
    expect(m.confidential).toBeNull();
    expect(amendmentPdfFilename(draft)).toBe("avenant-apercu.pdf");
    expect(amendmentPdfFilename(amendmentPdfData(doc))).toBe("DEVIS-2026-0041-avenant-1.pdf");
  });

  it("franchise en base : avenant net, mention de l'article 293 B", () => {
    const m = amendmentDocumentModel(
      amendmentPdfData({
        ...doc,
        issuer: { ...doc.issuer, assujetti_tva: false, tva_intracom: null },
        amendment: {
          ...doc.amendment,
          lines: doc.amendment.lines.map((l) => ({ ...l, vat_rate_bp: 0 })),
          total_tva_cents: 0,
          total_ttc_cents: 23200,
          vat_breakdown: [{ rateBp: 0, baseHtCents: 23200, tvaCents: 0 }],
        },
      }),
    );
    expect(m.totals.at(-1)).toEqual(["Avenant net", signedMoney(23200)]);
    expect(m.contractTitle).toBe("Le chantier, avant et après");
    expect(m.mentions).toContain("TVA non applicable, art. 293 B du CGI");
    expect(m.rows[0]?.vat).toBe("-");
  });

  it("PDF : métadonnées, balises de signature (avenant envoyé seulement)", async () => {
    const bytes = await renderAmendmentPdf(amendmentPdfData(doc));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toBe("Avenant n° 1 au devis DEVIS-2026-0041");
    expect(SIGNATURE_TAGS.signature).toContain("type=signature");
    const draft = await PDFDocument.load(
      await renderAmendmentPdf(
        amendmentPdfData({ ...doc, amendment: { ...doc.amendment, number: null } }),
      ),
    );
    expect(draft.getTitle()).toBe("Avenant (aperçu)");
  });

  it("PDF : beaucoup de lignes, plusieurs pages", async () => {
    const many = amendmentPdfData({
      ...doc,
      amendment: {
        ...doc.amendment,
        lines: Array.from({ length: 50 }, (_, i) => i).flatMap((i) =>
          doc.amendment.lines.slice(i % 3, (i % 3) + 1).map((l) => ({
            ...l,
            designation: `Ligne ${i + 1}`,
          })),
        ),
      },
    });
    const pdf = await PDFDocument.load(await renderAmendmentPdf(many));
    expect(pdf.getPageCount()).toBeGreaterThan(1);
  });

  it("rétractation sur place : l'avenant cité à la place du devis", () => {
    const m = withdrawalModel(withdrawalDataFromAmendment(doc));
    expect(m.info[0]).toContain("(avenant n° 1 au devis n° DEVIS-2026-0041)");
    expect(m.info[0]).toContain("de la signature de l'avenant.");
    expect(m.formLines[1]).toContain("(avenant n° 1 au devis n° DEVIS-2026-0041)");
    expect(m.footer).toBe(
      "Annexe à l'avenant n° 1 au devis n° DEVIS-2026-0041 · Information et formulaire de rétractation",
    );
    // Le devis garde exactement ses textes.
    const quote = withdrawalModel({ ...withdrawalDataFromAmendment(doc), amendmentNumber: null });
    expect(quote.info[0]).toContain("(devis n° DEVIS-2026-0041)");
    expect(quote.info[0]).toContain("de la signature du devis.");
  });
});
