import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { letterModel, letterPdfFilename, type LetterDocument } from "../src/letter.ts";
import { renderLetterPdf } from "../src/letter-pdf.ts";
import { PNG_LOGO } from "./logo-fixtures.ts";

const doc: LetterDocument = {
  letter: {
    id: "f3070000-0000-4000-8000-000000000001",
    recipient: "Assurances de l'Été",
    address: ["12 avenue de l'Exemple", "06000 Nice"],
    subject: "Déclaration de sinistre, chantier de Mme Essai",
    body: "Madame, Monsieur,\n\nJe vous écris au sujet d'une fuite.\n- le receveur\n- le mur\n\nSalutations distinguées.",
    dated: "2026-12-31",
  },
  issuer: {
    raison_sociale: "ARTISAN EXEMPLE",
    nom_commercial: "Exemple Plomberie",
    forme_juridique_code: "5710",
    siret: "00000002600013",
    tva_intracom: "FR00000000026",
    assujetti_tva: true,
    adresse_ligne: "4 RUE DE LA PAIX",
    code_postal: "06400",
    commune: "SAINT-LAURENT-DU-VAR",
    email: "contact@example.test",
    phone: null,
    decennale: null,
  },
  signataire: "Karim Exemple",
};
const pages = async (d: LetterDocument, logo?: typeof PNG_LOGO) =>
  (await PDFDocument.load(await renderLetterPdf(d, { logo: logo ?? null }))).getPageCount();

describe("courrier à en-tête (F-489)", () => {
  it("met en forme le lieu, les paragraphes et la signature", () => {
    const m = letterModel(doc);
    expect(m.placeLine).toBe("Saint-Laurent-du-Var, le 31 décembre 2026");
    expect(m.paragraphs).toEqual([
      "Madame, Monsieur,",
      "Je vous écris au sujet d'une fuite.\n- le receveur\n- le mur",
      "Salutations distinguées.",
    ]);
    expect(m.signature).toEqual(["Karim Exemple", "Exemple Plomberie"]);
    expect(m.footer).toBe("ARTISAN EXEMPLE · SIRET 00000002600013");
  });
  it("tient sur une page, avec ou sans logo, dans les trois modèles", async () => {
    expect(await pages(doc)).toBe(1);
    expect(await pages(doc, PNG_LOGO)).toBe(1);
    for (const template of ["moderne", "compact"]) {
      const issuer = { ...doc.issuer, doc_style: { template, color: "vert" } };
      expect(await pages({ ...doc, issuer } as LetterDocument)).toBe(1);
    }
  });
  it("passe à la page suivante sans se perdre", async () => {
    const body = Array.from({ length: 40 }, (_, i) => `Paragraphe ${i}. ${"mot ".repeat(40)}`);
    expect(await pages({ ...doc, letter: { ...doc.letter, body: body.join("\n\n") } })).toBe(3);
  });
  it("donne un nom de fichier lisible", () => {
    expect(letterPdfFilename(doc)).toBe("Courrier-Assurances-de-l-Ete-2026-12-31.pdf");
  });
});
