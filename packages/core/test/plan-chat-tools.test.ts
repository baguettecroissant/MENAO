import { describe, expect, it } from "vitest";
import { partitionTakeoff } from "../src/materials";
import {
  CHAT_TOOLS,
  chatAnswerFromTool,
  packsForModel,
  parseChatCall,
  partitionForModel,
  roofForModel,
  volumeForModel,
} from "../src/plan-chat-tools";

describe("CHAT_TOOLS", () => {
  it("décrit chaque outil avec un schéma d'objet", () => {
    expect(CHAT_TOOLS.map((t) => t.name)).toEqual([
      "calculer",
      "mesurer",
      "cloison",
      "plafond",
      "peinture",
      "carrelage",
      "plinthes",
      "toiture",
      "volume",
      "conditionnement",
      "chercher_bibliotheque",
      "chiffrer_ouvrages",
      "lire_postes",
      "chercher_cctp",
      "regarder_plan",
      "proposer_actions",
      "chiffrer",
      "demander_precision",
      "repondre",
    ]);
    for (const tool of CHAT_TOOLS) expect(tool.input_schema.type).toBe("object");
  });
});

describe("parseChatCall", () => {
  it("convertit les mètres en mm et les m² en cm²", () => {
    expect(parseChatCall("cloison", { longueurs_m: [7.58, 3], hauteur_m: 2.5 })).toEqual({
      ok: true,
      call: {
        tool: "cloison",
        input: {
          runsMm: [7580, 3000],
          heightMm: 2500,
          sides: 2,
          boardsPerFace: 1,
          studWidthMm: 48,
        },
      },
    });
    expect(parseChatCall("plafond", { surface_m2: 17.88, perimetre_m: 16.94 })).toEqual({
      ok: true,
      call: { tool: "plafond", input: { areaCm2: 178_800, perimeterMm: 16_940 } },
    });
    expect(
      parseChatCall("chiffrer", {
        lignes: [{ libelle: "Enduit", quantite: 32.67, unite: "kg", prix_unitaire_centimes: 74 }],
      }),
    ).toEqual({
      ok: true,
      call: {
        tool: "chiffrer",
        lines: [{ label: "Enduit", quantityMilli: 32_670, unit: "kg", unitPriceCents: 74 }],
      },
    });
  });

  it("toit : pente en pour cent ou en degrés, jamais les deux ni aucune (F-408)", () => {
    expect(
      parseChatCall("toiture", { surface_a_plat_m2: 45, pente_pourcent: 30, chutes_pourcent: 5 }),
    ).toEqual({
      ok: true,
      call: {
        tool: "toiture",
        input: {
          flatCm2: 450_000,
          slopeBp: 3000,
          wastePercent: 5,
          piecesPerM2Milli: null,
          runMm: null,
        },
      },
    });
    const angle = parseChatCall("toiture", {
      surface_a_plat_m2: 45,
      pente_degres: 45,
      elements_au_m2: 12.5,
      portee_a_plat_m: 4.2,
    });
    expect(angle).toMatchObject({
      ok: true,
      call: {
        input: { slopeBp: 10_000, wastePercent: 0, piecesPerM2Milli: 12_500, runMm: 4200 },
      },
    });
    expect(parseChatCall("toiture", { surface_a_plat_m2: 45 }).ok).toBe(false);
    expect(
      parseChatCall("toiture", { surface_a_plat_m2: 45, pente_pourcent: 30, pente_degres: 17 }).ok,
    ).toBe(false);
    expect(parseChatCall("toiture", { surface_a_plat_m2: 45, pente_degres: 90 }).ok).toBe(false);
  });

  it("volume : une surface, ou une longueur et une largeur, et une épaisseur (F-408)", () => {
    expect(
      parseChatCall("volume", {
        parties: [
          { longueur_m: 12, largeur_m: 0.5, epaisseur_m: 0.8 },
          { surface_m2: 50, epaisseur_m: 0.12, nombre: 2 },
        ],
        foisonnement_pourcent: 25,
        densite_kg_m3: 1800,
        camion_m3: 8,
      }),
    ).toEqual({
      ok: true,
      call: {
        tool: "volume",
        input: {
          parts: [
            { areaCm2: 60_000, depthMm: 800, count: 1 },
            { areaCm2: 500_000, depthMm: 120, count: 2 },
          ],
          swellPercent: 25,
          kgPerM3: 1800,
          truckMilliM3: 8000,
        },
      },
    });
    expect(parseChatCall("volume", { parties: [] }).ok).toBe(false);
    expect(parseChatCall("volume", { parties: [{ longueur_m: 12, epaisseur_m: 0.8 }] }).ok).toBe(
      false,
    );
    expect(parseChatCall("volume", { parties: [{ surface_m2: 5, epaisseur_m: 80 }] }).ok).toBe(
      false,
    );
  });

  it("conditionnement : besoin, couches et contenu (F-408)", () => {
    expect(
      parseChatCall("conditionnement", {
        quantite: 60,
        consommation: 4.5,
        contenu: 25,
        pertes_pourcent: 5,
      }),
    ).toEqual({
      ok: true,
      call: {
        tool: "conditionnement",
        input: {
          baseMilli: 60_000,
          perUnitMilli: 4500,
          coats: 1,
          wastePercent: 5,
          packMilli: 25_000,
        },
      },
    });
    expect(parseChatCall("conditionnement", { quantite: 60, consommation: 4.5 }).ok).toBe(false);
  });

  it("rend les résultats dans les unités du chantier (F-408)", () => {
    expect(
      roofForModel({
        factorMilli: 1044,
        areaCm2: 469_814,
        areaWithWasteCm2: 493_305,
        pieces: 592,
        rafterMm: 5220,
      }),
    ).toEqual({
      coefficient: 1.044,
      surface_reelle_m2: 46.98,
      surface_avec_chutes_m2: 49.33,
      elements: 592,
      rampant_m: 5.22,
    });
    expect(volumeForModel({ volumeMilli: 7200, looseMilli: 9000, kg: 12_960, trucks: 2 })).toEqual({
      volume_en_place_m3: 7.2,
      volume_foisonne_m3: 9,
      tonnes: 12.96,
      camions: 2,
    });
    expect(packsForModel({ needMilli: 283_500, packs: 12 })).toEqual({
      besoin: 283.5,
      conditionnements: 12,
    });
  });

  it("épaisseur écrite sur le plan : refusée si elle ne correspond pas au type compté", () => {
    // 10 cm : ni une 72/48 ; 98/48 (deux plaques par face) ou 95/70 (une plaque par face).
    const wrong = parseChatCall("cloison", {
      longueurs_m: [3.4],
      hauteur_m: 2.7,
      epaisseur_cm: 10,
    });
    expect(wrong.ok).toBe(false);
    expect(wrong.ok ? "" : wrong.error).toMatch(/98\/48.*95\/70|95\/70.*98\/48/);
    expect(
      parseChatCall("cloison", {
        longueurs_m: [3.4],
        hauteur_m: 2.7,
        epaisseur_cm: 10,
        plaques_par_face: 2,
      }),
    ).toMatchObject({ ok: true, call: { input: { boardsPerFace: 2, studWidthMm: 48 } } });
    expect(
      parseChatCall("cloison", {
        longueurs_m: [3.4],
        hauteur_m: 2.7,
        epaisseur_cm: 9.5,
        montants_mm: 70,
      }),
    ).toMatchObject({ ok: true, call: { input: { boardsPerFace: 1, studWidthMm: 70 } } });
    expect(
      parseChatCall("cloison", { longueurs_m: [3.4], hauteur_m: 2.7, epaisseur_cm: 7.2 }).ok,
    ).toBe(true);
    // Doublage : l'épaisseur comprend l'isolant, pas de contrôle.
    expect(
      parseChatCall("cloison", { longueurs_m: [4.2], hauteur_m: 2.7, faces: 1, epaisseur_cm: 14 })
        .ok,
    ).toBe(true);
  });

  it("refuse les entrées incohérentes au lieu de deviner", () => {
    expect(parseChatCall("cloison", { longueurs_m: [], hauteur_m: 2.5 }).ok).toBe(false);
    expect(parseChatCall("cloison", { longueurs_m: [3], hauteur_m: 25 }).ok).toBe(false);
    expect(parseChatCall("peinture", { pieces: [], plafonds: true, couches: 2 }).ok).toBe(false);
    expect(parseChatCall("inconnu", {}).ok).toBe(false);
    expect(parseChatCall("calculer", { expression: 3 }).ok).toBe(false);
  });

  it("cahier des charges : des mots, un article ou un poste", () => {
    expect(parseChatCall("chercher_cctp", { textes: ["5.2", "5.2", ""], poste: 12 })).toEqual({
      ok: true,
      call: { tool: "chercher_cctp", texts: ["5.2"], post: 12 },
    });
    expect(parseChatCall("chercher_cctp", {}).ok).toBe(false);
  });

  it("question de précision : 4 choix au plus", () => {
    expect(
      parseChatCall("demander_precision", {
        question: "Simple ou double peau ?",
        choix: ["Simple", "Double"],
      }),
    ).toEqual({
      ok: true,
      call: {
        tool: "demander_precision",
        question: "Simple ou double peau ?",
        choices: ["Simple", "Double"],
      },
    });
    expect(
      parseChatCall("demander_precision", { question: "?", choix: ["a", "b", "c", "d", "e"] }).ok,
    ).toBe(false);
  });
});

describe("résultats pour le modèle et réponse enregistrée", () => {
  it("met le calcul de cloison en m, m² et unités, avec ses étapes et sa source", () => {
    const out = partitionForModel(
      partitionTakeoff({ runsMm: [7580, 7580, 3000, 3620], heightMm: 2500 }),
    );
    expect(out).toMatchObject({
      longueur_ml: 21.78,
      surface_cloison_m2: 54.45,
      plaques: 39,
      rails: 15,
      montants: 42,
      longueur_montant_m: 2.5,
      vis: 1198,
      bande_ml: 152.46,
      enduit_kg: 32.67,
      conditionnements: { boites_de_vis: 2, rouleaux_de_bande: 2, sacs_d_enduit: 2 },
    });
    expect(out.source).toContain("Placo");
    expect(out.etapes[1]).toMatch(/^Plaques : /);
  });

  it("réponse finale : texte, métré et fournitures, nombres positifs seulement", () => {
    expect(
      chatAnswerFromTool(
        {
          reponse: "Il vous faut 39 plaques.",
          titre: "Cloisons 72/48",
          lignes: [{ libelle: "Cloison A", quantite: 7.58, unite: "ml", piece: "Chambre 1" }],
          fournitures: [
            { libelle: "Plaques BA13", quantite: 39, unite: "u", prix_unitaire_centimes: 790 },
          ],
        },
        ["Plaques : 39"],
      ),
    ).toEqual({
      ok: true,
      answer: "Il vous faut 39 plaques.",
      result: {
        titre: "Cloisons 72/48",
        lignes: [
          { libelle: "Cloison A", quantite: 7.58, unite: "ml", detail: null, piece: "Chambre 1" },
        ],
        fournitures: [
          {
            libelle: "Plaques BA13",
            quantite: 39,
            unite: "u",
            prix_unitaire_centimes: 790,
            total_centimes: 30_810,
          },
        ],
        total_centimes: 30_810,
        etapes: ["Plaques : 39"],
        chiffrage: null,
        actions: [],
        a_verifier: [],
        suites: [],
      },
    });
    expect(chatAnswerFromTool({ reponse: "", titre: "x", lignes: [] }, []).ok).toBe(false);
  });
});
