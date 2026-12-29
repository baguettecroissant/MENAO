import {
  COMMERCIAL_TERRITORIES,
  RECRUITMENT_PUBLISHED_RATES,
  addDays,
  addMonths,
  parisToday,
  type CommercialBonusKind,
  type CommercialBonusStatus,
} from "@menao/core";
import { demoArtisans, demoDay, demoId, demoNumber, demoToday, seeded } from "./world";

/**
 * Équipe commerciale du mode démonstration (ADR 0423) : cinq conseillers actifs, un par secteur
 * des Alpes-Maritimes, et un ancien conseiller suspendu. Leurs inscriptions sont des artisans du
 * monde fictif commun (`demoArtisans`), leurs primes suivent le barème annoncé et le délai de
 * vérification de 30 jours, leurs relevés le calendrier du 25. Tout est tiré de graines fixes ;
 * aucune donnée personnelle réelle (personnes inventées, adresses en example.test, jamais d'IBAN).
 */

/** Délai de vérification d'une prime, en jours (valeur par défaut de la base). */
export const DEMO_BONUS_DELAY_DAYS = 30;

/** Un jour (AAAA-MM-JJ) en instant ISO, en milieu de matinée (même jour à Paris). */
export const demoMorning = (day: string, time = "08:30") => `${day}T${time}:00.000Z`;

type Onboarding = {
  /** Contrat déposé puis confirmé (jours avant aujourd'hui), null : pas encore. */
  contractDeposited: number | null;
  contractSigned: number | null;
  rsac: boolean;
  /** Attestation Urssaf : valable, à renouveler bientôt, expirée ou jamais déposée. */
  urssaf: "valide" | "bientot" | "expiree" | "manquante";
  ribDeposited: number | null;
  /** Quiz de formation réussis (sur 5) et meilleure note au simulateur de vente. */
  quizzes: number;
  bestTraining: number | null;
};

/** Facture du dernier relevé : payée, reçue (préparée ou déposée) ou attendue. */
type InvoiceState = "payee" | "preparee_tva" | "deposee_sans_iban" | "attendue";

export type DemoAdvisor = {
  n: number;
  id: string;
  /** « Mathilde R. » */
  nom: string;
  firstName: string;
  /** Code d'inscription donné aux artisans (« MATHILDE-06 »). */
  code: string;
  email: string;
  status: "actif" | "suspendu";
  /** Secteur tenu (ou tenu avant la suspension) et zone de prospection. */
  sector: number;
  zone: string[];
  /** Prospects suivis, visites par semaine, arrivée (jours avant aujourd'hui). */
  followed: number;
  weeklyVisits: number;
  startedDaysAgo: number;
  onboarding: Onboarding;
  invoice: InvoiceState;
};

const zoneOf = (sector: number) => [
  ...(COMMERCIAL_TERRITORIES.find((s) => s.number === sector)?.postalCodes ?? []),
];

const ready: Onboarding = {
  contractDeposited: 90,
  contractSigned: 88,
  rsac: true,
  urssaf: "valide",
  ribDeposited: 86,
  quizzes: 5,
  bestTraining: 17,
};

const advisor = (
  n: number,
  firstName: string,
  initial: string,
  sector: number,
  rest: Pick<
    DemoAdvisor,
    "status" | "followed" | "weeklyVisits" | "startedDaysAgo" | "onboarding" | "invoice"
  >,
): DemoAdvisor => ({
  n,
  id: demoId("80", n),
  nom: `${firstName} ${initial}.`,
  firstName,
  code: `${firstName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()}-06`,
  email: `conseiller${n}@example.test`,
  sector,
  zone: rest.status === "actif" ? zoneOf(sector) : [],
  ...rest,
});

/** Les conseillers fictifs : numéros 1 à 5 actifs (secteurs 1 à 5), numéro 6 suspendu. */
export function demoAdvisors(): DemoAdvisor[] {
  return [
    advisor(1, "Mathilde", "R", 1, {
      status: "actif",
      followed: 148,
      weeklyVisits: 14,
      startedDaysAgo: 96,
      onboarding: ready,
      invoice: "payee",
    }),
    advisor(2, "Bastien", "L", 2, {
      status: "actif",
      followed: 96,
      weeklyVisits: 11,
      startedDaysAgo: 90,
      onboarding: { ...ready, urssaf: "bientot", bestTraining: 15 },
      invoice: "attendue",
    }),
    advisor(3, "Sarah", "D", 3, {
      status: "actif",
      followed: 131,
      weeklyVisits: 12,
      startedDaysAgo: 84,
      onboarding: { ...ready, urssaf: "expiree", bestTraining: 18 },
      invoice: "preparee_tva",
    }),
    advisor(4, "Romain", "P", 4, {
      status: "actif",
      followed: 74,
      weeklyVisits: 9,
      startedDaysAgo: 78,
      // Contrat déposé, pas encore confirmé par l'équipe ; RIB manquant.
      onboarding: {
        ...ready,
        contractDeposited: 6,
        contractSigned: null,
        ribDeposited: null,
        bestTraining: 15,
      },
      invoice: "deposee_sans_iban",
    }),
    // Arrivée il y a trois semaines : elle reprend le secteur de Grasse, formation en cours.
    advisor(5, "Aurélie", "M", 5, {
      status: "actif",
      followed: 38,
      weeklyVisits: 8,
      startedDaysAgo: 20,
      onboarding: {
        contractDeposited: null,
        contractSigned: null,
        rsac: false,
        urssaf: "manquante",
        ribDeposited: null,
        quizzes: 3,
        bestTraining: 11,
      },
      invoice: "attendue",
    }),
    // Ancien conseiller du secteur de Grasse, suspendu : ses primes attendent.
    advisor(6, "Kevin", "T", 5, {
      status: "suspendu",
      followed: 0,
      weeklyVisits: 0,
      startedDaysAgo: 100,
      onboarding: ready,
      invoice: "attendue",
    }),
  ];
}

/** Un conseiller fictif par son identifiant, sinon null. */
export function demoAdvisor(id: string | undefined): DemoAdvisor | null {
  const n = demoNumber("80", id);
  return n === null ? null : (demoAdvisors().find((a) => a.n === n) ?? null);
}

/** Conseillers actifs, par nom (ordre des listes de choix et du pilotage). */
export const demoActiveAdvisors = () =>
  demoAdvisors()
    .filter((a) => a.status === "actif")
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

/**
 * Dates de l'arrivée d'un conseiller (« Bien démarrer »), comparées par l'écran au jour réel :
 * elles partent donc du jour réel, pas du jour de la démonstration.
 */
export function demoOnboardingDates(a: DemoAdvisor, realToday: string = parisToday()) {
  const ago = (days: number | null) => (days === null ? null : addDays(realToday, -days));
  const o = a.onboarding;
  const urssaf =
    o.urssaf === "manquante"
      ? null
      : o.urssaf === "valide"
        ? addDays(realToday, -70)
        : // Valable six mois : fin dans 8 jours (rappel), ou dépassée depuis 4 jours.
          addMonths(addDays(realToday, o.urssaf === "bientot" ? 8 : -4), -6);
  return {
    contrat_depose_le: ago(o.contractDeposited),
    contrat_signe_le: ago(o.contractSigned),
    urssaf_deposee_le: urssaf,
    rib_depose_le: ago(o.ribDeposited),
  };
}

// ---------------------------------------------------------------------------------------------
// Inscriptions d'artisans
// ---------------------------------------------------------------------------------------------

export type DemoSignup = {
  /** Numéro du conseiller. */
  advisor: number;
  /** Numéro de l'artisan du monde commun, null pour un dossier pas (ou plus) validé. */
  artisan: number | null;
  nom: string;
  /** Statut du dossier : valide, brouillon, en_verification, refuse ou suspendu. */
  status: string;
  plan: "base" | "premium" | "entreprise";
  /** Jour de l'inscription, et de la validation du dossier s'il l'a été. */
  signedUpOn: string;
  validatedOn: string | null;
  /** Abonné payant, et jour de son premier paiement. */
  subscribed: boolean;
  firstPaidOn: string | null;
  /** Inscription commencée et laissée en plan depuis plus de 7 jours. */
  stale: boolean;
};

// Dossiers hors du monde commun (jamais validés, ou plus validés) : conseiller, nom, statut,
// inscription (jours avant aujourd'hui), et validation passée s'il y en a eu une.
const EXTRAS: readonly [number, string, string, number, number | null][] = [
  [1, "Façades du Paillon (démo)", "brouillon", 12, null],
  [1, "Élec Vésubie (démo)", "en_verification", 2, null],
  [2, "Plomberie du Cap (démo)", "brouillon", 3, null],
  [2, "Toitures Roya (démo)", "refuse", 15, null],
  [3, "Clim Biot (démo)", "brouillon", 9, null],
  [3, "Carrelage des Remparts (démo)", "en_verification", 1, null],
  // Dossier validé puis suspendu avant la fin du délai : prime annulée.
  [3, "Maçonnerie du Loup (démo)", "suspendu", 66, 60],
  [4, "Peinture Croisette (démo)", "brouillon", 10, null],
  [4, "Menuiserie Estérel (démo)", "brouillon", 14, null],
  [5, "Jardins de Grasse (démo)", "brouillon", 4, null],
  [5, "Plâtrerie de Mougins (démo)", "en_verification", 2, null],
];

/** Premier paiement des abonnés payants, en jours avant aujourd'hui (à tour de rôle). */
const PAID_DAYS_AGO = [34, 9, 38, 5, 31, 12, 36, 7];

/**
 * Inscriptions rattachées à un conseiller. Trois artisans sur quatre du monde commun sont venus
 * par le conseiller de leur secteur (les autres seuls, par la publicité) ; à Grasse, les dossiers
 * validés ce mois-ci sont ceux de la nouvelle conseillère, les plus anciens ceux de son
 * prédécesseur.
 */
export function demoSignups(today: string = demoToday()): DemoSignup[] {
  const month = today.slice(0, 8);
  const signups: DemoSignup[] = [];
  let payers = 0;
  for (const a of demoArtisans(today)) {
    if (a.n % 4 === 0) continue;
    // Graine étalée : des graines voisines donnent sinon des premiers tirages voisins.
    const random = seeded(a.n * 7919);
    const recent = a.validatedOn.startsWith(month);
    const subscribed = !a.trial;
    // Premier paiement : tour à tour il y a plus de 30 jours (prime vérifiée) et ce mois-ci.
    const paidOn = demoDay(-(PAID_DAYS_AGO[payers % PAID_DAYS_AGO.length] ?? 9), today);
    if (subscribed) payers += 1;
    signups.push({
      advisor: a.sector === 5 ? (recent ? 5 : 6) : a.sector,
      artisan: a.n,
      nom: a.name,
      status: "valide",
      plan: a.plan,
      signedUpOn: addDays(a.validatedOn, -(2 + Math.floor(random() * 4))),
      validatedOn: a.validatedOn,
      subscribed,
      // Jamais avant la validation du dossier.
      firstPaidOn: !subscribed ? null : paidOn < a.validatedOn ? a.validatedOn : paidOn,
      stale: false,
    });
  }
  for (const [advisorN, nom, status, daysAgo, validatedDaysAgo] of EXTRAS) {
    signups.push({
      advisor: advisorN,
      artisan: null,
      nom,
      status,
      plan: "base",
      signedUpOn: demoDay(-daysAgo, today),
      validatedOn: validatedDaysAgo === null ? null : demoDay(-validatedDaysAgo, today),
      subscribed: false,
      firstPaidOn: null,
      stale: status === "brouillon" && daysAgo > 7,
    });
  }
  return signups;
}

/** Conseiller qui a inscrit cet artisan du monde commun (numéro de l'artisan), sinon null. */
export function demoAdvisorOfArtisan(artisanN: number): DemoAdvisor | null {
  const signup = demoSignups().find((s) => s.artisan === artisanN);
  return signup ? (demoAdvisors().find((a) => a.n === signup.advisor) ?? null) : null;
}

// ---------------------------------------------------------------------------------------------
// Relevés du 25 et primes
// ---------------------------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");

/** Mois (AAAA-MM) décalé de `months`. */
function shiftMonth(month: string, months: number): string {
  return addMonths(`${month}-01`, months).slice(0, 7);
}

/** Mois des relevés fictifs : le précédent (relevé du 25 paru), et le mois en cours dès le 25. */
export function demoStatementMonths(today: string = demoToday()) {
  const current = today.slice(0, 7);
  const previous = shiftMonth(current, -1);
  const issued = Number(today.slice(8, 10)) >= 25;
  return { current, previous, months: issued ? [previous, current] : [previous] };
}

/** Dernier jour d'un mois (AAAA-MM-JJ). */
const lastDayOf = (month: string) => addDays(`${shiftMonth(month, 1)}-01`, -1);

export type DemoBonus = {
  id: string;
  /** Numéro du conseiller. */
  advisor: number;
  artisan: string;
  kind: CommercialBonusKind;
  amount_cents: number | null;
  status: CommercialBonusStatus;
  validate_after: string;
  validated_at: string | null;
  paid_at: string | null;
  payout_reference: string | null;
  cancel_reason: string | null;
  created_at: string;
};

/** Référence du virement d'un relevé payé. */
const payoutReference = (month: string, advisorN: number) =>
  `VIR-${month.replace("-", "")}-${pad(advisorN)}`;

/**
 * Primes des conseillers, comme les crée la base : une à la validation du dossier, une au premier
 * paiement de l'abonnement, vérifiées 30 jours plus tard (montant du barème annoncé), puis payées
 * avec le relevé du 25 quand la facture du conseiller est réglée. Les primes d'un conseiller
 * suspendu attendent.
 */
export function demoBonuses(today: string = demoToday()): DemoBonus[] {
  const advisors = demoAdvisors();
  const { previous } = demoStatementMonths(today);
  const previousEnd = `${previous}-25`;
  const rates = RECRUITMENT_PUBLISHED_RATES;
  const bonuses: DemoBonus[] = [];
  let extra = 0;
  const add = (
    signup: DemoSignup,
    kind: CommercialBonusKind,
    n: number,
    createdOn: string,
    amount: number,
  ) => {
    const owner = advisors.find((a) => a.n === signup.advisor);
    if (!owner) return;
    const dueOn = addDays(createdOn, DEMO_BONUS_DELAY_DAYS);
    const bonus: DemoBonus = {
      id: demoId("82", n),
      advisor: owner.n,
      artisan: signup.nom,
      kind,
      amount_cents: null,
      status: "en_attente",
      validate_after: demoMorning(dueOn),
      validated_at: null,
      paid_at: null,
      payout_reference: null,
      cancel_reason: null,
      created_at: demoMorning(createdOn),
    };
    if (owner.status === "suspendu") {
      // Une prime annulée par l'équipe au départ du conseiller ; les autres attendent.
      if (bonuses.every((b) => b.advisor !== owner.n)) {
        bonus.status = "annulee";
        bonus.cancel_reason = "Conseiller suspendu avant la fin du délai";
      }
    } else if (dueOn <= today) {
      if (signup.status !== "valide") {
        bonus.status = "annulee";
        bonus.cancel_reason = "Dossier plus validé à la fin du délai";
      } else {
        bonus.status = "validee";
        bonus.amount_cents = amount;
        bonus.validated_at = demoMorning(dueOn, "04:00");
        // Relevé du mois précédent déjà réglé : la prime est payée.
        if (owner.invoice === "payee" && dueOn <= previousEnd) {
          bonus.status = "payee";
          bonus.paid_at = demoMorning(lastDayOf(previous), "10:00");
          bonus.payout_reference = payoutReference(previous, owner.n);
        }
      }
    }
    bonuses.push(bonus);
  };
  for (const signup of demoSignups(today)) {
    if (signup.validatedOn) {
      extra += signup.artisan === null ? 1 : 0;
      add(
        signup,
        "validation",
        signup.artisan ?? 9000 + extra,
        signup.validatedOn,
        rates.validationCents,
      );
    }
    if (signup.firstPaidOn && signup.artisan !== null) {
      add(
        signup,
        "abonnement",
        5000 + signup.artisan,
        signup.firstPaidOn,
        rates.subscriptionCents[signup.plan],
      );
    }
  }
  return bonuses.sort((a, b) => b.created_at.localeCompare(a.created_at) || (a.id < b.id ? -1 : 1));
}

export type DemoStatement = {
  id: string;
  /** Numéro et nom du conseiller. */
  advisor: number;
  commercial: string;
  period_end: string;
  total_cents: number;
  invoice_id: string | null;
  invoice_mode: "preparee" | "deposee" | null;
  invoice_number: string | null;
  total_ttc_cents: number | null;
  paid_at: string | null;
  payout_reference: string | null;
  /** IBAN renseigné ou non : jamais l'IBAN lui-même. */
  has_iban: boolean;
};

/**
 * Relevés d'un mois (AAAA-MM), par nom de conseiller : les primes validées depuis le relevé
 * précédent, la facture (préparée par MENAO ou déposée) et le virement. Aucun relevé pour un mois
 * sans primes validées.
 */
export function demoStatements(month: string, today: string = demoToday()): DemoStatement[] {
  const { current, previous, months } = demoStatementMonths(today);
  if (!months.includes(month)) return [];
  const bonuses = demoBonuses(today);
  const end = `${month}-25`;
  const start = `${shiftMonth(month, -1)}-25`;
  const year = month.slice(0, 4);
  const key = Number(month.replace("-", "")) * 10;
  return demoActiveAdvisors().flatMap((a): DemoStatement[] => {
    const total = bonuses
      .filter((b) => b.advisor === a.n && b.validated_at !== null)
      .filter((b) => {
        const day = (b.validated_at ?? "").slice(0, 10);
        return day <= end && (month === previous || day > start);
      })
      .reduce((sum, b) => sum + (b.amount_cents ?? 0), 0);
    if (total === 0) return [];
    // Relevé tout juste paru (mois en cours) : seule la première facture est déjà prête.
    const state = month === current ? (a.n === 1 ? "preparee" : "attendue") : a.invoice;
    const received = state !== "attendue";
    const prepared = state === "payee" || state === "preparee" || state === "preparee_tva";
    const paid = state === "payee";
    return [
      {
        id: demoId("83", key + a.n),
        advisor: a.n,
        commercial: a.nom,
        period_end: end,
        total_cents: total,
        invoice_id: received ? demoId("84", key + a.n) : null,
        invoice_mode: !received ? null : prepared ? "preparee" : "deposee",
        invoice_number: prepared ? `${a.code.slice(0, 3)}-${year}-${pad(a.n + 2)}` : null,
        // Facture préparée : TVA de 20 % pour un conseiller assujetti, aucune en franchise.
        total_ttc_cents: !prepared
          ? null
          : state === "preparee_tva"
            ? total + Math.round(total * 0.2)
            : total,
        paid_at: paid ? demoMorning(lastDayOf(month), "10:00") : null,
        payout_reference: paid ? payoutReference(month, a.n) : null,
        has_iban: state !== "deposee_sans_iban",
      },
    ];
  });
}
