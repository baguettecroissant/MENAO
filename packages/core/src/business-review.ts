/**
 * Ce que rapportent les chantiers (F-486, ADR 0647) : le bilan d'un chantier fini (marge, achats et
 * jours, prévus et réels), l'alerte quand la marge fond, et le conseil du mois (ce qui rapporte, ce
 * qu'il vaut mieux refuser, quels prix monter). Tout est compté ici, jamais par le modèle. Marge =
 * devis signé HT − dépenses HT rattachées, avant les heures de l'entreprise. Centimes entiers.
 */
import {
  chantierProfit,
  type ChantierProfit,
  type ChantierProfitInput,
  LOW_MARGIN_PERCENT,
} from "./chantier-profit";
import { agentEuros } from "./agent-quote";
import type { AdviceReason } from "./assistant-prepare";

export type ReviewChantier = ChantierProfitInput & {
  chantierId: string;
  title: string;
  client: string | null;
  /** « plomberie », « peinture ». */
  trade: string | null;
  signedOn: string | null;
  /** Travaux finis le. */
  doneOn: string | null;
  /** Durée annoncée au devis, et jours de travaux inscrits à l'agenda. */
  quotedDays: number | null;
  workedDays: number;
};
export type ReviewFacts = {
  /** Formule avec la comptabilité avancée. */
  included: boolean;
  chantiers: ReviewChantier[];
  /** Devis des douze derniers mois qui ont eu une réponse ou dont la validité est passée. */
  quotes: { answered: number; signed: number };
};

export type ReviewTone = "bon" | "moyen" | "mauvais";
export type ReviewFigure = { nom: string; valeur: string; detail?: string; ton?: ReviewTone };

const TONE: Record<ChantierProfit["tone"], ReviewTone> = {
  good: "bon",
  low: "moyen",
  loss: "mauvais",
};
/** Ce que fait chaque métier : « Montez vos prix en peinture ». */
const WORK: Record<string, string> = {
  carreleur: "carrelage",
  charpentier: "charpente",
  chauffagiste: "chauffage",
  climaticien: "climatisation",
  couvreur: "toiture",
  electricien: "électricité",
  etancheur: "étanchéité",
  facadier: "façade",
  macon: "maçonnerie",
  menuisier: "menuiserie",
  paysagiste: "aménagement de jardin",
  peintre: "peinture",
  plaquiste: "plâtrerie",
  plombier: "plomberie",
  serrurier: "serrurerie",
  terrassier: "terrassement",
};
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const days = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;
const euros = (cents: number) => agentEuros(Math.round(cents / 100) * 100);
const name = (c: ReviewChantier) => c.client?.trim() || c.title;

/** Marge d'un jour de travaux : ce qu'il reste pour payer les heures et faire vivre l'entreprise. */
export const marginPerDay = (c: ReviewChantier): number | null =>
  c.expenseCount > 0 && c.workedDays > 0
    ? Math.round((c.signedHtCents - c.expensesHtCents) / c.workedDays)
    : null;

/** Une marge se lit quand des achats sont rattachés : sans dépense, elle vaudrait tout le devis. */
const known = (c: ReviewChantier) => c.expenseCount > 0 && c.signedHtCents > 0;

// ---------------------------------------------------------------------------
// Bilan d'un chantier
// ---------------------------------------------------------------------------

/** Écart qui vaut d'être dit : 10 % et 50 €. */
const GAP_PERCENT = 10;
const GAP_CENTS = 5_000;

export type ChantierReview = {
  titre: string;
  dit: string;
  chiffres: ReviewFigure[];
  points: AdviceReason[];
  /** À retenir pour les prochains devis ; `null` quand tout s'est passé comme prévu. */
  lecon: string | null;
};

export function chantierReview(c: ReviewChantier): ChantierReview {
  const p = chantierProfit(c);
  const perDay = marginPerDay(c);
  const chiffres: ReviewFigure[] = [];
  const points: AdviceReason[] = [];
  const lessons: string[] = [];
  if (known(c)) {
    chiffres.push({
      nom: "Marge",
      valeur: euros(p.marginCents),
      ...(p.marginPercent === null ? {} : { detail: `${p.marginPercent} % du devis` }),
      ton: TONE[p.tone],
    });
    if (perDay !== null) {
      chiffres.push({
        nom: "Par jour travaillé",
        valeur: euros(perDay),
        detail: "avant vos heures",
      });
    }
  }
  chiffres.push({
    nom: "Achats",
    valeur: euros(c.expensesHtCents),
    detail: p.planned ? `${euros(p.planned.plannedCents)} prévus` : "HT",
  });
  if (c.workedDays > 0) {
    chiffres.push({
      nom: "Durée",
      valeur: days(c.workedDays),
      ...(c.quotedDays ? { detail: `${days(c.quotedDays)} au devis` } : {}),
    });
  }
  if (c.expenseCount === 0) {
    points.push({ texte: "Aucun achat rattaché : je ne peux pas dire la marge", attention: true });
  } else if (p.tone === "loss") {
    points.push({ texte: `Ce chantier vous a coûté ${euros(-p.marginCents)}`, attention: true });
  } else if (p.tone === "low") {
    points.push({ texte: `Marge sous les ${LOW_MARGIN_PERCENT} %`, attention: true });
  }
  if (p.planned && p.planned.gapCents >= GAP_CENTS) {
    const percent = Math.round((p.planned.gapCents * 100) / p.planned.plannedCents);
    if (percent >= GAP_PERCENT) {
      const over = p.planned.direction === "over";
      points.push({
        texte: over
          ? `Achats ${percent} % au-dessus du prévu, ${euros(p.planned.gapCents)} de plus`
          : `Achats ${percent} % sous le prévu, ${euros(p.planned.gapCents)} de moins`,
        attention: over,
      });
      if (over) lessons.push(`prévoir ${percent} % de fournitures en plus`);
    }
  }
  if (c.quotedDays && c.workedDays > 0 && c.workedDays !== c.quotedDays) {
    const over = c.workedDays > c.quotedDays;
    points.push({
      texte: `${days(c.workedDays)} de travaux au lieu de ${c.quotedDays}`,
      attention: over,
    });
    if (over) lessons.push(`compter ${days(c.workedDays)} au lieu de ${c.quotedDays}`);
  }
  if (points.length === 0) points.push({ texte: "Tout s'est passé comme prévu au devis" });
  const lecon = lessons.length
    ? `Pour un chantier comme « ${c.title} », ${lessons.join(" et ")}`
    : null;
  return {
    titre: c.title,
    dit: !known(c)
      ? "Le chantier est fini. Rattachez ses achats et je vous dirai ce qu'il a rapporté."
      : p.tone === "loss"
        ? "Le chantier est fini, et il vous a coûté de l'argent. Voici pourquoi."
        : `Le chantier est fini : il vous a rapporté ${euros(p.marginCents)}${
            lecon ? ". Il y a une leçon à en tirer." : ", bravo."
          }`,
    chiffres,
    points,
    lecon,
  };
}

// ---------------------------------------------------------------------------
// Marge qui fond pendant le chantier
// ---------------------------------------------------------------------------

export type MarginAlert = {
  titre: string;
  dit: string;
  chiffres: ReviewFigure[];
  points: AdviceReason[];
};

/** `null` tant que la marge tient et que les achats restent proches du prévu. */
export function marginAlert(c: ReviewChantier): MarginAlert | null {
  if (!known(c)) return null;
  const p = chantierProfit(c);
  const over = p.planned?.direction === "over" ? p.planned : null;
  const overPercent = over ? Math.round((over.gapCents * 100) / over.plannedCents) : 0;
  const slips = overPercent >= GAP_PERCENT && (over?.gapCents ?? 0) >= GAP_CENTS;
  if (p.tone === "good" && !slips) return null;
  const points: AdviceReason[] = [];
  if (over && slips) {
    points.push({
      texte: `${euros(over.gapCents)} d'achats de plus que prévu (${overPercent} %)`,
      attention: true,
    });
  }
  if (p.tone !== "good") {
    points.push({
      texte:
        p.tone === "loss"
          ? "Les achats dépassent le devis signé"
          : `La marge passe sous ${LOW_MARGIN_PERCENT} %, avant vos heures`,
      attention: true,
    });
  }
  points.push({ texte: "Le client a demandé quelque chose en plus ? Un avenant le fait payer" });
  return {
    titre: `La marge fond chez ${name(c)}`,
    dit:
      p.tone === "loss"
        ? `« ${c.title} » coûte déjà plus qu'il ne rapporte.`
        : `Sur « ${c.title} », il vous reste ${euros(p.marginCents)} de marge.`,
    chiffres: [
      { nom: "Devis signé", valeur: euros(p.signedHtCents), detail: "HT, avenants compris" },
      {
        nom: "Achats",
        valeur: euros(p.expensesHtCents),
        detail: p.planned ? `${euros(p.planned.plannedCents)} prévus` : "HT",
      },
      {
        nom: "Marge",
        valeur: euros(p.marginCents),
        ...(p.marginPercent === null ? {} : { detail: `${p.marginPercent} %` }),
        ton: TONE[p.tone],
      },
    ],
    points,
  };
}

// ---------------------------------------------------------------------------
// Conseil du mois
// ---------------------------------------------------------------------------

/** En dessous, un conseil serait un hasard. */
export const REVIEW_MIN_CHANTIERS = 3;
/** Devis répondus à partir desquels le taux de signature veut dire quelque chose. */
const MIN_ANSWERED = 8;
const SIZES = [
  { label: "moins de 1 000 €", max: 100_000 },
  { label: "de 1 000 à 5 000 €", max: 500_000 },
  { label: "plus de 5 000 €", max: Number.POSITIVE_INFINITY },
] as const;

type Group = {
  label: string;
  count: number;
  signedCents: number;
  expensesCents: number;
  marginPercent: number;
  /** Marge par jour travaillé ; `null` sans jour connu. */
  perDayCents: number | null;
};

function grouped(
  list: readonly ReviewChantier[],
  key: (c: ReviewChantier) => string | null,
): Group[] {
  const groups = new Map<string, ReviewChantier[]>();
  for (const c of list) {
    const k = key(c);
    if (k) groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  return [...groups].map(([label, all]) => {
    const signedCents = all.reduce((s, c) => s + c.signedHtCents, 0);
    const expensesCents = all.reduce((s, c) => s + c.expensesHtCents, 0);
    const timed = all.filter((c) => c.workedDays > 0);
    const worked = timed.reduce((s, c) => s + c.workedDays, 0);
    return {
      label,
      count: all.length,
      signedCents,
      expensesCents,
      marginPercent: Math.round(((signedCents - expensesCents) * 100) / signedCents),
      perDayCents: worked
        ? Math.round(timed.reduce((s, c) => s + c.signedHtCents - c.expensesHtCents, 0) / worked)
        : null,
    };
  });
}

/** Hausse des prix qui ramène un métier à la marge visée, en pourcentage entier. */
export function raiseFor(
  signedCents: number,
  expensesCents: number,
  targetPercent: number,
): number {
  const needed = expensesCents / (1 - targetPercent / 100);
  return Math.max(0, Math.ceil(((needed - signedCents) * 100) / signedCents));
}

export type MonthlyAdvice = {
  dit: string;
  chiffres: ReviewFigure[];
  points: AdviceReason[];
  /** Question à poser d'un toucher, pour agir. */
  ask: string | null;
};

/** Ce qui rapporte, ce qui coûte, quoi changer. `null` : pas assez de chantiers pour conseiller. */
export function monthlyAdvice(facts: ReviewFacts): MonthlyAdvice | null {
  const list = facts.chantiers.filter(known);
  if (list.length < REVIEW_MIN_CHANTIERS) return null;
  const signed = list.reduce((s, c) => s + c.signedHtCents, 0);
  const margin = signed - list.reduce((s, c) => s + c.expensesHtCents, 0);
  const percent = Math.round((margin * 100) / signed);
  const worth = (c: ReviewChantier) => (c.signedHtCents - c.expensesHtCents) / c.signedHtCents;
  const ranked = [...list].sort((a, b) => worth(b) - worth(a));
  const [best, worst] = [ranked[0], ranked.at(-1)];
  if (!best || !worst) return null;
  const points: AdviceReason[] = [];
  let ask: string | null = null;

  const trades = grouped(list, (c) => c.trade).filter((g) => g.count >= 2);
  const byWorth = [...trades].sort((a, b) => b.marginPercent - a.marginPercent);
  const [first, last] = [byWorth[0], byWorth.at(-1)];
  if (first && last && first.marginPercent - last.marginPercent >= 8) {
    points.push({
      texte: `${capital(first.label)} : ce qui rapporte le plus, ${first.marginPercent} % de marge contre ${last.marginPercent} % en ${last.label}`,
    });
  }
  const weak = byWorth.filter((g) => g.marginPercent < LOW_MARGIN_PERCENT).at(-1);
  if (weak) {
    const raise = raiseFor(weak.signedCents, weak.expensesCents, LOW_MARGIN_PERCENT);
    if (raise > 0) {
      points.push({
        texte: `Montez vos prix en ${weak.label} d'environ ${raise} % pour revenir à ${LOW_MARGIN_PERCENT} % de marge`,
        attention: true,
      });
      ask = `Aide-moi à monter mes prix en ${weak.label} d'environ ${raise} %.`;
    }
  }

  const sizes = grouped(list, (c) => SIZES.find((x) => c.signedHtCents < x.max)?.label ?? null)
    .flatMap((g) => (g.count >= 2 && g.perDayCents !== null ? [{ ...g, day: g.perDayCents }] : []))
    .sort((a, b) => b.day - a.day);
  const [top, low] = [sizes[0], sizes.at(-1)];
  if (top && low && top !== low && top.day >= low.day * 1.3) {
    points.push({
      texte: `Vos chantiers ${top.label} rapportent ${euros(top.day)} par jour, ceux ${low.label} ${euros(low.day)} : refusez ces derniers quand l'agenda est plein`,
    });
  }

  if (facts.quotes.answered >= MIN_ANSWERED) {
    const rate = Math.round((facts.quotes.signed * 100) / facts.quotes.answered);
    if (rate >= 70) {
      points.push({
        texte: `Quand un client répond, il signe ${facts.quotes.signed} fois sur ${facts.quotes.answered} : vous pouvez monter un peu vos prix`,
      });
      ask ??= "Mes devis sont presque tous signés : de combien puis-je monter mes prix ?";
    } else if (rate <= 25) {
      points.push({
        texte: `Seulement ${facts.quotes.signed} devis signés sur ${facts.quotes.answered} terminés : relancez plus vite, et vérifiez vos prix`,
        attention: true,
      });
      ask ??= "Pourquoi mes devis ne sont-ils pas signés ? Regarde ceux qui ont été refusés.";
    }
  }

  const late = list.filter((c) => c.quotedDays && c.workedDays > c.quotedDays);
  if (late.length >= 2 && late.length * 2 >= list.length) {
    points.push({
      texte: `${late.length} chantiers sur ${list.length} ont duré plus que prévu : comptez un jour de plus dans vos devis`,
      attention: true,
    });
  }
  if (worst !== best && worth(worst) * 100 < LOW_MARGIN_PERCENT) {
    points.push({
      texte: `Le moins rentable : « ${worst.title} », ${Math.round(worth(worst) * 100)} % de marge`,
      attention: true,
    });
  }
  points.push({
    texte: `Le plus rentable : « ${best.title} », ${Math.round(worth(best) * 100)} % de marge`,
  });

  const perDay = grouped(list, () => "tous")[0]?.perDayCents ?? null;
  return {
    dit: `J'ai repris vos ${list.length} derniers chantiers. Voici ce qu'ils disent.`,
    chiffres: [
      {
        nom: "Marge moyenne",
        valeur: `${percent} %`,
        detail: "avant vos heures",
        ton: percent < 0 ? "mauvais" : percent < LOW_MARGIN_PERCENT ? "moyen" : "bon",
      },
      ...(perDay === null
        ? []
        : [{ nom: "Par jour travaillé", valeur: euros(perDay), detail: "en moyenne" }]),
      { nom: "Marge totale", valeur: euros(margin), detail: `sur ${euros(signed)} signés` },
    ],
    points: points.slice(0, 5),
    ask,
  };
}

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>;
const record = (v: unknown): Raw =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {};
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const int = (v: unknown): number | null => {
  const n = typeof v === "string" && v ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null;
};

export function parseReviewChantier(raw: unknown): ReviewChantier | null {
  const c = record(raw);
  const chantierId = text(c.chantier_id);
  if (!chantierId) return null;
  return {
    chantierId,
    title: text(c.titre) ?? "Chantier",
    client: text(c.client),
    trade: WORK[text(c.metier) ?? ""] ?? null,
    signedOn: text(c.signe_le)?.slice(0, 10) ?? null,
    doneOn: text(c.fini_le)?.slice(0, 10) ?? null,
    signedHtCents: int(c.signe_ht_cents) ?? 0,
    expensesHtCents: int(c.depenses_ht_cents) ?? 0,
    expenseCount: int(c.depenses) ?? 0,
    plannedPurchasesCents: int(c.achats_prevus_cents),
    quotedDays: int(c.jours_prevus) || null,
    workedDays: int(c.jours_travailles) ?? 0,
  };
}

/** `null` : compte sans droit sur l'argent, ou base pas encore à jour. */
export function parseReviewFacts(raw: unknown): ReviewFacts | null {
  const r = record(raw);
  if (!("inclus" in r)) return null;
  const quotes = record(r.devis);
  return {
    included: r.inclus === true,
    chantiers: (Array.isArray(r.chantiers) ? r.chantiers : []).flatMap(
      (c) => parseReviewChantier(c) ?? [],
    ),
    quotes: { answered: int(quotes.repondus) ?? 0, signed: int(quotes.signes) ?? 0 },
  };
}
