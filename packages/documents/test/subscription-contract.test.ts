import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  contractDates,
  contractEngagementText,
  contractEssentials,
  contractParty,
  contractStillValid,
  contractVariables,
  fillContract,
  parseContractBody,
  parseContractCompany,
  parseContractTerms,
  secondYearPriceCents,
  type ContractTerms,
} from "../src/subscription-contract";
import { renderContractPdf } from "../src/subscription-contract-pdf";

// Données entièrement fictives.
const premium: ContractTerms = {
  planCode: "premium",
  planName: "Premium",
  monthlyCents: 35000,
  secondYearCents: 50000,
  period: "mensuel",
  method: "prelevement",
  openingDay: "2027-04-01",
};
const company = {
  name: "ARTISANE FICTIVE",
  legalFormCode: "5499",
  capitalCents: 500000,
  siren: "900000001",
  siret: "90000000100011",
  address: "1 rue Fictive, 06000 Nice",
  signer: "Camille Fictive",
};
const body = {
  blocks: [
    { k: "p", t: "[[professionnel]]" },
    { k: "h1", t: "ARTICLE 1 – Objet" },
    { k: "li", t: "Un point." },
    { k: "row", c: ["Formule", "[[formule]]"], h: true },
    { k: "inconnu", t: "ignoré" },
  ],
  annexes: [{ title: "Annexe 1", blocks: [{ k: "p", t: "[[prix_annee_2]]" }] }],
};
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

describe("contrat d'abonnement de l'artisan (F-337, ADR 0520)", () => {
  it("prix de la deuxième année : prix de référence, sinon le même prix", () => {
    expect(secondYearPriceCents(35000, 50000)).toBe(50000);
    expect(secondYearPriceCents(15000, null)).toBe(15000);
    expect(secondYearPriceCents(15000, 10000)).toBe(15000);
  });

  it("dates : gratuit au lancement, premier paiement 2 mois après, arrêt 3 mois avant l'échéance", () => {
    expect(contractDates(premium)).toEqual({
      freeStart: "2027-04-01",
      firstPayment: "2027-06-01",
      cancelDeadline: "2028-02-29",
    });
    expect(contractDates({ ...premium, openingDay: null })).toBeNull();
  });

  it("l'essentiel et la case d'engagement donnent les prix des deux années", () => {
    const essentials = Object.fromEntries(
      contractEssentials(premium).map(([k, v]) => [k, plain(v)]),
    );
    expect(essentials["1re année payante"]).toBe("350 € HT par mois");
    expect(essentials["Dès la 2e année"]).toBe("500 € HT par mois");
    expect(essentials["Premier paiement"]).toBe("1er juin 2027 au plus tôt");
    expect(plain(contractEngagementText(premium))).toBe(
      "Je m'engage pour 12 mois sur la formule Premium : 350 € HT par mois la première année payante, puis 500 € HT par mois à partir de la deuxième. Mon engagement commence à mon premier paiement, après 2 mois gratuits pendant lesquels je peux renoncer sans frais. Il se renouvelle pour 12 mois, sauf si je demande l'arrêt au moins 3 mois avant l'échéance.",
    );
    const base = { ...premium, planName: "Base", monthlyCents: 15000, secondYearCents: 15000 };
    expect(contractEngagementText(base)).toContain("puis le même prix à partir de la deuxième");
    const yearly = contractEssentials({ ...premium, period: "annuel", method: "carte" });
    expect(plain(yearly[1]?.[1] ?? "")).toBe("3 850 € HT pour l'année, 1 mois offert");
    expect(yearly.at(-1)).toEqual(["Règlement", "En une fois, par carte bancaire"]);
  });

  it("entreprise signataire : société ou entreprise individuelle, sans rien inventer", () => {
    expect(plain(contractParty(company))).toBe(
      "La société ARTISANE FICTIVE, SARL, au capital de 5 000 €, dont le siège est situé 1 rue Fictive, 06000 Nice, immatriculée sous le numéro SIREN 900000001, identifiée sous le numéro SIRET 90000000100011, représentée par Camille Fictive.",
    );
    expect(contractParty({ ...company, legalFormCode: "1000" })).toMatch(
      /^Camille Fictive, exerçant en entreprise individuelle sous la dénomination ARTISANE FICTIVE, /,
    );
    const bare = parseContractCompany({ name: "SANS DÉTAIL" });
    expect(contractParty(bare)).toBe(
      "La société SANS DÉTAIL, représentée par son représentant légal.",
    );
  });

  it("texte : blocs inconnus écartés, repères remplacés, repère inconnu refusé", () => {
    const parsed = parseContractBody(body);
    if (!parsed) throw new Error("texte illisible");
    expect(parsed.blocks).toHaveLength(4);
    const filled = fillContract(parsed, contractVariables(premium, company, "2026-12-22"));
    expect(filled.blocks[3]).toEqual({ k: "row", c: ["Formule", "PREMIUM"], h: true });
    expect(plain((filled.annexes[0]?.blocks[0] as { t: string }).t)).toBe("500 € HT");
    expect(JSON.stringify(filled)).not.toContain("[[");
    expect(() => fillContract({ blocks: [{ k: "p", t: "[[inconnu]]" }], annexes: [] }, {})).toThrow(
      /repère inconnu/,
    );
    expect(parseContractBody({ blocks: [] })).toBeNull();
    expect(parseContractBody(null)).toBeNull();
  });

  it("conditions lues en base : illisibles, elles ne valent pas contrat", () => {
    expect(parseContractTerms(JSON.parse(JSON.stringify(premium)))).toEqual(premium);
    expect(parseContractTerms({ ...premium, monthlyCents: 350.5 })).toBeNull();
    expect(parseContractTerms({})).toBeNull();
  });

  it("un contrat ne vaut plus si le prix de la formule a changé", () => {
    expect(contractStillValid(premium, { monthlyCents: 35000, referenceCents: 50000 })).toBe(true);
    expect(contractStillValid(premium, { monthlyCents: 40000, referenceCents: 50000 })).toBe(false);
    expect(contractStillValid(premium, { monthlyCents: 35000, referenceCents: null })).toBe(false);
  });

  it("PDF : une page par annexe après le contrat", async () => {
    const parsed = parseContractBody(body);
    if (!parsed) throw new Error("texte illisible");
    const filled = fillContract(parsed, contractVariables(premium, company, "2026-12-22"));
    const pdf = await renderContractPdf({
      title: "Contrat fictif",
      version: "essai",
      provisional: true,
      body: filled,
      company: company.name,
      signer: company.signer,
    });
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(2);
  });
});
