/**
 * « Ajouter au DPGF » depuis une réponse de « Demander à MENAO » (F-269, points 124 et P2-60) : les
 * lignes du métré calculées par le chat deviennent des ouvrages du relevé (« Ce qu'il y a à
 * faire »), rangés dans un lot ; le DPGF les reprend ensuite comme les autres ouvrages, avec la
 * même règle de prix. Seules les lignes dont l'unité est une mesure (m², ml, m³, unités) passent :
 * une ligne sans unité reconnue reste dans le chat.
 */
import { MAX_PLAN_WORKS, type PlanWorkKind } from "./plan-works";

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

/** Ouvrage du relevé tiré d'une ligne du métré, ou null si sa mesure ne peut pas aller au DPGF. */
export function chatLineToPlanWork(
  line: ChatMetreLine,
  trade: string,
  fallbackDetail: string,
): ChatPlanWork | null {
  const kind = chatUnitKind(line.unite);
  const name = line.libelle.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!kind || !name || !Number.isFinite(line.quantite) || line.quantite <= 0) return null;
  // Un nombre se compte en unités entières : MENAO n'arrondit pas à la place de l'artisan.
  if (kind === "nombre" && !Number.isInteger(line.quantite)) return null;
  const quantityMilli = Math.round(line.quantite * 1000);
  if (quantityMilli < 1 || quantityMilli > 10_000_000_000) return null;
  const detail = (line.detail?.replace(/\s+/g, " ").trim() || fallbackDetail).slice(0, 300);
  const room = line.piece?.replace(/\s+/g, " ").trim().slice(0, 80) || null;
  return { name, kind, quantityMilli, detail, trade, room };
}

/**
 * Ouvrages ajoutés au relevé : les lignes choisies (indices du métré) dont la mesure est
 * reconnue, dans la limite des ouvrages d'un relevé (`existing` déjà présents).
 */
export function chatLinesToPlanWorks(
  lines: readonly ChatMetreLine[],
  chosen: readonly number[],
  trade: string,
  fallbackDetail: string,
  existing = 0,
): ChatPlanWork[] {
  const room = Math.max(0, MAX_PLAN_WORKS - existing);
  return [...new Set(chosen)]
    .sort((a, b) => a - b)
    .flatMap((i) => {
      const line = lines[i];
      const work = line ? chatLineToPlanWork(line, trade, fallbackDetail) : null;
      return work ? [work] : [];
    })
    .slice(0, room);
}

/** Lignes du métré qui peuvent aller au DPGF (indices), pour cocher d'office. */
export function chatLinesForDpgf(lines: readonly ChatMetreLine[]): number[] {
  return lines.flatMap((line, i) => (chatLineToPlanWork(line, "x", "x") ? [i] : []));
}

/** Mots qui désignent un métier, pour proposer le lot d'une réponse du chat. */
const LOT_WORDS: [string, RegExp][] = [
  ["peintre", /peinture|toile de verre/],
  ["plaquiste", /cloison|doublage|plaque|plafond|ba ?13|placo|rail|montant/],
  ["carreleur", /carrel|faience|ragreage|gres/],
  ["electricien", /prise|interrupteur|point lumineux|spot|eclairage|tableau electrique|dcl/],
  [
    "plombier",
    /lavabo|\bwc\b|douche|evier|baignoire|plomberie|vasque|radiateur|chauffage|chaudiere/,
  ],
  ["menuisier", /parquet|porte|fenetre|placard/],
  ["climaticien", /clim|split|gainable|pompe a chaleur/],
  ["macon", /beton|dalle|parpaing|maconnerie|chape/],
  ["etancheur", /etanch|toit(ure)?[ -]terrasse/],
];

/**
 * Lot proposé pour les ouvrages d'une réponse : le premier lot de l'appel d'offres dont le métier
 * correspond aux mots du titre et des lignes, sinon le premier lot (hors démolition). L'artisan
 * peut toujours en choisir un autre.
 */
export function guessChatLot(texts: readonly string[], lots: readonly string[]): string | null {
  const text = plain(texts.join(" "));
  const candidates = lots.filter((code) => code !== "demolition");
  for (const [code, pattern] of LOT_WORDS) {
    if (candidates.includes(code) && pattern.test(text)) return code;
  }
  return candidates[0] ?? null;
}
