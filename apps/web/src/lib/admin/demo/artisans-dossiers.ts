import { COMMERCIAL_SECTORS, parisToday, spotCheckPeriod, spotCheckTarget } from "@menao/core";
import type { Database } from "@menao/db";
import type { AdminViews } from "../views";
import { demoStaff } from "./suivi-monde";
import { demoArtisans, demoAt, demoDay, demoId, demoNumber, type DemoArtisan } from "./world";

/**
 * Dossiers artisans du mode démonstration (ADR 0423) : les artisans validés du monde fictif, plus
 * quelques dossiers en vérification, refusés, suspendus, radiés et des inscriptions en cours
 * (numéros à partir de 900). Les listes, la fiche et la rubrique « Conformité » lisent toutes ce
 * même fichier : un document en attente sur une fiche est aussi dans les renouvellements.
 *
 * Identifiants : dossiers `a1` (artisans du monde commun, puis 901 à 947), documents `a2`,
 * certifications `a3`, contrôles aléatoires `a4`, décisions `a5`, qualifications RGE `a6`,
 * réalisations `a7`. L'équipe qui vérifie est celle du suivi (`f8`), les conseillers ceux du groupe
 * « équipe » (`80`) ; le compte d'un artisan porte l'identifiant de son dossier.
 */

export type DemoStatus = Database["public"]["Enums"]["artisan_status"];
export type DemoDocType = Database["public"]["Enums"]["document_type"];
type CertificationType = Database["public"]["Enums"]["certification_type"];
type Fiche = NonNullable<AdminViews["artisans-fiche"]>;
export type DemoDocument = Fiche["documents"][number];
export type DemoCertification = Fiche["certifications"][number];
export type DemoRge = Fiche["rge"][number];

export const DEMO_DOC_TYPES: DemoDocType[] = ["kbis", "decennale", "rc_pro", "identite", "urssaf"];

/**
 * Situation d'un document du dossier : validé, en attente, refusé, manquant, renouvellement déposé
 * (l'ancien arrive à échéance), échéance sous 30 jours, sous 7 jours, expiré, ou validé avec une
 * version précédente remplacée.
 */
type DocCase =
  | "valide"
  | "attente"
  | "refuse"
  | "manquant"
  | "renouvellement"
  | "bientot"
  | "urgent"
  | "expire"
  | "historique";

/** Abonnement du dossier : statut Stripe, ou null sans abonnement. */
type DemoSubscription = "trialing" | "active" | "past_due" | "unpaid" | "canceled" | "incomplete";

export type DemoDossier = {
  a: DemoArtisan;
  status: DemoStatus;
  docs: Record<DemoDocType, DocCase>;
  /** Création du compte, envoi du dossier et dernière décision de l'équipe (instants ISO). */
  createdAt: string;
  submittedAt: string | null;
  decidedAt: string | null;
  suspensionReason: "documents_expires" | "decision_admin" | "plaintes" | null;
  /** Message de la décision (refus, complément) ou motif de la radiation. */
  note: string | null;
  apeEligible: boolean;
  sirene: "active" | "fermee" | "non_verifie";
  decennaleExempt: boolean;
  charter: boolean;
  subscription: DemoSubscription | null;
  /** Inscription en cours (ADR 0219, 0376) : où elle en est, ce qui manque, relances envoyées. */
  stalled: { etat: string; manque: string[]; since: string; relances: number } | null;
  /** Inscription préparée par un conseiller (ADR 0395). */
  prepared: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Jour à `days` jours du jour réel : les écrans comparent les échéances au jour réel. */
export const demoRealDay = (days: number) => demoDay(days, parisToday());

/** Instant d'un jour fictif à une heure donnée, jamais dans l'avenir (le monde va jusqu'au 16). */
export function demoStamp(day: string, hour = 10, minute = 0): string {
  const iso = `${day}T${pad(hour)}:${pad(minute)}:00.000Z`;
  const limit = demoAt(-45);
  return iso < limit ? iso : limit;
}

/** Membres de l'équipe fictive (celle du groupe « suivi ») qui vérifient les dossiers. */
const demoReviewers = () =>
  demoStaff().filter((member) => member.role === "admin" || member.role === "support");

/** Membre de l'équipe qui a traité le dossier n° `n` (toujours le même pour un dossier). */
export function demoReviewer(n: number): string {
  const reviewers = demoReviewers();
  return reviewers[n % reviewers.length]?.id ?? demoId("f8", 1);
}

/** Auteurs possibles d'une décision, par identifiant (historique de la fiche). */
export const demoReviewerNames = (): Record<string, string | null> =>
  Object.fromEntries(demoReviewers().map((member) => [member.id, member.name]));

export const demoReviewerName = (id: string | null) =>
  demoStaff().find((member) => member.id === id)?.name ?? null;

/** Dossier d'un artisan validé du monde fictif. */
function worldDossier(a: DemoArtisan): DemoDossier {
  const { n } = a;
  // Paysagiste seul : métiers déclarés « non soumis » à la décennale, une fois sur deux (ADR 0116).
  const exempt = n % 2 === 0 && a.tradeCodes.every((code) => code === "paysagiste");
  const decidedAt = demoStamp(a.validatedOn, 10, n % 60);
  return {
    a,
    status: "valide",
    docs: {
      kbis: "valide",
      decennale: exempt
        ? "manquant"
        : n % 23 === 3
          ? "renouvellement"
          : n % 7 === 1
            ? "historique"
            : "valide",
      rc_pro: n % 13 === 5 ? "bientot" : "valide",
      identite: n % 41 === 9 ? "expire" : "valide",
      urssaf:
        n % 37 === 6
          ? "renouvellement"
          : n % 17 === 2
            ? "urgent"
            : n % 31 === 4
              ? "expire"
              : "valide",
    },
    createdAt: demoStamp(demoDay(-6, a.validatedOn), 9, n % 60),
    submittedAt: demoStamp(demoDay(-3, a.validatedOn), 16, n % 60),
    decidedAt,
    suspensionReason: null,
    note: null,
    apeEligible: true,
    sirene: "active",
    decennaleExempt: exempt,
    charter: true,
    subscription: a.trial ? "trialing" : "active",
    // Validé mais pas encore visible : il manque les paiements (Stripe Connect), ADR 0219.
    stalled: a.visible
      ? null
      : {
          etat: "activation",
          manque: ["paiements"],
          since: decidedAt,
          relances: Math.min(
            3,
            Math.floor((Date.now() - Date.parse(decidedAt)) / (4 * 86_400_000)),
          ),
        },
    // Inscription préparée par le conseiller du secteur, pour un artisan sur trois venu par lui.
    prepared: n % 3 === 1,
  };
}

type ExtraSpec = {
  n: number;
  company: string;
  trades: string[];
  sector: number;
  plan: DemoArtisan["plan"];
  status: DemoStatus;
  /** Jours depuis la création du compte, heures depuis l'envoi et depuis la décision. */
  createdDays: number;
  submittedHours?: number;
  decidedHours?: number;
  docs?: Partial<Record<DemoDocType, DocCase>>;
  /** Situation des documents non cités dans `docs`. */
  otherDocs?: DocCase;
  suspensionReason?: DemoDossier["suspensionReason"];
  note?: string;
  apeEligible?: boolean;
  sirene?: DemoDossier["sirene"];
  decennaleExempt?: boolean;
  charter?: boolean;
  subscription?: DemoSubscription | null;
  stalled?: { etat: string; manque: string[]; relances: number };
  prepared?: boolean;
};

/** Dossiers hors du monde fictif des artisans validés : chaque statut et chaque alerte y figure. */
const EXTRAS: ExtraSpec[] = [
  // En vérification, du plus ancien envoi au plus récent.
  {
    n: 901,
    company: "Atelier Bois Vallauris",
    trades: ["menuisier"],
    sector: 4,
    plan: "premium",
    status: "en_verification",
    createdDays: 5,
    submittedHours: 74,
    otherDocs: "attente",
    prepared: true,
  },
  {
    n: 902,
    company: "Élec Promenade",
    trades: ["electricien"],
    sector: 1,
    plan: "base",
    status: "en_verification",
    createdDays: 4,
    submittedHours: 51,
    docs: { kbis: "valide", identite: "valide" },
    otherDocs: "attente",
  },
  {
    n: 903,
    company: "Plomberie du Fort",
    trades: ["plombier"],
    sector: 3,
    plan: "base",
    status: "en_verification",
    createdDays: 3,
    submittedHours: 30,
    otherDocs: "valide",
  },
  {
    n: 904,
    company: "Maçonnerie Estérel",
    trades: ["macon"],
    sector: 5,
    plan: "entreprise",
    status: "en_verification",
    createdDays: 6,
    submittedHours: 22,
    docs: { decennale: "refuse" },
    otherDocs: "valide",
  },
  {
    n: 905,
    company: "Peinture Garavan",
    trades: ["peintre"],
    sector: 2,
    plan: "base",
    status: "en_verification",
    createdDays: 3,
    submittedHours: 46,
    docs: { kbis: "valide", identite: "valide" },
    otherDocs: "manquant",
    // Inscription progressive (ADR 0376) : dossier envoyé, attestations encore attendues.
    stalled: { etat: "attestations", manque: ["decennale", "rc_pro", "urssaf"], relances: 1 },
  },
  {
    n: 906,
    company: "Jardins de Cimiez",
    trades: ["paysagiste"],
    sector: 1,
    plan: "base",
    status: "en_verification",
    createdDays: 1,
    submittedHours: 9,
    docs: { decennale: "manquant", urssaf: "manquant" },
    otherDocs: "attente",
    decennaleExempt: true,
    apeEligible: false,
    sirene: "non_verifie",
    subscription: null,
    stalled: { etat: "attestations", manque: ["urssaf"], relances: 0 },
  },
  {
    n: 907,
    company: "Toitures Croisette",
    trades: ["couvreur", "macon"],
    sector: 4,
    plan: "premium",
    status: "en_verification",
    createdDays: 1,
    submittedHours: 3,
    otherDocs: "attente",
    sirene: "fermee",
  },
  // Refusés.
  {
    n: 911,
    company: "Carrelage Paillon",
    trades: ["carreleur"],
    sector: 1,
    plan: "base",
    status: "refuse",
    createdDays: 15,
    submittedHours: 14 * 24,
    decidedHours: 12 * 24,
    docs: { kbis: "refuse" },
    otherDocs: "valide",
    note: "Entreprise radiée du registre du commerce : le dossier ne peut pas être validé.",
    sirene: "fermee",
    subscription: "canceled",
  },
  {
    n: 912,
    company: "Plâtrerie Siagne",
    trades: ["plaquiste"],
    sector: 5,
    plan: "base",
    status: "refuse",
    createdDays: 24,
    submittedHours: 22 * 24,
    decidedHours: 20 * 24,
    docs: { decennale: "refuse" },
    otherDocs: "valide",
    note: "Attestation décennale au nom d'une autre société, sans réponse à nos demandes.",
    subscription: "canceled",
  },
  {
    n: 913,
    company: "Clim Lérins",
    trades: ["climaticien"],
    sector: 4,
    plan: "premium",
    status: "refuse",
    createdDays: 36,
    submittedHours: 35 * 24,
    decidedHours: 33 * 24,
    otherDocs: "valide",
    note: "Activité principale hors bâtiment (code APE non éligible).",
    apeEligible: false,
    subscription: null,
  },
  {
    n: 914,
    company: "Élec Baous",
    trades: ["electricien"],
    sector: 3,
    plan: "base",
    status: "refuse",
    createdDays: 45,
    submittedHours: 43 * 24,
    decidedHours: 41 * 24,
    docs: { identite: "refuse", urssaf: "manquant" },
    otherDocs: "valide",
    note: "Pièce d'identité illisible et attestation URSSAF jamais déposée, malgré deux demandes de complément.",
    subscription: "incomplete",
  },
  // Suspendus : un motif chacun.
  {
    n: 921,
    company: "Couverture Mercantour",
    trades: ["couvreur"],
    sector: 1,
    plan: "premium",
    status: "suspendu",
    createdDays: 62,
    submittedHours: 60 * 24,
    decidedHours: 58 * 24,
    docs: { decennale: "expire" },
    otherDocs: "valide",
    suspensionReason: "documents_expires",
    subscription: "active",
  },
  {
    n: 922,
    company: "Bâti Vésubie",
    trades: ["macon"],
    sector: 1,
    plan: "base",
    status: "suspendu",
    createdDays: 70,
    submittedHours: 68 * 24,
    decidedHours: 66 * 24,
    docs: { rc_pro: "renouvellement" },
    otherDocs: "valide",
    suspensionReason: "decision_admin",
    subscription: "past_due",
  },
  {
    n: 923,
    company: "Peinture Carnot",
    trades: ["peintre"],
    sector: 4,
    plan: "base",
    status: "suspendu",
    createdDays: 75,
    submittedHours: 73 * 24,
    decidedHours: 71 * 24,
    otherDocs: "valide",
    suspensionReason: "plaintes",
    subscription: "active",
  },
  // Radiés.
  {
    n: 931,
    company: "Rénov Express Var",
    trades: ["plaquiste", "peintre"],
    sector: 3,
    plan: "base",
    status: "radie",
    createdDays: 80,
    submittedHours: 78 * 24,
    decidedHours: 76 * 24,
    docs: { decennale: "refuse" },
    otherDocs: "valide",
    note: "Fausse attestation d'assurance décennale, confirmée par l'assureur.",
    subscription: "canceled",
  },
  {
    n: 932,
    company: "Plomberie Roya",
    trades: ["plombier"],
    sector: 2,
    plan: "base",
    status: "radie",
    createdDays: 85,
    submittedHours: 83 * 24,
    decidedHours: 81 * 24,
    otherDocs: "valide",
    note: "Cessation d'activité déclarée par l'entreprise.",
    subscription: "unpaid",
  },
  // Inscriptions en cours (brouillons) : dossier pas encore envoyé ou compléments demandés.
  {
    n: 941,
    company: "Élec Saint-Roch",
    trades: ["electricien"],
    sector: 1,
    plan: "base",
    status: "brouillon",
    createdDays: 1,
    otherDocs: "manquant",
    charter: false,
    subscription: null,
    stalled: {
      etat: "dossier",
      manque: ["metiers", "zone", "charte", "documents", "profil", "paiements", "formule"],
      relances: 0,
    },
  },
  {
    n: 942,
    company: "Chauffage Mougins",
    trades: ["plombier"],
    sector: 5,
    plan: "premium",
    status: "brouillon",
    createdDays: 4,
    docs: { kbis: "attente" },
    otherDocs: "manquant",
    subscription: null,
    stalled: { etat: "dossier", manque: ["documents", "paiements"], relances: 1 },
    prepared: true,
  },
  {
    n: 943,
    company: "Carrelage Biot",
    trades: ["carreleur"],
    sector: 3,
    plan: "base",
    status: "brouillon",
    createdDays: 9,
    otherDocs: "manquant",
    charter: false,
    stalled: { etat: "dossier", manque: ["charte", "documents"], relances: 2 },
  },
  {
    n: 944,
    company: "Façades du Cannet",
    trades: ["peintre", "plaquiste"],
    sector: 4,
    plan: "base",
    status: "brouillon",
    createdDays: 11,
    submittedHours: 9 * 24,
    decidedHours: 6 * 24,
    docs: { identite: "refuse" },
    otherDocs: "valide",
    note: "Merci de déposer une pièce d'identité lisible, recto et verso.",
    stalled: { etat: "complement", manque: ["documents"], relances: 1 },
  },
  {
    n: 945,
    company: "Menuiserie Turbie",
    trades: ["menuisier"],
    sector: 2,
    plan: "entreprise",
    status: "brouillon",
    createdDays: 2,
    otherDocs: "attente",
    stalled: { etat: "dossier", manque: [], relances: 0 },
  },
  {
    n: 946,
    company: "Paysages de Valbonne",
    trades: ["paysagiste"],
    sector: 5,
    plan: "base",
    status: "brouillon",
    createdDays: 15,
    docs: { kbis: "attente", identite: "attente" },
    otherDocs: "manquant",
    decennaleExempt: true,
    subscription: null,
    stalled: { etat: "dossier", manque: ["zone", "profil", "formule"], relances: 3 },
  },
  {
    n: 947,
    company: "Maçonnerie Tinée",
    trades: ["macon"],
    sector: 1,
    plan: "base",
    status: "brouillon",
    createdDays: 26,
    submittedHours: 24 * 24,
    decidedHours: 21 * 24,
    docs: { decennale: "refuse" },
    otherDocs: "valide",
    note: "L'attestation décennale ne mentionne pas la maçonnerie : merci d'en déposer une à jour.",
    stalled: { etat: "complement", manque: ["documents", "profil"], relances: 3 },
  },
];

const EXTRA_FIRST_NAMES = ["Bruno", "Sarah", "Mehdi", "Laura", "Victor", "Amel", "Rémi", "Chloé"];
const EXTRA_INITIALS = "CFHNSV";

function extraDossier(spec: ExtraSpec, today: string): DemoDossier {
  const { n } = spec;
  const sector = COMMERCIAL_SECTORS.find((s) => s.number === spec.sector) ?? COMMERCIAL_SECTORS[0];
  const first = EXTRA_FIRST_NAMES[n % EXTRA_FIRST_NAMES.length] ?? "Bruno";
  const initial = EXTRA_INITIALS[n % EXTRA_INITIALS.length] ?? "C";
  const hoursAgo = (hours: number | undefined) =>
    hours === undefined ? null : demoAt(-hours * 60 - (n % 50));
  const createdAt = demoAt(-spec.createdDays * 24 * 60 - (n % 50));
  const submittedAt = hoursAgo(spec.submittedHours);
  const decidedAt = hoursAgo(spec.decidedHours);
  const other = spec.otherDocs ?? "valide";
  const docCase = (type: DemoDocType) => spec.docs?.[type] ?? other;
  return {
    a: {
      n,
      id: demoId("a1", n),
      name: `${spec.company} ${n} (démo)`,
      manager: `${first} ${initial}.`,
      email: `artisan${n}@example.test`,
      phone: `+3360000${String(1000 + n)}`,
      siret: `000000${String(10000000 + n * 17)}`,
      tradeCodes: spec.trades,
      sector: spec.sector,
      sectorName: sector?.name ?? "Nice",
      city: sector?.name.split(" – ")[0] ?? "Nice",
      postalCode: sector?.postalCodes[0] ?? "06000",
      plan: spec.plan,
      trial: true,
      trialEnd: demoDay(45, today),
      // Dossiers autrefois validés (suspendus, radiés) : jour de leur validation.
      validatedOn: (decidedAt ?? createdAt).slice(0, 10),
      received: 0,
      target: 4,
      paused: false,
      visible: false,
      zone: {
        mode: "rayon",
        radiusKm: 20,
        lat: null,
        lng: null,
        communes: [],
        departements: [],
        regions: [],
      },
    },
    status: spec.status,
    docs: {
      kbis: docCase("kbis"),
      decennale: docCase("decennale"),
      rc_pro: docCase("rc_pro"),
      identite: docCase("identite"),
      urssaf: docCase("urssaf"),
    },
    createdAt,
    submittedAt,
    decidedAt,
    suspensionReason: spec.suspensionReason ?? null,
    note: spec.note ?? null,
    apeEligible: spec.apeEligible ?? true,
    sirene: spec.sirene ?? "active",
    decennaleExempt: spec.decennaleExempt ?? false,
    charter: spec.charter ?? true,
    subscription: spec.subscription === undefined ? "trialing" : spec.subscription,
    stalled: spec.stalled
      ? {
          ...spec.stalled,
          // Brouillon : depuis la création ou la demande de complément ; attestations : l'envoi.
          since:
            spec.stalled.etat === "attestations"
              ? (submittedAt ?? createdAt)
              : (decidedAt ?? createdAt),
        }
      : null,
    prepared: spec.prepared ?? false,
  };
}

/** Tous les dossiers de la démonstration : artisans validés du monde fictif, puis les autres. */
export function demoDossiers(today?: string): DemoDossier[] {
  const artisans = demoArtisans(today);
  const day = today ?? demoDay(0);
  return [...artisans.map(worldDossier), ...EXTRAS.map((spec) => extraDossier(spec, day))];
}

/** Un dossier par l'identifiant de son artisan, sinon null. */
export function demoDossier(id: string | undefined): DemoDossier | null {
  const n = demoNumber("a1", id);
  return n === null ? null : (demoDossiers().find((d) => d.a.n === n) ?? null);
}

const INSURERS = [
  "Assurances du Midi (démo)",
  "Mutuelle des Bâtisseurs (démo)",
  "Sud Garantie (démo)",
];
const REFUSALS: Record<DemoDocType, string> = {
  kbis: "Extrait de plus de trois mois : merci d'en déposer un récent.",
  decennale:
    "Attestation illisible : les dates de validité et les métiers couverts n'apparaissent pas.",
  rc_pro: "Attestation au nom d'une autre entreprise.",
  identite: "Photo floue : la pièce n'est pas lisible.",
  urssaf: "Attestation de plus de six mois.",
};

/**
 * Documents d'un dossier, d'après la situation de chacun. Aucun fichier derrière : les chemins sont
 * fictifs et la fiche ne donne aucune adresse de téléchargement.
 */
export function demoDocuments(d: DemoDossier): DemoDocument[] {
  const { a } = d;
  const { n } = a;
  const rows: DemoDocument[] = [];
  const deposited = d.submittedAt ?? d.createdAt;
  const depositDay = deposited.slice(0, 10);
  const decided = d.decidedAt ?? demoAt(-20 * 60);
  const reviewer = demoReviewer(n);
  const insurer = INSURERS[n % INSURERS.length] ?? "Assurances du Midi (démo)";
  // Deux métiers déclarés, un seul couvert par la décennale (dossiers impairs) : alerte ADR 0116.
  const covered = a.tradeCodes.length > 1 && n % 2 === 1 ? a.tradeCodes.slice(0, 1) : a.tradeCodes;
  const identityPiece =
    n % 7 === 0 ? "passeport" : n % 11 === 0 ? "titre_sejour" : "carte_identite";

  const add = (
    type: DemoDocType,
    status: DemoDocument["status"],
    fields: Partial<DemoDocument> = {},
  ) => {
    const index = rows.length + 1;
    const settled = status !== "en_attente";
    rows.push({
      id: demoId("a2", n * 10 + index),
      type,
      source: "depot",
      storage_path: `demo/${n}/${type}-${index}.pdf`,
      mime_type: "application/pdf",
      piece: null,
      verso_path: null,
      verso_mime_type: null,
      partage_stripe: false,
      status,
      created_at: deposited,
      date_emission: null,
      date_fin: null,
      numero: null,
      assureur: null,
      couverture: null,
      covered_trades: null,
      refusal_reason: null,
      verified_at: settled ? decided : null,
      verified_by: settled ? reviewer : null,
      ...fields,
    });
  };

  /** Ce que l'artisan a saisi pour ce type de document, valable jusqu'à `end` (jour réel + n). */
  const entered = (type: DemoDocType, end: number): Partial<DemoDocument> => {
    switch (type) {
      case "kbis":
        return { date_emission: demoDay(-20, depositDay) };
      case "decennale":
        return {
          assureur: insurer,
          numero: `DEC-${100000 + n * 7}`,
          date_fin: demoRealDay(end),
          couverture: "France métropolitaine",
          covered_trades: covered,
        };
      case "rc_pro":
        return {
          assureur: insurer,
          numero: `RCP-${200000 + n * 3}`,
          date_fin: demoRealDay(end),
          couverture: "Dommages corporels, matériels et immatériels",
        };
      case "identite":
        return {
          piece: identityPiece,
          mime_type: "image/jpeg",
          storage_path: `demo/${n}/identite-recto-${rows.length + 1}.jpg`,
          // Carte d'identité et titre de séjour : recto et verso (ADR 0378).
          ...(identityPiece === "passeport"
            ? {}
            : {
                verso_path: `demo/${n}/identite-verso-${rows.length + 1}.jpg`,
                verso_mime_type: "image/jpeg",
              }),
          partage_stripe: n % 4 !== 0,
          date_fin: demoRealDay(end),
        };
      case "urssaf":
        // Attestation valable six mois après son émission (ADR 0115).
        return {
          date_emission: demoRealDay(end - 182),
          numero: `DEMO${String(n * 7919).padStart(11, "0")}`,
          date_fin: demoRealDay(end),
        };
    }
  };
  /** Fin de validité ordinaire, en jours à partir d'aujourd'hui. */
  const usualEnd = (type: DemoDocType) =>
    type === "decennale"
      ? 120 + ((n * 13) % 240)
      : type === "rc_pro"
        ? 90 + ((n * 11) % 270)
        : type === "identite"
          ? 700 + ((n * 37) % 2000)
          : 110 + (n % 55);

  for (const type of DEMO_DOC_TYPES) {
    const state = d.docs[type];
    const usual = usualEnd(type);
    if (state === "manquant") continue;
    if (type === "kbis" && state === "valide" && n % 2 === 1) {
      // Fiche de vérification générée d'après le registre, à la place du Kbis (ADR 0217).
      add("kbis", "valide", {
        source: "registre",
        storage_path: `demo/${n}/fiche-registre.pdf`,
        date_emission: depositDay,
        verified_at: deposited,
        verified_by: null,
      });
      continue;
    }
    if (state === "attente") add(type, "en_attente", entered(type, usual));
    else if (state === "refuse") {
      add(type, "refuse", { ...entered(type, usual), refusal_reason: REFUSALS[type] });
    } else if (state === "bientot") add(type, "valide", entered(type, 12 + (n % 15)));
    else if (state === "urgent") add(type, "valide", entered(type, 2 + (n % 5)));
    else if (state === "expire") add(type, "valide", entered(type, -(2 + (n % 6))));
    else if (state === "renouvellement") {
      const end = 9 + (n % 10);
      add(type, "valide", entered(type, end));
      add(type, "en_attente", {
        ...entered(type, type === "urssaf" ? 175 : end + 365),
        created_at: demoAt(-(180 + ((n * 53) % 2400))),
      });
    } else if (state === "historique") {
      // Première version remplacée avant la validation du dossier.
      add(type, "remplace", {
        ...entered(type, -20),
        created_at: demoStamp(demoDay(-1, depositDay), 11, n % 60),
      });
      add(type, "valide", entered(type, usual));
    } else add(type, "valide", entered(type, usual));
  }
  return rows;
}

/**
 * État du document de chaque type, pour les pastilles de la liste des dossiers : en attente s'il y
 * en a un à vérifier, sinon celui du dernier dépôt, null s'il manque.
 */
export function demoDocStates(d: DemoDossier): { type: DemoDocType; state: string | null }[] {
  const documents = demoDocuments(d).filter((doc) => doc.status !== "remplace");
  return DEMO_DOC_TYPES.map((type) => {
    const rows = documents.filter((doc) => doc.type === type);
    const pending = rows.find((doc) => doc.status === "en_attente");
    return { type, state: (pending ?? rows.at(-1))?.status ?? null };
  });
}

const QUALIBAT_TRADES = ["macon", "couvreur", "plaquiste", "menuisier"];

/** Certifications déclarées par l'artisan, selon ses métiers (aucune pour un brouillon). */
export function demoCertifications(d: DemoDossier): DemoCertification[] {
  const { n } = d.a;
  if (d.status === "brouillon") return [];
  const types: CertificationType[] = [];
  for (const trade of d.a.tradeCodes) {
    if (trade === "electricien" && n % 2 === 0) types.push("qualifelec");
    // Plombier / chauffagiste (F-272) : une partie installe des pompes à chaleur.
    if (trade === "plombier" && n % 2 === 1) types.push("qualipac");
    if (trade === "plombier" && n % 6 === 1) types.push("rge");
    if (trade === "climaticien" && n % 2 === 1) types.push("rge");
    if (QUALIBAT_TRADES.includes(trade) && n % 3 === 0) types.push("qualibat");
  }
  const validated = d.status === "valide" || d.status === "suspendu" || d.status === "radie";
  return [...new Set(types)].map((type, index) => ({
    id: demoId("a3", n * 10 + index + 1),
    type,
    numero: `${type.slice(0, 2).toUpperCase()}-${30000 + n * 11 + index}`,
    // Quelques échéances proches et une certification expirée, pour la rubrique « Conformité ».
    date_fin: demoRealDay(
      n % 14 === 5 ? 8 + (n % 18) : n % 27 === 11 ? -4 : 150 + ((n * 17 + index * 90) % 500),
    ),
    // Certification déclarée après la validation : encore à vérifier par l'équipe.
    verified_at: validated && n % 10 !== 8 ? d.decidedAt : null,
  }));
}

/**
 * Qualifications RGE lues dans l'annuaire de l'ADEME (ADR 0118) : elles confirment la plupart des
 * certifications déclarées ; une sur quatre n'y figure pas.
 */
export function demoRge(d: DemoDossier): DemoRge[] {
  const { n } = d.a;
  if (n % 4 === 3) return [];
  const rows: DemoRge[] = demoCertifications(d).flatMap((c, index) => {
    const details =
      c.type === "qualifelec"
        ? {
            organisme: "qualifelec",
            nom_certificat: "Qualifelec RGE",
            nom_qualification: "Installations électriques, mention IRVE",
            domaine: "Borne de recharge",
          }
        : c.type === "qualipac"
          ? {
              organisme: "qualitenr",
              nom_certificat: "QualiPAC module Chauffage et ECS",
              nom_qualification: "Pompes à chaleur",
              domaine: "Pompe à chaleur",
            }
          : c.type === "qualibat"
            ? {
                organisme: "qualibat",
                nom_certificat: "Qualibat RGE",
                nom_qualification: "Isolation thermique par l'intérieur",
                domaine: "Isolation des murs",
              }
            : c.type === "rge"
              ? {
                  organisme: "qualibat",
                  nom_certificat: "Qualibat RGE",
                  nom_qualification: "Efficacité énergétique, travaux isolés",
                  domaine: "Chauffage et ventilation",
                }
              : null;
    return details
      ? [
          {
            id: demoId("a6", n * 10 + index + 1),
            ...details,
            date_fin: c.date_fin,
            url_certificat: null,
          },
        ]
      : [];
  });
  // Ancienne qualification, expirée, encore dans l'annuaire.
  if (rows.length > 0 && n % 3 === 1) {
    rows.push({
      id: demoId("a6", n * 10 + 9),
      organisme: "qualibat",
      nom_certificat: "Qualibat RGE",
      nom_qualification: "Menuiseries extérieures",
      domaine: "Fenêtres et portes",
      date_fin: demoRealDay(-(40 + (n % 200))),
      url_certificat: null,
    });
  }
  return rows.sort((x, y) => x.domaine.localeCompare(y.domaine, "fr"));
}

export type DemoSpotCheck = {
  id: string;
  /** Numéro de l'artisan contrôlé. */
  n: number;
  period: string;
  drawn_at: string;
  result: string | null;
  note: string | null;
  insurer_called: boolean;
  checked_at: string | null;
  checked_by: string | null;
};

/**
 * Contrôles aléatoires (ADR 0121) : ceux du mois (5 % des artisans validés, deux encore à faire)
 * et ceux du mois précédent, tous faits. Seuls les artisans validés avant le tirage sont tirés.
 */
export function demoSpotChecks(dossiers: readonly DemoDossier[]): DemoSpotCheck[] {
  const period = spotCheckPeriod(parisToday());
  const previous = spotCheckPeriod(demoDay(-1, period));
  const validated = dossiers.filter((d) => d.status === "valide");
  // Tirage : ordre fixe, sans rapport avec le numéro de l'artisan.
  const drawable = validated
    .filter((d) => d.a.validatedOn < period)
    .sort((x, y) => ((x.a.n * 37) % 101) - ((y.a.n * 37) % 101) || x.a.n - y.a.n);
  const target = Math.min(drawable.length, spotCheckTarget(validated.length));
  const drawnAt = demoStamp(period, 5);
  const now = Date.now();
  const outcomes = [
    { result: "conforme", note: null, insurer_called: false },
    {
      result: "conforme",
      note: "Assureur joint par téléphone : contrat décennale confirmé.",
      insurer_called: true,
    },
    {
      result: "non_conforme",
      note: "Attestation de responsabilité civile illisible : nouveau document demandé à l'artisan.",
      insurer_called: false,
    },
  ];
  const done = Math.max(0, target - 2);
  const current = drawable.slice(0, target).map((d, index): DemoSpotCheck => {
    const outcome = index < done ? outcomes[index % outcomes.length] : undefined;
    return {
      id: demoId("a4", index + 1),
      n: d.a.n,
      period,
      drawn_at: drawnAt,
      result: outcome?.result ?? null,
      note: outcome?.note ?? null,
      insurer_called: outcome?.insurer_called ?? false,
      // Entre le tirage et maintenant.
      checked_at: outcome
        ? new Date(
            Date.parse(drawnAt) + ((now - Date.parse(drawnAt)) * (index + 1)) / (done + 2),
          ).toISOString()
        : null,
      checked_by: outcome ? demoReviewer(index) : null,
    };
  });
  // Mois précédent : quatre artisans validés, et l'artisan suspendu depuis par décision de MENAO.
  const suspended = dossiers.find((d) => d.suspensionReason === "decision_admin");
  const older = [...drawable.slice(target, target + 4), ...(suspended ? [suspended] : [])].map(
    (d, index): DemoSpotCheck => {
      const failed = d === suspended;
      return {
        id: demoId("a4", 100 + index + 1),
        n: d.a.n,
        period: previous,
        drawn_at: `${previous}T05:00:00.000Z`,
        result: failed ? "non_conforme" : "conforme",
        note: failed
          ? "Attestation décennale non confirmée par l'assureur : contrat résilié. Artisan suspendu le temps de régulariser."
          : index === 1
            ? "Dirigeant et SIRET inchangés, assurances en vigueur."
            : null,
        insurer_called: failed || index === 2,
        checked_at: `${demoDay(3 + index * 4, previous)}T${pad(9 + index)}:20:00.000Z`,
        checked_by: demoReviewer(index + 1),
      };
    },
  );
  return [...current, ...older];
}
