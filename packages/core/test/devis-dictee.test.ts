import { describe, expect, it } from "vitest";
import { addressWithPlace } from "../src/appointment";
import { refreshLineCosts, type LibraryQuoteLine } from "../src/library";
import {
  applyVoiceLines,
  chantierRecapSummary,
  normalizeVoiceLines,
  quoteFromVoiceJsonSchema,
  voiceExistingCatalogue,
  voiceExistingFrom,
  type RawVoiceLine,
} from "../src/quote";
import { draftLotScope } from "../src/quote-draft";

// F-265 : lot 4 « Devis et dictée » du test de A à Z.

const raw = (over: Partial<RawVoiceLine> = {}): RawVoiceLine => ({
  type: "materiel",
  designation: "Ragréage",
  description: null,
  quantite: 11.4,
  unite: "m2",
  prix_unitaire_ht: null,
  tva: null,
  remplace: null,
  ...over,
});

const existing = [
  {
    type: "main_oeuvre" as const,
    designation: "Protection du chantier",
    description: "Bâches et cartons",
    quantityMilli: 1000,
    unit: "forfait" as const,
    unitPriceHtCents: 12000,
    vatRateBp: 1000,
    workId: "w1",
  },
  {
    type: "materiel" as const,
    designation: "Ragréage",
    description: "",
    quantityMilli: 10000,
    unit: "m2" as const,
    unitPriceHtCents: 2500,
    vatRateBp: 1000,
    workId: null,
  },
];

describe("dictée : modifier une ligne du devis au lieu d'en ajouter une (points 34 et 35)", () => {
  const options = { assujettiTva: true, defaultVatBp: 2000, existingCount: existing.length };

  it("« Passer à 11,4 m² » : la ligne 2 change de quantité et garde son prix et son taux", () => {
    const voice = normalizeVoiceLines([raw({ remplace: 2 })], options);
    expect(voice[0]).toMatchObject({ replaces: 1, keepPrice: true, keepVat: true });
    const { updates, added } = applyVoiceLines(existing, voice);
    expect(added).toEqual([]);
    expect(updates).toEqual([
      {
        index: 1,
        line: { ...existing[1], quantityMilli: 11400 },
      },
    ]);
  });

  it("doublon de sens : la ligne existante est remplacée, sa description et son ouvrage restent", () => {
    const voice = normalizeVoiceLines(
      [
        raw({
          type: "main_oeuvre",
          designation: "Protection des sols et nettoyage",
          quantite: 1,
          unite: "forfait",
          prix_unitaire_ht: 150,
          tva: 20,
          remplace: 1,
        }),
      ],
      options,
    );
    const { updates } = applyVoiceLines(existing, voice);
    expect(updates[0]?.line).toMatchObject({
      designation: "Protection des sols et nettoyage",
      description: "Bâches et cartons",
      unitPriceHtCents: 15000,
      vatRateBp: 2000,
      workId: "w1",
    });
  });

  it("numéro hors liste, répété ou sans lignes envoyées : nouvelle ligne", () => {
    const voice = normalizeVoiceLines(
      [raw({ remplace: 2 }), raw({ remplace: 2, designation: "Primaire" }), raw({ remplace: 9 })],
      options,
    );
    expect(voice.map((v) => v.replaces)).toEqual([1, undefined, undefined]);
    expect(
      normalizeVoiceLines([raw({ remplace: 1 })], { ...options, existingCount: 0 })[0],
    ).not.toHaveProperty("replaces");
    const { added } = applyVoiceLines(existing, voice);
    expect(added).toHaveLength(2);
    expect(added[0]).not.toHaveProperty("keepPrice");
  });

  it("franchise en base : 0 %, le taux de la ligne modifiée n'est pas gardé", () => {
    const [line] = normalizeVoiceLines([raw({ remplace: 2 })], {
      assujettiTva: false,
      defaultVatBp: 0,
      existingCount: 2,
    });
    expect(line).toMatchObject({ vatRateBp: 0, keepPrice: true });
    expect(line).not.toHaveProperty("keepVat");
  });

  it("schéma de sortie : le numéro de la ligne modifiée est demandé", () => {
    const item = quoteFromVoiceJsonSchema().properties.lignes.items;
    expect(item.required).toContain("remplace");
  });

  it("lignes envoyées : lues avec prudence, numérotées pour le modèle", () => {
    expect(voiceExistingFrom("x")).toEqual([]);
    expect(
      voiceExistingFrom([{ designation: "Pose", quantityMilli: 1.5, unitPriceHtCents: 1 }]),
    ).toEqual([]);
    const lines = voiceExistingFrom(existing);
    expect(lines).toHaveLength(2);
    expect(voiceExistingCatalogue(lines)).toBe(
      "1. Protection du chantier — 1 forfait × 120,00 € HT\n2. Ragréage — 10 m2 × 25,00 € HT",
    );
    expect(
      voiceExistingCatalogue([
        { designation: "Porte", quantityMilli: 1000, unit: "u", unitPriceHtCents: 0 },
      ]),
    ).toBe("1. Porte — 1 u × prix à compléter");
  });
});

describe("rappel du chantier sans répétition (points 48 et P2-25)", () => {
  it("résumé identique au titre : pas répété", () => {
    expect(
      chantierRecapSummary("Rénovation de la salle de bains", " Rénovation de la  salle de bains"),
    ).toBeNull();
    expect(
      chantierRecapSummary("Plaquiste : cloisons", "Doublage du séjour et climatisation"),
    ).toBe("Doublage du séjour et climatisation");
    expect(chantierRecapSummary("Titre", null)).toBeNull();
    const long = "a".repeat(320);
    expect(chantierRecapSummary(long.slice(0, 300), long)).toBeNull();
  });
});

describe("adresse du rendez-vous (P2-14)", () => {
  it("ville et code postal pas répétés quand la voie les contient", () => {
    expect(addressWithPlace("Rue de France 06000 Nice", "06000 Nice")).toBe(
      "Rue de France 06000 Nice",
    );
    expect(addressWithPlace("12 rue de France", "06000 Nice")).toBe("12 rue de France, 06000 Nice");
    expect(addressWithPlace("12 rue de France 06000", "06000 Nice")).toBe("12 rue de France 06000");
    expect(addressWithPlace(null, "06000 Nice")).toBe("06000 Nice");
    expect(addressWithPlace(" ", "")).toBeNull();
  });
});

describe("coût à jour des lignes reprises de la bibliothèque (point 45)", () => {
  const work = (over: Partial<LibraryQuoteLine>): LibraryQuoteLine => ({
    type: "main_oeuvre",
    designation: "Pose de cloison",
    description: "",
    unit: "m2",
    unitPriceHtCents: 4500,
    vatRateBp: 1000,
    unitCostCents: 2000,
    workId: "w1",
    ...over,
  });
  const works = new Map([
    ["w1", [work({})]],
    [
      "w2",
      [
        work({ workId: "w2", designation: "Doublage (fournitures)", unitCostCents: 900 }),
        work({ workId: "w2", designation: "Doublage (main d'œuvre)", unitCostCents: 1500 }),
      ],
    ],
  ]);

  it("coût ajouté à l'ouvrage : repris par la ligne du devis", () => {
    const result = refreshLineCosts(
      [
        { designation: "Pose de cloison" },
        { designation: "Doublage (main d'œuvre)" },
        { designation: "Libre" },
      ],
      [
        { unitCostCents: null, workId: "w1" },
        { unitCostCents: 1200, workId: "w2" },
        { unitCostCents: 300, workId: null },
      ],
      works,
    );
    expect(result.changed).toBe(true);
    expect(result.costs).toEqual([
      { unitCostCents: 2000, workId: "w1" },
      { unitCostCents: 1500, workId: "w2" },
      { unitCostCents: 300, workId: null },
    ]);
  });

  it("rien de nouveau, ouvrage supprimé ou sans coût : inchangé", () => {
    const costs = [
      { unitCostCents: 2000, workId: "w1" },
      { unitCostCents: 50, workId: "w9" },
      null,
    ];
    const result = refreshLineCosts(
      [{ designation: "Pose de cloison" }, { designation: "X" }, { designation: "Y" }],
      costs,
      works,
    );
    expect(result).toEqual({ costs, changed: false });
  });
});

describe("brouillon d'un lot limité à son métier (P2-20)", () => {
  it("chantier principal : les autres lots sont écartés, même si l'artisan les fait aussi", () => {
    expect(
      draftLotScope({
        tradeCode: "plaquiste",
        lotTrades: ["plaquiste", "climaticien"],
        parentTrades: [],
        ownTrades: ["plaquiste", "climaticien", "peintre"],
      }),
    ).toEqual({ trades: ["plaquiste", "peintre"], otherLots: ["climaticien"] });
  });

  it("lot rattaché : le métier principal et les autres lots sont écartés", () => {
    expect(
      draftLotScope({
        tradeCode: "climaticien",
        lotTrades: [],
        parentTrades: ["plaquiste", "plaquiste", "climaticien"],
        ownTrades: ["climaticien"],
      }),
    ).toEqual({ trades: ["climaticien"], otherLots: ["plaquiste"] });
  });

  it("demande à un seul métier : comme avant", () => {
    expect(
      draftLotScope({
        tradeCode: "plombier",
        lotTrades: [],
        parentTrades: [],
        ownTrades: ["chauffagiste"],
      }),
    ).toEqual({ trades: ["plombier", "chauffagiste"], otherLots: [] });
  });
});
