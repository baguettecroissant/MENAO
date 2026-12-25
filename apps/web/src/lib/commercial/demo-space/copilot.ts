import "server-only";
import { PROSPECT_DEMAND_DAYS, PROSPECT_DEMAND_RADIUS_KM } from "@menao/core";
import { TRADES, type TradeKey } from "./names";
import { demoPortfolio, placeOf } from "./portfolio";

/**
 * Copilote de la démo (F-373, ADR 0544) : la fiche préparée de chaque prospect suivi, déclinée par
 * métier, et ses comptes rendus. Les réponses aux objections sont celles du guide terrain.
 */

type Angle = { title: string; detail: string; question: string };

const PHOTOS: Angle = {
  title: "Ses photos de chantiers font le travail",
  detail: "Sa fiche montre ses réalisations ; un client peut lui écrire directement depuis elle.",
  question: "Vos clients, ils voient vos chantiers avant de vous appeler ?",
};
const STEPS: Angle = {
  title: "L'acompte avant de commencer",
  detail: "Devis signé, acompte et étapes du chantier au même endroit, payés directement à lui.",
  question: "Quand un chantier dure un mois, comment suivez-vous les paiements ?",
};
const FAST: Angle = {
  title: "Le devis à la voix, sur place",
  detail: "Il le dicte en sortant de chez le client ; il part le jour même.",
  question: "Vos devis, vous les faites le soir ou sur le chantier ?",
};
const ANGLES: Record<TradeKey, Angle> = {
  P: FAST,
  C: FAST,
  E: FAST,
  S: FAST,
  M: STEPS,
  R: STEPS,
  A: STEPS,
  G: STEPS,
  Z: STEPS,
  K: PHOTOS,
  T: PHOTOS,
  W: PHOTOS,
  J: PHOTOS,
  F: PHOTOS,
};

const STAFF: Record<string, string> = {
  "00": "Il travaille seul",
  "01": "Une petite équipe",
  "02": "Une équipe de trois à cinq personnes",
  "03": "Une équipe de six à neuf personnes",
  "11": "Une équipe d'une dizaine de personnes",
};

const OBJECTIONS = [
  {
    objection: "Encore une plateforme qui revend mes contacts",
    answer:
      "Ici, rien n'est revendu : abonnement fixe, 3 artisans au plus par demande, et les demandes de vos propres clients n'arrivent qu'à vous.",
  },
  {
    objection: "Je n'ai pas le temps",
    answer:
      "On fait l'inscription ensemble en une dizaine de minutes, et un devis se dicte à voix haute.",
  },
  {
    objection: "150 € par mois, c'est cher",
    answer:
      "Une commission de 15 % sur un chantier de 8 000 €, c'est 1 200 €. Ici, 150 € HT par mois, sans commission, et 2 mois gratuits pour juger.",
  },
  {
    objection: "Mes clients, je les ai déjà",
    answer:
      "Justement : avec votre carte de visite, ils vous envoient leur demande depuis votre fiche, à vous seul.",
  },
] as const;

const prospectOf = (id: unknown) =>
  demoPortfolio().prospects.find((p) => p.id === id && p.kind === "mine") ?? null;

export function demoBrief(prospectId: unknown) {
  const p = prospectOf(prospectId);
  if (!p) return null;
  const { commune } = placeOf(p);
  const angle = ANGLES[p.trade];
  const n = p.nom.length + p.place;
  return {
    content: {
      v: 1,
      portrait: `${p.nom} est installée à ${commune} depuis ${p.created.slice(0, 4)}${p.rge ? ", avec la mention RGE" : ""}. ${STAFF[p.staff] ?? "Une petite équipe"}, surtout pour des particuliers du secteur.`,
      arguments: [
        {
          title: "Des demandes près de chez lui",
          detail: `Des particuliers autour de ${commune}, 3 artisans au plus par demande.`,
        },
        { title: angle.title, detail: angle.detail },
        {
          title: "Un abonnement fixe",
          detail: "Aucune commission sur ses chantiers : ses clients le paient directement.",
        },
      ],
      objections: [OBJECTIONS[n % 4], OBJECTIONS[(n + 1) % 4]],
      openingQuestion: angle.question,
      demand: {
        recherches: 21 + ((n * 7) % 46),
        jours: PROSPECT_DEMAND_DAYS,
        rayonKm: PROSPECT_DEMAND_RADIUS_KM,
        metiers: [TRADES[p.trade].code],
      },
    },
    created_at: p.reports[0]?.created_at ?? new Date().toISOString(),
  };
}

export const demoReports = (prospectId: unknown) => prospectOf(prospectId)?.reports ?? [];

/** Libellés des métiers (table `trades`). */
export const demoTrades = (codes: readonly unknown[] | undefined) =>
  Object.values(TRADES)
    .filter((t) => !codes || codes.includes(t.code))
    .map(({ code, label }) => ({ code, label }));
