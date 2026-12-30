/**
 * Ce que l'assistante surveille pour l'entreprise (F-486, ADR 0647) : la trésorerie, la marge d'un
 * chantier, son bilan, le conseil du mois, les trous du planning. Tout vient des calculs, sans appel
 * au modèle : aucun chiffre ne peut être inventé. Rien ne part, l'artisan lit et décide.
 */
import { agentEuros } from "./agent-quote";
import type { PreparationView } from "./assistant-prepare";
import {
  chantierReview,
  marginAlert,
  monthlyAdvice,
  type ReviewChantier,
  type ReviewFacts,
} from "./business-review";
import type { CashForecast } from "./cash-forecast";
import { fillDaysSaid, FILL_MIN_FREE, type PlanningFill } from "./planning-fill";
import { agentDay } from "./space-agent-values";
import type { compareSuppliers } from "./supplier-prices";

const euros = (cents: number) => agentEuros(Math.round(cents / 100) * 100).replace("-", "−");

/** `null` : rien d'inquiétant, elle se tait. */
export function cashView(f: CashForecast | null): PreparationView | null {
  if (!f || f.tone === "bon") return null;
  const when = agentDay(f.shortOn ?? f.low.on, f.today);
  const [first, ...others] = f.advice;
  return {
    de: "Trésorerie",
    titre: f.shortOn ? `Votre compte passe sous zéro ${when}` : `Un creux arrive ${when}`,
    dit: f.shortOn
      ? `Avec ce qui doit rentrer et sortir, il manquera jusqu'à ${euros(-f.low.cents)}. Voici comment l'éviter.`
      : `Il restera ${euros(f.low.cents)}, moins d'un mois de charges. Mieux vaut s'y prendre maintenant.`,
    chiffres: [
      { nom: "Aujourd'hui", valeur: euros(f.startCents) },
      {
        nom: "Au plus bas",
        valeur: euros(f.low.cents),
        detail: agentDay(f.low.on, f.today),
        ton: f.shortOn ? "mauvais" : "moyen",
      },
      {
        nom: "Dans trois mois",
        valeur: euros(f.endCents),
        ton: f.endCents < 0 ? "mauvais" : "bon",
      },
    ],
    raisons: [
      ...f.advice.map((a) => ({ texte: a.text })),
      ...(f.stale
        ? [{ texte: "Votre solde a plus d'un mois : mettez-le à jour", attention: true }]
        : []),
    ],
    gestes: [first, ...others]
      .flatMap((a) => (a ? [{ texte: ACT[a.kind], demande: a.ask }] : []))
      .slice(0, 1),
    ecran: "argent",
  };
}
const ACT = {
  relancer: "Préparer la relance",
  receptionner: "Préparer le message",
  dater: "Trouver des jours",
  etaler: "Écrire au fournisseur",
  signer: "Relancer le devis",
  vieux: "Voir quoi faire",
} as const;

export function marginView(c: ReviewChantier): PreparationView | null {
  const alert = marginAlert(c);
  if (!alert) return null;
  return {
    de: "Marge",
    titre: alert.titre,
    dit: alert.dit,
    chiffres: alert.chiffres,
    raisons: alert.points,
    gestes: [
      {
        texte: "Préparer un avenant",
        demande: `Aide-moi à écrire un avenant pour le chantier « ${c.title} ». Demande-moi ce que le client a demandé en plus.`,
      },
    ],
    ecran: "chantier",
  };
}

export function reviewView(c: ReviewChantier): PreparationView | null {
  // Sans aucun achat rattaché, il n'y a pas de bilan à montrer.
  if (c.expenseCount === 0) return null;
  const r = chantierReview(c);
  return {
    de: "Bilan",
    titre: r.titre,
    dit: r.dit,
    chiffres: r.chiffres,
    raisons: r.points,
    ...(r.lecon
      ? { gestes: [{ texte: "Le retenir pour mes devis", demande: `Retiens-le : ${r.lecon}.` }] }
      : {}),
    ecran: "chantier",
  };
}

/** Le mois écoulé, avec ce que les factures des fournisseurs ajoutent. */
export function monthView(
  facts: ReviewFacts,
  suppliers: ReturnType<typeof compareSuppliers>,
): PreparationView | null {
  const a = monthlyAdvice(facts);
  if (!a) return null;
  const saving = supplierPoint(suppliers);
  const points = saving ? [...a.points.slice(0, 4), saving] : a.points;
  return {
    de: "Conseil du mois",
    titre: "Ce que vos chantiers rapportent",
    dit: a.dit,
    chiffres: a.chiffres,
    raisons: points,
    ...(a.ask ? { gestes: [{ texte: "En parler", demande: a.ask }] } : {}),
    ecran: "argent",
  };
}

/** Économie qui vaut d'être dite : 30 € sur un an. */
const SAVING_CENTS = 3_000;
function supplierPoint({ supplies, savingCents }: ReturnType<typeof compareSuppliers>) {
  const best = supplies.find((x) => x.prices.length > 1);
  const [low, high] = [best?.prices[0], best?.prices.at(-1)];
  if (!best || !low || !high || savingCents < SAVING_CENTS) return null;
  return {
    texte: `« ${best.designation} » : ${agentEuros(low.cents)} chez ${low.supplier}, ${agentEuros(high.cents)} chez ${high.supplier}. En achetant tout au moins cher, vous auriez gagné ${euros(savingCents)}`,
  };
}

export function fillView(f: PlanningFill, today: string): PreparationView | null {
  const [first] = f.proposals;
  const waiting = f.quotes[0];
  if (f.free.length < FILL_MIN_FREE || (!first && !waiting)) return null;
  const who = (c: { client: string | null; title: string }) => c.client ?? c.title;
  return {
    de: "Planning",
    titre: `${f.free.length} jours libres d'ici trois semaines`,
    dit: first
      ? "Des chantiers signés attendent une date. Voici où ils tiennent."
      : "Aucun chantier signé n'attend de date. Ces devis pourraient remplir vos journées.",
    raisons: [
      ...f.proposals.map((p) => ({
        texte: `${who(p)} : ${fillDaysSaid(p.dates)}${p.near ? `, vous êtes déjà à ${p.near}` : ""}${p.waitsDeposit ? ", une fois l'acompte reçu" : ""}`,
        ...(p.waitsDeposit ? { attention: true } : {}),
      })),
      ...f.quotes
        .slice(0, first ? 1 : 3)
        .map((q) => ({ texte: `Devis de ${who(q)} : ${euros(q.totalCents)}, sans réponse` })),
      { texte: `Premier jour libre : ${agentDay(f.free[0] ?? today, today)}` },
    ],
    gestes: [
      ...(first
        ? [
            {
              texte: "Poser ces jours",
              demande: `Planifie les travaux de ${who(first)} (« ${first.title} ») : ${fillDaysSaid(first.dates)}.`,
            },
          ]
        : []),
      ...(!first && waiting
        ? [
            {
              texte: "Relancer ce devis",
              demande: `Relance ${who(waiting)} pour son devis « ${waiting.title} ».`,
            },
          ]
        : []),
    ],
    ecran: "agenda",
  };
}
