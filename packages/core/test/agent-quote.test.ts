import { describe, expect, it } from "vitest";
import {
  agentAmendmentLines,
  agentAmendmentTable,
  agentAmendmentText,
  type AgentQuoteDraft,
  type AgentQuoteFacts,
  type AgentQuoteWork,
  agentInvoiceLines,
  agentQuoteRows,
  agentQuoteText,
  agentQuoteTotals,
  agentTable,
  agentTableDetails,
  agentUnpriced,
  emptyAgentHeard,
  emptyAgentQuote,
  hearArtisan,
  hearOwned,
  writeAgentQuote,
} from "../src/index";

const nb = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");
const WORKS = new Map<string, AgentQuoteWork>([
  [
    "b_wc",
    {
      designation: "Pose d'un WC suspendu",
      description: "Bâti-support, cuvette et plaque",
      unit: "u",
      type: "autre",
      unitPriceCents: 65_000,
      unitCostCents: 31_000,
      workId: "w1",
      origin: "bibliotheque",
    },
  ],
  [
    "mac_beton",
    {
      designation: "Béton coulé en place",
      description: null,
      unit: "m3",
      type: "autre",
      unitPriceCents: null,
      unitCostCents: null,
      workId: null,
      origin: "menao",
    },
  ],
  [
    "heure",
    {
      designation: "Main-d'œuvre",
      description: null,
      unit: "h",
      type: "main_oeuvre",
      unitPriceCents: 5500,
      unitCostCents: null,
      workId: null,
      origin: "reglages",
    },
  ],
]);
const hears = (said: string, owned = "") => {
  const heard = emptyAgentHeard();
  hearArtisan(heard, said);
  hearOwned(heard, owned);
  return heard;
};
const facts = (said = "", extra: Partial<AgentQuoteFacts> = {}): AgentQuoteFacts => ({
  works: WORKS,
  vat: { liable: true, proposedBp: null },
  heard: hears(said),
  ...extra,
});
const write = (
  input: Record<string, unknown>,
  said = "",
  start: AgentQuoteDraft = emptyAgentQuote(),
  extra?: Partial<AgentQuoteFacts>,
) => writeAgentQuote(input, start, facts(said, extra));
const refused = (...args: Parameters<typeof write>): string => {
  try {
    write(...args);
  } catch (error) {
    return nb((error as Error).message);
  }
  throw new Error("accepté");
};

/** Trois lignes déjà écrites : 1 000 €, 2 × 200 €, 10 m² × 30 €, TVA 20 %. */
const three = () =>
  write(
    {
      tva: 20,
      ajouter: [
        { designation: "Démolition du mur", unite: "forfait", prix: 1000, partie: "Démolition" },
        { designation: "Évacuation", quantite: 2, unite: "u", prix: 200, partie: "Démolition" },
        { designation: "Enduit", quantite: 10, unite: "m2", prix: 30, partie: "Finitions" },
      ],
    },
    "1000 euros, 2 fois 200, 10 m² à 30",
  ).draft;

describe("devis écrit par Manon (F-458)", () => {
  it("écrit tout un descriptif sans prix : chaque ligne reste à chiffrer", () => {
    const { draft, changes, remarks } = write(
      {
        ajouter: [
          { designation: "Démolition du mur existant", unite: "forfait" },
          { designation: "Fondation", quantite: "20 x 0,8 x 0,4", unite: "m3" },
          { designation: "Remblai et nettoyage", unite: "forfait" },
        ],
      },
      "une fondation de 20 mètres par 0,80 et 0,40",
    );
    expect(draft.lines.map((l) => [l.designation, l.quantityMilli, l.unitPriceHtCents])).toEqual([
      ["Démolition du mur existant", 1000, 0],
      ["Fondation", 6400, 0],
      ["Remblai et nettoyage", 1000, 0],
    ]);
    expect(agentUnpriced(draft.lines)).toEqual([1, 2, 3]);
    expect(draft.lines[1]?.origin).toMatchObject({
      source: "a_chiffrer",
      estimated: false,
      quantityNote: "20 × 0,8 × 0,4",
    });
    expect(changes).toEqual(["3 lignes ajoutées"]);
    expect(remarks).toEqual([]);
  });

  it("pose ensuite les prix dits, et calcule les totaux", () => {
    const start = write(
      {
        ajouter: [
          { designation: "Démolition", unite: "forfait" },
          { designation: "Béton", quantite: 6.4, unite: "m3" },
        ],
      },
      "une démolition et 6,4 m³ de béton",
    ).draft;
    const { draft } = write(
      {
        tva: 10,
        modifier: [
          { ligne: 1, prix: 1200 },
          { ligne: 2, prix: 185 },
        ],
      },
      "la démolition à douze cents euros et le béton à cent quatre-vingt-cinq du mètre cube, en TVA à 10",
      start,
    );
    expect(agentUnpriced(draft.lines)).toEqual([]);
    expect(draft.lines[1]).toMatchObject({ quantityMilli: 6400, unitPriceHtCents: 18_500 });
    expect(draft.lines[1]?.origin?.verified).toBe(true);
    expect(agentQuoteTotals(draft)).toMatchObject({
      totalHtCents: 238_400,
      totalTtcCents: 262_240,
    });
  });

  it("ne pose jamais un prix que personne n'a dit", () => {
    const { draft, remarks } = write(
      { ajouter: [{ designation: "Peinture", quantite: 20, unite: "m2", prix: 28 }] },
      "peinture de 20 m²",
    );
    expect(draft.lines[0]).toMatchObject({ unitPriceHtCents: 0, quantityMilli: 20_000 });
    expect(agentUnpriced(draft.lines)).toEqual([1]);
    expect(nb(remarks.join())).toContain(
      "le prix 28 € n'a pas été dit par l'artisan : la ligne reste à chiffrer",
    );
    // Une ligne déjà chiffrée garde son prix, et rien n'est annoncé comme changé.
    expect(refused({ modifier: [{ ligne: 1, prix: 1300 }] }, "", three())).toContain(
      "rien n'a changé. « Démolition du mur » : le prix 1 300 € n'a pas été dit par l'artisan : la ligne garde son prix de 1 000 €",
    );
    const kept = write(
      {
        modifier: [
          { ligne: 1, prix: 1300 },
          { ligne: 2, quantite: 3 },
        ],
      },
      "3",
      three(),
    );
    expect(kept.draft.lines[0]?.unitPriceHtCents).toBe(100_000);
    expect(kept.changes).toEqual(["1 ligne changée"]);
    expect(kept.remarks).toHaveLength(1);
  });

  it("prix TTC, total de ligne et total qui ne se divise pas", () => {
    const { draft } = write(
      {
        tva: 20,
        ajouter: [
          {
            designation: "Chauffe-eau",
            unite: "u",
            quantite: 1,
            prix: 1200,
            prix_est: "unitaire_ttc",
          },
          { designation: "Portes", unite: "u", quantite: 4, prix: 800, prix_est: "total_ht" },
          { designation: "Radiateurs", unite: "u", quantite: 3, prix: 1000, prix_est: "total_ht" },
          { designation: "Vasque", unite: "u", quantite: 2, prix: 600, prix_est: "total_ttc" },
        ],
      },
      "1200 TTC le chauffe-eau, 4 portes 800 en tout, 3 radiateurs 1000 en tout, 2 vasques 600 TTC",
    );
    expect(draft.lines.map((l) => [l.quantityMilli, l.unit, l.unitPriceHtCents])).toEqual([
      [1000, "u", 100_000],
      [4000, "u", 20_000],
      [1000, "forfait", 100_000],
      [2000, "u", 25_000],
    ]);
    expect(draft.lines[2]?.description).toBe("Quantité : 3");
  });

  it("prend le prix d'un ouvrage par son code, avec son coût privé", () => {
    const { draft, remarks } = write(
      {
        ajouter: [
          { code: "b_wc", quantite: 2 },
          { code: "heure", quantite: 12, designation: "Dépose de l'ancienne salle de bain" },
          { code: "mac_beton", quantite: 3 },
        ],
      },
      "deux WC suspendus, douze heures de dépose, 3 m³ de béton",
    );
    expect(draft.lines[0]).toMatchObject({
      designation: "Pose d'un WC suspendu",
      description: "Bâti-support, cuvette et plaque",
      unitPriceHtCents: 65_000,
      unitCostCents: 31_000,
      workId: "w1",
      origin: { source: "bibliotheque" },
    });
    expect(draft.lines[1]).toMatchObject({
      type: "main_oeuvre",
      unit: "h",
      unitPriceHtCents: 5500,
      origin: { source: "reglages" },
    });
    expect(agentUnpriced(draft.lines)).toEqual([3]);
    expect(remarks.join()).toContain("n'a pas de prix de vente");
    expect(refused({ ajouter: [{ code: "zz" }] })).toContain("reprends celui de trouver_prix");
    expect(refused({ ajouter: [{ code: "b_wc", unite: "m2" }] })).toContain("pas en m²");
  });

  it("signale une quantité supposée", () => {
    const { draft, remarks } = write({
      ajouter: [{ designation: "Carrelage", quantite: 12, unite: "m2" }],
    });
    expect(draft.lines[0]?.origin?.estimated).toBe(true);
    expect(remarks[0]).toContain("à lui faire vérifier");
    // Dite en centimètres, écrite en mètres : c'est bien la sienne.
    const mur = write(
      { ajouter: [{ designation: "Mur", quantite: "2,5 x 0,25", unite: "m2" }] },
      "un mur de 2 m 50 sur 25 centimètres",
    );
    expect(mur.remarks).toEqual([]);
  });

  it("change, retire et range les lignes", () => {
    const { draft, changes } = write(
      {
        modifier: [{ ligne: 3, quantite: 12, option: true }],
        retirer: [2],
        ajouter: [
          { designation: "Mise en décharge", unite: "forfait", prix: 150, partie: "demolition" },
          { designation: "Protection", unite: "forfait", prix: 90, apres_ligne: 3 },
        ],
      },
      "12 m², 150 et 90 euros",
      three(),
    );
    expect(draft.lines.map((l) => [l.designation, l.section])).toEqual([
      ["Démolition du mur", "Démolition"],
      ["Mise en décharge", "Démolition"],
      ["Enduit", "Finitions"],
      ["Protection", "Finitions"],
    ]);
    expect(draft.lines[2]).toMatchObject({ quantityMilli: 12_000, isOption: true });
    expect(changes).toEqual(["1 ligne changée", "1 ligne retirée", "2 lignes ajoutées"]);
    expect(refused({ retirer: [9] }, "", three())).toContain(
      "pas de ligne 9 ; le devis en compte 3",
    );
    expect(refused({ retirer: [1, 2, 3] }, "", three())).toContain("n'aurait plus aucune ligne");
  });

  it("recommence tout le devis", () => {
    const { draft, changes } = write(
      { recommencer: true, ajouter: [{ designation: "Terrasse", unite: "m2", quantite: 30 }] },
      "30 m²",
      three(),
    );
    expect(draft.lines).toHaveLength(1);
    expect(changes).toEqual(["lignes d'avant retirées", "1 ligne ajoutée"]);
  });

  it("s'arrête à 200 lignes, et le dit", () => {
    const ajouter = Array.from({ length: 200 }, (_, at) => ({ designation: `Poste ${at + 1}` }));
    expect(write({ ajouter }).draft.lines).toHaveLength(200);
    expect(refused({ ajouter: [...ajouter, { designation: "De trop" }] })).toContain("200 lignes");
  });

  it("passe tout le devis à un autre taux", () => {
    const { draft, changes } = write({ tva: 10 }, "", three());
    expect(draft.lines.every((l) => l.vatRateBp === 1000)).toBe(true);
    expect(changes).toEqual(["TVA à 10 %"]);
    expect(refused({ tva: 19 }, "", three())).toBe("tva : 5,5, 10 ou 20");
  });

  it("remise : pourcentage, montant, total voulu, retrait", () => {
    const start = three();
    expect(agentQuoteTotals(start)).toMatchObject({
      totalHtCents: 170_000,
      totalTtcCents: 204_000,
    });
    const percent = write({ remise: { pourcent: 5 } }, "5 %", start);
    expect(agentQuoteTotals(percent.draft).totalHtCents).toBe(161_500);
    expect(nb(percent.changes.join())).toBe("remise de 5 %");
    const amount = write({ remise: { euros_ht: 100 } }, "cent euros", start);
    expect(agentQuoteTotals(amount.draft).totalHtCents).toBe(160_000);
    const round = write({ remise: { total_ttc: 2000 } }, "fais-lui à deux mille tout rond", start);
    expect(agentQuoteTotals(round.draft).totalTtcCents).toBe(200_000);
    const none = write({ remise: { pourcent: 0 } }, "", percent.draft);
    expect(agentQuoteTotals(none.draft).totalHtCents).toBe(170_000);
    expect(none.changes).toEqual(["remise retirée"]);
    expect(refused({ remise: { pourcent: 7 } }, "", start)).toContain("n'a pas été dit");
    expect(refused({ remise: { total_ttc: 3000 } }, "3000", start)).toContain("déjà à 2 040 €");
  });

  it("augmente tous les prix, ou quelques-uns", () => {
    const all = write({ ajuster_prix: { pourcent: 10 } }, "10 %", three());
    expect(all.draft.lines.map((l) => l.unitPriceHtCents)).toEqual([110_000, 22_000, 3300]);
    const one = write({ ajuster_prix: { pourcent: -10, lignes: [1] } }, "dix pour cent", three());
    expect(one.draft.lines.map((l) => l.unitPriceHtCents)).toEqual([90_000, 20_000, 3000]);
    expect(nb(one.changes.join())).toBe("prix baissés de 10 %");
  });

  it("note, offert, et rien à faire", () => {
    const { draft } = write(
      { note: "Accès par le jardin.", modifier: [{ ligne: 2, offert: true }] },
      "",
      three(),
    );
    expect(draft.note).toBe("Accès par le jardin.");
    expect(agentUnpriced(draft.lines)).toEqual([]);
    expect(agentTable(draft.lines).lignes[1]?.total).toBe("offert");
    expect(refused({}, "", three())).toContain("rien à écrire");
    expect(refused({ ajouter: [{ designation: "x", option: true }] })).toContain("pas en option");
  });

  it("franchise de TVA : aucun taux, total net", () => {
    const vat = { vat: { liable: false, proposedBp: null } };
    const { draft } = write(
      { ajouter: [{ designation: "Taille de haie", unite: "forfait", prix: 300 }] },
      "300 euros",
      emptyAgentQuote(),
      vat,
    );
    expect(draft.lines[0]?.vatRateBp).toBe(0);
    expect(agentTable(draft.lines).totaux.at(-1)?.nom).toBe("Total net (TVA non applicable)");
    expect(refused({ tva: 20 }, "", draft, vat)).toContain("franchise");
  });

  it("se relit ligne par ligne, avec ce qui reste à chiffrer", () => {
    const { draft } = write({ ajouter: [{ designation: "Bâche", unite: "forfait" }] }, "", three());
    const text = nb(agentQuoteText(draft));
    expect(text).toContain(
      "Démolition :\n1. Démolition du mur | 1 forfait | 1 000 € HT, total 1 000 € HT | TVA 20 %",
    );
    expect(text).toContain("4. Bâche | 1 forfait | À CHIFFRER");
    expect(text).toContain("Total TTC : 2 040 €");
    expect(text).toContain("Sans prix, l'envoi attend : lignes 4.");
    const table = agentTable(draft.lines);
    expect(table.a_chiffrer).toBe(1);
    expect(agentTableDetails(table, 4).map(nb)).toEqual([
      "4 lignes, 2 040 € TTC",
      "1 ligne à chiffrer",
    ]);
  });

  it("donne à la base les lignes et les coûts qu'elle attend", () => {
    const { draft } = write({ ajouter: [{ code: "b_wc", quantite: 1 }] });
    const { lignes, couts } = agentQuoteRows(draft.lines);
    expect(lignes[0]).toEqual({
      type: "autre",
      designation: "Pose d'un WC suspendu",
      description: "Bâti-support, cuvette et plaque",
      quantityMilli: 1000,
      unit: "u",
      unitPriceHtCents: 65_000,
      vatRateBp: 2000,
    });
    expect(couts[0]).toMatchObject({ position: 1, unitCostCents: 31_000, workId: "w1" });
  });
});

describe("ce qu'une relecture a trouvé (F-458)", () => {
  it("un nombre dit pour autre chose n'est pas un prix", () => {
    const { draft } = write(
      { ajouter: [{ designation: "Peinture", quantite: 45, unite: "m2", prix: 45 }] },
      "peinture de 45 m² le 12 janvier à 8 h",
    );
    expect(agentUnpriced(draft.lines)).toEqual([1]);
  });

  it("le prix d'un de ses devis se reprend, montré comme à vérifier", () => {
    const ajouter = [{ designation: "Dépose", unite: "forfait", prix: 180 }];
    const { draft } = write({ ajouter }, "pareil que Roux", emptyAgentQuote(), {
      heard: hears("pareil que Roux", "1. Dépose | 1 forfait | 180\u00a0€ HT"),
    });
    expect(draft.lines[0]).toMatchObject({
      unitPriceHtCents: 18_000,
      origin: { source: "devis", verified: false },
    });
    expect(agentTable(draft.lines).lignes[0]?.source).toBe("votre dernier devis");
  });

  it("un prix lu sur un fichier joint entre, à vérifier ; sans fichier, il est refusé (F-466)", () => {
    const line = { designation: "Dépose de la baignoire", unite: "forfait", prix: 240 };
    const read = { ajouter: [{ ...line, prix_lu: true }] };
    const joined = { heard: { ...hears("reprends mon ancien devis"), files: true } };
    expect(write(read, "", emptyAgentQuote(), joined).draft.lines[0]).toMatchObject({
      unitPriceHtCents: 24_000,
      origin: { source: "devis", verified: false },
    });
    // Fichier joint, mais prix sorti d'ailleurs.
    const invented = write({ ajouter: [line] }, "", emptyAgentQuote(), joined);
    expect(invented.draft.lines[0]?.unitPriceHtCents).toBe(0);
    // Aucun fichier sous les yeux : le mot ne suffit pas.
    expect(write(read, "reprends mon ancien devis").draft.lines[0]?.unitPriceHtCents).toBe(0);
  });

  it("un prix dit sur une quantité supposée laisse la quantité à vérifier", () => {
    const start = write({
      ajouter: [{ designation: "Carrelage", quantite: 12, unite: "m2" }],
    }).draft;
    const { draft } = write({ modifier: [{ ligne: 1, prix: 65 }] }, "65 euros", start);
    const row = agentTable(draft.lines).lignes[0];
    expect(row).toMatchObject({ a_verifier: true });
    expect(row?.source).toBeUndefined();
    expect(agentUnpriced(draft.lines)).toEqual([]);
    // Tout d'une phrase : même repère.
    const once = write(
      { ajouter: [{ designation: "Carrelage", quantite: 12, unite: "m2", prix: 65 }] },
      "carrelage à 65 euros",
    );
    expect(agentTable(once.draft.lines).lignes[0]?.a_verifier).toBe(true);
    expect(once.remarks[0]).toContain("à lui faire vérifier");
    // Il confirme la quantité : plus rien à vérifier.
    const sure = write({ modifier: [{ ligne: 1, quantite: 14 }] }, "plutôt 14 m²", draft);
    expect(agentTable(sure.draft.lines).lignes[0]?.a_verifier).toBeUndefined();
    // Une quantité changée sans qu'il l'ait dite redevient à vérifier.
    const guess = write({ modifier: [{ ligne: 3, quantite: 17 }] }, "", three());
    expect(agentTable(guess.draft.lines).lignes[2]?.a_verifier).toBe(true);
  });

  it("un ouvrage cité garde son prix quand le modèle en donne un autre", () => {
    const { draft, remarks } = write(
      { ajouter: [{ code: "b_wc", quantite: 1, prix: 700 }] },
      "un WC suspendu",
    );
    expect(draft.lines[0]?.unitPriceHtCents).toBe(65_000);
    expect(nb(remarks.join())).toContain("le prix de l'ouvrage est repris, 650 €");
    expect(write({ ajouter: [{ code: "b_wc", quantite: 1, prix: 650 }] }).remarks).toEqual([]);
  });

  it("une hausse ne touche pas les lignes chiffrées dans la même phrase", () => {
    const { draft } = write(
      {
        ajuster_prix: { pourcent: 10 },
        modifier: [{ ligne: 2, prix: 250 }],
        ajouter: [{ designation: "Bâche", unite: "forfait", prix: 90 }],
      },
      "augmente tout de 10 %, l'évacuation à 250 et une bâche à 90 euros",
      three(),
    );
    expect(draft.lines.map((l) => l.unitPriceHtCents)).toEqual([110_000, 25_000, 3300, 9000]);
  });

  it("monte ou baisse les prix de quelques euros", () => {
    const more = write({ ajuster_prix: { euros: 5, lignes: [3] } }, "5 euros de plus", three());
    expect(more.draft.lines[2]?.unitPriceHtCents).toBe(3500);
    expect(nb(more.changes.join())).toBe("prix augmentés de 5 € HT");
    expect(refused({ ajuster_prix: { euros: -50 } }, "50 de moins", three())).toContain(
      "passerait sous zéro",
    );
    expect(refused({ ajuster_prix: { euros: 6 } }, "5 de plus", three())).toContain("pas été dit");
    expect(refused({ ajuster_prix: {} }, "", three())).toContain("pourcent ou euros");
  });

  it("enlève une somme TTC", () => {
    const { draft } = write({ remise: { euros_ttc: 200 } }, "enlève-lui 200 euros TTC", three());
    expect(agentQuoteTotals(draft).totalTtcCents).toBe(184_000);
    expect(refused({ remise: { euros_ttc: 5000 } }, "5000", three())).toContain("dépasse le total");
  });
});

describe("devis complet à partir d'une description (F-460)", () => {
  const rates = { hourPriceCents: 5_800, hourCostCents: 3_800, supplyCoefBp: 13_000 };

  it("garde le calcul d'une quantité, même quand l'artisan a donné le prix (F-470)", () => {
    const { draft } = write(
      {
        ajouter: [{ designation: "Pose de faïence", quantite: "1,2 x 1,1", unite: "m2", prix: 48 }],
      },
      "une crédence de 1,2 mètre sur 1,1, à 48 € le mètre carré",
      emptyAgentQuote(),
      { rates },
    );
    expect(draft.lines[0]).toMatchObject({ quantityMilli: 1_320, unitPriceHtCents: 4_800 });
    expect(nb(draft.lines[0]?.origin?.quantityNote ?? "")).toContain("1,2 × 1,1");
  });

  it("fait un prix avec les heures et les achats estimés, à ses tarifs", () => {
    const { draft, remarks } = write(
      {
        ajouter: [
          {
            designation: "Niche dans la douche",
            unite: "u",
            estime: { heures: 3, fournitures: 40 },
            deduite: true,
          },
          {
            designation: "Plinthes",
            quantite: "2 x 3 + 2 x 2",
            unite: "ml",
            estime: { heures: 2, fournitures: 60 },
            hypothese: "tour de pièce, porte déduite",
          },
        ],
      },
      "une salle de bain de 2 mètres sur 3",
      emptyAgentQuote(),
      { rates },
    );
    // 3 h × 58 € + 40 € × 1,3 = 226 €, à 5 € près ; coût 3 h × 38 € + 40 €.
    expect(draft.lines[0]).toMatchObject({
      unitPriceHtCents: 22_500,
      unitCostCents: 15_400,
      origin: { source: "estime", added: true, verified: false },
    });
    expect(nb(draft.lines[0]?.origin?.priceRef ?? "")).toBe("3 h et 40 € de fournitures");
    // (2 h × 58 € + 60 € × 1,3) pour 10 m = 19,40 € le mètre, à 50 centimes près.
    expect(draft.lines[1]).toMatchObject({ quantityMilli: 10_000, unitPriceHtCents: 1_950 });
    expect(draft.lines[1]?.origin?.quantityNote).toContain("tour de pièce, porte déduite");
    expect(remarks).toEqual([]);
    const rows = agentTable(draft.lines).lignes;
    expect(rows.map((r) => r.source)).toEqual(["ligne proposée, prix estimé", "prix estimé"]);
    expect(nb(agentQuoteText(draft))).toContain("prix estimé (3 h et 40 € de fournitures)");
  });

  it("sans prix de l'heure : la ligne attend, son estimation est gardée", () => {
    const { draft, remarks } = write(
      { ajouter: [{ designation: "Niche", unite: "u", estime: { heures: 3 } }] },
      "une niche",
      emptyAgentQuote(),
      { rates: { ...rates, hourPriceCents: null } },
    );
    expect(agentUnpriced(draft.lines)).toEqual([1]);
    expect(draft.lines[0]?.origin?.priceRef).toBe("3 h");
    expect(remarks.join()).toContain("il manque son prix de l'heure");
    // Des achats seuls n'en ont pas besoin.
    const bought = write(
      { ajouter: [{ designation: "Benne", unite: "u", estime: { fournitures: 300 } }] },
      "",
      emptyAgentQuote(),
      { rates: { ...rates, hourPriceCents: null } },
    );
    expect(bought.draft.lines[0]?.unitPriceHtCents).toBe(39_000);
  });

  it("l'ouvrage trouvé et le prix dit passent avant l'estimation", () => {
    const { draft } = write(
      {
        ajouter: [
          { code: "b_wc", quantite: 1, estime: { heures: 9 }, deduite: true },
          {
            designation: "Dépose",
            unite: "forfait",
            prix: 180,
            estime: { heures: 9 },
            deduite: true,
          },
          { designation: "Joints", unite: "forfait", prix: 77, estime: { heures: 1 } },
        ],
      },
      "la dépose à 180 euros",
      emptyAgentQuote(),
      { rates },
    );
    expect(draft.lines.map((l) => l.unitPriceHtCents)).toEqual([65_000, 18_000, 5_800]);
    expect(draft.lines[0]?.origin).toMatchObject({ source: "bibliotheque", added: true });
    // Un prix qu'il a dit est à lui : la ligne n'est pas « proposée ».
    expect(draft.lines[1]?.origin).toBeNull();
    expect(draft.lines[2]?.origin?.source).toBe("estime");
  });

  it("n'efface jamais un prix de l'artisan, et une ligne proposée le reste", () => {
    const start = write(
      {
        ajouter: [
          { designation: "Ragréage", unite: "forfait", estime: { heures: 4 }, deduite: true },
        ],
      },
      "",
      three(),
      { rates },
    ).draft;
    const { draft } = write(
      {
        modifier: [
          { ligne: 1, estime: { heures: 1 } },
          { ligne: 4, estime: { heures: 6 } },
        ],
      },
      "",
      start,
      { rates },
    );
    expect(draft.lines[0]?.unitPriceHtCents).toBe(100_000);
    expect(draft.lines[3]).toMatchObject({
      unitPriceHtCents: 35_000,
      origin: { source: "estime", added: true },
    });
    // Il donne le prix : la ligne reste proposée jusqu'à ce qu'il la valide.
    const priced = write({ modifier: [{ ligne: 4, prix: 300 }] }, "300 euros", draft, { rates });
    expect(priced.draft.lines[3]).toMatchObject({ unitPriceHtCents: 30_000 });
    expect(refused({ ajouter: [{ designation: "x", estime: { heures: -1 } }] })).toContain(
      "estime",
    );
  });
});

describe("facture et avenant écrits par Manon (F-458)", () => {
  it("une facture n'a que des lignes chiffrées", () => {
    const said = facts("un dépannage à 180 euros et 2 joints à 15");
    const { lines } = agentInvoiceLines(
      [
        { designation: "Dépannage", unite: "forfait", prix: 180 },
        { designation: "Joint", quantite: 2, unite: "u", prix: 15 },
      ],
      said,
    );
    expect(lines.map((l) => l.unitPriceHtCents)).toEqual([18_000, 1500]);
    expect(() => agentInvoiceLines([{ designation: "Dépannage" }], said)).toThrow("manque un prix");
    expect(() => agentInvoiceLines([], said)).toThrow("de 1 à 100");
  });

  it("un avenant ajoute et retire des travaux du devis signé", () => {
    const signed = three().lines.map((l, at) => ({ ...l, id: `l${at + 1}` }));
    const { lines } = agentAmendmentLines(
      {
        en_plus: [{ designation: "Seconde couche", quantite: 10, unite: "m2", prix: 12 }],
        en_moins: [{ ligne: 2, quantite: 1 }],
      },
      signed,
      facts("10 m² à 12 euros"),
    );
    expect(lines.map((l) => [l.direction, l.quoteLineId, l.quantityMilli])).toEqual([
      ["plus", null, 10_000],
      ["moins", "l2", 1000],
    ]);
    const table = agentAmendmentTable(lines);
    expect(table.totaux.map((t) => nb(t.valeur))).toEqual(["- 80 €", "- 96 €"]);
    expect(() => agentAmendmentLines({ en_moins: [{ ligne: 7 }] }, signed, facts())).toThrow(
      "pas de ligne 7",
    );
    expect(() =>
      agentAmendmentLines({ en_moins: [{ ligne: 2, quantite: 5 }] }, signed, facts("5")),
    ).toThrow("compte 2 au plus");
  });

  it("un avenant commencé se complète, rien n'en disparaît", () => {
    const signed = three().lines.map((l, at) => ({ ...l, id: `l${at + 1}` }));
    const first = agentAmendmentLines(
      {
        en_plus: [
          { designation: "Seconde couche", quantite: 10, unite: "m2", prix: 12 },
          { designation: "Plinthes", quantite: 8, unite: "ml" },
        ],
        en_moins: [{ ligne: 2, quantite: 1 }],
      },
      signed,
      facts("10 m² à 12 euros, 8 mètres de plinthes, une évacuation en moins"),
    ).lines;
    const next = agentAmendmentLines(
      {
        modifier: [{ ligne: 2, prix: 9 }],
        en_plus: [{ designation: "Protection", unite: "forfait", prix: 60 }],
        en_moins: [{ ligne: 2 }],
      },
      signed,
      facts("les plinthes à 9 euros, une protection à 60, enlève toute l'évacuation"),
      first,
    );
    expect(next.lines.map((l) => [l.direction, l.designation, l.quantityMilli])).toEqual([
      ["plus", "Seconde couche", 10_000],
      ["plus", "Plinthes", 8000],
      ["plus", "Protection", 1000],
      ["moins", "Évacuation", 2000],
    ]);
    expect(next.lines[1]?.unitPriceHtCents).toBe(900);
    expect(next.changes).toEqual(["2 lignes changées", "1 ligne en plus"]);
    expect(nb(agentAmendmentText(next.lines))).toContain("4. EN MOINS Évacuation | 2 | 200 € HT");
    const fewer = agentAmendmentLines({ retirer: [1, 4] }, signed, facts(), next.lines);
    expect(fewer.lines.map((l) => l.designation)).toEqual(["Plinthes", "Protection"]);
    expect(fewer.changes).toEqual(["2 lignes retirées"]);
    const again = agentAmendmentLines(
      { recommencer: true, en_moins: [{ ligne: 3 }] },
      signed,
      facts(),
      next.lines,
    );
    expect(again.lines.map((l) => l.designation)).toEqual(["Enduit"]);
    expect(() => agentAmendmentLines({ retirer: [9] }, signed, facts(), next.lines)).toThrow(
      "en compte 4",
    );
  });
});
