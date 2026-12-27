import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { dateLong, money } from "../src/format.ts";
import { invoicePdfData, type InvoiceDocument } from "../src/invoice-data.ts";
import { renderInvoicePdf } from "../src/invoice-pdf.ts";
import { SITUATION_DETAIL_TEXTS as T, situationDetail } from "../src/situation-detail.ts";

type Situation = NonNullable<InvoiceDocument["situation"]>;
type Line = NonNullable<Situation["lines"]>[number];

const line = (
  section: string | null,
  designation: string,
  ht_cents: number,
  percent: number,
  previous_ht_cents: number,
): Line => ({
  section,
  designation,
  quantity_milli: 12_500,
  unit: "m2",
  unit_label: null,
  unit_price_ht_cents: 4_500,
  ht_cents,
  percent,
  work_ht_cents: Math.round((ht_cents * percent) / 100),
  previous_ht_cents,
});

// Situation n° 2 : deux lots, un avenant avec une plus-value et une moins-value.
const lines = [
  line("LOT 04 CLOISONS", "4.1 Cloison 72/48", 333_333, 50, 110_000),
  line("LOT 04 CLOISONS", "4.2 Doublage collé", 111_117, 67, 74_448),
  line("LOT 06 SOLS", "6.1 Sol PVC en lés", 77_777, 1, 778),
];
const doc: InvoiceDocument = {
  invoice: {
    id: "ad000000-0000-4000-8000-000000000280",
    artisan_id: "ad400000-0000-4000-8000-000000000001",
    numero: "FAC-2026-0280",
    kind: "situation",
    issued_on: "2026-12-27",
    paid_on: null,
    due_on: "2027-01-26",
    total_ht_cents: 39_667,
    total_tva_cents: 7_933,
    total_ttc_cents: 47_600,
    vat_breakdown: [{ rateBp: 2000, baseHtCents: 39_667, tvaCents: 7_933 }],
  },
  quote: { numero: "DEVIS-2026-0280", total_ttc_cents: 626_672, deposit_percent: 30 },
  issuer: {
    raison_sociale: "ARTISAN EXEMPLE",
    nom_commercial: null,
    forme_juridique_code: "5710",
    siret: "00000002800010",
    tva_intracom: "FR00000000028",
    assujetti_tva: true,
    adresse_ligne: "4 RUE DE LA PAIX",
    code_postal: "06000",
    commune: "NICE",
    email: "contact@example.test",
    phone: null,
    decennale: null,
  },
  client: { first_name: "Camille", last_name: "Exemple" },
  chantier: {
    title: "Installation de prises",
    adresse: "1 Rue de l'Exemple 06000 Nice",
    code_postal: "06000",
    ville_nom: "Nice",
  },
  situation: {
    number: 2,
    rows: [
      {
        title: "LOT 04 CLOISONS",
        ht_cents: 444_450,
        previous_percent: 41,
        percent: 54,
        period_ht_cents: 56_667,
      },
      {
        title: "LOT 06 SOLS",
        ht_cents: 77_777,
        previous_percent: 1,
        percent: 1,
        period_ht_cents: 0,
      },
    ],
    work_ht_cents: 241_893,
    work_percent: 46,
    lines,
  },
};
const withSituation = (change: Partial<Situation>) =>
  invoicePdfData({ ...doc, situation: { ...(doc.situation as Situation), ...change } });

describe("tableau joint à la situation (F-416)", () => {
  it("un titre et son total par partie, puis chaque poste, au centime", () => {
    const detail = situationDetail(withSituation({}));
    expect(detail?.title).toBe("Situation n° 2, poste par poste");
    expect(detail?.rows.map((r) => [r.kind, r.label, r.percent])).toEqual([
      ["part", "LOT 04 CLOISONS", "54\u00a0%"],
      ["line", "4.1 Cloison 72/48", "50\u00a0%"],
      ["line", "4.2 Doublage collé", "67\u00a0%"],
      ["part", "LOT 06 SOLS", "1\u00a0%"],
      ["line", "6.1 Sol PVC en lés", "1\u00a0%"],
      ["total", T.total, "46\u00a0%"],
    ]);
    expect(detail?.rows[1]).toMatchObject({
      market: money(333_333),
      done: money(166_667),
      before: money(110_000),
      period: money(56_667),
    });
    expect(detail?.rows.at(-1)).toMatchObject({
      market: money(522_227),
      done: money(241_893),
      before: money(185_226),
      period: money(56_667),
    });
    // Rien de fait sur la période : un tiret.
    expect(detail?.rows[4]).toMatchObject({ done: money(778), period: "\u2013" });
    // La facture reprend les acomptes : le tableau dit pourquoi les deux montants diffèrent.
    expect(detail?.note).toBe(T.note);
  });

  it("avenants : une ligne pour l'ajout, une pour le retrait, comptés dans le total", () => {
    const detail = situationDetail(
      withSituation({
        amendments: [
          {
            id: "a1",
            key: "avenant:a1",
            number: 1,
            signed_on: "2026-12-10",
            ht_cents: 100_000,
            previous_percent: 20,
            percent: 50,
            period_ht_cents: 30_000,
            work_ht_cents: 50_000,
            moins_ht_cents: 12_000,
            moins_period_ht_cents: 12_000,
            deposit_ttc_cents: 0,
          },
        ],
      }),
    );
    const [plus, moins, total] = detail?.rows.slice(-3) ?? [];
    const label = T.amendment(1, dateLong("2026-12-10"));
    expect(plus).toMatchObject({ label, before: money(20_000), period: money(30_000) });
    expect(moins).toMatchObject({ before: "\u2013", period: money(-12_000) });
    expect(total).toMatchObject({ done: money(279_893), period: money(74_667) });
  });

  it("situation suivie partie par partie : pas de tableau, une seule page", async () => {
    const data = withSituation({ lines: undefined });
    expect(situationDetail(data)).toBeNull();
    expect((await PDFDocument.load(await renderInvoicePdf(data))).getPageCount()).toBe(1);
  });

  it("un marché de 60 postes tient sur les pages suivantes, en-tête répété", async () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      line(
        `LOT ${4 + Math.floor(i / 15)}`,
        `${i + 1}. Poste du marché, avec une désignation assez longue pour passer à la ligne`,
        123_456 + i,
        40,
        12_345,
      ),
    );
    const pdf = await PDFDocument.load(await renderInvoicePdf(withSituation({ lines: many })));
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(3);
    expect(pdf.getPageCount()).toBeLessThanOrEqual(5);
  });
});
