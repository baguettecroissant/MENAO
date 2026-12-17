import { describe, expect, it } from "vitest";
import {
  isIndividualEntrepreneur,
  issuerDisplayName,
  operationCategory,
  suggestedVatRegime,
  vatSettingsPending,
} from "../src/vat-regime";

describe("TVA de l'artisan (lot 118)", () => {
  it("propose la franchise sans TVA, le réel simplifié sinon", () => {
    expect(suggestedVatRegime(false)).toBe("franchise");
    expect(suggestedVatRegime(true)).toBe("reel_simplifie");
    expect(suggestedVatRegime(null)).toBe("reel_simplifie");
  });

  it("la question reste posée tant que le régime n'est pas confirmé", () => {
    expect(vatSettingsPending(null)).toBe(true);
    expect(vatSettingsPending("autre")).toBe(true);
    expect(vatSettingsPending("reel_normal")).toBe(false);
  });
});

describe("nature de l'opération (lot 118)", () => {
  it("fourniture et pose : prestation de services", () => {
    expect(operationCategory(["main_oeuvre", "materiel"])).toBe("services");
    expect(operationCategory(["autre"])).toBe("services");
  });
  it("fournitures seules : livraison de biens", () => {
    expect(operationCategory(["materiel", "materiel"])).toBe("biens");
  });
  it("rien de connu : prestation de services", () => {
    expect(operationCategory([])).toBe("services");
    expect(operationCategory([undefined])).toBe("services");
  });
});

describe("nom sur les documents (lot 118)", () => {
  it("ajoute « EI » au nom d'un entrepreneur individuel", () => {
    expect(issuerDisplayName("Ludovic Bernard", "1000")).toBe("Ludovic Bernard EI");
    expect(issuerDisplayName("LB Plâtrerie EI", "1000")).toBe("LB Plâtrerie EI");
    expect(issuerDisplayName("Ludovic Bernard, entrepreneur individuel", "1000")).toBe(
      "Ludovic Bernard, entrepreneur individuel",
    );
  });
  it("reconnaît un entrepreneur individuel", () => {
    expect(isIndividualEntrepreneur("1000")).toBe(true);
    expect(isIndividualEntrepreneur("5710")).toBe(false);
    expect(isIndividualEntrepreneur(null)).toBe(false);
  });
  it("ne touche pas au nom d'une société", () => {
    expect(issuerDisplayName("PLATRERIE SAS", "5710")).toBe("PLATRERIE SAS");
    expect(issuerDisplayName("Sans forme", null)).toBe("Sans forme");
  });
});
