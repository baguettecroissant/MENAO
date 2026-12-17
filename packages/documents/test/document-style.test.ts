import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  DOCUMENT_COLOR_KEYS,
  DOCUMENT_TEMPLATES,
  type DocumentStyle,
} from "../../core/src/document-style.ts";
import { amendmentPdfData, type AmendmentDocument } from "../src/amendment-data.ts";
import { renderAmendmentPdf } from "../src/amendment-pdf.ts";
import { invoicePdfData, type InvoiceDocument } from "../src/invoice-data.ts";
import { renderInvoicePdf } from "../src/invoice-pdf.ts";
import { quoteDocumentModel, type QuotePdfData } from "../src/quote-model.ts";
import { renderQuotePdf } from "../src/quote-pdf.ts";
import { previewQuote, type PreviewOp } from "../src/quote-preview.ts";
import { SAMPLE_QUOTE_TTC_CENTS, sampleQuoteData } from "../src/quote-sample.ts";
import { PNG_LOGO } from "./logo-fixtures.ts";

// Modèles et couleurs des documents (lot 116, F-307, ADR 0499).

const issuer: QuotePdfData["issuer"] = {
  name: "LB PLATRERIE",
  tradeName: null,
  addressLines: ["12 avenue Jean Médecin", "06000 Nice"],
  siret: "12345678900012",
  legalForm: "SARL",
  vatNumber: "FR12123456789",
  vatExempt: false,
  email: "contact@example.test",
  phone: "+33600000000",
  insurance: {
    insurer: "Assurances Exemple",
    policy: "RC-000",
    coverage: "France entière",
  },
};

const sample = (style: DocumentStyle) =>
  sampleQuoteData({
    issuer,
    vatBp: 1000,
    validityDays: 30,
    note: "Gravats évacués en déchetterie agréée.",
    depositPercent: 30,
    startPercent: 40,
    style,
    today: "2026-12-17",
  });

const texts = (ops: PreviewOp[]) => ops.flatMap((op) => (op.kind === "text" ? [op.text] : []));

const STYLES = DOCUMENT_TEMPLATES.flatMap((template) =>
  DOCUMENT_COLOR_KEYS.map((color) => ({ template, color })),
);

const invoiceDoc: InvoiceDocument = {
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

const amendmentDoc: AmendmentDocument = {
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

describe("modèles et couleurs des documents (lot 116)", () => {
  it("devis d'exemple : 4 546,00 € HT, 5 000,60 € TTC, échéancier 30 / 40 / 30", () => {
    const data = sample({ template: "classique", color: "bleu" });
    expect(data.totals.totalHtCents).toBe(454_600);
    expect(data.totals.totalTtcCents).toBe(SAMPLE_QUOTE_TTC_CENTS);
    expect(data.schedule.map((t) => t.percent)).toEqual([30, 40, 30]);
    expect(data.schedule.reduce((sum, t) => sum + t.amountCents, 0)).toBe(SAMPLE_QUOTE_TTC_CENTS);
  });

  it.each(STYLES)("$template $color : devis, facture et avenant en PDF valides", async (style) => {
    for (const bytes of [
      await renderQuotePdf(sample(style), { logo: PNG_LOGO }),
      await renderInvoicePdf({ ...invoicePdfData(invoiceDoc), style }),
      await renderAmendmentPdf({ ...amendmentPdfData(amendmentDoc), style }),
    ]) {
      const pdf = await PDFDocument.load(bytes);
      expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1);
    }
  });

  it("même texte d'un modèle à l'autre : lignes, totaux, échéancier et mentions", async () => {
    const model = quoteDocumentModel(sample({ template: "classique", color: "bleu" }));
    const body = [
      ...model.rows.map((row) => row.designation),
      ...model.totals.flat(),
      ...model.scheduleLines.map((line) => `• ${line}`.slice(0, 30)),
    ];
    for (const template of DOCUMENT_TEMPLATES) {
      const [page] = await previewQuote(sample({ template, color: "marine" }));
      const written = texts(page?.ops ?? []).join("\n");
      for (const piece of body) expect(written).toContain(piece);
      for (const mention of model.mentions) {
        expect(written.replace(/\n/g, " ")).toContain(mention.slice(0, 40));
      }
    }
  });

  it("l'aperçu a les pages du PDF, et Compact en met plus sur une page", async () => {
    const long = (template: DocumentStyle["template"]) => {
      const base = sample({ template, color: "bleu" });
      const lines = Array.from({ length: 12 }, () => base.lines).flat();
      return { ...base, lines };
    };
    const pages: Record<string, number> = {};
    for (const template of DOCUMENT_TEMPLATES) {
      const pdf = await PDFDocument.load(await renderQuotePdf(long(template)));
      const preview = await previewQuote(long(template));
      expect(preview).toHaveLength(pdf.getPageCount());
      pages[template] = preview.length;
    }
    expect(pages.compact).toBeLessThan(pages.classique ?? 0);
  });

  it("aperçu : couleur choisie sur le titre, logo à sa place, bandeau du modèle Moderne", async () => {
    const [classic] = await previewQuote(sample({ template: "classique", color: "sapin" }), {
      width: 200,
      height: 80,
    });
    const classicOps = classic?.ops ?? [];
    const title = classicOps.find((op) => op.kind === "text" && op.text === "DEVIS");
    expect(title).toMatchObject({ bold: true, size: 22, color: "rgb(15,118,110)" });
    expect(classicOps.find((op) => op.kind === "image")).toMatchObject({ width: 140, x: 40 });
    const [modern] = await previewQuote(sample({ template: "moderne", color: "bordeaux" }));
    const modernOps = modern?.ops ?? [];
    const band = modernOps[0];
    expect(band).toMatchObject({ kind: "rect", x: 0, width: 595.28, fill: "rgb(159,18,57)" });
    expect(modernOps.find((op) => op.kind === "text" && op.text === "DEVIS")).toMatchObject({
      color: "rgb(255,255,255)",
    });
  });

  it("document figé : habillage repris de l'émetteur ; absent (avant le lot) : Classique bleu", () => {
    const styled = {
      ...invoiceDoc,
      issuer: { ...invoiceDoc.issuer, doc_style: { template: "compact", color: "terracotta" } },
    };
    expect(invoicePdfData(styled).style).toEqual({ template: "compact", color: "terracotta" });
    expect(invoicePdfData(invoiceDoc).style).toEqual({ template: "classique", color: "bleu" });
    expect(amendmentPdfData(amendmentDoc).style).toEqual({ template: "classique", color: "bleu" });
  });

  it("exemple des réglages : la retenue par défaut apparaît dans l'échéancier du devis (F-308)", async () => {
    const settings = {
      issuer,
      vatBp: 1000,
      validityDays: 30,
      note: "",
      depositPercent: 30,
      startPercent: 40,
      style: { template: "classique", color: "bleu" },
      today: "2026-12-17",
    } as const;
    expect(sampleQuoteData(settings).retention).toBeUndefined();
    const withRetention = sampleQuoteData({
      ...settings,
      retention: { mode: "retenue", percent: 5 },
    });
    expect(withRetention.retention).toEqual({
      mode: "retenue",
      percent: 5,
      amountCents: Math.round(SAMPLE_QUOTE_TTC_CENTS * 0.05),
    });
    const [page] = await previewQuote(withRetention);
    expect(texts(page?.ops ?? []).join(" ")).toContain("Retenue de garantie");
    expect(sampleQuoteData({ ...settings, retention: { mode: "caution" } }).retention).toEqual({
      mode: "caution",
    });
  });
});
