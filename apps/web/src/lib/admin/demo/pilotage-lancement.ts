import {
  FLEET_TARGET,
  FLEET_TARGET_TOTAL,
  LAUNCH_CHANNELS,
  addDays,
  mondayOf,
  paceObjective,
  pacePlan,
  parisToday,
  partnerLinks,
  type AcquisitionChannel,
  type LaunchCategory,
  type LaunchChannel,
  type LaunchCoverage,
  type LaunchFigures,
  type LaunchMemberKind,
  type LaunchPhase,
  type LaunchTarget,
  type LaunchTaskStatus,
} from "@menao/core";
import { env } from "@/env";
import { qrSvg } from "@/lib/qr";
import type { AdminPace } from "../pace";
import { demoAdvisors, demoSignups } from "./equipe-monde";
import { demoStaff } from "./pilotage-monde";
import type { AdminDemoViews } from "./types";
import { DEMO_TRADES, demoArtisans, demoAt, demoId, demoNumber, demoToday } from "./world";

/**
 * Lancement de démonstration (ADR 0423) : équipe, planning, chiffres, codes de suivi et rythme.
 * Les chiffres sont comptés sur le monde fictif commun : les artisans validés sont ceux de
 * `demoArtisans()`, rattachés à leur conseiller comme dans l'espace commercial (`demoSignups()`),
 * les autres arrivant par la publicité, un salon, un parrainage ou sans code. Le monde commun ne
 * donne que deux dates de validation : ici, chaque artisan reçoit en plus une semaine d'arrivée,
 * pour que la courbe monte semaine après semaine. Les écrans du lancement comparent les dates au
 * jour réel (planning) : tout part donc du jour réel à Paris, pas du jour de la démonstration.
 */

// ---------------------------------------------------------------------------------------------
// Calendrier du recrutement
// ---------------------------------------------------------------------------------------------

/** Semaines terminées depuis le début du recrutement, et semaines qui restent après celle du jour. */
const WEEKS_DONE = 11;
const WEEKS_LEFT = 1;
/** Rang de la semaine en cours dans les semaines du recrutement (0 : la première). */
const CURRENT = WEEKS_DONE;
/** Objectif commun d'artisans validés à la fin du recrutement : la flotte cible (ADR 0425). */
const GOAL = FLEET_TARGET_TOTAL;

function launchCalendar(today: string = parisToday()) {
  const monday = mondayOf(today);
  const debut = addDays(monday, -7 * WEEKS_DONE);
  return {
    today,
    monday,
    debut,
    fin: addDays(monday, 7 * WEEKS_LEFT + 6),
    /** Lundis des semaines écoulées, celle du jour comprise. */
    weeks: Array.from({ length: WEEKS_DONE + 1 }, (_, i) => addDays(debut, 7 * i)),
  };
}
type Calendar = ReturnType<typeof launchCalendar>;

/** Début et fin du recrutement de la démonstration (réglages du lancement). */
export function demoLaunchPeriod(today: string = parisToday()) {
  const { debut, fin } = launchCalendar(today);
  return { debut, fin };
}

// ---------------------------------------------------------------------------------------------
// Équipe de lancement
// ---------------------------------------------------------------------------------------------

type MemberDef = {
  n: number;
  nom: string;
  mission: string;
  kind: LaunchMemberKind;
  /** Compte relié : identifiant, adresse et rôle ; null : pas relié. */
  account: { id: string; email: string; role: "admin" | "commercial" } | null;
  objectif: number | null;
  active: boolean;
  /** Conseiller dont les inscriptions comptent pour ce membre (numéro), sinon null. */
  advisor: number | null;
  /** Dossiers traités, mesurables et décidés sous 48 h par son compte. */
  reviews: readonly [number, number, number];
};

const memberId = (n: number) => demoId("90", n);

/** Objectif d'un conseiller : la flotte cible de son secteur (ADR 0425). */
const sectorGoal = (sector: number) =>
  Object.values(FLEET_TARGET).reduce((total, sectors) => total + (sectors[sector] ?? 0), 0);

/**
 * Cinq membres actifs (un associé, deux conseillers de l'espace commercial, la personne qui valide
 * les dossiers, une indépendante pour la publicité, pas reliée à un compte) et un ancien conseiller
 * dont la mission est terminée.
 */
function launchMembers(): MemberDef[] {
  const staff = demoStaff();
  const advisors = demoAdvisors();
  const staffAccount = (n: number) => {
    const s = staff.find((member) => member.n === n);
    return s ? { id: s.id, email: s.email, role: "admin" as const } : null;
  };
  const advisor = (n: number) => advisors.find((a) => a.n === n);
  const advisorAccount = (n: number) => {
    const a = advisor(n);
    return a ? { id: a.id, email: a.email, role: "commercial" as const } : null;
  };
  const none = [0, 0, 0] as const;
  return [
    {
      n: 1,
      nom: staff.find((member) => member.n === 1)?.fullName ?? "Antoine V.",
      mission: "Pilotage du lancement, partenariats et salons",
      kind: "associe",
      account: staffAccount(1),
      objectif: null,
      active: true,
      advisor: null,
      reviews: [14, 12, 9],
    },
    {
      n: 2,
      nom: advisor(1)?.nom ?? "Mathilde R.",
      mission: "Terrain : Nice et la vallée du Var",
      kind: "commercial",
      account: advisorAccount(1),
      objectif: sectorGoal(1),
      active: true,
      advisor: 1,
      reviews: none,
    },
    {
      n: 3,
      nom: advisor(3)?.nom ?? "Sarah D.",
      mission: "Terrain : Antibes, Cagnes et Vence",
      kind: "commercial",
      account: advisorAccount(3),
      objectif: sectorGoal(3),
      active: true,
      advisor: 3,
      reviews: none,
    },
    {
      n: 4,
      nom: staff.find((member) => member.n === 2)?.fullName ?? "Margaux S.",
      mission: "Vérification des dossiers sous 48 heures",
      kind: "validation",
      account: staffAccount(2),
      objectif: null,
      active: true,
      advisor: null,
      reviews: [79, 74, 69],
    },
    {
      n: 5,
      nom: "Clémence N.",
      mission: "Publicité, réseaux sociaux et contenus",
      kind: "autre",
      account: null,
      objectif: 70,
      active: true,
      advisor: null,
      reviews: none,
    },
    {
      n: 6,
      nom: advisor(6)?.nom ?? "Kevin T.",
      mission: "Terrain : Grasse (mission terminée)",
      kind: "commercial",
      account: null,
      objectif: null,
      active: false,
      advisor: null,
      reviews: none,
    },
  ];
}

const memberRow = (m: MemberDef) => ({
  id: memberId(m.n),
  nom: m.nom,
  mission: m.mission,
  kind: m.kind,
  user_id: m.account?.id ?? null,
  objectif_valides: m.objectif,
  ordre: m.n,
  active: m.active,
});

/**
 * Comptes reliables à un membre. La vraie liste montre aussi les comptes libres (membre absent) ;
 * la forme de la vue ne le permet pas ici : seuls les comptes déjà reliés figurent.
 */
const launchAccounts = (members: readonly MemberDef[]) =>
  members.flatMap((m) =>
    m.account
      ? [
          {
            user_id: m.account.id,
            nom: m.nom,
            email: m.account.email,
            role: m.account.role,
            member_id: memberId(m.n),
          },
        ]
      : [],
  );

// ---------------------------------------------------------------------------------------------
// Planning : tâches datées autour du jour réel
// ---------------------------------------------------------------------------------------------

/**
 * Échéance d'une tâche : nombre de jours depuis aujourd'hui, « jour » (aujourd'hui), « semaine »
 * (d'ici la fin de la semaine en cours), ou null (rendez-vous régulier).
 */
type When = number | "jour" | "semaine" | null;

type TaskDef = {
  n: number;
  /** Numéro du responsable ; null : toute l'équipe. */
  member: number | null;
  titre: string;
  categorie: LaunchCategory;
  when: When;
  statut: LaunchTaskStatus;
  detail: string | null;
  /** Début, en jours depuis aujourd'hui. */
  debut: number | null;
  recurrence: string | null;
  jalon: boolean;
  partage: boolean;
};

type TaskExtra = Partial<Pick<TaskDef, "detail" | "debut" | "recurrence" | "jalon" | "partage">>;

const task = (
  member: number | null,
  titre: string,
  categorie: LaunchCategory,
  when: When,
  statut: LaunchTaskStatus,
  extra: TaskExtra = {},
): Omit<TaskDef, "n"> => ({
  member,
  titre,
  categorie,
  when,
  statut,
  detail: extra.detail ?? null,
  debut: extra.debut ?? null,
  recurrence: extra.recurrence ?? null,
  jalon: extra.jalon ?? false,
  partage: extra.partage ?? false,
});

const TASKS: readonly TaskDef[] = [
  // Toute l'équipe : rendez-vous réguliers, dates clés et tâches communes.
  task(null, "Point d'équipe du lundi", "pilotage", null, "a_faire", {
    recurrence: "Chaque lundi à 9 h",
    partage: true,
    detail: "Chiffres de la semaine, retards et priorités de chacun.",
  }),
  task(null, "Bilan de la semaine", "pilotage", null, "a_faire", {
    recurrence: "Chaque vendredi à 17 h",
    partage: true,
  }),
  task(null, "Ouverture des inscriptions aux artisans", "produit", -77, "fait", {
    jalon: true,
    partage: true,
    debut: -91,
  }),
  task(null, "Faire valider les CGU et la charte par l'avocat", "juridique", -41, "fait", {
    partage: true,
  }),
  task(null, "587 artisans validés avant l'ouverture", "pilotage", 24, "en_cours", {
    jalon: true,
    partage: true,
    detail: "Au moins trois artisans par métier dans chaque secteur.",
  }),
  task(null, "Ouverture aux particuliers des Alpes-Maritimes", "evenement", 38, "a_faire", {
    jalon: true,
    partage: true,
    debut: 34,
  }),
  task(null, "Soirée de lancement à Nice", "evenement", 45, "a_faire", {
    jalon: true,
    partage: true,
  }),
  task(null, "Début des essais gratuits des artisans", "produit", 75, "a_faire", {
    jalon: true,
    partage: true,
    debut: 71,
  }),
  task(null, "Enquête auprès des premiers artisans", "pilotage", 110, "a_faire", { partage: true }),
  task(null, "Bilan du lancement et suite du plan", "pilotage", 135, "a_faire", {
    jalon: true,
    partage: true,
    debut: 126,
  }),
  task(null, "Répéter la démonstration de l'application", "equipe", "semaine", "a_faire", {
    partage: true,
    detail: "Chacun présente le parcours d'un devis en cinq minutes.",
  }),

  // Antoine V., associé.
  task(1, "Réserver le stand du salon de l'habitat", "evenement", -33, "fait"),
  task(1, "Recruter une conseillère pour le secteur de Grasse", "equipe", -24, "fait"),
  task(1, "Signer le partenariat avec deux négoces de matériaux", "ambassadeurs", -4, "en_cours", {
    detail: "Contrat relu ; il manque la signature du second négoce.",
  }),
  task(1, "Point avec les associés sur l'objectif de validés", "pilotage", "jour", "en_cours"),
  task(1, "Préparer le dossier de presse de l'ouverture", "presse", "semaine", "a_faire"),
  task(1, "Arrêter le budget publicité du trimestre", "pilotage", 9, "a_faire"),
  task(1, "Rencontrer la chambre de métiers", "ambassadeurs", 16, "a_faire"),
  task(1, "Interview à la radio locale", "presse", 40, "a_faire"),
  task(1, "Appeler chaque artisan avant la fin de son essai", "pilotage", 100, "a_faire"),

  // Mathilde R., conseillère (Nice).
  task(2, "Formation au simulateur de vente", "equipe", -45, "fait"),
  task(2, "Tournée des grossistes de Saint-Laurent-du-Var", "terrain", -12, "fait"),
  task(2, "Relancer les dossiers incomplets du secteur", "terrain", -2, "a_faire", {
    detail: "Douze artisans inscrits n'ont pas déposé leur attestation décennale.",
  }),
  task(2, "Tournée des électriciens de Nice Est", "terrain", "semaine", "en_cours"),
  task(2, "Tournée des plombiers de la vallée du Var", "terrain", 8, "a_faire"),
  task(2, "Présenter MENAO à la fédération du bâtiment", "ambassadeurs", 21, "a_faire"),
  task(2, "Accompagner les artisans de Nice le jour de l'ouverture", "terrain", 38, "a_faire"),

  // Sarah D., conseillère (Antibes).
  task(3, "Formation au simulateur de vente", "equipe", -44, "fait"),
  task(3, "Présentation à l'association des artisans de Vence", "ambassadeurs", -9, "fait"),
  task(3, "Déposer les flyers chez les négoces de Cagnes-sur-Mer", "terrain", -6, "a_faire"),
  task(3, "Tournée des maçons d'Antibes et de Vallauris", "terrain", "semaine", "a_faire"),
  task(3, "Rappeler les couvreurs rencontrés au salon", "terrain", 10, "a_faire"),
  task(3, "Journée avec la nouvelle conseillère de Grasse", "equipe", 17, "a_faire"),

  // Margaux S., vérification des dossiers.
  task(4, "Former l'équipe à la lecture des Kbis", "equipe", -20, "fait"),
  task(4, "Mettre à jour le guide de vérification des assurances", "validation", -3, "en_cours"),
  task(4, "Vider la file des dossiers en vérification", "validation", "jour", "en_cours", {
    detail: "Cinq dossiers attendent, dont un depuis plus de 48 heures.",
  }),
  task(
    4,
    "Vérifier les attestations décennales qui expirent ce mois-ci",
    "validation",
    "semaine",
    "a_faire",
  ),
  task(4, "Contrôle aléatoire du mois : cinq dossiers", "validation", 11, "a_faire"),

  // Clémence N., publicité et contenus.
  task(5, "Imprimer 2 000 flyers pour les négoces", "contenus", -22, "fait"),
  task(5, "Lancer la campagne Instagram sur la climatisation", "digital", -15, "fait"),
  task(5, "Bilan des publicités Google du mois", "digital", -1, "a_faire"),
  task(5, "Publier trois portraits d'artisans", "reseaux", "semaine", "en_cours", {
    detail: "Deux portraits sont en ligne ; le troisième attend ses photos.",
  }),
  task(5, "Calendrier des réseaux sociaux du mois prochain", "reseaux", 9, "a_faire"),
  task(5, "Film de présentation de 30 secondes", "contenus", 19, "a_faire"),
  task(5, "Page d'accueil du jour de l'ouverture", "digital", 35, "a_faire"),

  // Kevin T., mission terminée.
  task(6, "Tournée des artisans de Grasse", "terrain", -30, "fait"),
  task(6, "Transmettre les prospects de Grasse à la nouvelle conseillère", "equipe", -19, "fait"),
].map((row, index) => ({ ...row, n: index + 1 }));

/** Phase d'une tâche d'après son échéance : préparation, pré-ouverture (en cours), puis la suite. */
function phaseOf(when: When): LaunchPhase {
  if (typeof when !== "number") return "pre_ouverture";
  if (when < -17) return "preparation";
  if (when < 34) return "pre_ouverture";
  if (when < 71) return "lancement";
  return when < 126 ? "essais" : "apres";
}

/** Tâche telle que la lit la base (ligne de `launch_tasks`), datée autour de `cal.today`. */
function taskRow(task: TaskDef, cal: Calendar) {
  const friday = addDays(cal.monday, 4);
  const echeance =
    task.when === null
      ? null
      : task.when === "jour"
        ? cal.today
        : task.when === "semaine"
          ? friday >= cal.today
            ? friday
            : addDays(cal.monday, 6)
          : addDays(cal.today, task.when);
  return {
    id: demoId("91", task.n),
    member_id: task.member === null ? null : memberId(task.member),
    titre: task.titre,
    detail: task.detail,
    phase: phaseOf(task.when),
    categorie: task.categorie,
    debut: task.debut === null ? null : addDays(cal.today, task.debut),
    echeance,
    recurrence: task.recurrence,
    jalon: task.jalon,
    partage: task.partage,
    statut: task.statut,
  };
}

/** Tâches dans l'ordre de la lecture : échéance (sans date à la fin), puis titre. */
function taskRows(cal: Calendar) {
  return TASKS.map((task) => taskRow(task, cal)).sort(
    (a, b) =>
      (a.echeance === null ? 1 : 0) - (b.echeance === null ? 1 : 0) ||
      (a.echeance ?? "").localeCompare(b.echeance ?? "") ||
      a.titre.localeCompare(b.titre, "fr") ||
      a.id.localeCompare(b.id),
  );
}

/** Tâche du tableau de `owner` (identifiant d'un membre ; null : vue de toute l'équipe). */
function boardTask(row: ReturnType<typeof taskRow>, owner: string | null) {
  return {
    id: row.id,
    titre: row.titre,
    detail: row.detail,
    phase: row.phase,
    categorie: row.categorie,
    debut: row.debut,
    echeance: row.echeance,
    recurrence: row.recurrence,
    jalon: row.jalon,
    partage: row.partage,
    statut: row.statut,
    own: owner !== null && row.member_id === owner,
  };
}

// ---------------------------------------------------------------------------------------------
// Arrivées des artisans : semaine, canal, conseiller ou code de suivi
// ---------------------------------------------------------------------------------------------

type CodeDef = {
  n: number;
  code: string;
  libelle: string;
  canal: AcquisitionChannel;
  /** Numéro du membre responsable. */
  member: number;
  active: boolean;
};

/** Codes de suivi, du plus récent au plus ancien. */
const CODES: readonly CodeDef[] = [
  {
    n: 1,
    code: "pub-insta-clim",
    libelle: "Instagram, climatisation à Cannes",
    canal: "meta",
    member: 5,
    active: true,
  },
  {
    n: 2,
    code: "pub-facebook-06",
    libelle: "Facebook, artisans des Alpes-Maritimes",
    canal: "meta",
    member: 5,
    active: true,
  },
  {
    n: 3,
    code: "google-devis-06",
    libelle: "Google, recherche « logiciel de devis »",
    canal: "google",
    member: 5,
    active: true,
  },
  {
    n: 4,
    code: "salon-habitat-nice",
    libelle: "Stand du salon de l'habitat de Nice",
    canal: "salon",
    member: 1,
    active: false,
  },
  {
    n: 5,
    code: "flyers-negoces",
    libelle: "Flyers déposés chez les négoces",
    canal: "flyer",
    member: 5,
    active: true,
  },
  {
    n: 6,
    code: "antoine",
    libelle: "Code personnel d'Antoine",
    canal: "terrain",
    member: 1,
    active: true,
  },
];

type Arrival = {
  /** Rang de la semaine de validation (ou d'inscription pour un dossier pas validé). */
  week: number;
  canal: LaunchChannel;
  /** Numéro du conseiller, ou du code de suivi ; null : ni l'un ni l'autre. */
  advisor: number | null;
  code: number | null;
  validated: boolean;
};

/**
 * Semaines de validation des artisans d'un conseiller, du plus récent au plus ancien, choisies
 * pour montrer les états de l'onglet Rythme : en avance (1), dans le rythme (2 et 3), point à
 * prévoir (4 : rien depuis deux semaines), en retard (5, arrivée il y a trois semaines). Ensuite,
 * les semaines d'avant.
 */
const ADVISOR_WEEKS: Readonly<Record<number, readonly number[]>> = {
  1: [10, 10, 10, 9, 9, 8, 8, 7, 7, 11],
  2: [10, 10, 9, 9, 8, 8, 7, 11],
  3: [10, 10, 9, 8, 8, 7, 7, 11],
  4: [8, 7, 7],
  5: [10],
};
// Au-delà : une validation par semaine écoulée, de la plus récente à la première.
const EARLIER_WEEKS = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
const advisorWeek = (advisor: number, rank: number) => {
  const own = ADVISOR_WEEKS[advisor] ?? [];
  return own[rank] ?? EARLIER_WEEKS[(rank - own.length) % EARLIER_WEEKS.length] ?? 0;
};

/** Artisans venus sans conseiller : semaine de validation, puis canal et code de suivi. */
const OTHER_WEEKS = [11, 10, 11, 10, 9, 9, 9, 8, 8, 8, 7, 7, 6, 6, 5, 5, 4, 3, 2, 1];
const OTHER_SOURCES: readonly (readonly [LaunchChannel, number | null])[] = [
  ["meta", 1],
  ["google", 3],
  ["meta", 2],
  ["direct", null],
  ["salon", 4],
  ["meta", 1],
  ["parrainage", null],
  ["google", 3],
  ["flyer", 5],
  ["direct", null],
];
/** Inscrits sans conseiller dont le dossier n'est pas validé : canal et code de suivi. */
const PENDING_SOURCES: readonly (readonly [LaunchChannel, number | null])[] = [
  ["meta", 1],
  ["meta", 2],
  ["google", 3],
  ["flyer", 5],
  ["direct", null],
  ["direct", null],
  ["salon", 4],
  ["parrainage", null],
];
/** Semaines d'inscription des dossiers pas encore validés (les plus récentes). */
const PENDING_WEEKS = [11, 10, 11, 9, 10, 8, 11, 9, 10, 7];
/** Parmi les inscrits sans conseiller pas validés : dossiers envoyés, dont en vérification. */
const PENDING_SENT = 3;
const PENDING_IN_REVIEW = 2;

function launchArrivals(): Arrival[] {
  const month = demoToday().slice(0, 8);
  const recent = (validatedOn: string) => (validatedOn.startsWith(month) ? 0 : 1);
  const signups = demoSignups();
  const advisorOf = new Map<number, number>();
  for (const signup of signups) {
    if (signup.artisan !== null && signup.status === "valide") {
      advisorOf.set(signup.artisan, signup.advisor);
    }
  }
  const arrivals: Arrival[] = [];
  const ranks = new Map<number, number>();
  // Validés ce mois-ci d'abord : ils prennent les semaines les plus récentes.
  const artisans = [...demoArtisans()].sort(
    (a, b) => recent(a.validatedOn) - recent(b.validatedOn) || a.n - b.n,
  );
  for (const artisan of artisans) {
    const advisor = advisorOf.get(artisan.n) ?? null;
    const rank = ranks.get(advisor ?? 0) ?? 0;
    ranks.set(advisor ?? 0, rank + 1);
    if (advisor !== null) {
      arrivals.push({
        week: advisorWeek(advisor, rank),
        canal: "commercial",
        advisor,
        code: null,
        validated: true,
      });
    } else {
      const [canal, code] = OTHER_SOURCES[rank % OTHER_SOURCES.length] ?? ["direct", null];
      arrivals.push({
        week: OTHER_WEEKS[rank % OTHER_WEEKS.length] ?? 0,
        canal,
        advisor: null,
        code,
        validated: true,
      });
    }
  }
  const pendingWeek = (i: number) => PENDING_WEEKS[i % PENDING_WEEKS.length] ?? CURRENT;
  signups
    .filter((signup) => signup.status !== "valide")
    .forEach((signup, i) => {
      arrivals.push({
        week: pendingWeek(i),
        canal: "commercial",
        advisor: signup.advisor,
        code: null,
        validated: false,
      });
    });
  PENDING_SOURCES.forEach(([canal, code], i) => {
    arrivals.push({ week: pendingWeek(i + 3), canal, advisor: null, code, validated: false });
  });
  return arrivals;
}

/** Semaine d'inscription : la semaine d'avant la validation, ou celle du dossier pas validé. */
const signupWeek = (a: Arrival) => (a.validated ? Math.max(0, a.week - 1) : a.week);

/** Arrivées qui comptent pour un membre : celles de son conseiller, ou de ses codes de suivi. */
function memberArrivals(member: MemberDef, arrivals: readonly Arrival[]): Arrival[] {
  const codes = new Set(CODES.filter((code) => code.member === member.n).map((code) => code.n));
  return arrivals.filter(
    (a) =>
      (member.advisor !== null && a.advisor === member.advisor) ||
      (a.code !== null && codes.has(a.code)),
  );
}

const validatedIn = (arrivals: readonly Arrival[], week: number) =>
  arrivals.filter((a) => a.validated && a.week === week).length;

// ---------------------------------------------------------------------------------------------
// Rythme : réglages et conseillers
// ---------------------------------------------------------------------------------------------

/**
 * Réglages du rythme, à l'échelle du monde fictif (la flotte cible, presque au complet) : 587
 * validés à la fin du recrutement, 7 par semaine et par conseiller après deux semaines à 3.
 */
const paceSettings = (cal: Calendar) => ({
  objectif_valides: GOAL,
  debut: cal.debut,
  fin: cal.fin,
  rythme_semaine: 7,
  rythme_demarrage: 3,
  semaines_demarrage: 2,
  repere_visites_jour: 8,
  classement_visible: true,
  email_lundi: true,
  alerte_retard: true,
});

/** Conseiller à temps partiel : objectif propre de quatre validés par semaine. */
const OWN_PACE: Readonly<Record<number, { rythme: number; raison: string }>> = {
  4: { rythme: 4, raison: "Temps partiel" },
};

function launchPace(cal: Calendar, arrivals: readonly Arrival[]): AdminPace {
  const settings = paceSettings(cal);
  // Huit semaines, celle du jour comprise, comme la base.
  const window = cal.weeks.map((semaine, week) => ({ semaine, week })).slice(-8);
  const conseillers = demoAdvisors()
    .filter((a) => a.status === "actif")
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
    .map((a) => {
      const own = arrivals.filter((arrival) => arrival.advisor === a.n && arrival.validated);
      const debut = addDays(cal.today, -a.startedDaysAgo);
      const rythme = OWN_PACE[a.n]?.rythme ?? null;
      const last = Math.max(-1, ...own.map((arrival) => arrival.week));
      const lastMonday = cal.weeks[last];
      return {
        id: a.id,
        nom: a.nom,
        zone: a.zone,
        debut,
        rythme_semaine: rythme,
        rythme_raison: OWN_PACE[a.n]?.raison ?? null,
        weeks: window.map(({ semaine, week }) => ({
          semaine,
          valides: validatedIn(own, week),
          objectif: paceObjective(settings, { debut, rythme }, semaine),
        })),
        // Dernière validation : aujourd'hui si elle est de la semaine, sinon le jeudi de sa semaine.
        dernier_valide:
          lastMonday === undefined
            ? null
            : last === CURRENT
              ? `${cal.today}T08:40:00.000Z`
              : `${addDays(lastMonday, 3)}T14:20:00.000Z`,
      };
    });
  return { today: cal.today, settings, conseillers };
}

// ---------------------------------------------------------------------------------------------
// Chiffres et couverture
// ---------------------------------------------------------------------------------------------

/** Artisans validés par case métier × commune pour qu'elle soit couverte (valeur par défaut). */
const COVERAGE_THRESHOLD = 3;

/** Cibles permanentes de l'équipe (importées avec le plan, dans la vraie vie). */
const TEAM_TARGETS: readonly (readonly [LaunchTarget["indicateur"], number])[] = [
  ["valides_semaine", 10],
  ["cases_sous_seuil", 30],
  ["dossiers_48h_pct", 90],
  ["fiches_completes_pct", 80],
  ["app_installee_pct", 70],
  ["premier_devis_perso_pct", 40],
  ["demandes_semaine", 60],
  ["demandes_par_artisan", 2],
  ["reponse_72h_pct", 85],
  ["devis_envoye_pct", 60],
  ["abonnes_pct", 50],
];

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

function launchFigures(
  cal: Calendar,
  members: readonly MemberDef[],
  arrivals: readonly Arrival[],
): LaunchFigures {
  const artisans = demoArtisans();
  const settings = paceSettings(cal);
  const validated = arrivals.filter((a) => a.validated);
  const valides = validated.length;
  const signups = demoSignups().filter((signup) => signup.status !== "valide");
  // Dossiers envoyés sans être validés : en vérification, refusés ou suspendus depuis.
  const sent = signups.filter((signup) => signup.status !== "brouillon").length + PENDING_SENT;
  const inReview =
    signups.filter((signup) => signup.status === "en_verification").length + PENDING_IN_REVIEW;
  const subscribers = artisans.filter((a) => !a.trial).length;
  const active = artisans.filter((a) => a.visible && !a.paused).length;
  // Quatre abonnés ont payé sans passer par l'essai.
  const withoutTrial = Math.min(4, subscribers);

  let inscritsCumul = 0;
  let validesCumul = 0;
  const past = cal.weeks.map((semaine, week) => {
    const inscrits = arrivals.filter((a) => signupWeek(a) === week).length;
    const done = validatedIn(arrivals, week);
    inscritsCumul += inscrits;
    validesCumul += done;
    return {
      semaine,
      inscrits,
      valides: done,
      inscrits_cumul: inscritsCumul,
      valides_cumul: validesCumul,
    };
  });
  // Semaines à venir, jusqu'à la fin du recrutement : la base recopie le cumul.
  const coming = Array.from({ length: WEEKS_LEFT }, (_, i) => ({
    semaine: addDays(cal.monday, 7 * (i + 1)),
    inscrits: 0,
    valides: 0,
    inscrits_cumul: inscritsCumul,
    valides_cumul: validesCumul,
  }));

  const team = members.filter((m) => m.active);
  const targets: LaunchTarget[] = [
    // Cible de validés de chaque semaine : le plan de l'onglet Rythme, jusqu'à l'objectif.
    ...pacePlan(settings).map((week) => ({
      indicateur: "valides_cumul" as const,
      member_id: null,
      jour: week.semaine,
      valeur: week.cumul,
    })),
    { indicateur: "inscrits_cumul", member_id: null, jour: cal.fin, valeur: 260 },
    ...TEAM_TARGETS.map(([indicateur, valeur]) => ({
      indicateur,
      member_id: null,
      jour: null,
      valeur,
    })),
    ...team
      .filter((m) => m.kind === "commercial")
      .map((m) => ({
        indicateur: "valides_semaine" as const,
        member_id: memberId(m.n),
        jour: null,
        valeur: settings.rythme_semaine,
      })),
  ];

  return {
    today: cal.today,
    settings: {
      debut_recrutement: cal.debut,
      fin_recrutement: cal.fin,
      seuil_couverture: COVERAGE_THRESHOLD,
      seuil_fiche_complete: 100,
    },
    targets,
    totals: {
      inscrits: arrivals.length,
      dossiers_envoyes: valides + sent,
      valides,
      fiches_completes: Math.round(valides * 0.72),
      en_essai: valides - withoutTrial,
      abonnes: subscribers,
    },
    weeks: [...past, ...coming],
    channels: LAUNCH_CHANNELS.flatMap((canal) => {
      const own = arrivals.filter((a) => a.canal === canal);
      return own.length === 0
        ? []
        : [
            {
              canal,
              inscrits: own.length,
              valides: own.filter((a) => a.validated).length,
              valides_semaine: validatedIn(own, CURRENT),
            },
          ];
    }),
    members: team.map((m) => {
      const own = memberArrivals(m, arrivals);
      return {
        member_id: memberId(m.n),
        nom: m.nom,
        kind: m.kind,
        objectif: m.objectif,
        inscrits: own.length,
        valides: own.filter((a) => a.validated).length,
        valides_semaine: validatedIn(own, CURRENT),
        weeks: cal.weeks
          .map((semaine, week) => ({ semaine, valides: validatedIn(own, week) }))
          .slice(-8),
        dossiers_traites: m.reviews[0],
        dossiers_mesurables: m.reviews[1],
        dossiers_48h: m.reviews[2],
      };
    }),
    quality: {
      dossiers_decides: team.reduce((sum, m) => sum + m.reviews[1], 0),
      dossiers_48h: team.reduce((sum, m) => sum + m.reviews[2], 0),
      en_attente: inReview,
      en_attente_48h: 1,
      fiches_completes: Math.round(valides * 0.72),
      valides,
      app_installee: Math.round(valides * 0.61),
      premier_devis_perso: Math.round(valides * 0.39),
    },
    activity: {
      demandes_semaine: 57,
      demandes_semaine_precedente: 49,
      artisans_actifs: active,
      artisans_4_demandes: artisans.filter((a) => a.received >= 4).length,
      demandes_par_artisan_mediane: median(artisans.map((a) => a.received)),
      demandes_72h: 46,
      demandes_repondues_72h: 41,
      artisans_devis_envoye: Math.round(active * 0.55),
      essais: valides - withoutTrial,
      essais_termines: subscribers,
      abonnes_apres_essai: subscribers - withoutTrial,
      abonnes: subscribers,
    },
  };
}

/** Communes pilotes : la ville principale de chaque secteur (numéro du secteur, code INSEE, nom). */
const PILOT_COMMUNES: readonly (readonly [number, string, string])[] = [
  [1, "06088", "Nice"],
  [2, "06083", "Menton"],
  [3, "06004", "Antibes"],
  [4, "06029", "Cannes"],
  [5, "06069", "Grasse"],
];

/** Couverture métier × commune pilote : les artisans fictifs, par métier exercé et par secteur. */
function launchCoverage(): LaunchCoverage {
  const artisans = demoArtisans();
  return {
    seuil: COVERAGE_THRESHOLD,
    communes: PILOT_COMMUNES.map(([, code_insee, nom]) => ({ code_insee, nom })),
    trades: DEMO_TRADES.map(([code, label]) => ({ code, label })),
    cells: DEMO_TRADES.flatMap(([trade]) =>
      PILOT_COMMUNES.flatMap(([sector, code_insee]) => {
        const n = artisans.filter(
          (a) => a.sector === sector && a.tradeCodes.includes(trade),
        ).length;
        return n > 0 ? [{ trade, code_insee, n }] : [];
      }),
    ),
  };
}

// ---------------------------------------------------------------------------------------------
// Codes de suivi
// ---------------------------------------------------------------------------------------------

/** Lien d'inscription d'un code de suivi et son QR code (même calcul que la lecture). */
function codeLink(code: string) {
  const link = partnerLinks(env.NEXT_PUBLIC_SITE_URL, code).pros;
  return { link, qr: qrSvg(link) };
}

const codeCounts = (code: CodeDef, arrivals: readonly Arrival[]) => {
  const own = arrivals.filter((a) => a.code === code.n);
  return { inscrits: own.length, valides: own.filter((a) => a.validated).length };
};

// ---------------------------------------------------------------------------------------------
// Vues
// ---------------------------------------------------------------------------------------------

/** Vues de démonstration du lancement (planning, chiffres, codes de suivi, rythme, tâches). */
export const lancementDemo: AdminDemoViews = {
  lancement: () => {
    const members = launchMembers();
    const cal = launchCalendar();
    return {
      // « Mon planning » : celui de l'associé qui tient la démonstration.
      meId: memberId(1),
      members: members.map(memberRow),
      tasks: taskRows(cal).map((row) => ({ ...boardTask(row, null), member_id: row.member_id })),
      accounts: launchAccounts(members),
    };
  },

  "lancement-chiffres": () => {
    const cal = launchCalendar();
    return {
      renderedAt: demoAt(0),
      figures: launchFigures(cal, launchMembers(), launchArrivals()),
      coverage: launchCoverage(),
    };
  },

  "lancement-codes": () => {
    const members = launchMembers();
    const arrivals = launchArrivals();
    return {
      codes: CODES.map((code) => ({
        id: demoId("92", code.n),
        code: code.code,
        libelle: code.libelle,
        canal: code.canal,
        member_nom: members.find((m) => m.n === code.member)?.nom ?? "",
        ...codeCounts(code, arrivals),
        active: code.active,
        ...codeLink(code.code),
      })),
      members: members.filter((m) => m.active).map((m) => ({ id: memberId(m.n), nom: m.nom })),
    };
  },

  "lancement-codes-fiche": ({ id }) => {
    const n = demoNumber("92", id);
    const code = CODES.find((row) => row.n === n);
    if (!code) return null;
    return {
      code: {
        id: demoId("92", code.n),
        code: code.code,
        libelle: code.libelle,
        canal: code.canal,
        member_id: memberId(code.member),
        active: code.active,
      },
      ...codeLink(code.code),
      members: launchMembers()
        .filter((m) => m.active || m.n === code.member)
        .map((m) => ({ id: memberId(m.n), nom: m.nom })),
    };
  },

  "lancement-rythme": () => {
    const cal = launchCalendar();
    const arrivals = launchArrivals();
    return {
      pace: launchPace(cal, arrivals),
      figures: launchFigures(cal, launchMembers(), arrivals),
    };
  },

  "lancement-rythme-reglages": () => ({
    pace: launchPace(launchCalendar(), launchArrivals()),
  }),

  "lancement-taches-nouvelle": () => ({
    members: launchMembers().map((m) => ({ id: memberId(m.n), nom: m.nom })),
    task: null,
  }),

  "lancement-taches-fiche": ({ id }) => {
    const n = demoNumber("91", id);
    const task = TASKS.find((row) => row.n === n);
    if (!task) return null;
    return {
      members: launchMembers().map((m) => ({ id: memberId(m.n), nom: m.nom })),
      task: taskRow(task, launchCalendar()),
    };
  },

  "lancement-fiche": ({ id }) => {
    const n = demoNumber("90", id);
    const members = launchMembers();
    const member = members.find((m) => m.n === n);
    if (!member) return null;
    const cal = launchCalendar();
    const arrivals = launchArrivals();
    const figures = launchFigures(cal, members, arrivals);
    const own = memberId(member.n);
    return {
      member: memberRow(member),
      // Ses tâches et celles partagées avec toute l'équipe.
      tasks: taskRows(cal)
        .filter((row) => row.member_id === own || row.partage)
        .map((row) => boardTask(row, own)),
      accounts: launchAccounts(members),
      today: figures.today,
      figures: {
        targets: figures.targets,
        results: figures.members.find((row) => row.member_id === own) ?? null,
      },
      codes: CODES.filter((code) => code.member === member.n).map((code) => ({
        id: demoId("92", code.n),
        code: code.code,
        libelle: code.libelle,
        canal: code.canal,
        ...codeCounts(code, arrivals),
        active: code.active,
      })),
    };
  },
};
