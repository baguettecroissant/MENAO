/**
 * Contrat d'adhésion et d'abonnement de l'artisan (F-337, ADR 0520), signé en ligne avant l'IBAN.
 * Le texte vit en base (`subscription_contract_templates`) : une nouvelle version se charge sans
 * nouveau déploiement. Ici : la forme du texte, les conditions particulières (formule, prix des deux
 * premières années, dates) et leur report dans le texte. Mêmes règles pour la page et pour le PDF.
 * TODO(legal) : version provisoire, à remplacer dès réception du contrat définitif.
 */
import { FORMES_JURIDIQUES } from "../../core/src/legal-forms.ts";
import {
  ANNUAL_FREE_MONTHS,
  ENGAGEMENT_MONTHS,
  annualPriceCents,
  type BillingPeriod,
  type SubscriptionPaymentMethod,
} from "../../core/src/plans.ts";
import {
  CANCEL_NOTICE_MONTHS,
  GO_LIVE_TRIAL_MONTHS,
  engagementDates,
  firstPaymentDayAfter,
} from "../../core/src/subscription-term.ts";

/** Bloc du texte : titre d'article, sous-titre, paragraphe, point d'une liste ou ligne de tableau. */
export type ContractBlock =
  { k: "h1" | "h2" | "p" | "li"; t: string } | { k: "row"; c: string[]; h?: boolean };

export type ContractAnnex = { title: string; blocks: ContractBlock[] };

export type ContractBody = { blocks: ContractBlock[]; annexes: ContractAnnex[] };

function parseBlocks(raw: unknown): ContractBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): ContractBlock[] => {
    if (!item || typeof item !== "object") return [];
    const b = item as Record<string, unknown>;
    if (b.k === "row") {
      if (!Array.isArray(b.c)) return [];
      return [{ k: "row", c: b.c.map((cell) => String(cell ?? "")), h: b.h === true }];
    }
    if (b.k !== "h1" && b.k !== "h2" && b.k !== "p" && b.k !== "li") return [];
    return typeof b.t === "string" && b.t.trim() ? [{ k: b.k, t: b.t }] : [];
  });
}

/** Texte lu en base ; null s'il est vide ou illisible (rien n'est alors proposé à la signature). */
export function parseContractBody(raw: unknown): ContractBody | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const blocks = parseBlocks(r.blocks);
  if (blocks.length === 0) return null;
  const annexes = (Array.isArray(r.annexes) ? r.annexes : []).flatMap((a): ContractAnnex[] => {
    const annex = (a ?? {}) as Record<string, unknown>;
    return typeof annex.title === "string"
      ? [{ title: annex.title, blocks: parseBlocks(annex.blocks) }]
      : [];
  });
  return { blocks, annexes };
}

/** Conditions particulières, figées quand l'artisan choisit sa formule. */
export type ContractTerms = {
  planCode: string;
  planName: string;
  /** Prix mensuel HT de la première année payante. */
  monthlyCents: number;
  /** Prix mensuel HT à partir de la deuxième année payante. */
  secondYearCents: number;
  period: BillingPeriod;
  method: SubscriptionPaymentMethod;
  /** Lancement de MENAO (AAAA-MM-JJ) s'il est à venir ; null ensuite. */
  openingDay: string | null;
};

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isPrice = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;

export function parseContractTerms(raw: unknown): ContractTerms | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.planCode !== "string" || typeof r.planName !== "string") return null;
  if (!isPrice(r.monthlyCents) || !isPrice(r.secondYearCents)) return null;
  return {
    planCode: r.planCode,
    planName: r.planName,
    monthlyCents: r.monthlyCents,
    secondYearCents: r.secondYearCents,
    period: r.period === "annuel" ? "annuel" : "mensuel",
    method: r.method === "carte" ? "carte" : "prelevement",
    openingDay: isDay(r.openingDay) ? r.openingDay : null,
  };
}

/** Prix dès la deuxième année : le prix de référence de la formule, sinon le même prix. */
export function secondYearPriceCents(
  monthlyCents: number,
  referenceCents: number | null | undefined,
): number {
  return referenceCents && referenceCents > monthlyCents ? referenceCents : monthlyCents;
}

const euros = (cents: number) =>
  `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(cents / 100)}\u00a0€`;

const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
/** « 2027-06-01 » → « 1er juin 2027 ». */
export const contractDay = (day: string) =>
  longDate.format(new Date(`${day}T12:00:00Z`)).replace(/^1 /, "1er ");

/** Premières dates possibles, tant que MENAO n'est pas lancé ; null ensuite (dates propres à chacun). */
export function contractDates(terms: ContractTerms) {
  if (!terms.openingDay) return null;
  const firstPayment = firstPaymentDayAfter(terms.openingDay);
  const { cancelDeadline } = engagementDates(firstPayment, firstPayment);
  return { freeStart: terms.openingDay, firstPayment, cancelDeadline };
}

const firstYear = (t: ContractTerms) =>
  t.period === "annuel"
    ? `${euros(annualPriceCents(t.monthlyCents))} HT pour l'année, ${ANNUAL_FREE_MONTHS} mois offert`
    : `${euros(t.monthlyCents)} HT par mois`;

const settlement = (t: ContractTerms) =>
  `${t.period === "annuel" ? "En une fois" : "Chaque mois"}, par ${t.method === "carte" ? "carte bancaire" : "prélèvement"}`;

/** « L'essentiel de votre contrat » : ce que l'artisan doit voir avant de signer. */
export function contractEssentials(t: ContractTerms): [string, string][] {
  const dates = contractDates(t);
  return [
    ["Formule", t.planName],
    ["1re année payante", firstYear(t)],
    ["Dès la 2e année", `${euros(t.secondYearCents)} HT par mois`],
    [
      "Gratuit",
      dates
        ? `${GO_LIVE_TRIAL_MONTHS} mois, à partir du ${contractDay(dates.freeStart)} au plus tôt`
        : `${GO_LIVE_TRIAL_MONTHS} mois, dès la mise en ligne de votre fiche`,
    ],
    [
      "Premier paiement",
      dates ? `${contractDay(dates.firstPayment)} au plus tôt` : "à la fin des 2 mois gratuits",
    ],
    ["Durée", `${ENGAGEMENT_MONTHS} mois à partir du premier paiement`],
    ["Renouvellement", `${ENGAGEMENT_MONTHS} mois de plus, sauf arrêt demandé`],
    ["Pour arrêter", `au moins ${CANCEL_NOTICE_MONTHS} mois avant l'échéance`],
    ["Règlement", settlement(t)],
  ];
}

/** Case d'engagement (contrat, article 3.4) : formule, prix des deux années, durée, renouvellement. */
export function contractEngagement(t: ContractTerms): { lead: string; detail: string } {
  const later =
    t.secondYearCents === t.monthlyCents && t.period === "mensuel"
      ? "puis le même prix à partir de la deuxième année"
      : `puis ${euros(t.secondYearCents)} HT par mois à partir de la deuxième`;
  const first =
    t.period === "annuel"
      ? `${euros(annualPriceCents(t.monthlyCents))} HT pour la première année payante`
      : `${euros(t.monthlyCents)} HT par mois la première année payante`;
  return {
    lead: `Je m'engage pour ${ENGAGEMENT_MONTHS} mois sur la formule ${t.planName} :`,
    detail: `${first}, ${later}. Mon engagement commence à mon premier paiement, après ${GO_LIVE_TRIAL_MONTHS} mois gratuits pendant lesquels je peux renoncer sans frais. Il se renouvelle pour ${ENGAGEMENT_MONTHS} mois, sauf si je demande l'arrêt au moins ${CANCEL_NOTICE_MONTHS} mois avant l'échéance.`,
  };
}

export const contractEngagementText = (t: ContractTerms) => {
  const { lead, detail } = contractEngagement(t);
  return `${lead} ${detail}`;
};

/** Entreprise signataire, telle que déclarée à l'inscription. */
export type ContractCompany = {
  name: string | null;
  legalFormCode: string | null;
  capitalCents: number | null;
  siren: string | null;
  siret: string | null;
  address: string | null;
  signer: string | null;
};

export function parseContractCompany(raw: unknown): ContractCompany {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  return {
    name: text(r.name),
    legalFormCode: text(r.legalFormCode),
    capitalCents: isPrice(r.capitalCents) ? r.capitalCents : null,
    siren: text(r.siren),
    siret: text(r.siret),
    address: text(r.address),
    signer: text(r.signer),
  };
}

/** Désignation du professionnel en tête du contrat ; une information absente n'est pas inventée. */
export function contractParty(c: ContractCompany): string {
  const signer = c.signer?.trim() || "son représentant légal";
  const siret = c.siret ? `, identifiée sous le numéro SIRET ${c.siret}` : "";
  const at = c.address ? `, ${c.address}` : "";
  // 1000 : entrepreneur individuel (catégorie juridique de l'INSEE).
  if (c.legalFormCode === "1000") {
    const name = c.name && c.name !== signer ? ` sous la dénomination ${c.name}` : "";
    const siren = c.siren
      ? `, immatriculée au Registre national des entreprises sous le numéro SIREN ${c.siren}`
      : "";
    return `${signer}, exerçant en entreprise individuelle${name}${siren}${siret}${at ? `, dont l'établissement est situé${at.slice(1)}` : ""}.`;
  }
  const form = c.legalFormCode ? FORMES_JURIDIQUES[c.legalFormCode] : undefined;
  const capital = c.capitalCents ? `, au capital de ${euros(c.capitalCents)}` : "";
  const siren = c.siren ? `, immatriculée sous le numéro SIREN ${c.siren}` : "";
  return `La société ${c.name ?? ""}${form ? `, ${form}` : ""}${capital}${at ? `, dont le siège est situé${at.slice(1)}` : ""}${siren}${siret}, représentée par ${signer}.`;
}

/** Valeurs reportées dans le texte, à la place des repères `[[cle]]`. */
export function contractVariables(
  t: ContractTerms,
  company: ContractCompany,
  signedOn: string,
): Record<string, string> {
  const dates = contractDates(t);
  return {
    professionnel: contractParty(company),
    formule: t.planName.toUpperCase(),
    date_souscription: contractDay(signedOn),
    debut_gratuite: dates
      ? `${contractDay(dates.freeStart)} au plus tôt`
      : "date de mise en ligne de la Fiche professionnelle",
    debut_payant: dates
      ? `${contractDay(dates.firstPayment)} au plus tôt`
      : `${GO_LIVE_TRIAL_MONTHS} mois après le début de la période gratuite`,
    prix_annee_1: `${euros(t.monthlyCents)} HT`,
    prix_annee_2: `${euros(t.secondYearCents)} HT`,
    date_limite: dates
      ? `${CANCEL_NOTICE_MONTHS} mois avant l'échéance, soit le ${contractDay(dates.cancelDeadline)} au plus tôt`
      : `${CANCEL_NOTICE_MONTHS} mois avant l'échéance`,
    reglement: t.period === "annuel" ? "Annuel anticipé" : "Mensuel",
    montant_annuel:
      t.period === "annuel" ? `${euros(annualPriceCents(t.monthlyCents))} HT` : "Sans objet",
    moyen: t.method === "carte" ? "Carte bancaire" : "Prélèvement SEPA",
  };
}

/** Reporte les valeurs dans le texte ; un repère inconnu est une erreur, jamais un blanc à signer. */
export function fillContract(body: ContractBody, values: Record<string, string>): ContractBody {
  const fill = (text: string) =>
    text.replace(/\[\[([a-z0-9_]+)\]\]/g, (_, key: string) => {
      const value = values[key];
      if (value === undefined) throw new Error(`contrat : repère inconnu « ${key} »`);
      return value;
    });
  const all = (blocks: ContractBlock[]) =>
    blocks.map((b): ContractBlock =>
      b.k === "row" ? { ...b, c: b.c.map(fill) } : { k: b.k, t: fill(b.t) },
    );
  return {
    blocks: all(body.blocks),
    annexes: body.annexes.map((a) => ({ title: a.title, blocks: all(a.blocks) })),
  };
}

/** Vrai si un contrat signé vaut encore : même prix que la formule d'aujourd'hui. */
export function contractStillValid(
  t: ContractTerms,
  plan: { monthlyCents: number; referenceCents: number | null },
): boolean {
  return (
    t.monthlyCents === plan.monthlyCents &&
    t.secondYearCents === secondYearPriceCents(plan.monthlyCents, plan.referenceCents)
  );
}
