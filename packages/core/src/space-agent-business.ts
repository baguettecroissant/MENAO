/**
 * Trésorerie, rentabilité, achats et trous du planning, tels que l'assistante les lit (F-486, ADR
 * 0647). Tout est déjà calculé : elle reprend les chiffres et les conseils, elle n'additionne rien.
 */
import { designationKey } from "./library-invoices";
import { agentEuros } from "./agent-quote";
import {
  chantierReview,
  marginPerDay,
  monthlyAdvice,
  REVIEW_MIN_CHANTIERS,
  type ReviewFacts,
  type ReviewFigure,
} from "./business-review";
import {
  type CashCost,
  type CashFacts,
  type CashForecast,
  CASH_RHYTHMS,
  type CashRhythm,
} from "./cash-forecast";
import { fillDaysSaid, type PlanningFill } from "./planning-fill";
import { agentDate, agentDay } from "./space-agent-values";
import type { compareSuppliers } from "./supplier-prices";

const RHYTHM: Record<CashRhythm, string> = {
  mois: "tous les mois",
  trimestre: "tous les trois mois",
  an: "tous les ans",
  une_fois: "une seule fois",
};
const MOVES_MAX = 14;
const figures = (list: readonly ReviewFigure[]) =>
  list.map((c) => `${c.nom} : ${c.valeur}${c.detail ? ` (${c.detail})` : ""}`).join(" ; ");
const premium =
  "Pas compris dans sa formule : la trésorerie et la rentabilité viennent avec la formule Premium. Dis-le en une phrase, sans pousser à l'achat.";

/** Ce qu'elle lit de la trésorerie ; sans solde, ce qu'il faut demander. */
export function agentCashText(facts: CashFacts, f: CashForecast | null): string {
  if (!facts.included) return premium;
  const costs = facts.costs.length
    ? `Charges connues : ${facts.costs.map((c) => `${c.label} ${agentEuros(c.cents)} ${RHYTHM[c.rhythm]}, prochaine le ${agentDay(c.on)}`).join(" ; ")}`
    : "Aucune charge connue (loyer, salaires, URSSAF, assurance, crédit) : demande-les-lui en une question, puis rappelle voir_tresorerie avec charges.";
  if (!f) {
    return `Solde du compte inconnu : demande-lui combien il a sur son compte aujourd'hui, puis rappelle voir_tresorerie avec solde. MENAO ne voit pas sa banque.\n${costs}`;
  }
  const day = (on: string) => agentDay(on, f.today);
  return [
    `Compte aujourd'hui : ${agentEuros(f.startCents)}, d'après un solde donné ${day(facts.balance?.on ?? f.today)}${f.stale ? " (ancien : demande le nouveau)" : ""}.`,
    `Au plus bas : ${agentEuros(f.low.cents)}, ${day(f.low.on)}. Fin de la période, ${day(f.until)} : ${agentEuros(f.endCents)}.`,
    f.shortOn
      ? `Le compte passe sous zéro ${day(f.shortOn)}.`
      : f.tone === "tendu"
        ? "Jamais sous zéro, mais moins d'un mois de charges d'avance au plus bas."
        : "Aucun creux sur la période.",
    `Sur la période : ${agentEuros(f.inCents)} doivent rentrer, ${agentEuros(f.outCents)} sortir.`,
    `Prochains mouvements :\n${
      f.moves
        .slice(0, MOVES_MAX)
        .map(
          (m) =>
            `- ${day(m.on)} : ${m.cents > 0 ? "+" : "−"}${agentEuros(Math.abs(m.cents))} ${m.label}${m.late ? " (en retard)" : ""}`,
        )
        .join("\n") || "aucun"
    }`,
    f.undatedCents
      ? `Pas compté, chantiers signés sans date : ${agentEuros(f.undatedCents)}.`
      : null,
    f.waitingCents ? `Pas compté, devis sans réponse : ${agentEuros(f.waitingCents)}.` : null,
    f.oldBillsCents
      ? `Pas compté, vieilles factures fournisseurs jamais marquées payées (il doit vérifier) : ${agentEuros(f.oldBillsCents)}.`
      : null,
    f.advice.length
      ? `Quoi faire, dans cet ordre :\n${f.advice.map((a) => `- ${a.text}`).join("\n")}`
      : null,
    costs,
    "Ce sont des dates probables : dis « environ » et « si vos clients paient dans les dix jours ».",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Charges dictées, ajoutées à celles déjà connues : le même nom remplace, un montant nul retire.
 * `error` : ce qu'il manque, à demander.
 */
export function agentCashCosts(
  known: readonly CashCost[],
  given: unknown,
): { costs: CashCost[] } | { error: string } {
  let costs = [...known];
  for (const item of Array.isArray(given) ? given : []) {
    const c = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const label = typeof c.libelle === "string" ? c.libelle.trim().slice(0, 60) : "";
    const cents = Math.round(Number(c.montant) * 100);
    if (!label || !Number.isFinite(cents) || cents < 0)
      return { error: "charge sans nom ou sans montant" };
    const same = (x: CashCost) => designationKey(x.label) === designationKey(label);
    if (cents === 0) {
      costs = costs.filter((x) => !same(x));
      continue;
    }
    const before = costs.find(same);
    const rhythm = CASH_RHYTHMS.find((r) => r === c.rythme) ?? before?.rhythm ?? "mois";
    const on = agentDate(c.le) ?? before?.on;
    if (!on) return { error: `le jour où « ${label} » est prélevé manque : demande-le` };
    const next = { label, cents, rhythm, on };
    costs = before ? costs.map((x) => (same(x) ? next : x)) : [...costs, next];
  }
  return costs.length > 30 ? { error: "trente charges au plus" } : { costs };
}

/** Un chantier, ou tous : ce qu'ils ont rapporté, et ce qu'il faut en tirer. */
export function agentReviewText(
  facts: ReviewFacts,
  ref: (chantierId: string) => string,
  one: boolean,
): string {
  if (!facts.included) return premium;
  if (one) {
    const [c] = facts.chantiers;
    if (!c) return "Aucun devis signé sur ce chantier : pas encore de marge.";
    const r = chantierReview(c);
    return [
      `${c.doneOn ? "Chantier fini" : "Chantier en cours"} : ${figures(r.chiffres)}`,
      ...r.points.map((p) => `- ${p.texte}`),
      r.lecon && c.doneOn ? `Leçon : ${r.lecon}. Propose de la retenir.` : null,
      "La marge est comptée avant ses heures.",
    ]
      .filter(Boolean)
      .join("\n");
  }
  const advice = monthlyAdvice(facts);
  const done = facts.chantiers.filter((c) => c.expenseCount > 0).slice(0, 15);
  return [
    advice
      ? `${figures(advice.chiffres)}\nCe qu'il faut en tirer :\n${advice.points.map((p) => `- ${p.texte}`).join("\n")}`
      : `Moins de ${REVIEW_MIN_CHANTIERS} chantiers finis avec leurs achats : pas assez pour conseiller. Il faut rattacher les achats aux chantiers.`,
    done.length
      ? `Chantier par chantier :\n${done
          .map((c) => {
            const perDay = marginPerDay(c);
            const margin = c.signedHtCents - c.expensesHtCents;
            return `- [${ref(c.chantierId)}] ${c.title}${c.client ? ` | ${c.client}` : ""} : ${agentEuros(margin)} de marge sur ${agentEuros(c.signedHtCents)}${perDay === null ? "" : `, ${agentEuros(perDay)} par jour travaillé`}`;
          })
          .join("\n")}`
      : null,
    facts.quotes.answered
      ? `Devis signés : ${facts.quotes.signed} sur ${facts.quotes.answered} qui ont eu leur réponse, sur un an.`
      : null,
    "Les marges sont hors taxes, avant ses heures.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Prix payés d'un fournisseur à l'autre ; `words` : l'article cherché. */
export function agentSuppliersText(
  { supplies, suppliers, savingCents }: ReturnType<typeof compareSuppliers>,
  words: string | null,
): string {
  if (suppliers.length === 0) {
    return "Aucune facture de fournisseur avec ses lignes lues : il faut déposer ses factures d'achat dans ses dépenses.";
  }
  const wanted = words ? designationKey(words).split(" ").filter(Boolean) : [];
  const found = supplies.filter((x) => {
    const key = designationKey(x.designation);
    return wanted.every((w) => key.includes(w));
  });
  const unit = (u: string | null) => (u ? ` / ${u}` : "");
  return [
    `Achats de l'année par fournisseur, HT : ${suppliers
      .slice(0, 6)
      .map((x) => `${x.supplier} ${agentEuros(x.cents)}`)
      .join(" ; ")}`,
    found.length
      ? `Articles dont le prix change :\n${found
          .slice(0, 12)
          .map(
            (x) =>
              `- ${x.designation} : ${x.prices.map((p) => `${p.supplier} ${agentEuros(p.cents)}${unit(x.unit)} (${agentDay(p.on)})`).join(", ")}${
                x.rise
                  ? ` ; +${x.rise.percent} % chez ${x.rise.supplier}, avant ${agentEuros(x.rise.fromCents)}`
                  : ""
              }`,
          )
          .join("\n")}`
      : words
        ? `Aucun prix à comparer pour « ${words} » : acheté chez un seul fournisseur, ou jamais lu sur une facture.`
        : "Aucun article acheté chez deux fournisseurs, aucune hausse.",
    !words && savingCents > 0
      ? `En achetant toujours au moins cher, il aurait gagné ${agentEuros(savingCents)} sur l'année.`
      : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Jours libres des trois prochaines semaines, et ce qui tient dedans. */
export function agentFillText(f: PlanningFill, ref: (chantierId: string) => string): string {
  const who = (c: { client: string | null; title: string }) =>
    `${c.title}${c.client ? ` | ${c.client}` : ""}`;
  return [
    f.free.length
      ? `Jours entièrement libres sur trois semaines (${f.free.length} sur ${f.open} travaillés) : ${f.free.map((d) => agentDay(d)).join(", ")}`
      : "Aucun jour entièrement libre sur trois semaines.",
    f.proposals.length
      ? `Chantiers signés sans date, et où ils tiennent :\n${f.proposals
          .map(
            (p) =>
              `- [${ref(p.chantierId)}] ${who(p)} : ${fillDaysSaid(p.dates)} (${p.dates.join(", ")})${p.near ? `, il est déjà à ${p.near} la veille ou le lendemain` : ""}${p.waitsDeposit ? ", acompte pas encore reçu" : ""}`,
          )
          .join("\n")}`
      : "Aucun chantier signé sans date ne tient dans ces jours.",
    f.quotes.length
      ? `Devis sans réponse qui pourraient les remplir :\n${f.quotes.map((q) => `- [${ref(q.chantierId)}] ${who(q)} : ${agentEuros(q.totalCents)} TTC`).join("\n")}`
      : null,
    "Pour poser des jours : planifier_travaux. Préviens-le si l'acompte manque.",
  ]
    .filter(Boolean)
    .join("\n");
}
