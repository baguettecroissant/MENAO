import { PDFDocument } from "pdf-lib";
import { beforeAll, describe, expect, it } from "vitest";
import { DOCUMENT_TEMPLATES, type DocumentStyle } from "../../core/src/document-style.ts";
import { lineTotalHtCents, paymentSchedule, quoteTotals } from "../../core/src/quote.ts";
import type { AmendmentPdfData } from "../src/amendment-model.ts";
import { drawAmendment } from "../src/amendment-pdf.ts";
import { dateLong, money, winAnsi, winAnsiLines } from "../src/format.ts";
import type { InvoiceLine, InvoicePdfData } from "../src/invoice-model.ts";
import { drawInvoice } from "../src/invoice-pdf.ts";
import { type Fonts, PAGE, embedFonts, wrap } from "../src/pdf-layout.ts";
import { type PreviewLogo, type PreviewPage, recordPages } from "../src/pdf-recording.ts";
import type { QuotePdfData } from "../src/quote-model.ts";
import { SIGNATURE_TAGS, drawQuote } from "../src/quote-pdf.ts";

// Mise en page des documents (F-377, ADR 0547) : rien ne se chevauche, ne sort de la page ni n'est
// coupé au mauvais endroit, dans les trois modèles et avec des textes longs.

const NBSP = "\u00a0";
const templates = DOCUMENT_TEMPLATES.map((template): DocumentStyle => ({
  template,
  color: "bleu",
}));
const SQUARE: PreviewLogo = { width: 200, height: 200 };
const WIDE: PreviewLogo = { width: 600, height: 120 };

const issuer: QuotePdfData["issuer"] = {
  name: "PLOMBERIE EXEMPLE",
  tradeName: null,
  addressLines: ["14 avenue des Fleurs", "06000 Nice"],
  siret: "00000000000000",
  legalForm: "SARL",
  vatNumber: "FR00000000000",
  vatExempt: false,
  registration: "RCS Nice 000 000 000",
  capitalCents: 800000,
  email: "contact@example.test",
  phone: "+33600000000",
  insurance: { insurer: "Assureur Exemple", policy: "DEC-0000", coverage: "France métropolitaine" },
};

type Line = QuotePdfData["lines"][number];
const line = (
  designation: string,
  quantity: number,
  price: number,
  over: Partial<Line> = {},
): Line => ({
  type: "autre",
  designation,
  description: null,
  quantityMilli: Math.round(quantity * 1000),
  unit: "u",
  unitPriceHtCents: price,
  vatRateBp: 1000,
  totalHtCents: lineTotalHtCents(Math.round(quantity * 1000), price),
  ...over,
});

const quote = (lines: Line[], over: Partial<QuotePdfData> = {}): QuotePdfData => {
  const totals = quoteTotals(lines.filter((l) => !l.isOption));
  return {
    preview: false,
    numero: "DEVIS-2026-0044",
    issuedOn: "2026-12-01",
    validUntil: "2027-01-01",
    validityDays: 30,
    issuer,
    client: { name: "Camille Exemple", addressLines: ["8 rue de l'Exemple", "06000 Nice"] },
    site: { title: "Salle de bains", addressLines: ["8 rue de l'Exemple, 06000 Nice"] },
    startDate: "2027-02-01",
    duration: "8 jours",
    lines,
    totals,
    schedule: paymentSchedule(totals.totalTtcCents, 30, 40),
    note: null,
    ...over,
  };
};

const LONG_NAME = "SYNDICAT DES COPROPRIÉTAIRES DE LA RÉSIDENCE LES JARDINS DE LA FONTAINE";
const LONG_ADDRESS = ["Chez le gérant, bâtiment C, 125 boulevard de la Madeleine", "06000 Nice"];
/** Ce qu'un vrai devis peut contenir de plus difficile. */
const hard: Line[] = [
  line(
    "Ouverture d'un mur porteur avec pose d'un linteau métallique IPN 200, étaiement et reprise des maçonneries de part et d'autre",
    1,
    1234567,
    {
      unitLabel: "l'ouverture complète",
      section: "Gros œuvre",
      description:
        "Étude du bureau de contrôle comprise.\nÉtaiement sur deux niveaux pendant toute la durée des travaux.\n\n\nÉvacuation des gravats ≥ 3 m³ 👷‍♂️.",
    },
  ),
  line("Chape", 1234.567, 2850, { unitLabel: "m² posé", section: "Gros œuvre" }),
  ...Array.from({ length: 30 }, (_, i) =>
    line(`Ouvrage numéro ${i + 1}`, i + 1, 1500 + i * 130, {
      unit: i % 3 ? "m2" : "u",
      section:
        i < 12
          ? "Gros œuvre"
          : "Cloisons et doublages, isolation thermique et phonique des chambres du premier étage",
      ...(i % 5 === 0
        ? { description: "Fourniture et pose, y compris toutes sujétions d'exécution." }
        : {}),
      ...(i === 29 ? { isOption: true } : {}),
    }),
  ),
];

const cells = (l: Line): InvoiceLine => ({
  designation: l.designation,
  detail: "",
  totalHtCents: l.totalHtCents,
  cells: {
    quantity: String(l.quantityMilli / 1000).replace(".", ","),
    unit: l.unitLabel ?? l.unit,
    unitPrice: money(l.unitPriceHtCents),
    vat: `10${NBSP}%`,
  },
  ...(l.description ? { description: l.description } : {}),
  ...(l.section ? { section: l.section } : {}),
});

const invoice = (over: Partial<InvoicePdfData>): InvoicePdfData => ({
  kind: "libre",
  numero: "FAC-2026-0021",
  issuedOn: "2026-12-01",
  paidOn: null,
  dueOn: "2027-01-01",
  iban: "FR7600000000000000000000000",
  quote: { numero: null, totalTtcCents: 0, depositPercent: null },
  issuer,
  client: { name: "Camille Exemple", addressLines: ["8 rue de l'Exemple", "06000 Nice"] },
  site: { title: "Dépannage", addressLines: [] },
  totals: { totalHtCents: 36250, totalTvaCents: 3625, totalTtcCents: 39875 },
  vat: [{ rateBp: 1000, baseHtCents: 36250, tvaCents: 3625 }],
  lines: [cells(line("Remplacement du siphon", 1, 18000)), cells(line("Main-d'œuvre", 2.5, 5500))],
  ...over,
});

const amendment = (over: Partial<AmendmentPdfData> = {}): AmendmentPdfData => ({
  preview: false,
  number: 1,
  issuedOn: "2027-02-01",
  quote: { numero: "DEVIS-2026-0044", signedOn: "2026-12-01", totalTtcCents: 612480 },
  issuer,
  client: { name: "Camille Exemple", addressLines: ["8 rue de l'Exemple", "06000 Nice"] },
  site: { title: "Salle de bains", addressLines: ["8 rue de l'Exemple, 06000 Nice"] },
  extraDays: 2,
  payment: { mode: "acompte", depositPercent: 30, depositCents: 10230, toBalanceCents: 23870 },
  lines: [
    {
      direction: "plus",
      type: "materiel",
      designation: "Faïence murale jusqu'au plafond, y compris les découpes autour de la fenêtre",
      description: "Même référence que le devis.\nJoints époxy.",
      quantityMilli: 10000,
      unit: "m2",
      unitPriceHtCents: 6200,
      vatRateBp: 1000,
      totalHtCents: 62000,
    },
    {
      direction: "moins",
      type: "materiel",
      designation: "Plinthes assorties",
      description: null,
      quantityMilli: 4000,
      unit: "u",
      unitPriceHtCents: 7750,
      vatRateBp: 1000,
      totalHtCents: 31000,
    },
  ],
  totals: {
    plusHtCents: 62000,
    moinsHtCents: 31000,
    totalHtCents: 31000,
    totalTvaCents: 3100,
    totalTtcCents: 34100,
    vat: [{ rateBp: 1000, baseHtCents: 31000, tvaCents: 3100 }],
  },
  contract: {
    quoteTtcCents: 612480,
    signedAmendmentsTtcCents: 0,
    beforeTtcCents: 612480,
    afterTtcCents: 646580,
  },
  ...over,
});

let fonts: Fonts;
beforeAll(async () => {
  fonts = await embedFonts(await PDFDocument.create());
});

const quotePages = (data: QuotePdfData, logo: PreviewLogo | null = null) =>
  recordPages((doc, image) => drawQuote(doc, data, { logo: image }), logo);
const invoicePages = (data: InvoicePdfData, logo: PreviewLogo | null = null) =>
  recordPages((doc, image) => drawInvoice(doc, data, { logo: image }), logo);
const amendmentPages = (data: AmendmentPdfData, logo: PreviewLogo | null = null) =>
  recordPages((doc, image) => drawAmendment(doc, data, { logo: image }), logo);

type Box = { text: string; left: number; right: number; bottom: number; top: number };

/** Textes lisibles d'une page (ni filigrane, ni balises de signature), avec leur place. */
const boxes = (page: PreviewPage): Box[] =>
  page.ops.flatMap((op) =>
    op.kind === "text" && !op.rotate && !op.text.startsWith("{{")
      ? [
          {
            text: op.text,
            left: op.x,
            right:
              op.x + (op.bold ? fonts.bold : fonts.regular).widthOfTextAtSize(op.text, op.size),
            bottom: op.y,
            top: op.y + op.size * 0.72,
          },
        ]
      : [],
  );

const FOOTER = 40;
const body = (page: PreviewPage) => boxes(page).filter((b) => b.bottom > FOOTER);
const has = (page: PreviewPage, text: string) => boxes(page).some((b) => b.text.includes(text));

/** Défauts d'une page : textes qui se touchent, ou qui sortent des marges. */
function faults(pages: PreviewPage[]): string[] {
  return pages.flatMap((page, n) => {
    const all = boxes(page);
    const out: string[] = [];
    all.forEach((a, i) => {
      const inside =
        a.left >= PAGE.margin - 0.5 &&
        a.right <= PAGE.width - PAGE.margin + 0.5 &&
        a.bottom >= 21 &&
        a.top <= PAGE.height;
      if (!inside) out.push(`page ${n + 1}, hors des marges : ${a.text}`);
      for (const b of all.slice(i + 1)) {
        const touch =
          a.left < b.right - 0.5 &&
          b.left < a.right - 0.5 &&
          a.bottom < b.top - 0.5 &&
          b.bottom < a.top - 0.5;
        if (touch) out.push(`page ${n + 1}, se chevauchent : ${a.text} / ${b.text}`);
      }
    });
    return out;
  });
}

describe("textes des documents (F-377)", () => {
  it("premier jour du mois : « 1er »", () => {
    expect(dateLong("2026-12-01")).toBe("1er décembre 2026");
    expect(dateLong("2026-12-11")).toBe("11 décembre 2026");
  });

  it("retour à la ligne gardé dans un détail, remplacé par une espace ailleurs", () => {
    expect(winAnsiLines("Dépose \r\n  du bac\n\n\n\nÉvacuation")).toBe(
      "Dépose\ndu bac\n\nÉvacuation",
    );
    expect(winAnsi("Dépose\ndu bac")).toBe("Dépose du bac");
  });

  it("signes courants absents des polices : un équivalent, jamais « ? »", () => {
    expect(winAnsi("Tube ⌀ 16, ≥ 3 m, 20 − 5, 5′, n°\u202f4, μ")).toBe(
      `Tube Ø 16, >= 3 m, 20 - 5, 5', n°${NBSP}4, µ`,
    );
    expect(winAnsi("E\u0301vier\u200b et fi\u00adxation \ufb01lete\u0301e")).toBe(
      "Évier et fixation filetée",
    );
    // Un émoji composé ne laisse qu'un seul « ? » par dessin, sans signe invisible.
    expect(winAnsi("Chantier 👷‍♂️")).toBe("Chantier ??");
  });

  it("un montant n'est jamais coupé en fin de ligne", () => {
    const text = `Acompte de ${money(189017)} à la signature, puis ${money(252023)} au démarrage`;
    for (let width = 60; width < 320; width += 7) {
      const lines = wrap(text, fonts.regular, 9, width);
      expect(lines.join(" ")).toBe(text);
      for (const amount of [money(189017), money(252023)]) {
        expect(lines.some((l) => l.includes(amount))).toBe(true);
      }
    }
  });
});

describe.each(templates)("mise en page $template (F-377)", (style) => {
  it.each([
    ["sans logo", null],
    ["logo carré", SQUARE],
    ["logo large", WIDE],
  ] as const)(
    "devis difficile, %s : rien ne se chevauche ni ne sort de la page",
    async (_, logo) => {
      const pages = await quotePages(
        quote(hard, {
          style,
          issuer: {
            ...issuer,
            name: "ENTREPRISE GÉNÉRALE DU BÂTIMENT ET DE LA RÉNOVATION EXEMPLE",
            tradeName: "Rénovation Exemple Côte d'Azur",
          },
          client: { name: LONG_NAME, addressLines: LONG_ADDRESS },
          site: {
            title: "Restructuration du premier étage",
            addressLines: [LONG_ADDRESS.join(", ")],
          },
          note: "Accès par la cour. ".repeat(40).trim(),
          quoteNote: "Merci de prévenir la veille.",
        }),
        logo,
      );
      expect(faults(pages)).toEqual([]);
      expect(pages.length).toBeGreaterThan(1);
    },
  );

  it("factures et avenant, avec des textes longs : même contrôle", async () => {
    const solde = invoice({
      style,
      kind: "solde",
      quote: { numero: "DEVIS-2026-0044", totalTtcCents: 612480, depositPercent: 30 },
      site: { title: "Salle de bains", addressLines: ["8 rue de l'Exemple, 06000 Nice"] },
      lines: hard.filter((l) => !l.isOption).map(cells),
      quoteTotals: quoteTotals(hard.filter((l) => !l.isOption)),
      deposits: [
        { numero: "FAC-2026-0001", kind: "acompte", paidOn: "2026-12-01", totalTtcCents: 183744 },
        { numero: "FAC-2026-0002", kind: "demarrage", paidOn: "2027-02-01", totalTtcCents: 183744 },
      ],
    });
    for (const pages of [
      await invoicePages(invoice({ style }), SQUARE),
      await invoicePages(solde, WIDE),
      await invoicePages(
        invoice({ style, client: { name: LONG_NAME, addressLines: LONG_ADDRESS } }),
      ),
      await amendmentPages(amendment({ style }), SQUARE),
      await amendmentPages(amendment({ style, extraDays: 0, payment: { mode: "solde" } })),
    ]) {
      expect(faults(pages)).toEqual([]);
    }
  });

  it("pages suivantes : l'entreprise et le numéro en haut, les colonnes répétées", async () => {
    const pages = await quotePages(quote(hard, { style }));
    for (const page of pages.slice(1)) {
      const top = boxes(page).filter((b) => b.bottom > PAGE.height - 54);
      expect(top.map((b) => b.text)).toEqual([issuer.name, "DEVIS N° DEVIS-2026-0044"]);
    }
    expect(pages.filter((page) => has(page, "PU HT")).length).toBe(pages.length);
  });

  it("ni titre de partie seul en bas de page, ni sous-total ou total seul en haut", async () => {
    // Toutes les longueurs de première partie, pour passer par chaque position dans la page.
    for (let count = 1; count <= 46; count++) {
      const lines = [
        ...Array.from({ length: count }, (_, i) =>
          line(`Ligne ${i + 1}`, 1, 1000, { section: "Première partie" }),
        ),
        line("Suite A", 1, 1000, { section: "Seconde partie" }),
        line("Suite B", 1, 1000, { section: "Seconde partie" }),
      ];
      const pages = await quotePages(quote(lines, { style }));
      const pageOf = (text: string) =>
        pages.findIndex((page) => body(page).some((b) => b.text === text));
      expect(pageOf("Seconde partie"), `${count} lignes`).toBe(pageOf("Suite A"));
      expect(pageOf("Sous-total Première partie"), `${count} lignes`).toBe(
        pageOf(`Ligne ${count}`),
      );
      expect(pageOf("Total TTC"), `${count} lignes`).toBe(pageOf("Suite B"));
      expect(pageOf("Bon pour accord")).toBe(pages.length - 1);
      expect(faults(pages), `${count} lignes`).toEqual([]);
    }
  });

  it("l'en-tête du tableau n'est jamais seul en bas de page", async () => {
    // Un titre, une seule ligne au long détail et les totaux : un groupe qui ne se sépare pas.
    const detail = Array.from({ length: 9 }, (_, i) => `Précision ${i + 1}`).join("\n");
    const lines = [line("Seul ouvrage", 1, 1000, { section: "Partie", description: detail })];
    for (let rows = 1; rows <= 40; rows++) {
      const addressLines = Array.from({ length: rows }, (_, i) => `Adresse ${i + 1}`);
      const pages = await quotePages(
        quote(lines, { style, client: { name: "Camille Exemple", addressLines } }),
      );
      expect(pages.filter((page) => has(page, "PU HT")).length, `${rows} lignes`).toBe(1);
    }
  });

  it("un détail de 1 000 caractères sur 300 lignes continue sur les pages suivantes", async () => {
    const detail = Array.from({ length: 300 }, (_, i) => `d${i}`).join("\n");
    const pages = await quotePages(
      quote([line("Ouvrage", 1, 1000, { description: detail })], { style }),
    );
    expect(pages.length).toBeGreaterThan(3);
    expect(faults(pages)).toEqual([]);
    const printed = pages.flatMap((page) => boxes(page).map((b) => b.text));
    for (let i = 0; i < 300; i++) expect(printed).toContain(`d${i}`);
  });
});

describe("contenu imprimé (F-377)", () => {
  it("facture libre : quantité, unité, prix unitaire et TVA ; acompte : le montant seulement", async () => {
    const [free] = await invoicePages(invoice({}));
    const [deposit] = await invoicePages(invoice({ kind: "acompte", lines: undefined }));
    if (!free || !deposit) throw new Error("une page attendue");
    for (const text of ["Qté", "Unité", "PU HT", "2,5", money(5500)]) {
      expect(has(free, text)).toBe(true);
    }
    for (const text of ["Qté", "PU HT"]) expect(has(deposit, text)).toBe(false);
  });

  it("sans adresse de chantier, le client reste seul dans l'encadré", async () => {
    const [page] = await invoicePages(invoice({}));
    const [withSite] = await quotePages(quote([line("Pose", 1, 1000)]));
    if (!page || !withSite) throw new Error("une page attendue");
    expect(has(page, "Adresse du chantier")).toBe(false);
    expect(has(withSite, "Adresse du chantier")).toBe(true);
  });

  it("l'IBAN tient sur une seule ligne", async () => {
    for (const style of templates) {
      const pages = await invoicePages(invoice({ style }));
      const iban = ["FR76", "0000", "0000", "0000", "0000", "0000", "000"].join(NBSP);
      expect(pages.some((page) => has(page, iban))).toBe(true);
    }
  });

  it("franchise de TVA : pas de colonne TVA", async () => {
    const lines = [line("Pose", 1, 1000, { vatRateBp: 0 })];
    const [page] = await quotePages(
      quote(lines, { issuer: { ...issuer, vatExempt: true, vatNumber: null } }),
    );
    if (!page) throw new Error("une page attendue");
    expect(body(page).some((b) => b.text === "TVA")).toBe(false);
    expect(has(page, "PU HT")).toBe(true);
  });

  it("balises de signature : dans le cadre « Bon pour accord », absentes d'un aperçu", async () => {
    for (const style of templates) {
      const pages = await quotePages(quote(hard, { style }));
      const last = pages.at(-1);
      const tags = last?.ops.filter((op) => op.kind === "text" && op.text.startsWith("{{")) ?? [];
      const frame = last?.ops.find((op) => op.kind === "rect" && op.height === 100);
      if (frame?.kind !== "rect") throw new Error("cadre attendu");
      expect(tags.map((op) => (op.kind === "text" ? op.text : ""))).toEqual([
        SIGNATURE_TAGS.date,
        SIGNATURE_TAGS.signature,
      ]);
      for (const tag of tags) {
        if (tag.kind !== "text") continue;
        expect(tag.x).toBeGreaterThanOrEqual(frame.x);
        expect(tag.y).toBeGreaterThan(frame.y);
        expect(tag.y).toBeLessThan(frame.y + frame.height);
      }
      const preview = await quotePages(quote(hard, { style, preview: true, numero: null }));
      expect(
        preview.some((page) =>
          page.ops.some((op) => op.kind === "text" && op.text.startsWith("{{")),
        ),
      ).toBe(false);
    }
  });
});
