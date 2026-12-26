import { describe, expect, it } from "vitest";
import {
  DICTATION_LANGUAGES,
  applyVoiceLines,
  isDictationLanguage,
  normalizeDictationLanguage,
  normalizeVoiceLines,
  normalizeVoiceRemovals,
  quoteFromVoiceJsonSchema,
  type RawVoiceLine,
  type VoiceReference,
} from "../src/quote";

const raw = (over: Partial<RawVoiceLine> = {}): RawVoiceLine => ({
  type: "materiel",
  designation: "Plaque de plâtre hydrofuge",
  description: null,
  quantite: 11.5,
  unite: "m2",
  prix_unitaire_ht: null,
  tva: null,
  remplace: null,
  ref: null,
  ...over,
});

const refs: VoiceReference[] = [
  {
    id: "B1",
    source: "bibliotheque",
    unitPriceHtCents: 3800,
    unitCostCents: 2100,
    vatRateBp: 1000,
    workId: "w-1",
  },
  {
    id: "D1",
    source: "devis",
    unitPriceHtCents: 5000,
    unitCostCents: null,
    vatRateBp: 2000,
    workId: null,
  },
  {
    id: "M1",
    source: "menao",
    unitPriceHtCents: 9900,
    unitCostCents: 6100,
    vatRateBp: 550,
    workId: null,
    designation: "Cloison 72/48, laine de verre 45 mm",
    description: "Une plaque par face, bandes et ponçage compris. Hors peinture.",
    unit: "m2",
  },
  {
    id: "M2",
    source: "menao",
    unitPriceHtCents: null,
    unitCostCents: null,
    vatRateBp: 1000,
    workId: null,
    unit: "m2",
  },
  {
    id: "B2",
    source: "bibliotheque",
    unitPriceHtCents: null,
    unitCostCents: null,
    vatRateBp: 1000,
    workId: "w-2",
  },
];
const opts = { assujettiTva: true, defaultVatBp: 1000, references: refs };

describe("dictée multilingue (F-292)", () => {
  it("langues proposées et code de langue reconnu", () => {
    expect(DICTATION_LANGUAGES).toEqual(["fr", "pt", "es", "it", "en", "de", "nl"]);
    expect(isDictationLanguage("pt")).toBe(true);
    expect(isDictationLanguage("ro")).toBe(false);
    expect(isDictationLanguage(null)).toBe(false);
    expect(normalizeDictationLanguage(" PT ")).toBe("pt");
    expect(normalizeDictationLanguage("ro")).toBe("ro");
    expect(normalizeDictationLanguage("pt-BR")).toBe("pt");
    expect(normalizeDictationLanguage("portugais")).toBeNull();
    expect(normalizeDictationLanguage(undefined)).toBeNull();
  });

  it("schéma : langue, traduction, lignes retirées et référence de prix", () => {
    const schema = quoteFromVoiceJsonSchema();
    expect(schema.required).toEqual(["langue", "traduction", "retirer", "lignes"]);
    expect(schema.properties.lignes.items.required).toContain("ref");
  });

  it("prix non dicté : repris de la bibliothèque ou d'un ancien devis, avec coût et ouvrage", () => {
    const [biblio, devis] = normalizeVoiceLines([raw({ ref: "B1" }), raw({ ref: "D1" })], opts);
    expect(biblio).toMatchObject({
      unitPriceHtCents: 3800,
      unitCostCents: 2100,
      workId: "w-1",
      priceSource: "bibliotheque",
      vatRateBp: 1000,
    });
    expect(devis).toMatchObject({ unitPriceHtCents: 5000, priceSource: "devis", vatRateBp: 2000 });
  });

  it("jamais de prix inventé : référence inconnue ou sans prix", () => {
    const lines = normalizeVoiceLines(
      [raw({ ref: "B9" }), raw({ ref: "B2" }), raw({ ref: "M2", unite: "m2" })],
      opts,
    );
    for (const l of lines) {
      expect(l.unitPriceHtCents).toBe(0);
      expect(l.priceSource).toBeUndefined();
    }
  });

  it("ouvrage de la bibliothèque MENAO : prix, coût et contenu, au taux du devis (F-378)", () => {
    const [l] = normalizeVoiceLines(
      [raw({ designation: "Cloison en placo", unite: "m2", quantite: 12, ref: "M1" })],
      opts,
    );
    expect(l).toMatchObject({
      designation: "Cloison en placo",
      description: "Une plaque par face, bandes et ponçage compris. Hors peinture.",
      unitPriceHtCents: 9900,
      unitCostCents: 6100,
      workId: null,
      vatRateBp: 1000,
      priceSource: "menao",
      priceFrom: "Cloison 72/48, laine de verre 45 mm",
    });
  });

  it("ouvrage MENAO : ce que l'artisan a précisé reste, sans la description du catalogue", () => {
    const [l] = normalizeVoiceLines(
      [raw({ unite: "m2", description: "Côté cuisine", ref: "M1" })],
      opts,
    );
    expect(l?.description).toBe("Côté cuisine");
  });

  it("prix repris seulement dans la même unité : le mètre et le mètre linéaire se valent", () => {
    const priced = (unit: string, unite: string) => {
      const [l] = normalizeVoiceLines([raw({ unite, ref: "R" })], {
        ...opts,
        references: [
          {
            id: "R",
            source: "bibliotheque",
            unitPriceHtCents: 1000,
            unitCostCents: null,
            vatRateBp: null,
            workId: null,
            unit,
          },
        ],
      });
      return l?.unitPriceHtCents;
    };
    expect(priced("m2", "u")).toBe(0);
    expect(priced("h", "forfait")).toBe(0);
    expect(priced("m2", "m2")).toBe(1000);
    expect(priced("ml", "m")).toBe(1000);
    expect(priced("u", "forfait")).toBe(1000);
  });

  it("prix dicté : gardé, la référence est ignorée", () => {
    const [l] = normalizeVoiceLines([raw({ prix_unitaire_ht: 50, ref: "B1" })], opts);
    expect(l).toMatchObject({ unitPriceHtCents: 5000 });
    expect(l?.priceSource).toBeUndefined();
    expect(l?.unitCostCents).toBeUndefined();
  });

  it("ligne modifiée sans prix dicté : son prix reste, pas de prix repris", () => {
    const [l] = normalizeVoiceLines([raw({ remplace: 1, ref: "B1" })], {
      ...opts,
      existingCount: 2,
    });
    expect(l).toMatchObject({ replaces: 0, keepPrice: true });
    expect(l?.priceSource).toBeUndefined();
  });

  it("TVA d'une référence : seulement pour un artisan assujetti et si le taux n'est pas dicté", () => {
    const [dicte] = normalizeVoiceLines([raw({ ref: "D1", tva: 10 })], opts);
    expect(dicte?.vatRateBp).toBe(1000);
    const [franchise] = normalizeVoiceLines([raw({ ref: "D1" })], {
      ...opts,
      assujettiTva: false,
    });
    expect(franchise?.vatRateBp).toBe(0);
  });

  it("lignes retirées : numéros valides, une fois, jamais une ligne aussi modifiée", () => {
    expect(normalizeVoiceRemovals([3, 1, 3, 0, 9, 2.5], 4, new Set([1]))).toEqual([0, 2]);
    expect(normalizeVoiceRemovals("2", 4)).toEqual([]);
    expect(normalizeVoiceRemovals([1, 2, 3], 0)).toEqual([]);
  });

  it("appliquer : retire, modifie et ajoute ; les champs de vérification ne vont pas au devis", () => {
    const existing = [
      {
        type: "materiel" as const,
        designation: "Corniche",
        description: "",
        quantityMilli: 9000,
        unit: "ml" as const,
        unitPriceHtCents: 6500,
        vatRateBp: 1000,
      },
      {
        type: "autre" as const,
        designation: "Nettoyage",
        description: "",
        quantityMilli: 1000,
        unit: "forfait" as const,
        unitPriceHtCents: 15000,
        vatRateBp: 1000,
      },
    ];
    const voice = normalizeVoiceLines(
      [raw({ designation: "Corniche", quantite: 5, unite: "ml", remplace: 1 }), raw({ ref: "B1" })],
      { ...opts, existingCount: 2 },
    );
    const { updates, added, removed } = applyVoiceLines(existing, voice, [1]);
    expect(removed).toEqual([1]);
    expect(updates).toEqual([
      { index: 0, line: expect.objectContaining({ quantityMilli: 5000, unitPriceHtCents: 6500 }) },
    ]);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ unitPriceHtCents: 3800, unitCostCents: 2100, workId: "w-1" });
    expect(added[0]).not.toHaveProperty("priceSource");
    // Retrait d'une ligne modifiée par la même dictée : la modification l'emporte.
    expect(applyVoiceLines(existing, voice, [0]).removed).toEqual([]);
  });

  it("sans retrait : comportement inchangé", () => {
    const { removed } = applyVoiceLines(
      [],
      normalizeVoiceLines([raw({ prix_unitaire_ht: 10 })], opts),
    );
    expect(removed).toEqual([]);
  });
});
