import { describe, expect, it } from "vitest";
import {
  ARTISAN_LEGAL_VERSIONS,
  ARTISAN_SIGNUP_REQUIRED_DOCUMENTS,
  LEGAL_DOCUMENT_VERSIONS,
  SIGNUP_REQUIRED_DOCUMENTS,
} from "../src/legal";

describe("documents légaux", () => {
  it("l'inscription exige CGU et politique de confidentialité (F-08)", () => {
    expect(SIGNUP_REQUIRED_DOCUMENTS).toEqual(["cgu", "confidentialite"]);
  });

  it("l'inscription artisan garde les trois documents attendus par la base", () => {
    expect(ARTISAN_SIGNUP_REQUIRED_DOCUMENTS).toEqual(["cgu", "confidentialite", "cgv_artisan"]);
  });

  it("un professionnel accepte ses propres textes, pas ceux des particuliers (F-380)", () => {
    for (const doc of SIGNUP_REQUIRED_DOCUMENTS) {
      expect(ARTISAN_LEGAL_VERSIONS[doc]).not.toBe(LEGAL_DOCUMENT_VERSIONS[doc]);
    }
  });

  it("chaque document requis a une version", () => {
    for (const doc of ARTISAN_SIGNUP_REQUIRED_DOCUMENTS) {
      expect(ARTISAN_LEGAL_VERSIONS[doc]).toMatch(/^\d{4}-\d{2}-\d{2}/);
    }
  });
});
