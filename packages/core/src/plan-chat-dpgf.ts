/**
 * « Ajouter au DPGF » depuis une réponse de « Demander à MENAO » (F-269, points 124 et P2-60) : les
 * lignes du métré calculées par le chat deviennent des ouvrages du relevé (« Ce qu'il y a à
 * faire »), rangés dans un lot ; le DPGF les reprend ensuite comme les autres ouvrages, avec la
 * même règle de prix. Seules les lignes dont l'unité est une mesure (m², ml, m³, unités) passent :
 * une ligne sans unité reconnue reste dans le chat.
 */
import { dpgfUnit, type DpgfUnit } from "./dpgf";
import type { PlanWorkKind } from "./plan-works";

/** Ligne du métré d'une réponse du chat (`ChatAnswer.lignes`). */
export type ChatMetreLine = {
  libelle: string;
  quantite: number;
  unite: string;
  detail: string | null;
  piece: string | null;
};

/** Ouvrage prêt à ajouter au relevé (fonction artisan_add_plan_chat_works). */
export type ChatPlanWork = {
  name: string;
  kind: PlanWorkKind;
  quantityMilli: number;
  detail: string;
  trade: string;
  room: string | null;
};

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.\s]+/g, " ")
    .trim();

const UNIT_KINDS: [RegExp, PlanWorkKind][] = [
  [/^(m2|m²|m 2|metres? carres?|mcarres?)$/, "surface"],
  [/^(ml|m|m l|metres?|metres? lineaires?|lineaires?)$/, "lineaire"],
  [/^(m3|m³|m 3|metres? cubes?)$/, "volume"],
  [/^(u|un|unites?|pces?|pieces?|nb|nombre|plaques?|panneaux?|points?|prises?|spots?)$/, "nombre"],
];

/** Mesure d'une unité écrite par le chat (« m² », « ml », « plaques »…) ; null si inconnue. */
export function chatUnitKind(unit: string): PlanWorkKind | null {
  const u = plain(unit);
  return UNIT_KINDS.find(([pattern]) => pattern.test(u))?.[1] ?? null;
}

/**
 * Unités d'un ouvrage ajouté à un DPGF calculé des plans : le relevé compte en m², ml, m³ et unités.
 * Un forfait y devient une unité.
 */
export const PLAN_ADDED_UNITS: Partial<Record<DpgfUnit, PlanWorkKind>> = {
  m2: "surface",
  ml: "lineaire",
  m: "lineaire",
  m3: "volume",
  u: "nombre",
  forfait: "nombre",
};

/** Ouvrages ajoutés par une action du chat (F-388), prêts pour le relevé. */
export function chatAddedToPlanWorks(
  added: readonly {
    lot: string;
    name: string;
    unit: DpgfUnit;
    quantityMilli: number;
    detail: string | null;
    room: string | null;
  }[],
  fallbackDetail: string,
): ChatPlanWork[] {
  return added.flatMap((w) => {
    const kind = PLAN_ADDED_UNITS[w.unit];
    if (!kind) return [];
    return [
      {
        name: w.name.slice(0, 120),
        kind,
        quantityMilli: w.quantityMilli,
        detail: (w.detail ?? fallbackDetail).slice(0, 300),
        trade: w.lot,
        room: w.room,
      },
    ];
  });
}

/** Ligne d'une réponse, prête pour « Ajouter au DPGF » : du chiffrage s'il y en a un, sinon du métré. */
export type ChatDpgfLine = {
  label: string;
  room: string | null;
  detail: string | null;
  quantity: number;
  /** Unité écrite par le chat. */
  unitLabel: string;
  /** Unité du DPGF ; null quand la ligne ne peut pas y aller. */
  unit: DpgfUnit | null;
  price: { cents: number; source: string; reference: string | null } | null;
  /** Métier de l'ouvrage, quand la bibliothèque le dit. */
  trade: string | null;
};

type PricedLine = {
  libelle: string;
  quantite: number;
  unite: DpgfUnit | null;
  prix_unitaire_centimes: number | null;
  origine: string;
  metier: string | null;
  piece: string | null;
  detail: string | null;
};

/** `plan` : DPGF calculé des plans, dont le relevé ne compte qu'en m², ml, m³ et unités. */
export function chatDpgfLines(
  result: {
    lignes: readonly ChatMetreLine[];
    chiffrage?: { lignes: readonly PricedLine[] } | null;
  },
  plan: boolean,
): ChatDpgfLine[] {
  const usable = (unit: DpgfUnit | null, quantity: number): DpgfUnit | null => {
    if (!unit || !Number.isFinite(quantity) || quantity < 0.001 || quantity > 1_000_000)
      return null;
    if (!plan) return unit;
    const kind = PLAN_ADDED_UNITS[unit];
    // Un nombre se compte en unités entières : MENAO n'arrondit pas à la place de l'artisan.
    return !kind || (kind === "nombre" && !Number.isInteger(quantity)) ? null : unit;
  };
  if (result.chiffrage?.lignes.length) {
    return result.chiffrage.lignes.map((l) => ({
      label: l.libelle,
      room: l.piece,
      detail: l.detail,
      quantity: l.quantite,
      unitLabel: l.unite ?? "",
      unit: usable(l.unite, l.quantite),
      price:
        l.prix_unitaire_centimes === null
          ? null
          : {
              cents: l.prix_unitaire_centimes,
              source: l.origine === "artisan" ? "manuel" : l.origine,
              reference: l.origine === "artisan" ? null : l.libelle,
            },
      trade: l.metier,
    }));
  }
  return result.lignes.map((l) => ({
    label: l.libelle,
    room: l.piece,
    detail: l.detail,
    quantity: l.quantite,
    unitLabel: l.unite,
    unit: usable(
      dpgfUnit(l.unite) ?? (chatUnitKind(l.unite) === "nombre" ? "u" : null),
      l.quantite,
    ),
    price: null,
    trade: null,
  }));
}

/** Lignes choisies, en ouvrages à ajouter au lot, comme le fait une action du chat. */
export function chatDpgfAdditions(
  lines: readonly ChatDpgfLine[],
  chosen: readonly number[],
  lot: string,
): {
  lot: string;
  name: string;
  designation: string;
  unit: DpgfUnit;
  quantityMilli: number;
  detail: string | null;
  room: string | null;
  price: ChatDpgfLine["price"];
}[] {
  return [...new Set(chosen)]
    .sort((a, b) => a - b)
    .flatMap((i) => {
      const line = lines[i];
      if (!line?.unit) return [];
      const name = line.label.replace(/\s+/g, " ").trim().slice(0, 500);
      return [
        {
          lot,
          name,
          designation: line.room ? `${name} — ${line.room}`.slice(0, 500) : name,
          unit: line.unit,
          quantityMilli: Math.round(line.quantity * 1000),
          detail: line.detail,
          room: line.room,
          price: line.price,
        },
      ];
    });
}

/** Un métier : son code, les mots de ses ouvrages, puis ceux qui nomment son lot dans un DPGF. */
const LOT_WORDS: [string, RegExp, RegExp][] = [
  ["peintre", /peinture|toile de verre/, /peint|revetements? mur/],
  [
    "plaquiste",
    /cloison|doublage|plaque|plafond|ba ?13|placo|rail|montant/,
    /platr|cloison|plaqu|placo|doublage/,
  ],
  ["carreleur", /carrel|faience|ragreage|gres/, /carrel|faience/],
  [
    "electricien",
    /prise|interrupteur|point lumineux|points lumineux|spot|eclairage|tableau electrique|dcl/,
    /electri|courants? (fort|faible)/,
  ],
  [
    "plombier",
    /lavabo|\bwc\b|douche|evier|baignoire|plomberie|vasque|radiateur|chauffage|chaudiere/,
    /plomb|sanitaire|chauffage/,
  ],
  ["menuisier", /parquet|porte|fenetre|placard/, /menuis|parquet|fermeture/],
  ["climaticien", /clim|split|gainable|pompe a chaleur/, /clim|\bcvc\b|ventil/],
  ["macon", /beton|dalle|parpaing|maconnerie|chape/, /macon|gros[ -]?oeuvre/],
  ["etancheur", /etanch|toit(ure)?[ -]terrasse/, /etanch/],
];

/**
 * Lot proposé pour les ouvrages d'une réponse : le premier lot de l'appel d'offres dont le métier
 * correspond aux mots du titre et des lignes, sinon le premier lot (hors démolition). Un lot est un
 * code de métier, ou le nom donné par l'architecte (« LOT 05 PEINTURE »). L'artisan peut toujours
 * en choisir un autre.
 */
export function guessChatLot(texts: readonly string[], lots: readonly string[]): string | null {
  const text = plain(texts.join(" "));
  const candidates = lots.filter((code) => code !== "demolition");
  for (const [code, words, names] of LOT_WORDS) {
    if (!words.test(text)) continue;
    const lot = candidates.find((name) => name === code || names.test(plain(name)));
    if (lot) return lot;
  }
  return candidates[0] ?? null;
}
