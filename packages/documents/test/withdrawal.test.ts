import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { withdrawalModel } from "../src/withdrawal-model";
import { appendWithdrawalAnnex } from "../src/withdrawal-pdf";

describe("rétractation d'un devis signé sur place (lot 111 D)", () => {
  const m = withdrawalModel({
    issuer: {
      name: "LB Plâtrerie",
      addressLines: ["4 rue de la Paix", "06000 Nice"],
      email: "contact@example.test",
    },
    quoteNumero: "DEVIS-2026-0041",
  });

  it("information : 14 jours, contact de l'entreprise, devis cité", () => {
    expect(m.info[0]).toContain("quatorze jours");
    expect(m.info[0]).toContain("DEVIS-2026-0041");
    expect(m.info[1]).toContain("LB Plâtrerie, 4 rue de la Paix, 06000 Nice, contact@example.test");
    expect(m.formLines[0]).toBe(
      "À l'attention de : LB Plâtrerie, 4 rue de la Paix, 06000 Nice, contact@example.test",
    );
  });

  it("annexe ajoutée après les pages du devis", async () => {
    const quote = await PDFDocument.create();
    quote.addPage();
    const out = await PDFDocument.load(await appendWithdrawalAnnex(await quote.save(), m));
    expect(out.getPageCount()).toBe(2);
  });

  it("pied de l'annexe : devis cité", () => {
    expect(m.footer).toContain("DEVIS-2026-0041");
  });
});
