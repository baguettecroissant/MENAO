import { partnerTotals } from "@menao/core";
import { monthParam } from "../commercial-statements";
import { parsePage } from "../follow-up";
import { recentMonths } from "../lead-targets";
import { REFERRAL_FILTERS, parseReferralFilter } from "../referrals";
import type { AdminViews } from "../views";
import type { AdminInput } from "../views/types";
import { pageOf, shiftDays } from "./argent-common";
import { demoDossiers, type DemoDossier } from "./artisans-dossiers";
import { demoStatementRows } from "./equipe";
import { demoAt, demoId, demoNumber, demoToday, seeded } from "./world";

/**
 * Apporteurs de démonstration (ADR 0423) : parrainages entre artisans fictifs, partenaires et
 * fiche d'un partenaire avec ses commissions. Aucun partenaire réel : noms suffixés « (démo) ».
 */

// ---------------------------------------------------------------------------
// Parrainages
// ---------------------------------------------------------------------------

type ReferralsView = AdminViews["parrainages"];
type ReferralRow = ReferralsView["rows"][number];

/**
 * Mois offert absent (parrainage en attente ou annulé, mois du filleul) : la base rend null et
 * l'écran le prévoit, mais les types générés des fonctions SQL ne connaissent pas les colonnes
 * vides, et une énumération n'a pas de valeur « vide ». Seule entorse au typage du groupe ; les
 * textes absents sont des chaînes vides.
 */
const NO_MONTH = null as never;

const CANCEL_REASONS = [
  "Parrain et filleul à la même adresse",
  "Même gérant que le parrain",
  "Code saisi après l'inscription",
];

/**
 * Parrain d'un dossier : même règle que la fiche d'un artisan (`sponsorOf` de `artisans-fiche`),
 * à garder identique. Un artisan validé sur cinq a été parrainé par un artisan validé avant lui,
 * et un dossier en vérification est recommandé par un artisan validé.
 */
function sponsorOf(d: DemoDossier, world: readonly DemoDossier[]): DemoDossier | null {
  const { n } = d.a;
  if (n === 902) return world[2] ?? null;
  if (d.status !== "valide" || n > 899 || n % 5 !== 2) return null;
  const sponsor = world[(n * 7) % world.length];
  return sponsor && sponsor.a.n !== n && sponsor.a.validatedOn <= d.a.validatedOn ? sponsor : null;
}

/** Statut du parrainage et cadeau de bienvenue d'un filleul, comme sur sa fiche. */
const referralStatus = (filleul: number): ReferralRow["status"] =>
  filleul % 3 === 0 ? "recompense" : filleul % 10 === 7 ? "annule" : "en_attente";
const giftStatus = (filleul: number) => ["envoye", "a_choisir", "a_envoyer"][filleul % 3] ?? "";

/**
 * Parrainages entre dossiers fictifs, le plus récent d'abord : ceux que montrent les fiches du
 * parrain et du filleul. Récompensé : le mois du parrain est posé.
 */
function demoReferrals(): ReferralRow[] {
  const all = demoDossiers();
  const world = all.filter((d) => d.a.n < 900);
  return all
    .flatMap((filleul): ReferralRow[] => {
      const parrain = sponsorOf(filleul, world);
      if (!parrain) return [];
      const { n } = filleul.a;
      const status = referralStatus(n);
      return [
        {
          id: demoId("71", n),
          created_at: filleul.createdAt,
          status,
          // Récompensé au premier paiement du filleul, peu après la validation de son dossier.
          rewarded_at: status === "recompense" ? (filleul.decidedAt ?? filleul.createdAt) : "",
          cancel_reason:
            status === "annule" ? (CANCEL_REASONS[n % CANCEL_REASONS.length] ?? "Abus") : "",
          referrer_id: parrain.a.id,
          referrer: parrain.a.name,
          referred_id: filleul.a.id,
          referred: filleul.a.name,
          referrer_month: status === "recompense" ? "applique" : NO_MONTH,
          // Mois du filleul : parrainages d'avant le 22 octobre 2026 seulement.
          referred_month: NO_MONTH,
          gift: giftStatus(n),
        },
      ];
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
}

/** Parrainages : liste du filtre, pastilles et chiffres clés calculés sur les mêmes lignes. */
export function demoReferralsView({ search }: AdminInput): ReferralsView {
  const filter = parseReferralFilter(search.statut);
  const page = parsePage(search.page);
  const all = demoReferrals();
  const months = all.flatMap((row) => [row.referrer_month, row.referred_month]);
  const count = (status: ReferralRow["status"]) =>
    all.filter((row) => row.status === status).length;
  const summary = {
    en_attente: count("en_attente"),
    recompense: count("recompense"),
    annule: count("annule"),
    mois_poses: months.filter((m) => m === "applique").length,
    mois_en_attente: months.filter((m) => m === "a_appliquer").length,
    cadeaux_a_choisir: all.filter((row) => row.gift === "a_choisir").length,
    cadeaux_a_envoyer: all.filter((row) => row.gift === "a_envoyer").length,
  };
  const counts = {
    tous: all.length,
    en_attente: summary.en_attente,
    recompense: summary.recompense,
    annule: summary.annule,
  };
  const rows = filter === "tous" ? all : all.filter((row) => row.status === filter);
  return {
    filter,
    page,
    total: rows.length,
    summary,
    chips: REFERRAL_FILTERS.map((key) => ({ key, count: counts[key] })),
    rows: pageOf(rows, page),
  };
}

// ---------------------------------------------------------------------------
// Partenaires
// ---------------------------------------------------------------------------

const DAY_MINUTES = 24 * 60;

type PartnersView = AdminViews["partenaires"];
type PartnerView = NonNullable<AdminViews["partenaires-fiche"]>;
type Commission = PartnerView["commissions"][number];

/** Réglages du programme : prime par demande qualifiée, par abonné payant, délai de validation. */
const SETTINGS = {
  montant_demande_centimes: 2000,
  montant_abonne_centimes: 10_000,
  delai_validation_jours: 30,
};

type DemoPartner = {
  nom: string;
  code: string;
  status: PartnerView["partner"]["status"];
  /** Nombre de commissions depuis cinq mois. */
  commissions: number;
  /** Montants négociés (centimes), sinon ceux du programme. */
  demande: number | null;
  abonne: number | null;
  plafond: number | null;
  notes: string | null;
};

/** Les partenaires fictifs, du plus ancien au plus récent (le dernier n'a encore rien apporté). */
const PARTNERS: readonly DemoPartner[] = [
  {
    nom: "Agence Immo Riviera (démo)",
    code: "immo-riviera-demo",
    status: "actif",
    commissions: 64,
    demande: 2500,
    abonne: 15_000,
    plafond: 40,
    notes: "Montants négociés à la signature. Diffuse le lien dans ses mandats de gestion.",
  },
  {
    nom: "Syndic Baie des Anges (démo)",
    code: "syndic-baie-demo",
    status: "actif",
    commissions: 23,
    demande: null,
    abonne: null,
    plafond: null,
    notes: null,
  },
  {
    nom: "Négoce Matériaux Azur (démo)",
    code: "negoce-azur-demo",
    status: "actif",
    commissions: 31,
    demande: null,
    abonne: null,
    plafond: null,
    notes: "Affiche le lien d'inscription des pros à son comptoir.",
  },
  {
    nom: "Courtier Travaux 06 (démo)",
    code: "courtier-06-demo",
    status: "actif",
    commissions: 12,
    demande: null,
    abonne: null,
    plafond: 20,
    notes: null,
  },
  {
    nom: "Atelier d'architecture Mora (démo)",
    code: "archi-mora-demo",
    status: "actif",
    commissions: 8,
    demande: null,
    abonne: null,
    plafond: null,
    notes: null,
  },
  {
    nom: "Assurances du Cap (démo)",
    code: "assurances-cap-demo",
    status: "actif",
    commissions: 17,
    demande: null,
    abonne: null,
    plafond: null,
    notes: null,
  },
  {
    nom: "Diagnostics Côte d'Azur (démo)",
    code: "diag-azur-demo",
    status: "suspendu",
    commissions: 5,
    demande: null,
    abonne: null,
    plafond: null,
    notes: "Suspendu le temps de vérifier des demandes signalées par des artisans.",
  },
  {
    nom: "Cuisines Leroy (démo)",
    code: "cuisines-leroy-demo",
    status: "actif",
    commissions: 0,
    demande: null,
    abonne: null,
    plafond: null,
    notes: null,
  },
];

/**
 * Commissions du partenaire n° `n`, la plus récente d'abord, étalées sur cinq mois (instants
 * relatifs à maintenant) : en attente pendant le délai de validation (quelques-unes « à
 * vérifier »), validées ensuite, payées par virement après deux mois, et quelques-unes annulées.
 */
function demoCommissions(partner: DemoPartner, n: number): Commission[] {
  const random = seeded(720 + n);
  const delay = SETTINGS.delai_validation_jours;
  return Array.from({ length: partner.commissions }, (_, i): Commission => {
    const age = Math.floor((i * 150) / partner.commissions) + Math.floor(random() * 2);
    const kind = random() < 0.16 ? "abonne_payant" : "demande_qualifiee";
    const luck = random();
    const created = demoAt(-(age * DAY_MINUTES + 30 + Math.floor(random() * 600)));
    const status =
      luck < 0.08 ? "annulee" : age < delay ? "en_attente" : age < 2 * delay ? "validee" : "payee";
    const validated = shiftDays(created, delay);
    const paid = shiftDays(validated, 6 + (i % 5));
    return {
      id: demoId("73", n * 1000 + i + 1),
      created_at: created,
      kind,
      amount_cents:
        kind === "abonne_payant"
          ? (partner.abonne ?? SETTINGS.montant_abonne_centimes)
          : (partner.demande ?? SETTINGS.montant_demande_centimes),
      status,
      review_reason:
        status === "en_attente" && luck > 0.86
          ? "Téléphone utilisé par un autre compte client"
          : null,
      validate_after: validated,
      validated_at: status === "validee" || status === "payee" ? validated : null,
      paid_at: status === "payee" ? paid : null,
      payout_reference: status === "payee" ? `VIR-DEMO-${paid.slice(0, 7)}` : null,
      cancel_reason:
        status === "annulee"
          ? luck < 0.04
            ? "Signalée par l'artisan : client injoignable"
            : "Doublon d'une demande déjà attribuée"
          : null,
    };
  }).sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
}

/** Chiffres d'un partenaire tirés de ses commissions : attributions, entonnoir, à vérifier. */
function partnerFigures(commissions: readonly Commission[], n: number) {
  const kept = commissions.filter((c) => c.status !== "annulee");
  const requests = commissions.filter((c) => c.kind === "demande_qualifiee").length;
  const subscribers = commissions.filter((c) => c.kind === "abonne_payant").length;
  // Toutes les demandes attribuées ne deviennent pas qualifiées, ni tous les inscrits payants.
  const projects = requests + Math.round(requests * 0.6);
  const artisans = commissions.length ? subscribers + Math.round(subscribers * 1.5) + (n % 3) : 0;
  const accepted = Math.round(projects * 0.72);
  const contact = Math.min(accepted, requests);
  const toReview = commissions.filter(
    (c) => c.status === "en_attente" && c.review_reason !== null,
  ).length;
  return {
    projects,
    artisans,
    qualified: kept.filter((c) => c.kind === "demande_qualifiee").length,
    paying: kept.filter((c) => c.kind === "abonne_payant").length,
    toReview,
    funnel: {
      demandes: projects,
      envoyees: Math.round(projects * 0.9),
      acceptees: accepted,
      contact,
      signees: Math.round(contact * 0.4),
      a_verifier: toReview,
    },
  };
}

/** Programme Partenaires : liste (le plus récent d'abord), chiffres clés et réglages. */
export function demoPartnersView({ search }: AdminInput): PartnersView {
  const page = parsePage(search.page);
  const partners = PARTNERS.map((partner, index) => {
    const n = index + 1;
    const commissions = demoCommissions(partner, n);
    const figures = partnerFigures(commissions, n);
    const totals = partnerTotals(commissions);
    return {
      toReview: figures.toReview,
      row: {
        id: demoId("72", n),
        nom: partner.nom,
        code: partner.code,
        status: partner.status,
        projects: figures.projects,
        qualified: figures.qualified,
        artisans: figures.artisans,
        paying: figures.paying,
        pending_cents: totals.en_attente.cents,
        validated_cents: totals.validee.cents,
        paid_cents: totals.payee.cents,
      },
    };
  }).reverse();
  return {
    page,
    total: partners.length,
    toReview: partners.reduce((sum, p) => sum + p.toReview, 0),
    settings: SETTINGS,
    partners: pageOf(partners, page).map((p) => p.row),
  };
}

/** « À verser » : relevés des conseillers et commissions des partenaires, sans rien inventer de plus. */
export function demoPayoutsView({ search }: AdminInput): AdminViews["a-verser"] {
  const today = demoToday();
  const month = monthParam(search.mois);
  const { partners, toReview } = demoPartnersView({ search: {} });
  return {
    month,
    months: recentMonths(today).map((first) => first.slice(0, 7)),
    statements: demoStatementRows(month, today),
    toReview,
    partners: partners
      .filter((p) => p.pending_cents > 0 || p.validated_cents > 0)
      .map(({ id, nom, pending_cents, validated_cents }) => ({
        id,
        nom,
        pending_cents,
        validated_cents,
      })),
  };
}

/** Fiche d'un partenaire fictif ; null si l'identifiant n'est pas le sien. */
export function demoPartnerView({ id, search }: AdminInput): AdminViews["partenaires-fiche"] {
  const n = demoNumber("72", id);
  const partner = n === null ? undefined : PARTNERS[n - 1];
  if (n === null || !partner) return null;
  const page = parsePage(search.page);
  const commissions = demoCommissions(partner, n);
  const figures = partnerFigures(commissions, n);
  return {
    page,
    funnel: figures.funnel,
    projects: figures.projects,
    artisans: figures.artisans,
    commissionCount: commissions.length,
    totals: partnerTotals(commissions),
    payableIds: commissions.filter((c) => c.status === "validee").map((c) => c.id),
    partner: {
      id: demoId("72", n),
      code: partner.code,
      nom: partner.nom,
      siret: `000000${String(20_000_000 + n * 13)}`,
      status: partner.status,
      contact_email: `partenaire${n}@example.test`,
      contact_phone: `+3360000${String(3000 + n)}`,
      plafond_demandes_mois: partner.plafond,
      montant_demande_centimes: partner.demande,
      montant_abonne_centimes: partner.abonne,
      notes: partner.notes,
      // Ni page publique ni espace partenaire : leurs liens ne mèneraient nulle part.
      page_publique: false,
      page_message: null,
      dashboard_token: null,
    },
    commissions: pageOf(commissions, page),
  };
}
