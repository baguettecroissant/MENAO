import { describe, expect, it } from "vitest";
import type { KnownClient } from "../src/data-import";
import type { ReadLine, ReadQuote } from "../src/data-import-documents";
import {
  importClientName,
  importedQuote,
  invoiceYears,
  knownQuoteClient,
  quoteClient,
  reviewQuote,
} from "../src/data-import-plan";

const nobody = {
  companyName: null,
  firstName: null,
  lastName: null,
  siren: null,
  email: null,
  phone: null,
  adresse: null,
  codePostal: null,
  ville: null,
};
const line = (more: Partial<ReadLine> = {}): ReadLine => ({
  section: null,
  designation: "Main-d'œuvre",
  description: null,
  quantityMilli: 5000,
  unit: "h",
  unitLabel: null,
  unitPriceHtCents: 5200,
  vatRateBp: 1000,
  printedTotalCents: 26000,
  isOption: false,
  doubt: null,
  ...more,
});
const read = (more: Partial<ReadQuote> = {}): ReadQuote => ({
  numero: "D-2026-118",
  issuedOn: "2026-12-18",
  title: "Remplacement du chauffe-eau",
  client: { ...nobody, firstName: "Lucie", lastName: "ROUSSEL", ville: "ANTIBES" },
  site: null,
  lines: [
    line(),
    line({ designation: "Chauffe-eau", unit: "u", quantityMilli: 1000, unitPriceHtCents: 64000 }),
  ],
  discountCents: 0,
  printed: { ht: 90000, tva: 9000, ttc: 99000 },
  signed: false,
  signedOn: null,
  depositCents: 0,
  depositRef: null,
  ...more,
});
const input = { fallbackName: null, knownSiren: () => false, hasOriginal: true };
const known = (more: Partial<KnownClient>): KnownClient => ({
  id: "a",
  firstName: null,
  lastName: null,
  companyName: null,
  email: null,
  phone: null,
  codePostal: null,
  ...more,
});

describe("client d'un devis lu", () => {
  it("remet les noms en forme et reconnaît une société", () => {
    expect(quoteClient(read(), null)).toMatchObject({
      kind: "particulier",
      firstName: "Lucie",
      lastName: "Roussel",
      ville: "Antibes",
    });
    const sci = quoteClient({ client: { ...nobody, lastName: "SCI Les Tilleuls" } }, null);
    expect(sci).toMatchObject({ kind: "pro", companyName: "SCI Les Tilleuls", lastName: null });
  });
  it("prend le nom du premier tri, sinon rien", () => {
    const client = quoteClient({ client: nobody }, "MERCIER Paul");
    expect(client && importClientName(client)).toBe("Paul Mercier");
    expect(quoteClient({ client: nobody }, null)).toBeNull();
  });
  it("retrouve la fiche du carnet, même sans e-mail", () => {
    const client = quoteClient(read(), null);
    if (!client) throw new Error("aucun client");
    const lucie = known({ firstName: "Lucie", lastName: "Roussel", phone: "06 39 98 21 40" });
    expect(knownQuoteClient(client, [lucie])).toBe("a");
    expect(knownQuoteClient(client, [known({ lastName: "Costa" })])).toBeNull();
  });
});

describe("devis relu puis repris", () => {
  it("recalcule avec les règles de MENAO", () => {
    const review = reviewQuote(read(), {}, input);
    expect(review).toMatchObject({
      totalTtcCents: 99000,
      gapCents: 0,
      blocker: null,
      state: "attente",
    });
  });
  it("une remise compte, un écart se voit", () => {
    const review = reviewQuote(read({ discountCents: 15000 }), { state: "signe" }, input);
    expect(review).toMatchObject({
      totalTtcCents: 82500,
      discountCents: 15000,
      gapCents: -16500,
      blocker: "total",
    });
  });
  it("une société sans SIREN bloque un devis signé, pas un devis en attente", () => {
    const quote = read({ client: { ...nobody, companyName: "SCI Les Tilleuls" } });
    expect(reviewQuote(quote, {}, input).blocker).toBeNull();
    expect(reviewQuote(quote, { state: "signe" }, input).blocker).toBe("siren");
    expect(reviewQuote(quote, { state: "signe", siren: "732829320" }, input).blocker).toBeNull();
    expect(
      reviewQuote(quote, { state: "signe" }, { ...input, knownSiren: () => true }).blocker,
    ).toBeNull();
  });
  it("sans nom, le nom est demandé", () => {
    const quote = read({ client: nobody });
    expect(reviewQuote(quote, {}, input).blocker).toBe("client");
    expect(reviewQuote(quote, { clientName: "Nadia Costa" }, input).blocker).toBeNull();
  });
  it("part avec ses lignes et son acompte, ou ne part pas", () => {
    const quote = read({
      signed: true,
      signedOn: "2026-12-20",
      depositCents: 29700,
      depositRef: "F-62",
    });
    const review = reviewQuote(quote, {}, input);
    const sent = importedQuote(quote, {}, review, null);
    expect(sent).toMatchObject({
      state: "signe",
      depositCents: 29700,
      depositRef: "F-62",
      clientId: null,
    });
    expect(sent?.lines.map((l) => l.type)).toEqual(["main_oeuvre", "materiel"]);
    expect(importedQuote(quote, {}, review, "a")?.client).toBeNull();
    // En attente, un acompte lu ne compte pas.
    const waiting = { state: "attente" } as const;
    expect(
      importedQuote(quote, waiting, reviewQuote(quote, waiting, input), "a")?.depositCents,
    ).toBe(0);
    const bad = read({ lines: [line({ quantityMilli: null, doubt: "quantite" })] });
    expect(importedQuote(bad, {}, reviewQuote(bad, {}, input), null)).toBeNull();
  });
});

it("années des factures, sans date en dernier", () => {
  expect(
    invoiceYears([
      { issuedOn: "2025-01-02" },
      { issuedOn: null },
      { issuedOn: "2026-02-03" },
      { issuedOn: "2025-07-01" },
    ]),
  ).toEqual([
    { year: 2026, count: 1 },
    { year: 2025, count: 2 },
    { year: null, count: 1 },
  ]);
});
