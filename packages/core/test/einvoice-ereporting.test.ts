import { describe, expect, it } from "vitest";
import {
  EREPORTING_START,
  b2cPaymentPayload,
  b2cTransactionPayload,
  decimalAmount,
  ereportingCategory,
  ereportingDeclarationStatus,
  ereportingFrom,
  ereportingPaymentsRequired,
  ereportingStarted,
  invoiceEReportingMention,
  invoiceEReportingState,
  parseEReportingItem,
  parseInvoiceEReporting,
  ratePercent,
  splitByRate,
  superPdpVatRegime,
  type EReportingItem,
} from "../src/einvoice-ereporting";

const ID = "11111111-2222-4333-8444-555555555555";
const LINES = [
  { rateBp: 1000, baseHtCents: 337345, tvaCents: 33735 },
  { rateBp: 2000, baseHtCents: 10000, tvaCents: 2000 },
];

describe("date de départ", () => {
  it("l'obligation, sauf si MENAO n'est déclarant que depuis plus tard", () => {
    expect(ereportingFrom({})).toBe(EREPORTING_START);
    expect(ereportingFrom({ since: "2026-12-18" })).toBe(EREPORTING_START);
    expect(ereportingFrom({ since: "2027-10-02" })).toBe("2027-10-02");
  });
  it("date avancée pour les essais seulement au bac à sable", () => {
    expect(ereportingFrom({ override: "2026-12-01", sandbox: true })).toBe("2026-12-01");
    expect(ereportingFrom({ override: "2026-12-01", sandbox: false })).toBe(EREPORTING_START);
    expect(ereportingFrom({ override: "pas une date", sandbox: true })).toBe(EREPORTING_START);
    expect(ereportingFrom({ override: "2026-12-01", since: "2026-12-10", sandbox: true })).toBe(
      "2026-12-10",
    );
  });
  it("commencé à partir du jour de départ", () => {
    expect(ereportingStarted("2027-08-31", EREPORTING_START)).toBe(false);
    expect(ereportingStarted("2027-09-01", EREPORTING_START)).toBe(true);
  });
});

describe("régime de TVA et encaissements", () => {
  it("format SUPER PDP", () => {
    expect(superPdpVatRegime("franchise", false)).toEqual({
      vat_regime: "vat_exemption",
      has_vat_on_debits: false,
    });
    expect(superPdpVatRegime("reel_simplifie", true)).toEqual({
      vat_regime: "simplified",
      has_vat_on_debits: true,
    });
    expect(superPdpVatRegime("reel_normal", false)?.vat_regime).toBe("monthly");
    expect(superPdpVatRegime(null, false)).toBeNull();
  });
  it("encaissements : réel sans option sur les débits seulement", () => {
    expect(ereportingPaymentsRequired("reel_simplifie", false)).toBe(true);
    expect(ereportingPaymentsRequired("reel_normal", true)).toBe(false);
    expect(ereportingPaymentsRequired("franchise", false)).toBe(false);
    expect(ereportingPaymentsRequired(null, false)).toBe(false);
  });
  it("catégorie : travaux = services, fournitures seules = biens", () => {
    expect(ereportingCategory("services")).toBe("TPS1");
    expect(ereportingCategory("biens")).toBe("TLB1");
  });
});

describe("montants", () => {
  it("décimaux et taux", () => {
    expect(decimalAmount(371080)).toBe("3710.80");
    expect(decimalAmount(-42350)).toBe("-423.50");
    expect(decimalAmount(5)).toBe("0.05");
    expect(decimalAmount(0)).toBe("0.00");
    expect(ratePercent(2000)).toBe("20.0");
    expect(ratePercent(550)).toBe("5.5");
    expect(ratePercent(210)).toBe("2.1");
    expect(ratePercent(0)).toBe("0.0");
  });
  it("répartition d'un encaissement par taux, somme exacte", () => {
    const split = splitByRate(100001, LINES);
    expect(split.reduce((s, p) => s + p.cents, 0)).toBe(100001);
    expect(split.map((p) => p.rateBp)).toEqual([2000, 1000]);
    expect(splitByRate(-300, [{ rateBp: 1000, baseHtCents: 1000, tvaCents: 100 }])).toEqual([
      { rateBp: 1000, cents: -300 },
    ]);
    expect(splitByRate(100, [])).toEqual([]);
  });
});

describe("charges envoyées à SUPER PDP", () => {
  const sale: EReportingItem = {
    externalId: `tx-${ID}`,
    kind: "transaction",
    date: "2027-10-02",
    category: "services",
    lines: LINES,
    sign: 1,
    amountCents: 0,
  };
  it("vente : totaux et sous-totaux par taux, sans le client", () => {
    const p = b2cTransactionPayload(sale, true);
    expect(p).toMatchObject({
      external_id: `tx-${ID}`,
      currency: "EUR",
      category_code: "TPS1",
      role_code: "SE",
      tax_exclusive_amount: "3473.45",
      tax_total: "357.35",
      tax_due_date_type_code: "72",
    });
    expect(p.tax_subtotals[0]).toEqual({
      tax_percent: "20.0",
      taxable_amount: "100.00",
      tax_total: "20.00",
    });
    expect(JSON.stringify(p)).not.toMatch(/client|nom|adresse/i);
  });
  it("avoir : montants négatifs ; sans encaissements à déclarer, pas de code d'exigibilité", () => {
    const p = b2cTransactionPayload({ ...sale, sign: -1 }, false);
    expect(p.tax_exclusive_amount).toBe("-3473.45");
    expect(p.tax_subtotals[1]?.tax_total).toBe("-337.35");
    expect("tax_due_date_type_code" in p).toBe(false);
  });
  it("encaissement et remboursement", () => {
    const pay = b2cPaymentPayload({
      ...sale,
      externalId: `enc-${ID}`,
      kind: "payment",
      amountCents: 1000,
    });
    expect(pay.subtotals.reduce((s, x) => s + Number(x.amount), 0)).toBeCloseTo(10);
    const refund = b2cPaymentPayload({
      ...sale,
      externalId: `rbt-${ID}`,
      kind: "payment",
      amountCents: 1000,
      sign: -1,
    });
    expect(refund.subtotals.every((x) => x.amount.startsWith("-"))).toBe(true);
  });
});

describe("lecture des éléments de la base", () => {
  const row = {
    external_id: `enc-${ID}`,
    kind: "payment",
    report_date: "2027-10-05",
    category: "services",
    lines: LINES,
    sign: 1,
    amount_cents: 371080,
  };
  it("valide", () => {
    expect(parseEReportingItem(row)).toMatchObject({ kind: "payment", amountCents: 371080 });
  });
  it("refuse l'incomplet", () => {
    expect(parseEReportingItem({ ...row, external_id: "x" })).toBeNull();
    expect(parseEReportingItem({ ...row, report_date: "05/10/2027" })).toBeNull();
    expect(parseEReportingItem({ ...row, lines: [] })).toBeNull();
    expect(parseEReportingItem({ ...row, amount_cents: 0 })).toBeNull();
    expect(parseEReportingItem(null)).toBeNull();
  });
});

describe("état d'une déclaration et mention sous la facture", () => {
  it("événements du fisc", () => {
    expect(ereportingDeclarationStatus([])).toBeNull();
    expect(ereportingDeclarationStatus([{ status_code: "ppf:ereporting" }])).toBe("envoyee");
    expect(
      ereportingDeclarationStatus([
        { status_code: "ppf:ereporting" },
        { status_code: "ppf:ereporting-response-ok" },
      ]),
    ).toBe("acceptee");
    expect(
      ereportingDeclarationStatus([
        { status_code: "ppf:ereporting" },
        { status_code: "ppf:ereporting-rejected" },
      ]),
    ).toBe("refusee");
  });
  const base = {
    declarant: "menao" as const,
    from: EREPORTING_START,
    today: "2027-10-10",
    issuedOn: "2027-10-02",
    isPro: false,
    status: null,
  };
  it("rien si un autre déclare, avant le départ ou pour une facture antérieure", () => {
    expect(invoiceEReportingState({ ...base, declarant: "autre" })).toBeNull();
    expect(invoiceEReportingState({ ...base, declarant: null })).toBeNull();
    expect(invoiceEReportingState({ ...base, today: "2027-08-01" })).toBeNull();
    expect(invoiceEReportingState({ ...base, issuedOn: "2027-08-20" })).toBeNull();
  });
  it("client pro, puis états chez SUPER PDP", () => {
    expect(invoiceEReportingState({ ...base, isPro: true })).toBe("pro");
    expect(invoiceEReportingState(base)).toBe("a_transmettre");
    expect(invoiceEReportingState({ ...base, status: "pending" })).toBe("transmise");
    expect(invoiceEReportingState({ ...base, status: "sent" })).toBe("declaree");
    expect(invoiceEReportingState({ ...base, status: "error" })).toBe("correction");
    expect(invoiceEReportingState({ ...base, status: "echec" })).toBe("correction");
  });
});

describe("mention lue depuis la base", () => {
  const raw = {
    declarant: "menao",
    since: "2026-12-18",
    invoices: {
      a: { pro: false, status: "sent" },
      b: { pro: true, status: null },
      c: { status: "x" },
    },
  };
  it("lit la réponse", () => {
    const data = parseInvoiceEReporting(raw);
    expect(data?.from).toBe(EREPORTING_START);
    expect(data?.invoices.c).toEqual({ pro: false, status: null });
    expect(parseInvoiceEReporting(null)).toBeNull();
    expect(parseInvoiceEReporting({ declarant: "x" })?.declarant).toBeNull();
  });
  it("mention par facture", () => {
    const data = parseInvoiceEReporting(raw);
    const at = (id: string) =>
      invoiceEReportingMention(data, { id, issued_on: "2027-09-10" }, "2027-09-20");
    expect(at("a")).toBe("declaree");
    expect(at("b")).toBe("pro");
    expect(at("z")).toBe("a_transmettre");
    expect(
      invoiceEReportingMention(null, { id: "a", issued_on: "2027-09-10" }, "2027-09-20"),
    ).toBeNull();
  });
});
