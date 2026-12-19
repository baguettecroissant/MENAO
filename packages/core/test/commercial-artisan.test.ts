import { describe, expect, it } from "vitest";
import { artisanCallTip, foldSearch, searchMarks } from "../src/commercial-artisan";

const base = {
  status: "valide",
  attention: null,
  activity: { demandes: "quelques", reponses: "a_jour", devis: "ce_mois", last_seen: "2026-12-18" },
  subscriptionStatus: "trialing",
} as const;

describe("fiche artisan du conseiller : le bon moment pour l'appeler (ADR 0511)", () => {
  it("dossier bloqué ou en vérification d'abord", () => {
    expect(artisanCallTip({ ...base, status: "brouillon", attention: "bloque" })).toBe("bloque");
    expect(artisanCallTip({ ...base, status: "en_verification", attention: "verification" })).toBe(
      "verification",
    );
  });
  it("fiche invisible : l'étape qui manque", () => {
    expect(artisanCallTip({ ...base, attention: "invisible" })).toBe("invisible");
  });
  it("impayé avant tout le reste de l'abonnement", () => {
    expect(artisanCallTip({ ...base, attention: "impaye" })).toBe("impaye");
  });
  it("fin d'essai : avec des demandes en attente, sinon simple", () => {
    expect(
      artisanCallTip({
        ...base,
        attention: "fin_essai",
        activity: { ...base.activity, reponses: "en_attente" },
      }),
    ).toBe("fin_essai_en_attente");
    expect(artisanCallTip({ ...base, attention: "fin_essai" })).toBe("fin_essai");
  });
  it("demandes sans réponse, artisan calme, essai sans devis", () => {
    expect(
      artisanCallTip({ ...base, activity: { ...base.activity, reponses: "en_attente" } }),
    ).toBe("en_attente");
    expect(artisanCallTip({ ...base, attention: "calme" })).toBe("calme");
    expect(artisanCallTip({ ...base, activity: { ...base.activity, devis: "jamais" } })).toBe(
      "premier_devis",
    );
  });
  it("abonné actif : un mot pour garder le lien ; refusé ou radié : rien", () => {
    expect(artisanCallTip({ ...base, subscriptionStatus: "active" })).toBe("abonne");
    expect(artisanCallTip({ ...base, status: "refuse" })).toBeNull();
    expect(artisanCallTip({ ...base, status: "radie" })).toBeNull();
  });
  it("en essai sans rien à signaler", () => {
    expect(artisanCallTip(base)).toBe("essai");
  });
});

describe("recherche du conseiller : mots trouvés surlignés (ADR 0511)", () => {
  it("replie accents, casse, apostrophes et tirets comme la base", () => {
    expect(foldSearch("Électricité CÔTE-d’Azur")).toBe("electricite cote d azur");
  });
  it("surligne chaque mot cherché, accents ignorés, texte d'origine gardé", () => {
    expect(searchMarks("Élec Côte Bleue", "elec cote")).toEqual([
      { text: "Élec", mark: true },
      { text: " ", mark: false },
      { text: "Côte", mark: true },
      { text: " Bleue", mark: false },
    ]);
  });
  it("mot absent ou recherche trop courte : rien de surligné", () => {
    expect(searchMarks("Plomberie Azur", "x")).toEqual([{ text: "Plomberie Azur", mark: false }]);
    expect(searchMarks("Plomberie Azur", "zzz")).toEqual([{ text: "Plomberie Azur", mark: false }]);
  });
  it("chevauchements fusionnés, plusieurs occurrences", () => {
    expect(searchMarks("Azur Azur", "azu azur")).toEqual([
      { text: "Azur", mark: true },
      { text: " ", mark: false },
      { text: "Azur", mark: true },
    ]);
  });
});
