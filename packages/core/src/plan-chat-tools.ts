/**
 * Outils du chat « Demander à MENAO » (F-160, ADR 0346) : description donnée au modèle, contrôle de
 * ce qu'il envoie (mètres → mm, m² → cm²), mise en forme des résultats pour lui (m, m², unités) et
 * réponse enregistrée. Lu tel quel par la fonction serveur plan-chat (Deno), qui appelle les
 * calculs (materials.ts, plan-chat-calc.ts, plan-chat-rooms.ts, plan-chat-price.ts) entre ces deux
 * étapes.
 */
import type { ChatAction } from "./plan-chat-actions";
import type { ChatPricing } from "./plan-chat-price";

type Schema = { type: "object"; properties: Record<string, unknown>; required: string[] };
export type ChatTool = { name: string; description: string; input_schema: Schema };

const num = (description: string) => ({ type: "number", description });
const int = (description: string) => ({ type: "integer", description });
const str = (description: string) => ({ type: "string", description });
const opening = {
  type: "object",
  properties: { largeur_m: num("Largeur (m)"), hauteur_m: num("Hauteur (m)") },
  required: ["largeur_m", "hauteur_m"],
};

export const CHAT_TOOLS: ChatTool[] = [
  {
    name: "calculer",
    description:
      "Fait un calcul exact (+ − × ÷, parenthèses, racine(x), cos(x), sin(x), tan(x) en degrés, arrondi_sup(x), pi) avec des valeurs nommées. À utiliser pour tout calcul qui n'a pas d'outil dédié : ne calcule jamais de tête.",
    input_schema: {
      type: "object",
      properties: {
        expression: str("Par exemple « (longueur + 2) * hauteur »"),
        valeurs: {
          type: "object",
          additionalProperties: { type: "number" },
          description: "Valeurs nommées utilisées dans l'expression",
        },
      },
      required: ["expression"],
    },
  },
  {
    name: "mesurer",
    description:
      "Mesure des pièces du relevé : sols, plafonds, murs (porte déduite), plinthes, périmètres, volumes, pièce par pièce et en total. À utiliser pour toute surface ou longueur tirée des plans, au lieu d'additionner toi-même.",
    input_schema: {
      type: "object",
      properties: {
        pieces: {
          type: "array",
          items: { type: "string" },
          description:
            "Noms des pièces, comme dans le relevé ; « chambres » les prend toutes. Vide : toutes les pièces.",
        },
        niveau: str("Niveau, comme dans le relevé, si la question n'en vise qu'un"),
        hauteur_m: num("Hauteur donnée par l'artisan, à la place de celle du relevé (m)"),
      },
      required: ["pieces"],
    },
  },
  {
    name: "cloison",
    description:
      "Cloison (2 faces) ou doublage (1 face) en plaques de plâtre sur ossature : plaques, rails, montants, vis, bande, enduit. Une longueur par cloison. Donne l'épaisseur écrite sur le plan : si elle ne correspond pas au type compté, l'outil le refuse et propose les types possibles.",
    input_schema: {
      type: "object",
      properties: {
        longueurs_m: {
          type: "array",
          items: { type: "number" },
          description: "Longueur de chaque cloison (m)",
        },
        hauteur_m: num("Hauteur sous plafond (m)"),
        faces: { type: "integer", enum: [1, 2], description: "2 : cloison ; 1 : doublage" },
        plaques_par_face: {
          type: "integer",
          enum: [1, 2],
          description: "1 : parement simple ; 2 : double",
        },
        montants_mm: {
          type: "integer",
          enum: [48, 70, 90],
          description: "Largeur des montants (48 par défaut)",
        },
        epaisseur_cm: num("Épaisseur de la cloison écrite sur le plan (cm), si elle y figure"),
      },
      required: ["longueurs_m", "hauteur_m"],
    },
  },
  {
    name: "plafond",
    description:
      "Plafond en plaques de plâtre sur fourrures : plaques, fourrures, suspentes, cornières.",
    input_schema: {
      type: "object",
      properties: {
        surface_m2: num("Surface du plafond (m²)"),
        perimetre_m: num("Périmètre (m), pour les cornières"),
      },
      required: ["surface_m2"],
    },
  },
  {
    name: "peinture",
    description:
      "Peinture des murs (périmètre × hauteur, ouvertures déduites) et des plafonds, avec les litres quand le rendement du produit est connu. Sans dimensions données, une porte fait 0,83 × 2,04 m et une fenêtre 1,20 × 1,25 m, comme dans le DPGF : dis-le. Sans rendement donné, pas de litres.",
    input_schema: {
      type: "object",
      properties: {
        pieces: {
          type: "array",
          items: {
            type: "object",
            properties: {
              nom: str("Pièce"),
              perimetre_m: num("Périmètre (m)"),
              hauteur_m: num("Hauteur (m)"),
              surface_m2: num("Surface au sol (m²)"),
              portes: int("Portes à déduire"),
              fenetres: int("Fenêtres à déduire"),
            },
            required: ["nom", "perimetre_m", "hauteur_m", "surface_m2", "portes", "fenetres"],
          },
        },
        porte: opening,
        fenetre: opening,
        plafonds: { type: "boolean", description: "Compter aussi les plafonds" },
        couches: int("Nombre de couches"),
        rendement_m2_par_litre: num("Rendement du produit (m² par litre et par couche)"),
      },
      required: ["pieces", "plafonds", "couches"],
    },
  },
  {
    name: "carrelage",
    description:
      "Carrelage : surface avec chutes, nombre de carreaux et de cartons. Le pourcentage de chutes vient de l'artisan.",
    input_schema: {
      type: "object",
      properties: {
        surface_m2: num("Surface à carreler (m²)"),
        chutes_pourcent: num("Chutes (%)"),
        carreau_largeur_cm: num("Largeur du carreau (cm)"),
        carreau_hauteur_cm: num("Hauteur du carreau (cm)"),
        carton_m2: num("Surface d'un carton (m²)"),
      },
      required: ["surface_m2", "chutes_pourcent", "carreau_largeur_cm", "carreau_hauteur_cm"],
    },
  },
  {
    name: "plinthes",
    description: "Linéaire de plinthes d'une pièce : périmètre moins la largeur des portes.",
    input_schema: {
      type: "object",
      properties: {
        perimetre_m: num("Périmètre de la pièce (m)"),
        largeurs_portes_m: {
          type: "array",
          items: { type: "number" },
          description: "Largeur de chaque porte (m)",
        },
      },
      required: ["perimetre_m", "largeurs_portes_m"],
    },
  },
  {
    name: "toiture",
    description:
      "Toit en pente : un plan le montre à plat. Donne la surface réelle, la surface avec chutes, le nombre de tuiles ou d'ardoises et la longueur du rampant (chevrons). Un appel par pente différente.",
    input_schema: {
      type: "object",
      properties: {
        surface_a_plat_m2: num("Surface vue de dessus, débords compris (m²)"),
        pente_pourcent: num("Pente en %, si elle est donnée ainsi"),
        pente_degres: num("Pente en degrés, si elle est donnée ainsi"),
        chutes_pourcent: num("Chutes et recoupes (%)"),
        elements_au_m2: num("Tuiles ou ardoises au m², d'après le fabricant ou l'artisan"),
        portee_a_plat_m: num("Distance à plat de l'égout au faîtage (m), pour le rampant"),
      },
      required: ["surface_a_plat_m2"],
    },
  },
  {
    name: "volume",
    description:
      "Terrassement, tranchée, béton, chape, gravats, remblai : volume en place, volume foisonné, poids et nombre de camions.",
    input_schema: {
      type: "object",
      properties: {
        parties: {
          type: "array",
          items: {
            type: "object",
            properties: {
              longueur_m: num("Longueur (m)"),
              largeur_m: num("Largeur (m)"),
              surface_m2: num("Surface (m²), à la place de la longueur et de la largeur"),
              epaisseur_m: num("Épaisseur ou profondeur (m)"),
              nombre: int("Nombre de parties identiques (1 par défaut)"),
            },
            required: ["epaisseur_m"],
          },
        },
        foisonnement_pourcent: num("Foisonnement (%) : terres ou gravats à évacuer"),
        densite_kg_m3: num("Masse d'un m³ en place (kg)"),
        camion_m3: num("Contenance d'un camion ou d'une benne (m³)"),
      },
      required: ["parties"],
    },
  },
  {
    name: "conditionnement",
    description:
      "Sacs, pots, rouleaux, palettes : besoin d'un produit d'après sa consommation, puis nombre de conditionnements entiers. Enduit, colle, ragréage, isolant, membrane, mortier…",
    input_schema: {
      type: "object",
      properties: {
        quantite: num("Surface, longueur ou nombre à couvrir"),
        consommation: num("Consommation pour une unité et une couche (kg/m², l/m², m²/m²…)"),
        couches: int("Nombre de couches ou de passes (1 par défaut)"),
        pertes_pourcent: num("Pertes, chutes et recouvrements (%)"),
        contenu: num("Contenu d'un conditionnement, dans l'unité de la consommation"),
      },
      required: ["quantite", "consommation", "contenu"],
    },
  },
  {
    name: "chercher_bibliotheque",
    description:
      "Cherche des ouvrages (prix de vente posé, temps de pose, code) et des fournitures (prix d'achat) : la bibliothèque de l'artisan, ses anciens devis, puis la bibliothèque MENAO (plus de 4 000 ouvrages, tous métiers) à ses réglages. Jusqu'à 8 recherches d'un coup, une par ouvrage. Un ouvrage marqué « dpgf » est au prix que reprend le DPGF de l'artisan.",
    input_schema: {
      type: "object",
      properties: {
        textes: {
          type: "array",
          items: { type: "string" },
          description:
            "Une recherche par ouvrage, avec ses caractéristiques : « cloison 72/48 », « prise 16 A encastrée »",
        },
        metier: str(
          "Code du métier (voir la liste), quand l'ouvrage n'est pas des lots de l'appel d'offres",
        ),
      },
      required: ["textes"],
    },
  },
  {
    name: "chiffrer_ouvrages",
    description:
      "Chiffre des ouvrages posés, par leur code : quantité × prix de vente (fourniture et pose comprises), heures de pose, durée du chantier et fournitures à acheter (déjà dans le prix de vente : pour les commandes, jamais à ajouter). Le détail s'affiche tout seul sous ta réponse. Rappelle l'outil avec TOUS les ouvrages si tu corriges : le dernier chiffrage compte.",
    input_schema: {
      type: "object",
      properties: {
        ouvrages: {
          type: "array",
          items: {
            type: "object",
            properties: {
              code: str("Code rendu par chercher_bibliotheque"),
              quantite: num("Quantité, dans l'unité de l'ouvrage"),
              piece: str("Pièce ou zone, si l'ouvrage n'en vise qu'une"),
              detail: str("D'où vient la quantité, en quelques mots"),
              equivalent: str(
                "Code d'un ouvrage MENAO semblable, de même unité, quand celui de l'artisan n'a ni temps ni fournitures : les siens serviront à la durée et aux achats, le prix reste celui de l'artisan",
              ),
              prix_unitaire_centimes: int(
                "Prix de vente HT donné par l'artisan dans la conversation, sinon rien",
              ),
            },
            required: ["code", "quantite"],
          },
        },
        effectif: int("Personnes sur le chantier (1 par défaut)"),
      },
      required: ["ouvrages"],
    },
  },
  {
    name: "lire_postes",
    description:
      "Relit des postes du DPGF en entier : désignations complètes, quantités, prix. À utiliser quand la liste fournie est coupée (« … ») ou pour trouver un poste.",
    input_schema: {
      type: "object",
      properties: {
        texte: str("Mots cherchés dans les désignations, ou numéro du poste"),
        lot: str("Lot, si la recherche n'en vise qu'un"),
      },
      required: [],
    },
  },
  {
    name: "chercher_cctp",
    description:
      "Lit le cahier des charges de l'architecte (CCTP) : le texte exact des articles, leur page, ce qui est compris dans le prix, exclu ou imposé. À utiliser dès qu'une question touche à ce qui est demandé, à une marque, à une épaisseur, à un classement ou à ce que doit comprendre un prix.",
    input_schema: {
      type: "object",
      properties: {
        textes: {
          type: "array",
          items: { type: "string" },
          description:
            "Une recherche par sujet : « étanchéité de la douche », ou un numéro « 5.2 »",
        },
        poste: int("Numéro du poste du DPGF (#) dont tu veux l'article"),
      },
      required: [],
    },
  },
  {
    name: "regarder_plan",
    description:
      "Montre une page d'un plan en image. À utiliser quand le relevé ne répond pas : emplacement d'un ouvrage, cotes, sens d'ouverture, notes, légende, détails, éléments non relevés. Ce que tu y lis est à vérifier par l'artisan : dis-le.",
    input_schema: {
      type: "object",
      properties: {
        fichier: int("Numéro du fichier (1 pour le premier)"),
        page: int("Page du fichier (1 par défaut)"),
        zone: {
          type: "string",
          enum: ["tout", "haut_gauche", "haut_droite", "bas_gauche", "bas_droite", "centre"],
          description: "Partie agrandie à regarder, quand elle existe",
        },
      },
      required: ["fichier"],
    },
  },
  {
    name: "proposer_actions",
    description:
      "Prépare les changements que l'artisan demande : quantité ou prix d'un poste du DPGF, revêtements ou mesures d'une pièce, ouvrages à ajouter dans un lot. L'artisan voit l'avant et l'après et les applique d'un clic : ne dis jamais que c'est fait. Rien d'autre que ce qu'il a demandé. En plusieurs appels, les changements s'ajoutent ; le même poste reprend la dernière valeur.",
    input_schema: {
      type: "object",
      properties: {
        recommencer: {
          type: "boolean",
          description: "true : oublie les changements préparés avant dans cette réponse",
        },
        coefficients: {
          type: "array",
          description:
            "Tous les prix d'un lot, ou de tout le DPGF, multipliés : 1.05 pour 5 % de plus, 0.97 pour 3 % de remise",
          items: {
            type: "object",
            properties: {
              lot: str("Lot ; absent : tout le DPGF"),
              coefficient: num("Multiplicateur des prix unitaires"),
            },
            required: ["coefficient"],
          },
        },
        postes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              poste: str("Numéro « #12 » de la liste des postes, ou son code « 5.2 »"),
              quantite: num("Nouvelle quantité"),
              code_ouvrage: str(
                "Code rendu par chercher_bibliotheque, pour reprendre le prix de cet ouvrage",
              ),
              prix_unitaire_centimes: int(
                "Prix unitaire HT donné par l'artisan, en centimes ; sinon cite code_ouvrage",
              ),
            },
            required: ["poste"],
          },
        },
        pieces: {
          type: "array",
          items: {
            type: "object",
            properties: {
              piece: str("Nom de la pièce ; « chambres » les prend toutes"),
              niveau: str("Niveau, si besoin"),
              sol: {
                type: "string",
                enum: [
                  "carrelage",
                  "parquet",
                  "sol_souple",
                  "existant_nettoyer",
                  "parquet_poncer",
                  "aucun",
                ],
              },
              murs: { type: "string", enum: ["peinture", "faience", "aucun"] },
              plafond: { type: "string", enum: ["peinture", "plaque", "aucun"] },
              hauteur_faience_m: num("Hauteur de faïence (m)"),
              surface_m2: num("Surface corrigée (m²)"),
              perimetre_m: num("Périmètre corrigé (m)"),
              hauteur_m: num("Hauteur sous plafond corrigée (m)"),
            },
            required: ["piece"],
          },
        },
        ajouts: {
          type: "array",
          items: {
            type: "object",
            properties: {
              lot: str("Lot, comme dans la liste des lots"),
              ouvrages: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    designation: str("Désignation complète, comme dans un DPGF"),
                    unite: str("m2, ml, m3, u, h ou forfait"),
                    quantite: num("Quantité"),
                    code_ouvrage: str("Code rendu par chercher_bibliotheque : son prix est repris"),
                    prix_unitaire_centimes: int("Prix HT donné par l'artisan, en centimes"),
                    piece: str(
                      "Pièce où se pose l'ouvrage : un sol ou une faïence y remplace alors le revêtement prévu, sans rien retirer d'autre",
                    ),
                    detail: str("D'où vient la quantité"),
                  },
                  required: ["designation", "unite", "quantite"],
                },
              },
            },
            required: ["lot", "ouvrages"],
          },
        },
      },
      required: [],
    },
  },
  {
    name: "chiffrer",
    description:
      "Chiffre des fournitures seules : quantité × prix d'achat en centimes, total exact. Pour des ouvrages posés, utilise chiffrer_ouvrages.",
    input_schema: {
      type: "object",
      properties: {
        lignes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              libelle: str("Libellé"),
              quantite: num("Quantité"),
              unite: str("Unité"),
              prix_unitaire_centimes: {
                type: ["integer", "null"],
                description: "Prix unitaire HT en centimes, ou null s'il est inconnu",
              },
            },
            required: ["libelle", "quantite", "unite", "prix_unitaire_centimes"],
          },
        },
      },
      required: ["lignes"],
    },
  },
  {
    name: "demander_precision",
    description:
      "Pose une question à l'artisan quand une information manque (ne devine jamais une mesure). Termine ton tour.",
    input_schema: {
      type: "object",
      properties: {
        question: str("La question, courte"),
        choix: {
          type: "array",
          items: { type: "string" },
          description: "Jusqu'à 4 réponses en un toucher",
        },
      },
      required: ["question", "choix"],
    },
  },
  {
    name: "repondre",
    description:
      "Donne la réponse finale. Le chiffrage et les changements préparés s'affichent tout seuls dessous : ne les recopie pas. Tous les chiffres viennent des outils ou du relevé. Termine ton tour.",
    input_schema: {
      type: "object",
      properties: {
        reponse: str(
          "La réponse : le résultat d'abord, en gras (**…**), puis l'essentiel pour le comprendre et décider. Paragraphes courts, listes « - » si utile.",
        ),
        titre: str("Titre du résultat, par exemple « Cloisons 72/48 · hauteur 2,50 m »"),
        a_verifier: {
          type: "array",
          items: { type: "string" },
          description:
            "Hypothèses prises et points à vérifier sur place ou avec l'architecte (4 au plus, une phrase chacun)",
        },
        suites: {
          type: "array",
          items: { type: "string" },
          description:
            "Une à trois demandes que l'artisan peut enchaîner, écrites comme il les poserait (« Ajoute ces prises au lot électricité »)",
        },
        lignes: {
          type: "array",
          description:
            "Métré, une ligne par pièce ou par ouvrage. Vide s'il n'y a rien à mesurer ou si le chiffrage dit déjà tout.",
          items: {
            type: "object",
            properties: {
              libelle: str("Libellé"),
              quantite: num("Quantité"),
              unite: str("Unité"),
              detail: str("Détail du calcul"),
              piece: str("Pièce"),
            },
            required: ["libelle", "quantite", "unite"],
          },
        },
        fournitures: {
          type: "array",
          description: "Fournitures comptées par un outil de métré (plaques, rails, enduit…)",
          items: {
            type: "object",
            properties: {
              libelle: str("Libellé"),
              quantite: num("Quantité"),
              unite: str("Unité"),
              prix_unitaire_centimes: {
                type: ["integer", "null"],
                description: "Prix unitaire HT en centimes",
              },
            },
            required: ["libelle", "quantite", "unite"],
          },
        },
      },
      required: ["reponse", "titre", "lignes"],
    },
  },
];

export const TERMINAL_TOOLS = ["demander_precision", "repondre"] as const;

export type ChatCall =
  | { tool: "calculer"; expression: string; values: Record<string, number> }
  | {
      tool: "cloison";
      input: {
        runsMm: number[];
        heightMm: number;
        sides: 1 | 2;
        boardsPerFace: 1 | 2;
        studWidthMm: 48 | 70 | 90;
      };
    }
  | { tool: "plafond"; input: { areaCm2: number; perimeterMm: number | null } }
  | {
      tool: "peinture";
      input: {
        rooms: {
          name: string;
          perimeterMm: number;
          heightMm: number;
          areaCm2: number;
          doors: number;
          windows: number;
        }[];
        door: { widthMm: number; heightMm: number } | null;
        window: { widthMm: number; heightMm: number } | null;
        ceilings: boolean;
        coats: number;
        coverageM2PerLitreMilli: number | null;
      };
    }
  | {
      tool: "carrelage";
      input: {
        areaCm2: number;
        wastePercent: number;
        tileWidthMm: number;
        tileHeightMm: number;
        boxAreaCm2: number | null;
      };
    }
  | { tool: "plinthes"; input: { perimeterMm: number; doorWidthsMm: number[] } }
  | {
      tool: "toiture";
      input: {
        flatCm2: number;
        slopeBp: number;
        wastePercent: number;
        piecesPerM2Milli: number | null;
        runMm: number | null;
      };
    }
  | {
      tool: "volume";
      input: {
        parts: { areaCm2: number; depthMm: number; count: number }[];
        swellPercent: number | null;
        kgPerM3: number | null;
        truckMilliM3: number | null;
      };
    }
  | {
      tool: "conditionnement";
      input: {
        baseMilli: number;
        perUnitMilli: number;
        coats: number;
        wastePercent: number;
        packMilli: number;
      };
    }
  | { tool: "mesurer"; names: string[]; level: string | null; heightMm: number | null }
  | { tool: "chercher_bibliotheque"; texts: string[]; trade: string | null }
  | {
      tool: "chiffrer_ouvrages";
      works: {
        code: string;
        quantityMilli: number;
        room: string | null;
        detail: string | null;
        priceCents: number | null;
        likeCode: string | null;
      }[];
      crew: number;
    }
  | { tool: "lire_postes"; text: string | null; lot: string | null }
  | { tool: "chercher_cctp"; texts: string[]; post: number | null }
  | { tool: "regarder_plan"; file: number; page: number; zone: PlanZone }
  | { tool: "proposer_actions"; input: unknown }
  | {
      tool: "chiffrer";
      lines: {
        label: string;
        quantityMilli: number;
        unit: string;
        unitPriceCents: number | null;
      }[];
    }
  | { tool: "demander_precision"; question: string; choices: string[] };

/** Partie d'une page à regarder de près. */
export type PlanZone =
  "tout" | "haut_gauche" | "haut_droite" | "bas_gauche" | "bas_droite" | "centre";
const ZONES: readonly PlanZone[] = [
  "tout",
  "haut_gauche",
  "haut_droite",
  "bas_gauche",
  "bas_droite",
  "centre",
];
/** Recherches d'un seul appel. */
export const MAX_CHAT_SEARCHES = 8;

type Parsed = { ok: true; call: ChatCall } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const n = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null;
/** Valeur facultative : null si elle n'est pas donnée, undefined si elle est hors bornes. */
const maybe = (v: unknown, min: number, max: number): number | null | undefined =>
  v === undefined || v === null ? null : (n(v, min, max) ?? undefined);
const milli = (x: number) => Math.round(x * 1000);
const text = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() && v.trim().length <= max ? v.trim() : null;
const mm = (m: number) => Math.round(m * 1000);
/** Ouvertures moyennes, aux conventions du DPGF (`TAKEOFF_RULES`). */
const USUAL_DOOR = { widthMm: 830, heightMm: 2040 };
const USUAL_WINDOW = { widthMm: 1200, heightMm: 1250 };
const cm2 = (m2: number) => Math.round(m2 * 10_000);

function openingOf(v: unknown): { widthMm: number; heightMm: number } | null | undefined {
  if (v === undefined || v === null) return null;
  if (!isObj(v)) return undefined;
  const w = n(v.largeur_m, 0.2, 6);
  const h = n(v.hauteur_m, 0.2, 4);
  return w === null || h === null ? undefined : { widthMm: mm(w), heightMm: mm(h) };
}

/** Contrôle d'un appel d'outil : valeurs plausibles, unités converties ; sinon une erreur claire. */
export function parseChatCall(name: string, input: unknown): Parsed {
  const fail = (error: string): Parsed => ({ ok: false, error });
  const v = isObj(input) ? input : {};
  switch (name) {
    case "calculer": {
      const expression = text(v.expression, 300);
      if (!expression) return fail("expression manquante");
      const values: Record<string, number> = {};
      if (isObj(v.valeurs)) {
        for (const [k, x] of Object.entries(v.valeurs))
          if (typeof x === "number" && Number.isFinite(x)) values[k] = x;
      }
      return { ok: true, call: { tool: "calculer", expression, values } };
    }
    case "cloison": {
      const runs = Array.isArray(v.longueurs_m) ? v.longueurs_m.map((x) => n(x, 0.05, 200)) : [];
      const height = n(v.hauteur_m, 1.5, 10);
      if (runs.length === 0 || runs.length > 60 || runs.some((x) => x === null))
        return fail("longueurs de cloison invalides");
      if (height === null) return fail("hauteur invalide (entre 1,5 et 10 m)");
      const sides = v.faces === 1 ? 1 : 2;
      const boardsPerFace = v.plaques_par_face === 2 ? 2 : 1;
      const studWidthMm = v.montants_mm === 70 ? 70 : v.montants_mm === 90 ? 90 : 48;
      // Épaisseur écrite sur le plan d'une cloison : montants + plaques de 12,5 mm (une ou deux par
      // face). Plus de 6 mm d'écart : le type compté n'est pas le bon. Pas pour un doublage, dont
      // l'épaisseur comprend l'isolant et le vide derrière l'ossature.
      const thickness =
        sides === 1 || v.epaisseur_cm === undefined || v.epaisseur_cm === null
          ? null
          : n(v.epaisseur_cm, 3, 40);
      if (thickness !== null) {
        const typeMm = (stud: number, per: number) => stud + 12.5 * per * sides;
        const written = thickness * 10;
        if (Math.abs(typeMm(studWidthMm, boardsPerFace) - written) > 6) {
          const fits = [48, 70, 90].flatMap((stud) =>
            [1, 2].flatMap((per) =>
              Math.abs(typeMm(stud, per) - written) <= 6
                ? [
                    `${Math.round(typeMm(stud, per))}/${stud} (${per === 1 ? "une plaque" : "deux plaques"} par face)`,
                  ]
                : [],
            ),
          );
          return fail(
            `épaisseur ${thickness.toLocaleString("fr-FR")} cm : ce n'est pas une ${Math.round(typeMm(studWidthMm, boardsPerFace))}/${studWidthMm}. ` +
              (fits.length ? `Types possibles : ${fits.join(", ")}. ` : "") +
              "Demande le type exact à l'artisan, ou précise plaques_par_face et montants_mm.",
          );
        }
      }
      return {
        ok: true,
        call: {
          tool: "cloison",
          input: {
            runsMm: runs.map((x) => mm(x as number)),
            heightMm: mm(height),
            sides,
            boardsPerFace,
            studWidthMm,
          },
        },
      };
    }
    case "plafond": {
      const area = n(v.surface_m2, 0.1, 10_000);
      if (area === null) return fail("surface invalide");
      const perimeter = v.perimetre_m === undefined ? null : n(v.perimetre_m, 0.1, 2_000);
      return {
        ok: true,
        call: {
          tool: "plafond",
          input: { areaCm2: cm2(area), perimeterMm: perimeter === null ? null : mm(perimeter) },
        },
      };
    }
    case "peinture": {
      const list = Array.isArray(v.pieces) ? v.pieces : [];
      const rooms = list.map((p) => {
        if (!isObj(p)) return null;
        const name = text(p.nom, 80);
        const per = n(p.perimetre_m, 0.5, 2_000);
        const h = n(p.hauteur_m, 1.5, 10);
        const area = n(p.surface_m2, 0.1, 10_000);
        const doors = n(p.portes, 0, 50);
        const windows = n(p.fenetres, 0, 50);
        if (
          !name ||
          per === null ||
          h === null ||
          area === null ||
          doors === null ||
          windows === null
        )
          return null;
        return {
          name,
          perimeterMm: mm(per),
          heightMm: mm(h),
          areaCm2: cm2(area),
          doors: Math.round(doors),
          windows: Math.round(windows),
        };
      });
      if (rooms.length === 0 || rooms.length > 200 || rooms.some((r) => r === null))
        return fail("pièces invalides");
      const door = openingOf(v.porte);
      const window = openingOf(v.fenetre);
      if (door === undefined || window === undefined) return fail("ouverture invalide");
      const coats = n(v.couches, 1, 5);
      if (coats === null || typeof v.plafonds !== "boolean")
        return fail("couches ou plafonds manquants");
      const coverage =
        v.rendement_m2_par_litre === undefined || v.rendement_m2_par_litre === null
          ? null
          : n(v.rendement_m2_par_litre, 1, 50);
      return {
        ok: true,
        call: {
          tool: "peinture",
          input: {
            rooms: rooms as NonNullable<(typeof rooms)[number]>[],
            door: door ?? USUAL_DOOR,
            window: window ?? USUAL_WINDOW,
            ceilings: v.plafonds,
            coats: Math.round(coats),
            coverageM2PerLitreMilli: coverage === null ? null : Math.round(coverage * 1000),
          },
        },
      };
    }
    case "carrelage": {
      const area = n(v.surface_m2, 0.1, 10_000);
      const waste = n(v.chutes_pourcent, 0, 50);
      const w = n(v.carreau_largeur_cm, 1, 300);
      const h = n(v.carreau_hauteur_cm, 1, 300);
      if (area === null || waste === null || w === null || h === null)
        return fail("carrelage invalide");
      const box =
        v.carton_m2 === undefined || v.carton_m2 === null ? null : n(v.carton_m2, 0.05, 20);
      return {
        ok: true,
        call: {
          tool: "carrelage",
          input: {
            areaCm2: cm2(area),
            wastePercent: waste,
            tileWidthMm: Math.round(w * 10),
            tileHeightMm: Math.round(h * 10),
            boxAreaCm2: box === null ? null : cm2(box),
          },
        },
      };
    }
    case "plinthes": {
      const per = n(v.perimetre_m, 0.1, 2_000);
      const doors = Array.isArray(v.largeurs_portes_m)
        ? v.largeurs_portes_m.map((x) => n(x, 0.3, 6))
        : [];
      if (per === null || doors.some((x) => x === null)) return fail("plinthes invalides");
      return {
        ok: true,
        call: {
          tool: "plinthes",
          input: { perimeterMm: mm(per), doorWidthsMm: doors.map((x) => mm(x as number)) },
        },
      };
    }
    case "toiture": {
      const flat = n(v.surface_a_plat_m2, 0.1, 100_000);
      const percent = maybe(v.pente_pourcent, 0.1, 1000);
      const degrees = maybe(v.pente_degres, 0.1, 84);
      const waste = maybe(v.chutes_pourcent, 0, 50);
      const pieces = maybe(v.elements_au_m2, 0.1, 500);
      const run = maybe(v.portee_a_plat_m, 0.1, 100);
      if (flat === null || waste === undefined || pieces === undefined || run === undefined)
        return fail("toiture invalide");
      if (
        percent === undefined ||
        degrees === undefined ||
        (percent === null) === (degrees === null)
      )
        return fail("donne la pente, en % ou en degrés, une seule des deux");
      return {
        ok: true,
        call: {
          tool: "toiture",
          input: {
            flatCm2: cm2(flat),
            slopeBp: Math.round(
              (percent ?? Math.tan(((degrees ?? 0) * Math.PI) / 180) * 100) * 100,
            ),
            wastePercent: waste ?? 0,
            piecesPerM2Milli: pieces === null ? null : milli(pieces),
            runMm: run === null ? null : mm(run),
          },
        },
      };
    }
    case "volume": {
      const list = Array.isArray(v.parties) ? v.parties.filter(isObj) : [];
      const parts = list.map((p) => {
        const area = maybe(p.surface_m2, 0.001, 1_000_000);
        const length = maybe(p.longueur_m, 0.01, 10_000);
        const width = maybe(p.largeur_m, 0.01, 10_000);
        const depth = n(p.epaisseur_m, 0.001, 50);
        const count = maybe(p.nombre, 1, 10_000);
        const m2 = area ?? (length && width ? length * width : null);
        return m2 === null || depth === null || count === undefined
          ? null
          : { areaCm2: cm2(m2), depthMm: mm(depth), count: Math.round(count ?? 1) };
      });
      if (parts.length === 0 || parts.length > 60 || parts.some((p) => p === null))
        return fail(
          "volume invalide : une épaisseur, et une surface ou une longueur et une largeur",
        );
      const swell = maybe(v.foisonnement_pourcent, 0, 100);
      const density = maybe(v.densite_kg_m3, 10, 10_000);
      const truck = maybe(v.camion_m3, 0.1, 100);
      if (swell === undefined || density === undefined || truck === undefined)
        return fail("foisonnement, densité ou camion invalide");
      return {
        ok: true,
        call: {
          tool: "volume",
          input: {
            parts: parts.filter((p) => p !== null),
            swellPercent: swell,
            kgPerM3: density,
            truckMilliM3: truck === null ? null : milli(truck),
          },
        },
      };
    }
    case "conditionnement": {
      const base = n(v.quantite, 0.001, 1_000_000);
      const per = n(v.consommation, 0.001, 10_000);
      const pack = n(v.contenu, 0.001, 100_000);
      const coats = maybe(v.couches, 1, 20);
      const waste = maybe(v.pertes_pourcent, 0, 100);
      if (base === null || per === null || pack === null)
        return fail("il faut la quantité, la consommation et le contenu d'un conditionnement");
      if (coats === undefined || waste === undefined) return fail("couches ou pertes invalides");
      return {
        ok: true,
        call: {
          tool: "conditionnement",
          input: {
            baseMilli: milli(base),
            perUnitMilli: milli(per),
            coats: Math.round(coats ?? 1),
            wastePercent: waste ?? 0,
            packMilli: milli(pack),
          },
        },
      };
    }
    case "mesurer": {
      const names = (Array.isArray(v.pieces) ? v.pieces : []).map((x) => text(x, 120));
      if (names.length > 200 || names.some((x) => x === null)) return fail("pièces invalides");
      const height =
        v.hauteur_m === undefined || v.hauteur_m === null ? undefined : n(v.hauteur_m, 1.5, 20);
      if (height === null) return fail("hauteur invalide (entre 1,5 et 20 m)");
      return {
        ok: true,
        call: {
          tool: "mesurer",
          names: names as string[],
          level: text(v.niveau, 80),
          heightMm: height === undefined ? null : mm(height),
        },
      };
    }
    case "chercher_bibliotheque": {
      const asked = Array.isArray(v.textes) ? v.textes : [v.texte];
      const texts = asked.map((t) => text(t, 160)).filter((t): t is string => t !== null);
      return texts.length > 0
        ? {
            ok: true,
            call: {
              tool: "chercher_bibliotheque",
              texts: [...new Set(texts)].slice(0, MAX_CHAT_SEARCHES),
              trade: text(v.metier, 60),
            },
          }
        : fail("texte manquant");
    }
    case "chiffrer_ouvrages": {
      const list = Array.isArray(v.ouvrages) ? v.ouvrages : [];
      const works = list.map((w) => {
        if (!isObj(w)) return null;
        const code = text(w.code, 40);
        const q = n(w.quantite, 0.001, 1_000_000);
        const price =
          w.prix_unitaire_centimes === undefined || w.prix_unitaire_centimes === null
            ? undefined
            : n(w.prix_unitaire_centimes, 0, 100_000_000);
        if (!code || q === null || price === null) return null;
        return {
          code,
          quantityMilli: Math.round(q * 1000),
          room: text(w.piece, 80),
          detail: text(w.detail, 300),
          priceCents: price === undefined ? null : Math.round(price),
          likeCode: text(w.equivalent, 40),
        };
      });
      if (works.length === 0 || works.length > 100 || works.some((w) => w === null))
        return fail("ouvrages invalides : un code et une quantité positive pour chacun");
      return {
        ok: true,
        call: {
          tool: "chiffrer_ouvrages",
          works: works as NonNullable<(typeof works)[number]>[],
          crew: Math.round(n(v.effectif, 1, 50) ?? 1),
        },
      };
    }
    case "lire_postes": {
      const asked = text(v.texte, 160);
      const lot = text(v.lot, 300);
      return asked || lot
        ? { ok: true, call: { tool: "lire_postes", text: asked, lot } }
        : fail("donne des mots ou un lot");
    }
    case "chercher_cctp": {
      const asked = Array.isArray(v.textes) ? v.textes : [];
      const texts = asked.map((t) => text(t, 160)).filter((t): t is string => t !== null);
      const post = n(v.poste, 1, 1000);
      return texts.length > 0 || post !== null
        ? {
            ok: true,
            call: {
              tool: "chercher_cctp",
              texts: [...new Set(texts)].slice(0, MAX_CHAT_SEARCHES),
              post: post === null ? null : Math.round(post),
            },
          }
        : fail("donne des mots, un numéro d'article ou un poste");
    }
    case "regarder_plan": {
      const file = n(v.fichier, 1, 20);
      const page = v.page === undefined || v.page === null ? 1 : n(v.page, 1, 999);
      if (file === null || page === null) return fail("fichier ou page invalide");
      return {
        ok: true,
        call: {
          tool: "regarder_plan",
          file: Math.round(file),
          page: Math.round(page),
          zone: ZONES.find((z) => z === v.zone) ?? "tout",
        },
      };
    }
    case "proposer_actions":
      return { ok: true, call: { tool: "proposer_actions", input: v } };
    case "chiffrer": {
      const list = Array.isArray(v.lignes) ? v.lignes : [];
      const lines = list.map((l) => {
        if (!isObj(l)) return null;
        const label = text(l.libelle, 200);
        const q = n(l.quantite, 0, 10_000_000);
        const unit = text(l.unite, 20);
        const price =
          l.prix_unitaire_centimes === null ? null : n(l.prix_unitaire_centimes, 0, 100_000_000);
        if (!label || q === null || !unit || price === undefined) return null;
        return {
          label,
          quantityMilli: Math.round(q * 1000),
          unit,
          unitPriceCents: price === null ? null : Math.round(price),
        };
      });
      if (lines.length === 0 || lines.length > 100 || lines.some((l) => l === null))
        return fail("lignes invalides");
      return {
        ok: true,
        call: { tool: "chiffrer", lines: lines as NonNullable<(typeof lines)[number]>[] },
      };
    }
    case "demander_precision": {
      const question = text(v.question, 500);
      const choices = Array.isArray(v.choix) ? v.choix.map((c) => text(c, 120)) : [];
      if (!question || choices.length > 4 || choices.some((c) => c === null))
        return fail("question invalide");
      return {
        ok: true,
        call: { tool: "demander_precision", question, choices: choices as string[] },
      };
    }
    default:
      return fail(`outil inconnu : ${name}`);
  }
}

// ---------------------------------------------------------------- résultats pour le modèle
const r2 = (x: number) => Math.round(x * 100) / 100;
type Step = { label: string; formula: string; value: number; unit: string };
const stepText = (s: Step) =>
  `${s.label} : ${s.formula} = ${s.value.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${s.unit}`;

export function partitionForModel(r: {
  lengthMm: number;
  wallAreaCm2: number;
  boards: number;
  rails: number;
  studs: number;
  studLengthMm: number | null;
  screws: number | null;
  tapeMm: number;
  compoundG: number;
  packs: { screwBoxes: number | null; tapeRolls: number; compoundBags: number };
  steps: Step[];
  source: { label: string; url: string };
}) {
  return {
    longueur_ml: r2(r.lengthMm / 1000),
    surface_cloison_m2: r2(r.wallAreaCm2 / 10_000),
    plaques: r.boards,
    rails: r.rails,
    montants: r.studs,
    longueur_montant_m: r.studLengthMm === null ? null : r.studLengthMm / 1000,
    vis: r.screws,
    bande_ml: r2(r.tapeMm / 1000),
    enduit_kg: r2(r.compoundG / 1000),
    conditionnements: {
      boites_de_vis: r.packs.screwBoxes,
      rouleaux_de_bande: r.packs.tapeRolls,
      sacs_d_enduit: r.packs.compoundBags,
    },
    etapes: r.steps.map(stepText),
    source: `${r.source.label} (${r.source.url})`,
  };
}

export function ceilingForModel(r: {
  boards: number;
  furrings: number;
  furringMm: number;
  hangers: number;
  angles: number | null;
  steps: Step[];
  source: { label: string; url: string };
}) {
  return {
    plaques: r.boards,
    fourrures: r.furrings,
    fourrures_ml: r2(r.furringMm / 1000),
    suspentes: r.hangers,
    cornieres: r.angles,
    etapes: r.steps.map(stepText),
    source: `${r.source.label} (${r.source.url})`,
  };
}

export function paintForModel(r: {
  rooms: { name: string; grossCm2: number; wallsCm2: number; ceilingCm2: number }[];
  wallsCm2: number;
  ceilingsCm2: number;
  totalCm2: number;
  litresMilli: number | null;
}) {
  return {
    pieces: r.rooms.map((x) => ({
      nom: x.name,
      murs_bruts_m2: r2(x.grossCm2 / 10_000),
      murs_m2: r2(x.wallsCm2 / 10_000),
      plafond_m2: r2(x.ceilingCm2 / 10_000),
    })),
    murs_m2: r2(r.wallsCm2 / 10_000),
    plafonds_m2: r2(r.ceilingsCm2 / 10_000),
    total_m2: r2(r.totalCm2 / 10_000),
    litres: r.litresMilli === null ? null : r2(r.litresMilli / 1000),
  };
}

export function tileForModel(r: { areaWithWasteCm2: number; tiles: number; boxes: number | null }) {
  return {
    surface_avec_chutes_m2: r2(r.areaWithWasteCm2 / 10_000),
    carreaux: r.tiles,
    cartons: r.boxes,
  };
}

export function roofForModel(r: {
  factorMilli: number;
  areaCm2: number;
  areaWithWasteCm2: number;
  pieces: number | null;
  rafterMm: number | null;
}) {
  return {
    coefficient: r.factorMilli / 1000,
    surface_reelle_m2: r2(r.areaCm2 / 10_000),
    surface_avec_chutes_m2: r2(r.areaWithWasteCm2 / 10_000),
    elements: r.pieces,
    rampant_m: r.rafterMm === null ? null : r2(r.rafterMm / 1000),
  };
}

export function volumeForModel(r: {
  volumeMilli: number;
  looseMilli: number | null;
  kg: number | null;
  trucks: number | null;
}) {
  return {
    volume_en_place_m3: r2(r.volumeMilli / 1000),
    volume_foisonne_m3: r.looseMilli === null ? null : r2(r.looseMilli / 1000),
    tonnes: r.kg === null ? null : r2(r.kg / 1000),
    camions: r.trucks,
  };
}

export const packsForModel = (r: { needMilli: number; packs: number }) => ({
  besoin: r2(r.needMilli / 1000),
  conditionnements: r.packs,
});

export function priceForModel(r: {
  lines: { label: string; quantityMilli: number; totalCents: number | null }[];
  totalCents: number;
  missing: string[];
}) {
  return {
    lignes: r.lines.map((l) => ({
      libelle: l.label,
      quantite: l.quantityMilli / 1000,
      total_centimes: l.totalCents,
    })),
    total_centimes: r.totalCents,
    prix_manquants: r.missing,
  };
}

// ---------------------------------------------------------------- réponse enregistrée
export type ChatAnswer = {
  titre: string;
  lignes: {
    libelle: string;
    quantite: number;
    unite: string;
    detail: string | null;
    piece: string | null;
  }[];
  fournitures: {
    libelle: string;
    quantite: number;
    unite: string;
    prix_unitaire_centimes: number | null;
    total_centimes: number | null;
  }[];
  total_centimes: number | null;
  etapes: string[];
  /** Ouvrages chiffrés : prix, heures, durée, achats (F-388). */
  chiffrage?: ChatPricing | null;
  /** Changements proposés, à appliquer par l'artisan. */
  actions?: ChatAction[];
  /** Hypothèses et points à vérifier. */
  a_verifier?: string[];
  /** Demandes à enchaîner d'un toucher. */
  suites?: string[];
};

/** Réponse finale (outil « repondre ») contrôlée, avec les totaux recalculés par MENAO. */
export function chatAnswerFromTool(
  input: unknown,
  steps: string[],
  work: { pricing?: ChatPricing | null; actions?: ChatAction[] } = {},
): { ok: true; answer: string; result: ChatAnswer } | { ok: false; error: string } {
  const v = isObj(input) ? input : {};
  const answer = text(v.reponse, 6000);
  const title = text(v.titre, 200);
  if (!answer || !title) return { ok: false, error: "réponse ou titre manquant" };
  const lines = (Array.isArray(v.lignes) ? v.lignes : []).flatMap((l) => {
    if (!isObj(l)) return [];
    const label = text(l.libelle, 200);
    const q = n(l.quantite, 0, 10_000_000);
    const unit = text(l.unite, 20);
    return label && q !== null && unit
      ? [
          {
            libelle: label,
            quantite: q,
            unite: unit,
            detail: text(l.detail, 300),
            piece: text(l.piece, 80),
          },
        ]
      : [];
  });
  const supplies = (Array.isArray(v.fournitures) ? v.fournitures : []).flatMap((l) => {
    if (!isObj(l)) return [];
    const label = text(l.libelle, 200);
    const q = n(l.quantite, 0, 10_000_000);
    const unit = text(l.unite, 20);
    const price = n(l.prix_unitaire_centimes, 0, 100_000_000);
    if (!label || q === null || !unit) return [];
    const unitPrice = price === null ? null : Math.round(price);
    return [
      {
        libelle: label,
        quantite: q,
        unite: unit,
        prix_unitaire_centimes: unitPrice,
        total_centimes: unitPrice === null ? null : Math.round(unitPrice * q),
      },
    ];
  });
  const priced = supplies.filter((s) => s.total_centimes !== null);
  const sentences = (value: unknown, max: number) =>
    (Array.isArray(value) ? value : [])
      .map((x) => text(x, 300))
      .filter((x): x is string => x !== null)
      .slice(0, max);
  return {
    ok: true,
    answer,
    result: {
      titre: title,
      lignes: lines.slice(0, 200),
      fournitures: supplies.slice(0, 100),
      total_centimes: priced.length
        ? priced.reduce((sum, s) => sum + (s.total_centimes ?? 0), 0)
        : null,
      etapes: steps.slice(0, 60),
      chiffrage: work.pricing ?? null,
      actions: work.actions ?? [],
      a_verifier: sentences(v.a_verifier, 6),
      suites: sentences(v.suites, 3),
    },
  };
}
