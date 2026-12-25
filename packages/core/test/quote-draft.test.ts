import { describe, expect, it } from "vitest";
import {
  type DraftReference,
  type RawDraftLine,
  DRAFT_MAX_LINES,
  blockingDraftLines,
  draftChecks,
  draftSummary,
  draftTooShort,
  isBlockingDraftLine,
  latestPreviousLines,
  normalizeDesignation,
  parseDraftLines,
  parseLineOrigin,
  proposedLine,
  quoteDraftJsonSchema,
  referenceCatalogue,
  resolveDraftLines,
  verifiedOrigin,
} from "../src/quote-draft";

const refs: DraftReference[] = [
  {
    id: "B1",
    source: "bibliotheque",
    designation: "Faïence murale toute hauteur",
    description: "Pose collée, joints compris",
    unit: "m2",
    type: "main_oeuvre",
    unitPriceHtCents: 6800,
    unitCostCents: 5240,
    vatRateBp: 1000,
    workId: "11111111-1111-4111-8111-111111111111",
  },
  {
    id: "D1",
    source: "devis",
    designation: "Dépose de la baignoire, évacuation en déchetterie",
    description: null,
    unit: "forfait",
    type: "autre",
    unitPriceHtCents: 28000,
    unitCostCents: null,
    vatRateBp: 1000,
    workId: null,
  },
  {
    id: "M1",
    source: "menao",
    designation: "Pose d'un mitigeur thermostatique",
    description: null,
    unit: "u",
    type: "main_oeuvre",
    unitPriceHtCents: null,
    unitCostCents: null,
    vatRateBp: 1000,
    workId: null,
  },
  {
    id: "M2",
    source: "menao",
    designation: "Ragréage de sol",
    description: null,
    unit: "m2",
    type: "main_oeuvre",
    unitPriceHtCents: 2200,
    unitCostCents: 1500,
    vatRateBp: 1000,
    workId: null,
  },
];

const raw = (r: Partial<RawDraftLine>): RawDraftLine => ({
  groupe: "Plomberie",
  ref: null,
  type: "materiel",
  designation: "Ligne",
  description: null,
  quantite: 1,
  unite: "u",
  quantite_estimee: false,
  calcul_quantite: null,
  extrait: null,
  ...r,
});

describe("resolveDraftLines : le prix vient de la référence, jamais du modèle", () => {
  it("reprend prix, coût, unité, TVA et ouvrage de la bibliothèque", () => {
    const [line] = resolveDraftLines(
      [
        raw({
          groupe: "Carrelage et faïence",
          ref: "b1",
          type: "materiel",
          designation: "Faïence",
          quantite: 18,
          unite: "u",
          quantite_estimee: true,
          calcul_quantite: "Pièce de 6 m², 2,50 m sous plafond",
          extrait: "faïence toute hauteur",
        }),
      ],
      refs,
      { assujettiTva: true },
    );
    expect(line).toMatchObject({
      type: "main_oeuvre",
      designation: "Faïence murale toute hauteur",
      description: "Pose collée, joints compris",
      quantityMilli: 18_000,
      unit: "m2",
      unitPriceHtCents: 6800,
      unitCostCents: 5240,
      vatRateBp: 1000,
      workId: "11111111-1111-4111-8111-111111111111",
    });
    expect(line?.origin).toEqual({
      source: "bibliotheque",
      group: "Carrelage et faïence",
      estimated: true,
      extract: "faïence toute hauteur",
      quantityNote: "Pièce de 6 m², 2,50 m sous plafond",
      priceRef: "Faïence murale toute hauteur",
      verified: false,
    });
  });

  it("ancien devis : prix sans coût ni ouvrage", () => {
    const [line] = resolveDraftLines([raw({ ref: "D1", groupe: "Dépose" })], refs, {
      assujettiTva: true,
    });
    expect(line).toMatchObject({ unitPriceHtCents: 28000, unitCostCents: null, workId: null });
    expect(line?.origin.source).toBe("devis");
  });

  it("référence inconnue ou sans prix : « À chiffrer » à 0 €, désignation du modèle", () => {
    const lines = resolveDraftLines(
      [
        raw({ ref: "M1", designation: "Mitigeur thermostatique de douche", type: "materiel" }),
        raw({
          ref: "Z9",
          designation: "Étanchéité sous carrelage (SPEC)",
          unite: "m2",
          quantite: 8,
        }),
        raw({ ref: null, designation: "Siphon de sol" }),
      ],
      refs,
      { assujettiTva: true },
    );
    expect(lines.map((l) => [l.designation, l.unitPriceHtCents, l.origin.source])).toEqual([
      ["Mitigeur thermostatique de douche", 0, "a_chiffrer"],
      ["Étanchéité sous carrelage (SPEC)", 0, "a_chiffrer"],
      ["Siphon de sol", 0, "a_chiffrer"],
    ]);
    expect(lines[1]).toMatchObject({ unit: "m2", quantityMilli: 8000, unitCostCents: null });
    expect(lines.every((l) => l.origin.priceRef === null)).toBe(true);
  });

  it("ouvrage MENAO chiffré avec les réglages : source menao, coût gardé, pas d'ouvrage lié", () => {
    const [line] = resolveDraftLines([raw({ ref: "M2", quantite: 6 })], refs, {
      assujettiTva: true,
    });
    expect(line).toMatchObject({ unitPriceHtCents: 2200, unitCostCents: 1500, workId: null });
    expect(line?.origin.source).toBe("menao");
  });

  it("quantité impossible : 1, marquée estimée ; ligne sans désignation ni type écartée", () => {
    const lines = resolveDraftLines(
      [
        raw({ quantite: 0, designation: "Bonde" }),
        raw({ quantite: Number.NaN, designation: "Joint" }),
        raw({ designation: "   " }),
        raw({ type: "inconnu", designation: "Truc" }),
      ],
      refs,
      { assujettiTva: true },
    );
    expect(lines.map((l) => [l.designation, l.quantityMilli, l.origin.estimated])).toEqual([
      ["Bonde", 1000, true],
      ["Joint", 1000, true],
    ]);
  });

  it("regroupe les parties dans l'ordre de leur première apparition", () => {
    const lines = resolveDraftLines(
      [
        raw({ groupe: "Dépose", designation: "A" }),
        raw({ groupe: "Plomberie", designation: "B" }),
        raw({ groupe: "Dépose", designation: "C" }),
      ],
      refs,
      { assujettiTva: true },
    );
    expect(lines.map((l) => l.designation)).toEqual(["A", "C", "B"]);
  });

  it("TVA : celle de la référence, sinon la plus fréquente des lignes chiffrées, 0 sans TVA", () => {
    const lines = resolveDraftLines(
      [raw({ ref: "B1" }), raw({ ref: "D1" }), raw({ designation: "À chiffrer" })],
      refs,
      { assujettiTva: true },
    );
    expect(lines.map((l) => l.vatRateBp)).toEqual([1000, 1000, 1000]);
    const alone = resolveDraftLines([raw({ designation: "Seule" })], refs, { assujettiTva: true });
    expect(alone[0]?.vatRateBp).toBe(2000);
    const exempt = resolveDraftLines([raw({ ref: "B1" })], refs, { assujettiTva: false });
    expect(exempt[0]?.vatRateBp).toBe(0);
  });

  it("ajoute les lignes de l'artisan en « Divers », sans doublon", () => {
    const lines = resolveDraftLines([raw({ designation: "Déplacement", type: "autre" })], refs, {
      assujettiTva: true,
      standard: [
        {
          designation: "Protection et nettoyage du chantier",
          type: "autre",
          unit: "forfait",
          quantityMilli: 1000,
          unitPriceHtCents: 9000,
          unitCostCents: 4000,
        },
        {
          designation: "déplacement",
          type: "autre",
          unit: "forfait",
          quantityMilli: 1000,
          unitPriceHtCents: 3500,
          unitCostCents: null,
        },
      ],
    });
    expect(lines.map((l) => [l.designation, l.origin.source, l.origin.group])).toEqual([
      ["Déplacement", "a_chiffrer", "Plomberie"],
      ["Protection et nettoyage du chantier", "reglages", "Divers"],
    ]);
    expect(lines[1]).toMatchObject({ unitPriceHtCents: 9000, unitCostCents: 4000 });
  });

  it(`${DRAFT_MAX_LINES} lignes du modèle au plus`, () => {
    const many = Array.from({ length: 60 }, (_, i) => raw({ designation: `L${i}` }));
    expect(resolveDraftLines(many, refs, { assujettiTva: true })).toHaveLength(DRAFT_MAX_LINES);
  });
});

describe("résumé, blocage de l'envoi, points à vérifier", () => {
  const lines = resolveDraftLines(
    [
      raw({ groupe: "Dépose", ref: "D1" }),
      raw({ groupe: "Carrelage", ref: "B1", quantite: 18, quantite_estimee: true }),
      raw({ groupe: "Plomberie", designation: "Mitigeur thermostatique" }),
    ],
    refs,
    { assujettiTva: true },
  );

  it("draftSummary compte lignes, prix, quantités estimées et total HT", () => {
    expect(draftSummary(lines)).toMatchObject({
      lines: 3,
      priced: 2,
      toPrice: 1,
      estimated: 1,
      groups: ["Dépose", "Carrelage", "Plomberie"],
      toPriceNames: ["Mitigeur thermostatique"],
      totalHtCents: 28000 + 18 * 6800,
    });
    expect(draftSummary(lines).bySource).toMatchObject({
      devis: 1,
      bibliotheque: 1,
      a_chiffrer: 1,
    });
  });

  it("une ligne à chiffrer à 0 € bloque l'envoi jusqu'à ce qu'elle soit relue ou chiffrée", () => {
    expect(blockingDraftLines(lines)).toBe(1);
    const third = lines[2];
    if (!third) throw new Error("ligne manquante");
    expect(isBlockingDraftLine({ ...third, unitPriceHtCents: 1500 })).toBe(false);
    expect(isBlockingDraftLine({ ...third, origin: verifiedOrigin(third.origin) })).toBe(false);
    expect(isBlockingDraftLine({ unitPriceHtCents: 0 })).toBe(false);
  });

  it("proposedLine : relue avant « Appliquer », la ligne n'est plus à vérifier", () => {
    const line = { designation: "Prise", unitPriceHtCents: 2250 };
    expect(proposedLine(line, true)).toEqual({ ...line, generated: false, origin: null });
    expect(proposedLine(line, false)).toEqual({ ...line, generated: true, origin: null });
    const origin = lines[0]?.origin ?? null;
    expect(proposedLine({ ...line, origin }, true).origin?.verified).toBe(true);
    expect(proposedLine({ ...line, origin }, false).origin).toBe(origin);
  });

  it("proposedLine : sans prix, la ligne est « À chiffrer » et retient l'envoi", () => {
    for (const reviewed of [true, false]) {
      const line = proposedLine({ designation: "Câble", unitPriceHtCents: 0 }, reviewed);
      expect(line.generated).toBe(false);
      expect(line.origin?.source).toBe("a_chiffrer");
      expect(isBlockingDraftLine(line)).toBe(true);
      expect(isBlockingDraftLine({ ...line, unitPriceHtCents: 640 })).toBe(false);
      expect(parseLineOrigin(line.origin)).toEqual(line.origin);
    }
    // Reprise par la dictée, elle garde sa pièce et l'extrait de la demande.
    const origin = lines[2]?.origin ?? null;
    expect(
      proposedLine({ designation: "Câble", unitPriceHtCents: 0, origin }, true).origin,
    ).toEqual({
      ...origin,
      source: "a_chiffrer",
      estimated: false,
      priceRef: null,
      verified: false,
    });
  });

  it("draftChecks nettoie, dédoublonne et garde 6 points", () => {
    const checks = draftChecks([
      " Hauteur de la faïence ",
      "hauteur de la faience",
      42,
      "",
      ...Array.from({ length: 8 }, (_, i) => `Point ${i}`),
    ]);
    expect(checks[0]).toBe("Hauteur de la faïence");
    expect(checks).toHaveLength(6);
  });

  it("draftTooShort : quelques mots sans photo", () => {
    expect(draftTooShort("Fuite", 0)).toBe(true);
    expect(draftTooShort("Fuite", 2)).toBe(false);
    expect(draftTooShort("Remplacer le ballon d'eau chaude de 200 litres", 0)).toBe(false);
  });
});

describe("références et anciens devis", () => {
  it("le catalogue montré au modèle ne contient aucun prix", () => {
    const text = referenceCatalogue(refs);
    expect(text.split("\n")[0]).toBe(
      "B1 · Faïence murale toute hauteur (m2, main d'œuvre) : Pose collée, joints compris",
    );
    expect(text).not.toMatch(/68|280|€/);
  });

  it("latestPreviousLines : dernier prix par désignation et unité, prix nuls écartés", () => {
    const rows = [
      { designation: "Pose WC suspendu", unit: "u", unitPriceHtCents: 66550 },
      { designation: "pose wc  suspendu", unit: "u", unitPriceHtCents: 60000 },
      { designation: "Pose WC suspendu", unit: "forfait", unitPriceHtCents: 70000 },
      { designation: "Offert", unit: "u", unitPriceHtCents: 0 },
    ];
    expect(latestPreviousLines(rows, 10).map((r) => r.unitPriceHtCents)).toEqual([66550, 70000]);
    expect(latestPreviousLines(rows, 1)).toHaveLength(1);
  });

  it("normalizeDesignation ignore accents, casse et ponctuation", () => {
    expect(normalizeDesignation("Faïence  murale, toute-hauteur")).toBe(
      "faience murale toute hauteur",
    );
  });

  it("schéma : lignes et points à vérifier obligatoires, prix absent", () => {
    const schema = quoteDraftJsonSchema();
    expect(schema.required).toEqual(["lignes", "a_verifier"]);
    expect(Object.keys(schema.properties.lignes.items.properties)).not.toContain("prix");
  });
});

describe("lecture en base", () => {
  it("parseLineOrigin contrôle la source et nettoie les textes", () => {
    expect(parseLineOrigin({ source: "devis", group: "  Dépose ", verified: true })).toEqual({
      source: "devis",
      group: "Dépose",
      estimated: false,
      extract: null,
      quantityNote: null,
      priceRef: null,
      verified: true,
    });
    expect(parseLineOrigin({ source: "inconnue" })).toBeNull();
    expect(parseLineOrigin(null)).toBeNull();
  });

  it("parseDraftLines écarte les lignes invalides", () => {
    const [good] = resolveDraftLines([raw({ ref: "B1" })], refs, { assujettiTva: true });
    const parsed = parseDraftLines([
      good,
      { ...good, unitPriceHtCents: -1 },
      { ...good, unit: "x" },
      3,
    ]);
    expect(parsed).toEqual([good]);
    expect(parseDraftLines("non")).toEqual([]);
  });
});

describe("TVA proposée des réglages (F-236)", () => {
  it("le taux des réglages l'emporte sur celui des références", () => {
    const lines = resolveDraftLines([raw({ ref: "B1" }), raw({ ref: "D1" })], refs, {
      assujettiTva: true,
      defaultVatBp: 550,
    });
    expect(lines.map((l) => l.vatRateBp)).toEqual([550, 550]);
  });

  it("taux inconnu ou franchise : comportement d'avant", () => {
    const sans = resolveDraftLines([raw({ ref: "B1" })], refs, { assujettiTva: true });
    const inconnu = resolveDraftLines([raw({ ref: "B1" })], refs, {
      assujettiTva: true,
      defaultVatBp: 800,
    });
    expect(inconnu.map((l) => l.vatRateBp)).toEqual(sans.map((l) => l.vatRateBp));
    const franchise = resolveDraftLines([raw({ ref: "B1" })], refs, {
      assujettiTva: false,
      defaultVatBp: 1000,
    });
    expect(franchise.map((l) => l.vatRateBp)).toEqual([0]);
  });
});
