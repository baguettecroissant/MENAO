import {
  CHARTER_VERSION,
  COMMERCIAL_SECTORS,
  DEFAULT_MONTHLY_REQUEST_TARGET,
  ENGAGEMENT_VERSION,
  artisanPageUrl,
  leadAlerts,
  leadCause,
  leadProgress,
  parisToday,
  partnerLinks,
} from "@menao/core";
import type { LeadArtisan } from "../lead-targets";
import type { AdminViews } from "../views";
import {
  demoCertifications,
  demoDocuments,
  demoDossiers,
  demoRealDay,
  demoReviewer,
  demoReviewerNames,
  demoRge,
  demoSpotChecks,
  demoStamp,
  type DemoDossier,
} from "./artisans-dossiers";
import { demoAdvisorOfArtisan, demoAdvisors } from "./equipe-monde";
import { demoTowerInput } from "./tower";
import { DEMO_TRADES, demoAt, demoId, demoNumber, demoToday, seeded } from "./world";

/**
 * Fiche d'un artisan en démonstration (ADR 0423) : même forme que la vraie lecture (`loadArtisan`),
 * pour tout dossier fictif. Les chiffres du mois (demandes reçues, objectif, essai, formule) sont
 * ceux du monde fictif, donc ceux de la tour de contrôle. Aucun fichier à télécharger : les
 * adresses des documents sont nulles.
 */

type Fiche = NonNullable<AdminViews["artisans-fiche"]>;
type Activity = NonNullable<Fiche["activity"]>;
type Referral = NonNullable<Fiche["referral"]>;

/** Adresse fictive du site : les liens affichés (fiche publique, parrainage) ne mènent nulle part. */
const DEMO_SITE = "https://example.test";

const PLAN_NAMES = { base: "Base", premium: "Premium", entreprise: "Ultimate" } as const;

/** Spécialités par métier (mêmes codes que le référentiel `work_types`). */
const WORK_TYPES: Record<string, readonly (readonly [string, string])[]> = {
  electricien: [
    ["tableau-electrique", "Tableau électrique"],
    ["mise-aux-normes-electriques", "Mise aux normes"],
    ["borne-recharge", "Borne de recharge"],
  ],
  plombier: [
    ["recherche-fuite", "Recherche et réparation de fuite"],
    ["sanitaires", "Installation de sanitaires"],
    ["chauffe-eau", "Chauffe-eau"],
    ["pompe-a-chaleur", "Pompe à chaleur"],
    ["chaudiere", "Chaudière"],
  ],
  climaticien: [["climatisation", "Climatisation"]],
  macon: [
    ["gros-oeuvre", "Gros œuvre"],
    ["extension", "Extension"],
    ["dalle-chape", "Dalle béton et chape"],
  ],
  peintre: [
    ["peinture-interieure", "Peinture intérieure"],
    ["peinture-exterieure", "Peinture extérieure"],
  ],
  plaquiste: [
    ["cloisons", "Cloisons et doublages"],
    ["faux-plafond", "Faux plafonds"],
  ],
  carreleur: [
    ["carrelage-sol", "Carrelage de sol"],
    ["faience", "Faïence murale"],
  ],
  menuisier: [
    ["fenetres", "Fenêtres"],
    ["portes", "Portes"],
    ["agencement", "Placards et agencement"],
  ],
  couvreur: [
    ["toiture", "Réfection de toiture"],
    ["gouttieres", "Gouttières"],
    ["charpente", "Charpente"],
  ],
  etancheur: [
    ["etancheite-toit-terrasse", "Étanchéité de toit-terrasse"],
    ["etancheite-terrasse-balcon", "Étanchéité de terrasse ou de balcon"],
  ],
  paysagiste: [
    ["amenagement-jardin", "Aménagement de jardin"],
    ["clotures", "Clôtures"],
  ],
};

/** Code APE habituel de chaque métier. */
const APE_CODES: Record<string, string> = {
  electricien: "43.21A",
  plombier: "43.22A",
  climaticien: "43.22B",
  macon: "43.99C",
  peintre: "43.34Z",
  plaquiste: "43.31Z",
  carreleur: "43.33Z",
  menuisier: "43.32A",
  couvreur: "43.91B",
  etancheur: "43.99A",
  paysagiste: "81.30Z",
};

const LEGAL_FORMS = ["5499", "5710", "1000", "5498", "5720"] as const;
const DIPLOMAS = [
  "cap",
  "bep",
  "bac_pro",
  null,
  "bp",
  "bts",
  "brevet_maitrise",
  "titre_pro",
  "cap",
] as const;

const round1 = (value: number) => Math.round(value * 10) / 10;
const before = (iso: string, hours: number) =>
  new Date(Date.parse(iso) - hours * 3_600_000).toISOString();
const after = (iso: string, hours: number) => before(iso, -hours);

function shiftMonth(month: string, delta: number): string {
  const d = new Date(`${month}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 10);
}

/** Tracé d'une signature fictive, dans le cadre de 600 × 150 de la charte. */
function signaturePath(n: number): string {
  const random = seeded(9000 + n);
  let x = 70;
  let path = `M ${x} ${Math.round(80 + random() * 30)}`;
  for (let i = 0; i < 7; i += 1) {
    const next = x + 40 + Math.round(random() * 30);
    path += ` Q ${Math.round((x + next) / 2)} ${Math.round(15 + random() * 120)} ${next} ${Math.round(50 + random() * 60)}`;
    x = next;
  }
  return path;
}

/**
 * Objectif de demandes (ADR 0282) d'un artisan validé du monde fictif : le mois en cours est celui
 * de la tour de contrôle (demandes reçues, demandes directes), les mois précédents sont tirés.
 */
function demoLead(d: DemoDossier, today: string): LeadArtisan | null {
  const { a } = d;
  if (d.status !== "valide") return null;
  const random = seeded(3000 + a.n);
  const month = `${today.slice(0, 7)}-01`;
  const history = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5);
    // Aucune demande avant la validation ; ensuite, un artisan sans demande ce mois-ci en a peu eu.
    const past =
      shiftMonth(m, 1) <= a.validatedOn
        ? 0
        : a.received === 0
          ? Math.floor(random() * 1.7)
          : 1 + Math.floor(random() * 4.5);
    return leadProgress({
      month: m,
      today,
      validatedOn: a.validatedOn,
      target: a.target,
      received: m === month ? a.received : past,
    });
  });
  const progress =
    history.at(-1) ??
    leadProgress({
      month,
      today,
      validatedOn: a.validatedOn,
      target: a.target,
      received: a.received,
    });
  const tower = demoTowerInput(parisToday()).artisans.find((row) => row.id === a.id);
  const searches = a.received === 0 && random() < 0.3 ? 0 : 6 + Math.floor(random() * 50);
  return {
    id: a.id,
    name: a.name,
    city: a.city,
    trades: a.tradeCodes,
    validatedOn: a.validatedOn,
    target: a.target,
    ownTarget: false,
    paused: a.paused,
    absent: false,
    visible: a.visible,
    searches,
    direct: tower?.direct ?? 0,
    accepted: Math.round(a.received * 0.7),
    progress,
    history,
    alerts: leadAlerts(history, today),
    cause: leadCause({ progress, paused: a.paused, absent: false, visible: a.visible, searches }),
  };
}

/** Activité depuis l'inscription : demandes reçues (celles de l'objectif), chantiers et avis. */
function demoActivity(d: DemoDossier, lead: LeadArtisan | null): Activity {
  const random = seeded(5000 + d.a.n);
  // Suspendus et radiés ont travaillé avant ; les dossiers jamais validés n'ont rien reçu.
  const total = lead
    ? lead.history.reduce((sum, m) => sum + m.received, 0) + lead.direct
    : d.status === "suspendu" || d.status === "radie"
      ? 3 + Math.floor(random() * 6)
      : 0;
  const pending = lead && lead.progress.received > 0 && random() < 0.5 ? 1 : 0;
  let left = total - pending;
  const take = (wanted: number) => {
    const value = Math.max(0, Math.min(left, wanted));
    left -= value;
    return value;
  };
  const refused = take(Math.round(total * 0.15 + random() * 0.6));
  const expired = take(Math.round(total * 0.1 + random() * 0.6));
  const cancelled = take(random() < 0.2 ? 1 : 0);
  const accepted = left;
  // Chantiers nés des demandes acceptées, répartis entre les étapes.
  let open = accepted;
  const stage = (share: number) => {
    const value = Math.min(open, Math.round(accepted * share));
    open -= value;
    return value;
  };
  const closed = stage(0.3);
  const dispute = d.suspensionReason === "plaintes" ? stage(0.34) : 0;
  const running = stage(0.15);
  const signed = stage(0.1);
  const quoted = stage(0.2);
  const reviews = Math.round(closed * 0.75);
  return {
    demandes: {
      total,
      en_attente: pending,
      acceptees: accepted,
      refusees: refused,
      expirees: expired,
      annulees: cancelled,
    },
    chantiers: {
      rdv_planifie: open,
      devis_envoye: quoted,
      devis_signe: signed,
      en_cours: running,
      en_litige: dispute,
      cloture: closed,
    },
    avis: { publies: reviews, note_moyenne: reviews > 0 ? 82 + Math.floor(random() * 17) : null },
  };
}

/** Parrain d'un dossier, parmi les artisans validés du monde fictif (un filleul sur cinq). */
function sponsorOf(d: DemoDossier, world: readonly DemoDossier[]): DemoDossier | null {
  const { n } = d.a;
  // Un dossier en vérification recommandé par un artisan déjà validé.
  if (n === 902) return world[2] ?? null;
  if (d.status !== "valide" || n > 899 || n % 5 !== 2) return null;
  const sponsor = world[(n * 7) % world.length];
  return sponsor && sponsor.a.n !== n && sponsor.a.validatedOn <= d.a.validatedOn ? sponsor : null;
}

type ReferralStatus = Referral["filleuls"][number]["status"];
const referralStatus = (filleul: number): ReferralStatus =>
  filleul % 3 === 0 ? "recompense" : filleul % 10 === 7 ? "annule" : "en_attente";

/** Parrainage (ADR 0143) : mêmes liens vus de la fiche du parrain et de celle du filleul. */
function demoReferral(d: DemoDossier, all: readonly DemoDossier[]): Referral {
  const { n } = d.a;
  const world = all.filter((x) => x.a.n < 900);
  const sponsor = sponsorOf(d, world);
  const linked = (shown: DemoDossier, filleul: DemoDossier) => ({
    id: shown.a.id,
    nom: shown.a.name,
    status: referralStatus(filleul.a.n),
    created_at: filleul.createdAt,
  });
  const filleuls = all.filter((x) => sponsorOf(x, world)?.a.n === n);
  const statuses = [
    ...filleuls.map((f) => referralStatus(f.a.n)),
    ...(sponsor ? [referralStatus(n)] : []),
  ];
  const posed = statuses.filter((s) => s === "recompense").length;
  const code = d.status === "valide" || d.status === "suspendu" ? `demo-artisan-${n}` : null;
  return {
    code,
    parrain: sponsor ? linked(sponsor, d) : null,
    filleuls: filleuls.map((f) => linked(f, f)),
    mois_poses: posed,
    mois_en_attente: statuses.filter((s) => s === "en_attente").length,
    mois_annee: posed,
    // Cadeau de bienvenue du filleul (ADR 0154) : à choisir, à envoyer ou envoyé. Aucun ticket lié :
    // les tickets fictifs du suivi n'en comptent pas pour un cadeau de bienvenue.
    cadeau: !sponsor
      ? null
      : n % 3 === 0
        ? { status: "envoye", item: "tshirt", size: "L", ticket_id: null }
        : n % 3 === 1
          ? { status: "a_choisir", item: null, size: null, ticket_id: null }
          : { status: "a_envoyer", item: "casquette", size: null, ticket_id: null },
    link: code ? partnerLinks(DEMO_SITE, code).pros : null,
  };
}

/** Avis des décisions de l'équipe sur le dossier, la plus récente d'abord. */
function demoReviews(d: DemoDossier): Fiche["reviews"] {
  const { n } = d.a;
  const rows: Fiche["reviews"] = [];
  const add = (
    decision: Fiche["reviews"][number]["decision"],
    at: string,
    message: string | null,
  ) =>
    rows.push({
      id: demoId("a5", n * 10 + rows.length + 1),
      decision,
      message,
      created_at: at,
      admin_id: demoReviewer(n),
    });
  if (!d.decidedAt) return rows;
  if (d.status === "brouillon") add("complement", d.decidedAt, d.note);
  else if (d.status === "refuse") {
    if (n % 2 === 0) {
      add(
        "complement",
        before(d.decidedAt, 30),
        "Merci de déposer les documents manquants ou illisibles.",
      );
    }
    add("refuse", d.decidedAt, d.note);
  } else {
    if (n % 8 === 3) {
      add(
        "complement",
        before(d.decidedAt, 26),
        "Merci de déposer une attestation décennale qui mentionne tous vos métiers.",
      );
    }
    add("valide", d.decidedAt, null);
  }
  return rows.sort((x, y) => y.created_at.localeCompare(x.created_at));
}

function demoSubscription(d: DemoDossier): Fiche["subscription"] {
  const { a } = d;
  const status = d.subscription;
  if (!status) return null;
  const trialEnd = `${a.trialEnd}T09:00:00.000Z`;
  return {
    planCode: a.plan,
    planName: PLAN_NAMES[a.plan],
    status,
    trialEnd: status === "trialing" ? trialEnd : null,
    currentPeriodEnd:
      status === "trialing"
        ? trialEnd
        : status === "canceled" || status === "unpaid"
          ? `${demoRealDay(-(3 + (a.n % 20)))}T09:00:00.000Z`
          : `${demoRealDay(3 + (a.n % 26))}T09:00:00.000Z`,
    // Résiliation programmée : l'artisan suspendu pour plaintes a demandé l'arrêt.
    cancelAtPeriodEnd: d.suspensionReason === "plaintes",
    pastDueSince:
      status === "past_due"
        ? demoAt(-4 * 24 * 60)
        : status === "unpaid"
          ? demoAt(-32 * 24 * 60)
          : null,
    // Option « plans de l'architecte » (ADR 0653) : proposée en Premium, activée chez certains.
    planOption:
      a.plan === "premium"
        ? { perMonth: 5, since: a.n % 3 === 0 ? `${demoRealDay(-20)}T09:00:00.000Z` : null }
        : null,
  };
}

/** Fiche d'un dossier fictif ; null pour un identifiant inconnu (comme un artisan introuvable). */
export function demoFiche(id: string | undefined): Fiche | null {
  const number = demoNumber("a1", id);
  if (number === null) return null;
  const today = demoToday();
  const all = demoDossiers(today);
  const d = all.find((x) => x.a.n === number);
  if (!d) return null;
  const { a } = d;
  const { n } = a;
  const missing = d.status === "brouillon" ? (d.stalled?.manque ?? []) : [];
  const validated = d.status === "valide" || d.status === "suspendu";
  const sector = COMMERCIAL_SECTORS.find((s) => s.number === a.sector);
  const trades = missing.includes("metiers") ? [] : a.tradeCodes;
  const [firstName = a.manager, lastName = null] = a.manager.split(" ");
  const years = 2 + ((n * 7) % 27);
  const diploma = DIPLOMAS[n % DIPLOMAS.length] ?? null;
  const legalForm = LEGAL_FORMS[n % LEGAL_FORMS.length] ?? "5499";
  // Entrepreneur individuel, une fois sur deux en franchise de TVA.
  const vat = !(legalForm === "1000" && n % 2 === 0);
  const zoneMode = missing.includes("zone")
    ? null
    : a.plan === "entreprise"
      ? "departements"
      : n % 11 === 0
        ? "regions"
        : n % 5 === 0
          ? "communes"
          : "rayon";
  const hasProfile = !missing.includes("profil");
  const google = validated && n % 3 === 0;

  const documents = demoDocuments(d);
  const certifications = demoCertifications(d);
  const lead = demoLead(d, today);
  const activity = demoActivity(d, lead);
  const score = {
    verifie: d.status === "valide" ? 20 : 0,
    experience: Math.min(10, round1(years / 2)),
    diplomes: (diploma ? 5 : 0) + (certifications.length > 0 ? 5 : 0),
    profil: hasProfile ? 6 + (n % 5) : 2,
    reactivite: activity.demandes.total > 0 ? 4 + (n % 7) : 0,
    avis: activity.avis.note_moyenne === null ? 0 : round1((activity.avis.note_moyenne / 100) * 40),
  };
  // Conseiller du groupe « équipe » : celui qui a inscrit l'artisan, sinon celui du secteur.
  const adviser = d.prepared
    ? (demoAdvisorOfArtisan(n) ??
      (n > 899 ? demoAdvisors().find((x) => x.sector === a.sector && x.status === "actif") : null))
    : null;

  return {
    artisan: {
      id: a.id,
      // Le compte de l'artisan porte le même identifiant fictif que son dossier.
      userId: a.id,
      status: d.status,
      suspensionReason: d.suspensionReason,
      siret: a.siret,
      raisonSociale: a.name,
      nomCommercial: null,
      createdAt: d.createdAt,
      decennaleExempt: d.decennaleExempt,
      sireneCheckedAt: d.sirene === "non_verifie" ? null : after(d.createdAt, 0.1),
      sireneActive: d.sirene === "non_verifie" ? null : d.sirene === "active",
      adresseLigne: `${1 + (n % 80)} avenue de la Démonstration`,
      adresseCodePostal: a.postalCode,
      adresseCommune: a.city,
      rgeCheckedAt: d.status === "brouillon" ? null : (d.submittedAt ?? d.createdAt),
      formeJuridiqueCode: legalForm,
      apeCode: d.apeEligible ? (APE_CODES[a.tradeCodes[0] ?? ""] ?? "43.39Z") : "47.52A",
      apeEligible: d.apeEligible,
      assujettiTva: vat,
      tvaIntracom: vat ? `FR00${a.siret.slice(0, 9)}` : null,
      experienceYears: years,
      diplomeMetier: diploma,
      zoneMode,
      baseLabel: zoneMode === "rayon" ? `${a.city} (${a.postalCode})` : null,
      radiusKm: zoneMode === "rayon" ? ([15, 20, 30, 50][n % 4] ?? 20) : null,
      presentation: hasProfile
        ? `${trades.map((code) => DEMO_TRADES.find(([c]) => c === code)?.[1] ?? code).join(" et ") || "Artisan"} à ${a.city} depuis ${years} ans. Dépannage, rénovation et travaux neufs pour les particuliers du secteur ${a.sectorName}.\nDevis gratuit, réponse sous 48 heures. (Présentation d'exemple.)`
        : null,
      connectChargesEnabled: d.stalled?.manque.includes("paiements")
        ? false
        : validated || n % 2 === 0,
      connectPayoutsEnabled: d.stalled?.manque.includes("paiements") ? false : validated,
      publicPageUrl: validated ? artisanPageUrl(DEMO_SITE, `artisan-demo-${n}`) : null,
      indexable: n % 9 !== 0,
      googleCheckedAt: google ? demoStamp(demoRealDay(-4), 15, n % 60) : null,
      googleRating: google ? round1(4 + ((n * 3) % 10) / 10) : null,
      googleReviewCount: google ? 8 + ((n * 5) % 80) : null,
      googleUrl: google ? `https://g.page/r/demo-${n}` : null,
      radiatedAt: d.status === "radie" && d.decidedAt ? after(d.decidedAt, 24 * 40) : null,
      radiationReason: d.status === "radie" ? d.note : null,
    },
    contact: { firstName, lastName, phone: a.phone },
    avatarUrl: null,
    logoUrl: null,
    // Réalisations : images publiques du site (une par métier), aucun fichier d'artisan.
    photos: hasProfile
      ? trades.map((code, index) => ({
          id: demoId("a7", n * 10 + index + 1),
          url: `/images/metiers/${code}.webp`,
        }))
      : [],
    trades,
    workTypes: trades.flatMap((code) => (WORK_TYPES[code] ?? []).map(([work]) => work)),
    zones: zoneMode === "communes" ? (sector?.communes.split(", ").slice(0, 4) ?? [a.city]) : [],
    territories: zoneMode === "departements" ? ["06", "83"] : zoneMode === "regions" ? ["93"] : [],
    tradeRef: DEMO_TRADES.map(([code, label]) => ({ code, label })),
    workTypeRef: Object.values(WORK_TYPES).flatMap((list) =>
      list.map(([code, label]) => ({ code, label })),
    ),
    certifications,
    documents,
    urlByPath: Object.fromEntries(
      documents.flatMap((doc) =>
        doc.verso_path
          ? [
              [doc.storage_path, null],
              [doc.verso_path, null],
            ]
          : [[doc.storage_path, null]],
      ),
    ),
    deciders: demoReviewerNames(),
    reviews: demoReviews(d),
    subscription: demoSubscription(d),
    charter: d.charter
      ? {
          version: CHARTER_VERSION,
          engagement_version: ENGAGEMENT_VERSION,
          signer_name: a.manager,
          company: a.name,
          siret: a.siret,
          signature_path: signaturePath(n),
          accepted_at: after(d.createdAt, 1),
        }
      : null,
    rge: demoRge(d),
    spotChecks: demoSpotChecks(all)
      .filter((check) => check.n === n)
      .sort((x, y) => y.period.localeCompare(x.period))
      .map((check) => ({
        id: check.id,
        period: check.period,
        result: check.result,
        note: check.note,
        insurer_called: check.insurer_called,
        checked_at: check.checked_at,
      })),
    activity,
    referral: demoReferral(d, all),
    menaoScore: {
      score: Math.round(Object.values(score).reduce((sum, points) => sum + points, 0)),
      ...score,
    },
    // Mois offert de démarrage (ADR 0160), pour quelques abonnés payants.
    starterMonth:
      d.status === "valide" && !a.trial && n % 3 === 0
        ? {
            created_at: demoStamp(demoRealDay(-9), 8),
            applied_at: n % 2 === 0 ? demoStamp(demoRealDay(-2), 8) : null,
          }
        : null,
    // Jamais plus de demandes acceptées ce mois-ci que depuis l'inscription.
    lead: lead && { ...lead, accepted: Math.min(lead.accepted, activity.demandes.acceptees) },
    leadDefaultTarget: DEFAULT_MONTHLY_REQUEST_TARGET,
    ownLeadTarget: null,
    prepared: adviser
      ? {
          commercial_id: adviser.id,
          commercial: adviser.nom,
          code: adviser.code,
          created_at: before(d.createdAt, 50),
          opened_at: before(d.createdAt, 0.3),
          converted_at: d.status === "brouillon" ? null : (d.submittedAt ?? d.createdAt),
        }
      : null,
    account: { banned: d.status === "radie" || d.suspensionReason === "decision_admin" },
  };
}
