/**
 * « Demander à MENAO » dans l'espace d'exemples (F-420, ADR 0588) : des questions prêtes, et leurs
 * réponses calculées ici par les fonctions du vrai chat à partir du même dossier. Aucun appel à
 * l'IA : la démonstration ne coûte rien, répond toujours et ses chiffres sont ceux du DPGF.
 */
import { resolveChatActions, type ChatAction } from "./plan-chat-actions";
import { priceChatWorks, type ChatWork, type ChatWorkPart } from "./plan-chat-price";
import type { ChatAnswer } from "./plan-chat-tools";
import { packsTakeoff } from "./materials";
import { dpgfUnit } from "./dpgf";
import { TAKEOFF_RULES } from "./plan-takeoff";
import {
  EXAMPLE_PLAN_COUNTS,
  EXAMPLE_PLAN_TRADES,
  examplePlanChoices,
  examplePlanLines,
  examplePlanRooms,
  examplePlanSymbols,
  examplePlanTakeoff,
  withExampleActions,
  type ExamplePlanLine,
  type ExamplePlanRoomRow,
} from "./space-examples-plan";

export type ExampleChatReply = {
  /** Travail montré avant la réponse : l'outil et ce sur quoi il porte. */
  steps: { outil: string; sujet: string | null }[];
  answer: string;
  result: ChatAnswer;
};
export type ExampleChat = {
  /** Questions proposées : le verbe, puis la question. */
  ideas: [verb: string, question: string][];
  replies: Record<string, ExampleChatReply>;
};

const TILING = "Chiffre la pose du carrelage, avec les heures et les achats";
const PAINT = "Combien de litres de peinture en deux couches ?";
const FLOOR = "Passe l'entrée en parquet";
const SOCKETS = "Combien de prises, d'interrupteurs et de points lumineux ?";
const RAISE = "Augmente tous les prix de peinture de 5 %";
const CHECK = "Que reste-t-il à vérifier sur ces plans ?";

const fmt = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const euros = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const r2 = (value: number) => Math.round(value * 100) / 100;

/** Métrés d'une pièce, aux conventions du DPGF : une porte par pièce. */
function measuresOf(room: ExamplePlanRoomRow) {
  const { doorWidthMm, doorHeightMm } = TAKEOFF_RULES;
  const tile = room.tile_height_mm ?? 0;
  const tileMm2 =
    tile === 0 ? 0 : room.perimeter_mm * tile - doorWidthMm * Math.min(tile, doorHeightMm);
  const doorLeft = doorWidthMm * (doorHeightMm - Math.min(tile, doorHeightMm));
  // Murs peints : hors faïence et hors porte, fenêtres comprises.
  const paintMm2 = room.perimeter_mm * (room.height_mm - tile) - doorLeft;
  return {
    floorM2: r2(room.area_cm2 / 10_000),
    skirtingMl: r2((room.perimeter_mm - doorWidthMm) / 1000),
    tileM2: r2(tileMm2 / 1_000_000),
    paintMm2,
    paintM2: r2(paintMm2 / 1_000_000),
  };
}

const part = (
  code: string,
  designation: string,
  unit: string,
  quantity: number,
  euro: number,
): ChatWorkPart => ({
  code,
  designation,
  unit,
  quantityMilli: Math.round(quantity * 1000),
  unitPriceCents: Math.round(euro * 100),
});
const glue = (kg: number) => part("colle", "Colle C2 (sac de 25 kg)", "u", kg / 25, 17.5);
const joint = (kg: number) => part("joint", "Mortier à joint (sac de 5 kg)", "u", kg / 5, 11.9);

function tiling(lines: readonly ExamplePlanLine[], rooms: ExamplePlanRoomRow[]): ExampleChatReply {
  const work = (start: string, hours: number, parts: ChatWorkPart[]): ChatWork => {
    const line = lines.find((l) => l.designation.startsWith(start));
    return {
      code: start,
      designation: line?.designation ?? start,
      unit: dpgfUnit(line?.unit_label ?? undefined),
      unitPriceCents: line?.unit_price_ht_cents ?? null,
      origin: line?.price_source === "bibliotheque" ? "bibliotheque" : "menao",
      hoursMilli: Math.round(hours * 1000),
      parts,
      trade: "carreleur",
    };
  };
  const levelling = work("Ragréage", 0.24, [
    part("ragreage", "Ragréage autolissant (sac de 25 kg)", "u", 8.3 / 25, 19.8),
  ]);
  const floor = work("Carrelage de sol", 0.9, [
    part("gres", "Grès cérame 60 × 60 cm, 10 % de chutes", "m2", 1.1, 24),
    glue(7),
    joint(0.2),
  ]);
  const skirting = work("Plinthes carrelage", 0.2, [
    part("plinthe", "Plinthes assorties", "ml", 1.08, 6.9),
    glue(0.5),
    joint(0.08),
  ]);
  const wall = work("Faïence", 1, [
    part("faience", "Faïence 30 × 60 cm, 10 % de chutes", "m2", 1.1, 21),
    glue(4.5),
    joint(0.25),
  ]);
  const tiled = rooms.filter((r) => r.floor === "carrelage");
  const each = (
    from: ExamplePlanRoomRow[],
    w: ChatWork,
    value: (r: ExamplePlanRoomRow) => number,
  ) =>
    from.map((r) => ({
      work: w,
      quantityMilli: Math.round(value(r) * 1000),
      priceCents: null,
      room: r.name,
      detail: null,
    }));
  const pricing = priceChatWorks({
    works: [
      ...each(tiled, levelling, (r) => measuresOf(r).floorM2),
      ...each(tiled, floor, (r) => measuresOf(r).floorM2),
      ...each(
        tiled.filter((r) => r.walls !== "faience"),
        skirting,
        (r) => measuresOf(r).skirtingMl,
      ),
      ...each(
        rooms.filter((r) => r.walls === "faience"),
        wall,
        (r) => measuresOf(r).tileM2,
      ),
    ],
    crew: 2,
    hourCostCents: 3200,
  });
  return {
    steps: [
      { outil: "mesurer", sujet: tiled.map((r) => r.name).join(", ") },
      { outil: "carrelage", sujet: "sols et faïence" },
      { outil: "chercher_bibliotheque", sujet: "ragréage, grès 60 × 60, plinthes, faïence" },
      { outil: "chiffrer_ouvrages", sujet: "4 ouvrages" },
    ],
    answer: `**${euros(pricing.total_centimes)} HT** pour le ragréage, les sols, les plinthes et la faïence.\nComptez **${fmt(pricing.jours ?? 0)} jours à deux**, avec ${euros(pricing.achats_total_centimes ?? 0)} HT de fournitures à commander.`,
    result: {
      titre: "Pose du carrelage",
      lignes: [],
      fournitures: [],
      total_centimes: null,
      etapes: ["Ragréage", "Carrelage de sol", "Plinthes carrelage", "Faïence"].flatMap((start) => {
        const line = lines.find((l) => l.designation.startsWith(start));
        return line?.quantity_detail ? [`${line.designation} : ${line.quantity_detail}`] : [];
      }),
      chiffrage: pricing,
      a_verifier: [
        "Prix des carreaux : 24 € HT le m² au sol, 21 € au mur. À confirmer selon le choix du client.",
        "Étanchéité sous le carrelage de la douche : elle n'est pas écrite sur le plan.",
      ],
      suites: [FLOOR, PAINT],
    },
  };
}

function paint(rooms: ExamplePlanRoomRow[]): ExampleChatReply {
  const rows = rooms.map((r) => ({ room: r, m: measuresOf(r) }));
  const windows = EXAMPLE_PLAN_COUNTS.fenetres * (TAKEOFF_RULES.windowAreaCm2 / 10_000);
  const walls = r2(rows.reduce((sum, x) => sum + x.m.paintMm2, 0) / 1_000_000 - windows);
  const ceilings = r2(rows.reduce((sum, x) => sum + x.m.floorM2, 0));
  const pot = (label: string, m2: number, cents: number) => {
    const { needMilli, packs } = packsTakeoff({
      baseMilli: Math.round(m2 * 1000),
      // Dix mètres carrés par litre et par couche.
      perUnitMilli: 100,
      coats: 2,
      wastePercent: 0,
      packMilli: 15_000,
    });
    return { label, litres: needMilli / 1000, packs, cents };
  };
  const wallPots = pot("Peinture velours, murs (pot de 15 L)", walls, 11_900);
  const ceilingPots = pot("Peinture mate, plafonds (pot de 15 L)", ceilings, 7900);
  const pots = [wallPots, ceilingPots];
  return {
    steps: [
      { outil: "mesurer", sujet: `${rooms.length} pièces` },
      { outil: "peinture", sujet: "murs et plafonds, ouvertures déduites" },
      { outil: "conditionnement", sujet: "pots de 15 L" },
    ],
    answer: `**${fmt(r2(wallPots.litres + ceilingPots.litres))} litres** en deux couches : ${fmt(r2(wallPots.litres))} pour les murs (${fmt(walls)} m²) et ${fmt(r2(ceilingPots.litres))} pour les plafonds (${fmt(ceilings)} m²).\nSoit **${wallPots.packs} pots de 15 L** pour les murs et **${ceilingPots.packs}** pour les plafonds.`,
    result: {
      titre: "Peinture en deux couches",
      lignes: rows.map(({ room, m }) => ({
        libelle: "Murs et plafond",
        quantite: r2(m.paintM2 + m.floorM2),
        unite: "m²",
        detail: `murs ${fmt(m.paintM2)} + plafond ${fmt(m.floorM2)}`,
        piece: room.name,
      })),
      fournitures: pots.map((p) => ({
        libelle: p.label,
        quantite: p.packs,
        unite: "u",
        prix_unitaire_centimes: p.cents,
        total_centimes: p.cents * p.packs,
      })),
      total_centimes: pots.reduce((sum, p) => sum + p.cents * p.packs, 0),
      etapes: [
        `Murs : ${fmt(r2(walls + windows))} − ${EXAMPLE_PLAN_COUNTS.fenetres} fenêtres × 1,5 m² = ${fmt(walls)} m²`,
        `Murs : ${fmt(walls)} m² × 2 couches ÷ 10 m² par litre = ${fmt(wallPots.litres)} L`,
        `Plafonds : ${fmt(ceilings)} m² × 2 couches ÷ 10 m² par litre = ${fmt(ceilingPots.litres)} L`,
      ],
      a_verifier: [
        "Rendement : 10 m² par litre et par couche. Regardez la fiche de votre peinture.",
      ],
      suites: [RAISE, TILING],
    },
  };
}

function floorChange(
  lines: readonly ExamplePlanLine[],
  actions: ChatAction[],
  choices: string,
): ExampleChatReply {
  const after = examplePlanTakeoff(examplePlanChoices(withExampleActions(choices, actions)));
  const quantity = (start: string) => {
    const now = lines.find((l) => l.designation.startsWith(start))?.quantity_milli ?? 0;
    const then = after.find((l) => l.designation.startsWith(start))?.quantityMilli ?? 0;
    const cents = lines.find((l) => l.designation.startsWith(start))?.unit_price_ht_cents ?? 0;
    return {
      now,
      then,
      cents: Math.round((then * cents) / 1000) - Math.round((now * cents) / 1000),
    };
  };
  const moved = ["Ragréage", "Carrelage de sol", "Plinthes carrelage", "Parquet", "Plinthes bois"];
  const delta = moved.reduce((sum, start) => sum + quantity(start).cents, 0);
  const [tiles, wood] = [quantity("Carrelage de sol"), quantity("Parquet")];
  return {
    steps: [
      { outil: "mesurer", sujet: "Entrée" },
      { outil: "lire_postes", sujet: "carrelage, parquet, plinthes" },
      { outil: "proposer_actions", sujet: "Entrée" },
    ],
    answer: `L'entrée passe du carrelage au parquet : le carrelage descend de ${fmt(tiles.now / 1000)} à **${fmt(tiles.then / 1000)} m²**, le parquet monte de ${fmt(wood.now / 1000)} à **${fmt(wood.then / 1000)} m²**, et les plinthes suivent.\nVotre offre ${delta < 0 ? "baisse" : "augmente"} de **${euros(Math.abs(delta))} HT**. Rien ne change tant que vous n'avez pas appliqué.`,
    result: {
      titre: "Entrée en parquet",
      lignes: [],
      fournitures: [],
      total_centimes: null,
      etapes: moved.map((start) => {
        const q = quantity(start);
        return `${start} : ${fmt(q.now / 1000)} → ${fmt(q.then / 1000)}, soit ${q.cents > 0 ? "+" : "−"} ${euros(Math.abs(q.cents))}`;
      }),
      actions,
      a_verifier: [
        "Passage entre l'entrée et le séjour : la barre de seuil n'est plus nécessaire.",
      ],
      suites: [TILING, CHECK],
    },
  };
}

/** Compte d'un type de symbole, avec ses pièces, dans l'ordre du plan. */
function sockets(): ExampleChatReply {
  const symbols = examplePlanSymbols();
  const row = (libelle: string, type: string) => {
    const found = symbols.filter((s) => s.type === type);
    const rooms = new Map<string, number>();
    for (const s of found) rooms.set(s.room ?? "", (rooms.get(s.room ?? "") ?? 0) + 1);
    return {
      libelle,
      quantite: found.length,
      unite: "u",
      detail: [...rooms].map(([room, n]) => `${room} : ${n}`).join(" · "),
      piece: null,
    };
  };
  const lignes = [
    row("Prises de courant 16 A", "prise"),
    row("Prises spécialisées", "prise_specialisee"),
    row("Interrupteurs", "interrupteur"),
    row("Points lumineux en plafond", "point_lumineux"),
    row("Spots encastrés", "spot"),
    row("Appliques", "applique"),
  ];
  const n = (i: number) => lignes[i]?.quantite ?? 0;
  return {
    steps: [
      { outil: "regarder_plan", sujet: "Plan d'électricité" },
      { outil: "calculer", sujet: "symboles par pièce" },
    ],
    answer: `**${n(0) + n(1)} prises** dont ${n(1)} spécialisées pour la cuisine, **${n(2)} interrupteurs** et **${n(3) + n(4) + n(5)} points lumineux** : ${n(3)} au plafond, ${n(4)} spots et ${n(5)} applique.`,
    result: {
      titre: "Appareillage électrique",
      lignes,
      fournitures: [],
      total_centimes: null,
      etapes: ["Symboles comptés un par un sur le plan d'électricité, puis rangés par pièce."],
      a_verifier: [
        "Cuisine : trois prises 16 A sur le plan, alors que la norme NF C 15-100 en demande au moins six.",
      ],
      suites: [TILING, CHECK],
    },
  };
}

function raise(actions: ChatAction[]): ExampleChatReply {
  const change = actions.find((a) => a.type === "coefficient");
  const [before, after] = change ? [change.avant_centimes, change.apres_centimes] : [0, 0];
  return {
    steps: [
      { outil: "lire_postes", sujet: "lot Peintre" },
      { outil: "proposer_actions", sujet: "+ 5 %" },
    ],
    answer: `Le lot peinture passe de ${euros(before)} à **${euros(after)} HT**, soit ${euros(after - before)} de plus. Vérifiez, puis appliquez.`,
    result: {
      titre: "Peinture + 5 %",
      lignes: [],
      fournitures: [],
      total_centimes: null,
      etapes: [`${euros(before)} × 1,05 = ${euros(after)}`],
      actions,
      suites: [PAINT, CHECK],
    },
  };
}

function toCheck(lines: readonly ExamplePlanLine[], rooms: ExamplePlanRoomRow[]): ExampleChatReply {
  const unpriced = lines.filter((l) => l.kind === "poste" && l.unit_price_ht_cents === null);
  const count = examplePlanSymbols().length;
  return {
    steps: [
      { outil: "lire_postes", sujet: "tout le DPGF" },
      { outil: "regarder_plan", sujet: "Plan projet" },
    ],
    answer: `Les ${rooms.length} pièces et les ${count} symboles électriques sont mesurés sur le dessin, pas estimés. Il reste **quatre points** à regarder avant de rendre votre offre.`,
    result: {
      titre: "Points à vérifier",
      lignes: [],
      fournitures: [],
      total_centimes: null,
      etapes: [],
      a_verifier: [
        ...unpriced.map((l) => `${l.designation} : sans prix. À chiffrer après votre visite.`),
        "Hauteur sous plafond : 2,50 m partout sur le plan. À mesurer sur place.",
        "Baie du séjour : la peinture déduit 1,5 m² par fenêtre, celle-ci est plus grande.",
        "Sèche-serviettes : en option, il n'est pas dans votre total.",
      ],
      suites: [TILING, SOCKETS],
    },
  };
}

/** L'entrée est déjà en parquet : rien à changer. */
const alreadyDone = (): ExampleChatReply => ({
  steps: [{ outil: "mesurer", sujet: "Entrée" }],
  answer: "L'entrée est **déjà en parquet** : votre DPGF en tient compte.",
  result: {
    titre: "Entrée en parquet",
    lignes: [],
    fournitures: [],
    total_centimes: null,
    etapes: [],
    suites: [TILING, CHECK],
  },
});

/**
 * Questions et réponses du chat d'exemple, calculées depuis le dossier d'exemple ; `choices` : ce
 * qui a été changé pendant la démonstration, une réponse suivante en tient compte.
 */
export function examplePlanChat(choices = ""): ExampleChat {
  const chosen = examplePlanChoices(choices);
  const lines = examplePlanLines(chosen);
  const rooms = examplePlanRooms(chosen);
  const state = {
    lines: lines
      .filter((l) => l.kind === "poste")
      .map((l, i) => ({
        id: l.id,
        rank: i + 1,
        code: l.code,
        designation: l.designation,
        unit: dpgfUnit(l.unit_label ?? undefined),
        unitLabel: l.unit_label,
        lot: l.lot,
        quantityMilli: l.quantity_milli,
        unitPriceCents: l.unit_price_ht_cents,
      })),
    rooms: rooms.map((r) => ({
      id: r.id,
      name: r.name,
      level: r.level,
      areaCm2: r.area_cm2,
      perimeterMm: r.perimeter_mm,
      heightMm: r.height_mm,
      floor: r.floor,
      walls: r.walls,
      ceiling: r.ceiling,
      tileHeightMm: r.tile_height_mm,
    })),
    lots: EXAMPLE_PLAN_TRADES.map((t) => ({ key: t.code, label: t.label })),
  };
  const act = (input: unknown) => resolveChatActions(input, state).actions;
  const wood = act({ pieces: [{ piece: "Entrée", sol: "parquet" }] });
  return {
    ideas: [
      ["Chiffrer", TILING],
      ["Calculer", PAINT],
      ["Changer", FLOOR],
      ["Compter", SOCKETS],
      ["Changer", RAISE],
      ["Contrôler", CHECK],
    ],
    replies: {
      [TILING]: tiling(lines, rooms),
      [PAINT]: paint(rooms),
      [FLOOR]: wood.length > 0 ? floorChange(lines, wood, choices) : alreadyDone(),
      [SOCKETS]: sockets(),
      [RAISE]: raise(act({ coefficients: [{ lot: "Peintre", coefficient: 1.05 }] })),
      [CHECK]: toCheck(lines, rooms),
    },
  };
}
