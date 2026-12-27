/**
 * Chiffrage d'ouvrages dans « Demander à MENAO » (F-388, ADR 0557) : quantité × prix de vente, temps
 * de pose, durée du chantier et fournitures à acheter. Le modèle choisit les ouvrages (par leur
 * code) et les quantités ; les prix, les temps et les compositions viennent de la bibliothèque de
 * l'entreprise ou de celle de MENAO, jamais du modèle. Montants en centimes.
 */
import type { DpgfUnit } from "./dpgf";

/** Une journée de travail, pour dire une durée. */
export const WORK_DAY_HOURS = 7;

export type ChatWorkPart = {
  code: string;
  designation: string;
  unit: string;
  /** Pour une unité d'ouvrage, chutes comprises (millièmes). */
  quantityMilli: number;
  /** Prix d'achat HT : celui de l'entreprise, sinon le milieu des prix publics. */
  unitPriceCents: number | null;
};

/** Ouvrage trouvé dans une bibliothèque, avec le code que le modèle cite pour le chiffrer. */
export type ChatWork = {
  code: string;
  designation: string;
  unit: DpgfUnit | null;
  unitPriceCents: number | null;
  origin: "bibliotheque" | "devis" | "menao";
  /** Temps de pose d'une unité (millièmes d'heure) ; null quand il est inconnu. */
  hoursMilli: number | null;
  parts: readonly ChatWorkPart[];
  trade: string | null;
};

export type ChatPriceRequest = {
  works: readonly {
    work: ChatWork;
    quantityMilli: number;
    /** Prix donné par l'artisan dans la conversation. */
    priceCents: number | null;
    room: string | null;
    detail: string | null;
    /** Ouvrage semblable, dont le temps et les fournitures servent quand celui-ci n'en a pas. */
    like?: ChatWork | null;
  }[];
  /** Personnes sur le chantier. */
  crew: number;
  /** Ce que coûte une heure à l'entreprise ; null quand elle ne l'a pas renseigné. */
  hourCostCents?: number | null;
};

/** Chiffrage enregistré avec la réponse. */
export type ChatPricing = {
  lignes: {
    code: string;
    libelle: string;
    quantite: number;
    unite: DpgfUnit | null;
    prix_unitaire_centimes: number | null;
    total_centimes: number | null;
    heures: number | null;
    origine: ChatWork["origin"] | "artisan";
    metier: string | null;
    piece: string | null;
    detail: string | null;
  }[];
  total_centimes: number;
  /** Ouvrages sans prix : ils ne sont pas dans le total. */
  sans_prix: string[];
  heures: number | null;
  /** Ouvrages dont le temps de pose est inconnu. */
  sans_temps: string[];
  effectif: number;
  /** Durée pour cet effectif, à la demi-journée supérieure. */
  jours: number | null;
  achats: {
    libelle: string;
    quantite: number;
    unite: string;
    prix_unitaire_centimes: number | null;
    total_centimes: number | null;
  }[];
  achats_total_centimes: number | null;
  achats_sans_prix: number;
  /** Ouvrages dont les fournitures sont inconnues : elles manquent aux achats. */
  sans_achats: string[];
  /** Ce qui reste, achats et heures payés ; null dès qu'un prix, un temps ou un coût manque. */
  marge_centimes: number | null;
};

const r2 = (value: number) => Math.round(value * 100) / 100;
/** Même arrondi que les lignes de devis (`lineTotalHtCents`). */
const amount = (quantityMilli: number, cents: number) => Math.round((quantityMilli * cents) / 1000);
/** Même unité seulement : un temps au mètre carré ne vaut rien pour un forfait. */
const completed = (work: ChatWork, like: ChatWork | null | undefined): ChatWork =>
  like && like.unit === work.unit
    ? {
        ...work,
        hoursMilli: work.hoursMilli ?? like.hoursMilli,
        parts: work.parts.length > 0 ? work.parts : like.parts,
      }
    : work;
/** Une fourniture vendue à la pièce s'achète entière. */
const WHOLE = new Set(["u", "forfait", "unite", "piece"]);

/** Quantité à commander (millièmes) : à la pièce entière, sinon au centième, toujours au-dessus. */
export const toBuyMilli = (milli: number, unit: string): number =>
  WHOLE.has(unit) ? Math.ceil(milli / 1000 - 1e-6) * 1000 : Math.ceil(milli / 10 - 1e-6) * 10;

export function priceChatWorks({
  works,
  crew,
  hourCostCents = null,
}: ChatPriceRequest): ChatPricing {
  const supplies = new Map<string, { part: ChatWorkPart; milli: number }>();
  let hoursMilli = 0;
  const unsupplied: string[] = [];
  const lines = works.map(({ work: asked, like, quantityMilli, priceCents, room, detail }) => {
    const work = completed(asked, like);
    // Un ouvrage MENAO sans fourniture n'en demande pas ; ailleurs, elles ne sont pas renseignées.
    const composed =
      work.parts.length > 0 || (like?.unit === work.unit ? like : work).origin === "menao";
    if (!composed) unsupplied.push(work.designation);
    const price = priceCents ?? work.unitPriceCents;
    const hours =
      work.hoursMilli === null ? null : (work.hoursMilli / 1000) * (quantityMilli / 1000);
    if (hours !== null) hoursMilli += hours * 1000;
    for (const part of work.parts) {
      const known = supplies.get(part.code) ?? { part, milli: 0 };
      known.milli += (part.quantityMilli * quantityMilli) / 1000;
      supplies.set(part.code, known);
    }
    return {
      code: work.code,
      libelle: work.designation,
      quantite: quantityMilli / 1000,
      unite: work.unit,
      prix_unitaire_centimes: price,
      total_centimes: price === null ? null : amount(quantityMilli, price),
      heures: hours === null ? null : r2(hours),
      origine: priceCents === null ? work.origin : ("artisan" as const),
      metier: work.trade,
      piece: room,
      detail,
    };
  });
  const timed = lines.filter((l) => l.heures !== null);
  const hours = timed.length > 0 ? r2(hoursMilli / 1000) : null;
  const buys = [...supplies.values()]
    .map(({ part, milli }) => {
      const quantity = toBuyMilli(milli, part.unit) / 1000;
      return {
        libelle: part.designation,
        quantite: quantity,
        unite: part.unit,
        prix_unitaire_centimes: part.unitPriceCents,
        total_centimes:
          part.unitPriceCents === null ? null : Math.round(part.unitPriceCents * quantity),
      };
    })
    .sort((a, b) => (b.total_centimes ?? -1) - (a.total_centimes ?? -1));
  const bought = buys.filter((b) => b.total_centimes !== null);
  const total = lines.reduce((sum, l) => sum + (l.total_centimes ?? 0), 0);
  const spent = bought.reduce((sum, b) => sum + (b.total_centimes ?? 0), 0);
  const complete =
    lines.every((l) => l.total_centimes !== null && l.heures !== null) &&
    bought.length === buys.length &&
    unsupplied.length === 0;
  return {
    lignes: lines,
    total_centimes: total,
    sans_prix: lines.filter((l) => l.total_centimes === null).map((l) => l.libelle),
    heures: hours,
    sans_temps: lines.filter((l) => l.heures === null).map((l) => l.libelle),
    effectif: crew,
    jours: hours === null ? null : Math.ceil((hours / (crew * WORK_DAY_HOURS)) * 2 - 1e-6) / 2,
    achats: buys,
    achats_total_centimes: bought.length ? spent : null,
    achats_sans_prix: buys.length - bought.length,
    sans_achats: unsupplied,
    marge_centimes:
      complete && hourCostCents !== null && hours !== null
        ? total - spent - Math.round(hours * hourCostCents)
        : null,
  };
}

export type ChatPricingGroup = Omit<ChatPricing["lignes"][number], "piece" | "detail"> & {
  pieces: string[];
};

/** Lignes d'un chiffrage pour l'écran : le même ouvrage au même prix sur une ligne, avec ses pièces. */
export function chatPricingGroups(lines: ChatPricing["lignes"]): ChatPricingGroup[] {
  const groups = new Map<string, ChatPricingGroup>();
  for (const { piece, detail: _detail, ...line } of lines) {
    const key = JSON.stringify([
      line.libelle,
      line.unite,
      line.prix_unitaire_centimes,
      line.origine,
    ]);
    const known = groups.get(key);
    if (!known) {
      groups.set(key, { ...line, pieces: piece ? [piece] : [] });
      continue;
    }
    known.quantite = Math.round((known.quantite + line.quantite) * 1000) / 1000;
    if (known.total_centimes !== null) known.total_centimes += line.total_centimes ?? 0;
    known.heures =
      known.heures === null || line.heures === null ? null : known.heures + line.heures;
    if (piece && !known.pieces.includes(piece)) known.pieces.push(piece);
  }
  return [...groups.values()];
}
