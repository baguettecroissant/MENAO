import {
  COMMERCIAL_SECTORS,
  parisDateTime,
  parisLocalToDate,
  type ChantierEvent,
  type ChantierStatus,
  type HoursRange,
} from "@menao/core";
import type { Database } from "@menao/db";
import type { TeamRole } from "../guard";
import type { ReceptionSettings, ReceptionState } from "../reception";
import { demoStaff as demoTeam } from "./pilotage-monde";
import {
  DEMO_TRADES,
  demoArtisans,
  demoClients,
  demoId,
  demoToday,
  seeded,
  type DemoArtisan,
  type DemoClient,
} from "./world";

/**
 * Monde fictif du groupe « suivi » (ADR 0423) : demandes, chantiers, tickets et comptes, liés aux
 * artisans et aux particuliers du monde commun. Tout est tiré d'une graine fixe ; les instants sont
 * gardés en minutes par rapport à maintenant (« il y a 3 h », « expire dans 2 h ») et ne deviennent
 * des dates qu'au moment de servir une vue. Aucune donnée personnelle réelle.
 *
 * Identifiants : demandes `b1` (1 à 60), envois à un artisan `b2`, avis `b5`, notes sur un client
 * `b6`, visiteurs sans compte `b9` ; chantiers `e1` (1 à 42), événements `e2`, devis `e3`,
 * paiements `e4`, factures `e5`, PV `e6` ; tickets `f1` (1 à 24), notes `f2`, fil `f3`, messages
 * signalés `f4`. L'équipe MENAO est celle du groupe « pilotage » (`pilotage-monde.ts`).
 */

type Enums = Database["public"]["Enums"];

const HOUR = 60;
const DAY = 24 * HOUR;

/** Nombre de demandes, de chantiers (les demandes 1 à 42 ont le chantier du même numéro) et de tickets. */
export const DEMO_PROJECT_COUNT = 60;
export const DEMO_CHANTIER_COUNT = 42;
export const DEMO_TICKET_COUNT = 24;

const pad = (n: number, size: number) => String(n).padStart(size, "0");
const roundTo = (value: number, step: number) => Math.round(value / step) * step;

// ---------------------------------------------------------------------------
// Équipe MENAO
// ---------------------------------------------------------------------------

export type DemoStaff = {
  n: number;
  id: string;
  /** « Antoine V. » */
  name: string;
  email: string;
  role: TeamRole;
  /** Dernière connexion, en minutes avant maintenant ; null : invitation jamais ouverte. */
  lastSeenMinutes: number | null;
  /** Invitation envoyée, en jours avant maintenant. */
  invitedDays: number;
};

/**
 * L'équipe fictive : la même que celle des réglages (groupe « pilotage »), avec ses identifiants.
 * Les n° 1 et 2 sont admins, les n° 3 et 4 au support ; le n° 1 tient la démonstration (« Mes
 * tickets »).
 */
export function demoStaff(): DemoStaff[] {
  return demoTeam().map((member) => ({
    n: member.n,
    id: member.id,
    name: member.fullName,
    email: member.email,
    role: member.role,
    lastSeenMinutes: member.lastSeenMinutes,
    invitedDays: member.invitedDays,
  }));
}

// ---------------------------------------------------------------------------
// Demandes
// ---------------------------------------------------------------------------

type TradeCode = (typeof DEMO_TRADES)[number][0];

type Job = {
  title: string;
  description: string;
  rooms: string[];
  works: string[];
  lieu: Enums["project_lieu_type"];
  surface: Enums["project_surface"] | null;
  /** Ordre de grandeur du devis, en centimes TTC. */
  baseCents: number;
};

/** Deux travaux types par métier : titre du chantier, description du client, critères. */
const JOBS: Record<TradeCode, readonly [Job, Job]> = {
  electricien: [
    {
      title: "Remplacement du tableau électrique",
      description:
        "Mon tableau électrique a plus de trente ans et disjoncte dès que le four et le lave-linge tournent ensemble. Je voudrais le faire remplacer et remettre l'installation aux normes.",
      rooms: ["Entrée / couloir"],
      works: ["Tableau électrique", "Mise aux normes"],
      lieu: "appartement",
      surface: null,
      baseCents: 240_000,
    },
    {
      title: "Borne de recharge dans le garage",
      description:
        "Nous venons d'acheter une voiture électrique. Il faudrait installer une borne de recharge dans le garage, à une dizaine de mètres du compteur.",
      rooms: ["Garage"],
      works: ["Borne de recharge"],
      lieu: "maison",
      surface: null,
      baseCents: 180_000,
    },
  ],
  plombier: [
    {
      title: "Fuite sous l'évier de la cuisine",
      description:
        "Une fuite est apparue sous l'évier, le meuble commence à gonfler. J'ai coupé l'arrivée d'eau de la cuisine en attendant.",
      rooms: ["Cuisine"],
      works: ["Recherche et réparation de fuite"],
      lieu: "appartement",
      surface: null,
      baseCents: 45_000,
    },
    {
      title: "Remplacement du chauffe-eau",
      description:
        "Notre chauffe-eau de 200 litres ne chauffe presque plus et il a quinze ans. Nous voulons le remplacer par un modèle équivalent.",
      rooms: ["Buanderie"],
      works: ["Chauffe-eau"],
      lieu: "maison",
      surface: null,
      baseCents: 160_000,
    },
  ],
  chauffagiste: [
    {
      title: "Pompe à chaleur air/eau",
      description:
        "Nous souhaitons remplacer notre chaudière au fioul par une pompe à chaleur air/eau, en gardant les radiateurs existants. Maison de 120 m² sur deux niveaux.",
      rooms: [],
      works: ["Pompe à chaleur"],
      lieu: "maison",
      surface: "plus_50",
      baseCents: 1_450_000,
    },
    {
      title: "Remplacement de la chaudière gaz",
      description:
        "La chaudière gaz de l'appartement tombe en panne tous les hivers. Je voudrais un devis pour une chaudière à condensation.",
      rooms: ["Cuisine"],
      works: ["Chaudière"],
      lieu: "appartement",
      surface: null,
      baseCents: 520_000,
    },
  ],
  climaticien: [
    {
      title: "Climatisation réversible du séjour",
      description:
        "Le séjour est exposé plein sud et devient invivable l'été. Je cherche une climatisation réversible, unité extérieure sur le balcon.",
      rooms: ["Salon / séjour"],
      works: ["Climatisation"],
      lieu: "appartement",
      surface: "20_50",
      baseCents: 290_000,
    },
    {
      title: "Climatisation de deux chambres",
      description:
        "Nous voulons climatiser les deux chambres de l'étage avec une seule unité extérieure, la plus silencieuse possible.",
      rooms: ["Chambre"],
      works: ["Climatisation"],
      lieu: "maison",
      surface: "20_50",
      baseCents: 410_000,
    },
  ],
  macon: [
    {
      title: "Ouverture d'un mur porteur",
      description:
        "Nous voulons ouvrir le mur entre la cuisine et le séjour, sur environ trois mètres. Le mur est porteur, une étude sera sans doute nécessaire.",
      rooms: ["Cuisine", "Salon / séjour"],
      works: ["Ouverture de mur porteur"],
      lieu: "maison",
      surface: null,
      baseCents: 680_000,
    },
    {
      title: "Terrasse en béton",
      description:
        "Je voudrais faire couler une terrasse en béton d'environ 30 m² devant la maison, prête à carreler, avec une légère pente pour l'eau de pluie.",
      rooms: [],
      works: ["Terrasse en béton"],
      lieu: "jardin",
      surface: "20_50",
      baseCents: 890_000,
    },
  ],
  peintre: [
    {
      title: "Peinture du séjour et de l'entrée",
      description:
        "Les murs et les plafonds du séjour et de l'entrée sont à repeindre en blanc, avec quelques fissures à reprendre avant.",
      rooms: ["Salon / séjour", "Entrée / couloir"],
      works: ["Peinture intérieure"],
      lieu: "appartement",
      surface: "20_50",
      baseCents: 260_000,
    },
    {
      title: "Peinture de trois chambres",
      description:
        "Trois chambres à repeindre, murs et boiseries, dont une avec du papier peint à décoller. Les meubles peuvent être déplacés.",
      rooms: ["Chambre"],
      works: ["Peinture intérieure"],
      lieu: "maison",
      surface: "20_50",
      baseCents: 310_000,
    },
  ],
  plaquiste: [
    {
      title: "Cloison pour créer un bureau",
      description:
        "Je veux séparer le fond du séjour par une cloison avec une porte, pour en faire un bureau d'environ 8 m², avec une bonne isolation phonique.",
      rooms: ["Bureau"],
      works: ["Cloisons"],
      lieu: "appartement",
      surface: "moins_10",
      baseCents: 210_000,
    },
    {
      title: "Faux plafond du salon",
      description:
        "Le plafond du salon est abîmé. Nous voudrions un faux plafond en plaques de plâtre avec des spots encastrés.",
      rooms: ["Salon / séjour"],
      works: ["Faux plafond"],
      lieu: "maison",
      surface: "20_50",
      baseCents: 340_000,
    },
  ],
  carreleur: [
    {
      title: "Carrelage de la salle de bain",
      description:
        "Salle de bain de 6 m² à refaire : sol et murs autour de la douche. L'ancien carrelage est à déposer.",
      rooms: ["Salle de bain"],
      works: ["Carrelage"],
      lieu: "appartement",
      surface: "moins_10",
      baseCents: 280_000,
    },
    {
      title: "Carrelage de la terrasse",
      description:
        "Terrasse de 25 m² à carreler sur une dalle existante, en grès cérame antidérapant, avec les plinthes.",
      rooms: [],
      works: ["Carrelage extérieur"],
      lieu: "jardin",
      surface: "20_50",
      baseCents: 520_000,
    },
  ],
  menuisier: [
    {
      title: "Remplacement de quatre fenêtres",
      description:
        "Quatre fenêtres en simple vitrage à remplacer par du double vitrage, en bois ou en aluminium selon le prix.",
      rooms: ["Salon / séjour", "Chambre"],
      works: ["Fenêtres"],
      lieu: "appartement",
      surface: null,
      baseCents: 620_000,
    },
    {
      title: "Dressing sur mesure",
      description:
        "Je cherche un menuisier pour un dressing sur mesure dans une chambre sous pente, sur trois mètres de large.",
      rooms: ["Chambre"],
      works: ["Agencement sur mesure"],
      lieu: "maison",
      surface: null,
      baseCents: 380_000,
    },
  ],
  couvreur: [
    {
      title: "Réparation de la toiture après une fuite",
      description:
        "Après les dernières pluies, une tache est apparue au plafond de la chambre. Plusieurs tuiles semblent déplacées côté rue.",
      rooms: ["Toiture"],
      works: ["Réparation de toiture"],
      lieu: "maison",
      surface: null,
      baseCents: 240_000,
    },
    {
      title: "Remplacement des gouttières",
      description:
        "Les gouttières en zinc fuient à plusieurs endroits. Il faudrait les remplacer sur toute la façade, environ 18 mètres.",
      rooms: ["Toiture", "Façade"],
      works: ["Gouttières"],
      lieu: "maison",
      surface: null,
      baseCents: 190_000,
    },
  ],
  charpentier: [
    {
      title: "Charpente d'un abri de jardin",
      description:
        "Nous voulons couvrir une terrasse de 20 m² avec une charpente en bois traditionnelle, prête à recevoir des tuiles.",
      rooms: ["Terrasse"],
      works: ["Charpente bois"],
      lieu: "maison",
      surface: null,
      baseCents: 780_000,
    },
    {
      title: "Renfort d'une charpente ancienne",
      description:
        "Deux pannes de la charpente fléchissent dans les combles. Il faudrait les renforcer ou les remplacer avant d'isoler.",
      rooms: ["Combles"],
      works: ["Renfort de charpente"],
      lieu: "maison",
      surface: null,
      baseCents: 520_000,
    },
  ],
  facadier: [
    {
      title: "Ravalement de la façade",
      description:
        "L'enduit de la façade sud se fissure et se décolle par plaques. Nous voulons un ravalement complet, avec un enduit de la même teinte.",
      rooms: ["Façade"],
      works: ["Ravalement", "Enduit"],
      lieu: "maison",
      surface: "plus_50",
      baseCents: 1_150_000,
    },
    {
      title: "Reprise de fissures et peinture de façade",
      description:
        "Quelques fissures fines sont apparues autour des fenêtres. Il faudrait les reprendre et repeindre la façade côté rue.",
      rooms: ["Façade"],
      works: ["Fissures", "Peinture de façade"],
      lieu: "maison",
      surface: "plus_50",
      baseCents: 640_000,
    },
  ],
  serrurier: [
    {
      title: "Porte blindée de l'appartement",
      description:
        "Je voudrais remplacer la porte d'entrée de mon appartement par une porte blindée avec une serrure trois points.",
      rooms: ["Entrée / couloir"],
      works: ["Porte blindée"],
      lieu: "appartement",
      surface: null,
      baseCents: 260_000,
    },
    {
      title: "Garde-corps et portillon en acier",
      description:
        "Il nous faut un garde-corps en acier pour la terrasse, sur 6 mètres, et un portillon assorti pour l'escalier du jardin.",
      rooms: ["Terrasse"],
      works: ["Garde-corps", "Portillon"],
      lieu: "maison",
      surface: null,
      baseCents: 340_000,
    },
  ],
  terrassier: [
    {
      title: "Terrassement pour une piscine",
      description:
        "Nous faisons poser une piscine de 8 mètres par 4. Il faut creuser, évacuer la terre et préparer le fond de fouille.",
      rooms: [],
      works: ["Terrassement", "Évacuation des terres"],
      lieu: "jardin",
      surface: "plus_50",
      baseCents: 690_000,
    },
    {
      title: "Allée carrossable et drainage",
      description:
        "Le chemin d'accès à la maison se ravine à chaque orage. Nous voulons une allée carrossable stabilisée et un drain le long du talus.",
      rooms: [],
      works: ["Allée", "Drainage"],
      lieu: "jardin",
      surface: "plus_50",
      baseCents: 830_000,
    },
  ],
  paysagiste: [
    {
      title: "Haie et gazon du jardin",
      description:
        "Jardin de 200 m² à reprendre après des travaux : une haie le long de la clôture et un gazon à semer.",
      rooms: [],
      works: ["Plantations", "Gazon"],
      lieu: "jardin",
      surface: "plus_50",
      baseCents: 450_000,
    },
    {
      title: "Arrosage automatique du jardin",
      description:
        "Nous voudrions un arrosage automatique enterré pour le gazon et les massifs, avec un programmateur.",
      rooms: [],
      works: ["Arrosage automatique"],
      lieu: "jardin",
      surface: "plus_50",
      baseCents: 320_000,
    },
  ],
};

export type DemoRequest = {
  id: string;
  artisan: DemoArtisan;
  status: Enums["request_status"];
  /** Minutes écoulées depuis l'envoi, la réponse et l'annulation. */
  sentAgo: number;
  respondedAgo: number | null;
  cancelledAgo: number | null;
  /** Minutes avant la fin du délai de réponse de 72 h (négatif : dépassé). */
  expiresIn: number;
  refusalReason: Enums["refusal_reason"] | null;
  refusalDetail: string | null;
};

/** Étape d'une demande, comme la calcule la base (`admin_projects`). */
export type DemoProjectStage = "non_envoyee" | "en_attente" | "chantier" | "sans_suite";

export type DemoProject = {
  n: number;
  id: string;
  /** Particulier du monde commun ; null pour un visiteur sans compte. */
  client: DemoClient | null;
  userId: string;
  tradeCode: string;
  trade: string;
  job: Job;
  city: string;
  postalCode: string;
  address: string | null;
  /** Minutes écoulées depuis la création. */
  createdAgo: number;
  stage: DemoProjectStage;
  requests: DemoRequest[];
  /** Message joint à la demande, parfois. */
  message: string | null;
  urgent: boolean;
  dateMode: Enums["project_date_mode"];
  /** Début souhaité, en jours à partir d'aujourd'hui (mode « date »). */
  dateInDays: number | null;
  aiConfidence: number | null;
  /** Numéro du chantier ouvert par cette demande, sinon null. */
  chantierN: number | null;
};

/** Demandes sans chantier (n° 43 à 60) : étape et âge en minutes ; trois expirent sous 12 h. */
const OPEN_PROJECTS: readonly {
  stage: Exclude<DemoProjectStage, "chantier">;
  ago: number;
  visitor?: boolean;
}[] = [
  { stage: "sans_suite", ago: 12 * DAY },
  { stage: "sans_suite", ago: 10 * DAY + 3 * HOUR },
  { stage: "sans_suite", ago: 8 * DAY },
  { stage: "sans_suite", ago: 6 * DAY + 5 * HOUR },
  { stage: "sans_suite", ago: 5 * DAY },
  { stage: "sans_suite", ago: 4 * DAY + 2 * HOUR },
  { stage: "en_attente", ago: 70 * HOUR },
  { stage: "en_attente", ago: 66 * HOUR },
  { stage: "en_attente", ago: 61 * HOUR + 30 },
  { stage: "en_attente", ago: 50 * HOUR },
  { stage: "non_envoyee", ago: 47 * HOUR },
  { stage: "en_attente", ago: 30 * HOUR },
  { stage: "en_attente", ago: 21 * HOUR },
  { stage: "non_envoyee", ago: 19 * HOUR, visitor: true },
  { stage: "en_attente", ago: 9 * HOUR },
  { stage: "en_attente", ago: 4 * HOUR },
  { stage: "non_envoyee", ago: 2 * HOUR, visitor: true },
  { stage: "en_attente", ago: 50 },
];

const REFUSAL_REASONS: readonly Enums["refusal_reason"][] = [
  "planning_complet",
  "hors_expertise",
  "hors_zone",
  "autre",
];

const MESSAGES = [
  "Je suis disponible en fin de journée, après 18 h.",
  "Merci de m'appeler avant de passer, l'interphone ne fonctionne pas.",
  "Je peux envoyer d'autres photos si besoin.",
];

const STREETS = ["avenue des Exemples", "rue de la Démonstration", "chemin du Modèle"];

/** Réponses des artisans contactés, selon l'étape de la demande. */
function requestPlan(
  stage: DemoProjectStage,
  n: number,
  sentAgo: number,
): Enums["request_status"][] {
  const expired = sentAgo > 72 * HOUR;
  const count = 1 + (n % 3);
  switch (stage) {
    case "non_envoyee":
      return [];
    case "en_attente": {
      const plan: Enums["request_status"][] = ["envoyee", "refusee", "envoyee"];
      return plan.slice(0, count);
    }
    case "sans_suite": {
      const cycle: Enums["request_status"][] = ["refusee", "expiree", "annulee"];
      return Array.from({ length: count }, (_, i) => cycle[(n + i) % cycle.length] ?? "refusee");
    }
    case "chantier": {
      // L'artisan retenu, puis les autres : refus, délai dépassé, annulation par le client.
      const others: Enums["request_status"][] = [
        n % 2 === 0 && expired ? "expiree" : "refusee",
        expired ? "annulee" : "envoyee",
      ];
      return ["acceptee", ...others.slice(0, count - 1)];
    }
  }
}

function buildProjects(artisans: DemoArtisan[], clients: DemoClient[]): DemoProject[] {
  const random = seeded(23);
  const available = artisans.filter((a) => a.visible && !a.paused);
  const projects: DemoProject[] = [];
  for (let n = 1; n <= DEMO_PROJECT_COUNT; n += 1) {
    const open = n > DEMO_CHANTIER_COUNT ? OPEN_PROJECTS[n - DEMO_CHANTIER_COUNT - 1] : undefined;
    const stage: DemoProjectStage = open?.stage ?? "chantier";
    // Les chantiers les plus avancés viennent des demandes les plus anciennes (jusqu'à trois mois).
    const back = DEMO_CHANTIER_COUNT - n;
    const createdAgo =
      open?.ago ?? Math.round((1.2 + back * 0.8 + back * back * 0.03) * DAY + random() * 10 * HOUR);
    // 48 particuliers ont une demande ou deux ; les douze derniers viennent de s'inscrire.
    const client = open?.visitor ? null : (clients[(n * 11) % 48] ?? null);
    const sector = COMMERCIAL_SECTORS[n % COMMERCIAL_SECTORS.length];
    const city = client?.city ?? sector?.name.split(" – ")[0] ?? "Nice";
    const postalCode = client?.postalCode ?? sector?.postalCodes[0] ?? "06000";
    const [tradeCode, trade] =
      DEMO_TRADES[Math.floor(random() * DEMO_TRADES.length)] ?? DEMO_TRADES[0];
    const job = JOBS[tradeCode][n % 2 === 0 ? 0 : 1];

    // Artisans du métier, ceux de la commune d'abord.
    const sameTrade = available.filter((a) => a.tradeCodes[0] === tradeCode);
    const pool = sameTrade.length > 0 ? sameTrade : available;
    const rotate = (list: DemoArtisan[]) =>
      list.length ? [...list.slice(n % list.length), ...list.slice(0, n % list.length)] : [];
    const ordered = [
      ...rotate(pool.filter((a) => a.city === city)),
      ...rotate(pool.filter((a) => a.city !== city)),
    ];

    const sentAgo = Math.max(1, createdAgo - 4);
    let acceptedAgo: number | null = null;
    const requests: DemoRequest[] = [];
    for (const [index, status] of requestPlan(stage, n, sentAgo).entries()) {
      const artisan = ordered[index];
      const delay = random();
      if (!artisan) continue;
      const request: DemoRequest = {
        id: demoId("b2", n * 10 + index + 1),
        artisan,
        status,
        sentAgo,
        respondedAgo: null,
        cancelledAgo: null,
        expiresIn: 72 * HOUR - sentAgo,
        refusalReason: null,
        refusalDetail: null,
      };
      if (status === "acceptee") {
        acceptedAgo = Math.max(20, sentAgo - Math.round(HOUR + delay * 14 * HOUR));
        request.respondedAgo = acceptedAgo;
      } else if (status === "refusee") {
        request.respondedAgo = Math.max(5, sentAgo - Math.round(30 + delay * 6 * HOUR));
        request.refusalReason = REFUSAL_REASONS[(n + index) % REFUSAL_REASONS.length] ?? "autre";
        request.refusalDetail =
          request.refusalReason === "autre" ? "En congés jusqu'à la fin du mois." : null;
      } else if (status === "annulee") {
        request.cancelledAgo = Math.max(
          5,
          acceptedAgo === null ? sentAgo - 20 * HOUR : acceptedAgo - 30,
        );
      }
      requests.push(request);
    }

    const dateMode: Enums["project_date_mode"] =
      n % 3 === 0 ? "date" : n % 3 === 1 ? "des_que_possible" : "inconnue";
    projects.push({
      n,
      id: demoId("b1", n),
      client,
      userId: client?.id ?? demoId("b9", n),
      tradeCode,
      trade,
      job,
      city,
      postalCode,
      address: n % 2 === 0 ? `${10 + n} ${STREETS[n % STREETS.length] ?? STREETS[0]}` : null,
      createdAgo,
      stage,
      requests,
      message: n % 4 === 1 ? (MESSAGES[n % MESSAGES.length] ?? null) : null,
      urgent: n % 7 === 0,
      dateMode,
      dateInDays: dateMode === "date" ? 10 + (n % 20) : null,
      // Quelques descriptions trop courtes n'ont pas été analysées par l'IA.
      aiConfidence: n % 13 === 0 ? null : Math.round((0.72 + random() * 0.25) * 100) / 100,
      chantierN: stage === "chantier" ? n : null,
    });
  }
  return projects;
}

// ---------------------------------------------------------------------------
// Chantiers
// ---------------------------------------------------------------------------

export type DemoChantierEvent = {
  id: string;
  event: ChantierEvent;
  actor: "artisan" | "particulier" | "admin" | "systeme";
  ago: number;
};

export type DemoQuote = {
  id: string;
  /** Null tant que le devis est un brouillon. */
  numero: string | null;
  version: number;
  status: Enums["quote_status"];
  totalCents: number;
  sentAgo: number | null;
  signedAgo: number | null;
};

export type DemoPayment = {
  id: string;
  kind: Enums["payment_kind"];
  amountCents: number;
  status: Enums["payment_status"];
  createdAgo: number;
  paidAgo: number | null;
};

export type DemoInvoice = {
  id: string;
  kind: Enums["payment_kind"];
  numero: string;
  issuedAgo: number;
  totalCents: number;
};

export type DemoReceptionReport = {
  id: string;
  numero: string;
  status: Enums["reception_status"];
  withReserves: boolean;
  signedAgo: number | null;
};

export type DemoChantier = {
  n: number;
  id: string;
  project: DemoProject;
  /** Demande acceptée qui a ouvert le chantier. */
  request: DemoRequest;
  artisan: DemoArtisan;
  client: DemoClient;
  status: ChantierStatus;
  title: string;
  /** Minutes écoulées depuis la création et depuis la dernière activité. */
  createdAgo: number;
  lastAgo: number;
  /** Démarrage, en minutes à partir de maintenant (négatif : déjà commencé) ; null si non fixé. */
  startIn: number | null;
  events: DemoChantierEvent[];
  quotes: DemoQuote[];
  payments: DemoPayment[];
  invoices: DemoInvoice[];
  receptions: DemoReceptionReport[];
  /** Devis retenu par la liste (signé, sinon envoyé) et total déjà payé, en centimes. */
  quoteCents: number | null;
  paidCents: number;
};

/** Statut des chantiers 1 à 42, du plus ancien (clôturé) au plus récent (rendez-vous fixé). */
const STATUS_RUNS: readonly (readonly [ChantierStatus, number])[] = [
  ["cloture", 4],
  ["receptionne", 1],
  ["annule", 1],
  ["reserves_a_lever", 2],
  ["devis_refuse", 1],
  ["en_litige", 1],
  ["travaux_termines", 2],
  ["en_cours", 5],
  ["planifie", 3],
  ["acompte_paye", 3],
  ["devis_signe", 2],
  ["devis_en_revision", 2],
  ["devis_envoye", 6],
  ["rdv_planifie", 9],
];
const CHANTIER_STATUSES = STATUS_RUNS.flatMap(([status, count]) =>
  Array.from({ length: count }, () => status),
);

const SIGNED: ChantierEvent[] = ["rdv_fixe", "devis_envoye", "devis_signe"];
const STARTED: ChantierEvent[] = [...SIGNED, "acompte_paye", "date_confirmee", "demarrage"];

/** Événements qui mènent à chaque statut (machine à états de packages/core). */
const PATHS: Record<ChantierStatus, ChantierEvent[]> = {
  demande_envoyee: [],
  rdv_planifie: ["rdv_fixe"],
  devis_envoye: ["rdv_fixe", "devis_envoye"],
  devis_en_revision: ["rdv_fixe", "devis_envoye", "revision_demandee"],
  devis_refuse: ["rdv_fixe", "devis_envoye", "devis_refuse"],
  devis_signe: SIGNED,
  acompte_paye: [...SIGNED, "acompte_paye"],
  planifie: [...SIGNED, "acompte_paye", "date_confirmee"],
  en_cours: STARTED,
  travaux_termines: [...STARTED, "fin_declaree"],
  reserves_a_lever: [...STARTED, "fin_declaree", "pv_avec_reserves"],
  receptionne: [...STARTED, "fin_declaree", "pv_sans_reserves"],
  cloture: [...STARTED, "fin_declaree", "pv_sans_reserves", "solde_paye"],
  en_litige: [...STARTED, "litige_ouvert"],
  annule: [...SIGNED, "annulation"],
};

const ACTORS: Record<ChantierEvent, DemoChantierEvent["actor"]> = {
  rdv_fixe: "artisan",
  devis_envoye: "artisan",
  revision_demandee: "particulier",
  devis_refuse: "particulier",
  devis_signe: "particulier",
  acompte_paye: "systeme",
  date_confirmee: "artisan",
  demarrage: "artisan",
  fin_declaree: "artisan",
  pv_sans_reserves: "particulier",
  pv_avec_reserves: "particulier",
  reserves_levees: "particulier",
  solde_paye: "systeme",
  litige_ouvert: "particulier",
  litige_resolu: "admin",
  litige_annule: "admin",
  annulation: "particulier",
  renouvellement_devis: "artisan",
  demarrage_paye: "systeme",
};

function eventPath(n: number, status: ChantierStatus): ChantierEvent[] {
  const path = [...PATHS[status]];
  const insert = (before: ChantierEvent, remove: number, ...events: ChantierEvent[]) => {
    const index = path.indexOf(before);
    if (index >= 0) path.splice(index, remove, ...events);
  };
  // Un devis sur cinq est repris à la demande du client avant d'être signé.
  if (n % 5 === 3) insert("devis_signe", 0, "revision_demandee", "devis_envoye");
  // Chantier n° 2 : réception avec réserves, levées depuis.
  if (n === 2) insert("pv_sans_reserves", 1, "pv_avec_reserves", "reserves_levees");
  // Chantier n° 3 : litige ouvert pendant les travaux, résolu depuis (ticket n° 9).
  if (n === 3) insert("fin_declaree", 0, "litige_ouvert", "litige_resolu");
  return path;
}

function buildChantiers(projects: DemoProject[], year: string): DemoChantier[] {
  const random = seeded(31);
  const chantiers: DemoChantier[] = [];
  for (const project of projects) {
    const n = project.chantierN;
    const jitter = random();
    const priceFactor = random();
    const request = project.requests.find((r) => r.status === "acceptee");
    const status = n === null ? undefined : CHANTIER_STATUSES[n - 1];
    const client = project.client;
    if (n === null || !request || !status || !client) continue;

    // Le chantier naît quand l'artisan fixe le rendez-vous, peu après avoir accepté.
    const createdAgo = Math.max(15, (request.respondedAgo ?? request.sentAgo) - 10);
    const path = eventPath(n, status);
    // Dernière activité : le litige en cours date d'avant-hier (ticket n° 1).
    const lastAgo =
      status === "en_litige"
        ? Math.min(createdAgo, 2 * DAY)
        : path.length > 1
          ? Math.max(10, Math.round(createdAgo * (0.06 + jitter * 0.4)))
          : createdAgo;
    const events: DemoChantierEvent[] = path.map((event, index) => ({
      id: demoId("e2", n * 100 + index + 1),
      event,
      actor: ACTORS[event],
      ago:
        path.length > 1
          ? Math.round(createdAgo - ((createdAgo - lastAgo) * index) / (path.length - 1))
          : createdAgo,
    }));
    const agoOf = (event: ChantierEvent) => events.find((e) => e.event === event)?.ago ?? null;

    // Devis : une version par envoi ; la dernière porte la décision du client.
    const total = roundTo(project.job.baseCents * (0.85 + priceFactor * 0.5), 1000);
    const quotes: DemoQuote[] = [];
    for (const e of events) {
      const current = quotes.at(-1);
      if (e.event === "devis_envoye") {
        if (current) current.status = "remplace";
        const version = quotes.length + 1;
        quotes.push({
          id: demoId("e3", n * 10 + version),
          numero: `DEVIS-${year}-${pad(100 + n * 3 + version, 4)}`,
          version,
          status: "envoye",
          totalCents: version === 1 ? total : roundTo(total * 0.95, 1000),
          sentAgo: e.ago,
          signedAgo: null,
        });
      } else if (current && e.event === "revision_demandee") {
        current.status = "revision_demandee";
      } else if (current && e.event === "devis_refuse") {
        current.status = "refuse";
      } else if (current && e.event === "devis_signe") {
        current.status = "signe";
        current.signedAgo = e.ago;
      }
    }
    // Un rendez-vous sur trois a déjà un devis en préparation.
    if (status === "rdv_planifie" && n % 3 === 0) {
      quotes.push({
        id: demoId("e3", n * 10 + 1),
        numero: null,
        version: 1,
        status: "brouillon",
        totalCents: total,
        sentAgo: null,
        signedAgo: null,
      });
    }
    const signed = quotes.find((q) => q.status === "signe");
    const pending = [...quotes]
      .reverse()
      .find((q) => q.status === "envoye" || q.status === "revision_demandee");

    // Paiements : acompte de 30 %, tranche au démarrage une fois sur deux, solde à la réception.
    const payments: DemoPayment[] = [];
    const pay = (
      kind: DemoPayment["kind"],
      amountCents: number,
      paymentStatus: DemoPayment["status"],
      created: number,
      paidAgo: number | null = null,
    ) =>
      payments.push({
        id: demoId("e4", n * 10 + payments.length + 1),
        kind,
        amountCents,
        status: paymentStatus,
        createdAgo: created,
        paidAgo,
      });
    if (signed) {
      const signedAgo = signed.signedAgo ?? lastAgo;
      const part = roundTo(signed.totalCents * 0.3, 100);
      const paidSoFar = () =>
        payments.reduce((sum, p) => sum + (p.status === "paye" ? p.amountCents : 0), 0);
      for (const e of events) {
        if (e.event === "acompte_paye") pay("acompte", part, "paye", signedAgo, e.ago);
        if (e.event === "demarrage" && n % 2 === 0) pay("demarrage", part, "paye", e.ago, e.ago);
        if (e.event === "solde_paye") {
          pay("solde", signed.totalCents - paidSoFar(), "paye", e.ago, e.ago);
        }
      }
      if (status === "devis_signe" && n % 2 === 0) {
        pay("acompte", part, "en_attente", signedAgo);
      } else if (status === "devis_signe") {
        pay("acompte", part, "echoue", signedAgo);
        pay("acompte", part, "en_cours", Math.max(5, Math.round(lastAgo / 2)));
      }
      if (status === "annule") pay("acompte", part, "annule", signedAgo);
      if (status === "receptionne") {
        pay("solde", signed.totalCents - paidSoFar(), "en_attente", lastAgo);
      }
    }
    const paid = payments.filter((p) => p.status === "paye");

    const receptions: DemoReceptionReport[] = [];
    const report = (withReserves: boolean, signedAgo: number | null) =>
      receptions.push({
        id: demoId("e6", n * 10 + receptions.length + 1),
        numero: `PV-${year}-R${pad(n, 2)}`,
        status: signedAgo === null ? "en_signature" : "signe",
        withReserves,
        signedAgo,
      });
    const withReserves = agoOf("pv_avec_reserves");
    const withoutReserves = agoOf("pv_sans_reserves");
    if (withReserves !== null) report(true, withReserves);
    if (withoutReserves !== null) report(false, withoutReserves);
    // Travaux terminés : un PV sur deux attend encore la signature du client.
    if (status === "travaux_termines" && n % 2 === 0) report(false, null);

    const started = agoOf("demarrage");
    chantiers.push({
      n,
      id: demoId("e1", n),
      project,
      request,
      artisan: request.artisan,
      client,
      status,
      title: project.job.title,
      createdAgo,
      lastAgo,
      startIn:
        started !== null ? -started : agoOf("date_confirmee") !== null ? (3 + (n % 9)) * DAY : null,
      events,
      quotes,
      payments,
      invoices: paid.map((p, index) => ({
        id: demoId("e5", n * 10 + index + 1),
        kind: p.kind,
        numero: `FAC-${year}-${pad(200 + n * 4 + index, 4)}`,
        issuedAgo: p.paidAgo ?? p.createdAgo,
        totalCents: p.amountCents,
      })),
      receptions,
      quoteCents: (signed ?? pending)?.totalCents ?? null,
      paidCents: paid.reduce((sum, p) => sum + p.amountCents, 0),
    });
  }
  return chantiers;
}

// ---------------------------------------------------------------------------
// Avis et notes sur les clients
// ---------------------------------------------------------------------------

export type DemoReview = {
  id: string;
  chantier: DemoChantier;
  /** Note sur 100. */
  score: number;
  comment: string;
  status: Enums["review_status"];
  moderationReason: string | null;
  ago: number;
};

/** Note laissée par un artisan sur son client (accueil, clarté, paiements, sur 100). */
export type DemoClientRating = {
  id: string;
  chantier: DemoChantier;
  welcome: number;
  clarity: number;
  payment: number;
  comment: string;
  ago: number;
};

/** Avis des quatre chantiers clôturés : le n° 2 est contesté, le n° 4 a été masqué. */
const REVIEWS: readonly (readonly [number, string, string | null])[] = [
  [96, "Travail soigné, chantier laissé propre et délais tenus.", null],
  [62, "Travail correct, mais une semaine de retard sur la date annoncée.", null],
  [88, "Bon travail, après un démarrage un peu tardif.", null],
  [20, "Incompétent et malhonnête, à fuir.", "Propos injurieux"],
];

const RATINGS: readonly (readonly [number, number, number, string])[] = [
  [100, 100, 100, "Client agréable, chantier bien préparé."],
  [80, 60, 100, "Plusieurs demandes modifiées en cours de chantier."],
  [100, 80, 80, "Bon contact."],
  [40, 60, 60, "Échanges tendus en fin de chantier."],
];

// ---------------------------------------------------------------------------
// Tickets
// ---------------------------------------------------------------------------

export type DemoTicket = {
  n: number;
  id: string;
  type: Enums["ticket_type"];
  status: Enums["ticket_status"];
  subject: string;
  message: string | null;
  /** Déclarant : particulier, artisan (son gérant), ou visiteur sans compte (ni compte ni nom). */
  userId: string | null;
  declarant: string | null;
  email: string;
  phone: string | null;
  category: Enums["dispute_category"] | null;
  /** Minutes écoulées depuis la création et la résolution ; minutes avant l'échéance. */
  createdAgo: number;
  resolvedAgo: number | null;
  dueIn: number;
  handler: DemoStaff | null;
  project: DemoProject | null;
  chantier: DemoChantier | null;
  review: DemoReview | null;
  /** Message signalé (conversation d'un chantier). */
  reported: { id: string; body: string; hiddenReason: string | null } | null;
  notes: { id: string; body: string; author: DemoStaff; ago: number }[];
  thread: { id: string; fromStaff: boolean; body: string; ago: number }[];
};

type TicketSeed = {
  type: Enums["ticket_type"];
  status: Enums["ticket_status"];
  subject: string;
  message?: string;
  /** Client ou artisan de l'objet lié, ou numéro d'un particulier, d'un artisan, d'un visiteur. */
  from: "client" | "artisan" | { client: number } | { artisan: number } | { visitor: number };
  phone?: boolean;
  ago: number;
  /** Échéance (tickets ouverts) ou résolution (tickets clos), en minutes. */
  due?: number;
  resolved?: number;
  handler?: number;
  project?: number;
  chantier?: number;
  /** Avis du chantier de ce numéro. */
  review?: number;
  reported?: { body: string; hiddenReason?: string };
  category?: Enums["dispute_category"];
  notes?: readonly (readonly [number, string])[];
  thread?: readonly (readonly [boolean, string])[];
};

/** Les 24 tickets : chaque type, chaque file et chaque statut au moins une fois. */
const TICKETS: readonly TicketSeed[] = [
  {
    type: "litige",
    status: "en_cours",
    subject: "Travaux non conformes au devis",
    message:
      "Les travaux ne correspondent pas à ce qui était prévu au devis signé. J'ai demandé à l'artisan de reprendre, sans réponse depuis une semaine.",
    from: "client",
    chantier: 10,
    category: "malfacon",
    ago: 2 * DAY,
    due: 20 * HOUR,
    handler: 1,
    notes: [
      [1, "Artisan joint par téléphone : il propose de repasser jeudi."],
      [3, "Photos reçues, à comparer avec le devis signé."],
    ],
    thread: [
      [false, "Bonjour, je vous envoie les photos dès ce soir."],
      [
        true,
        "Bonjour, nous avons bien reçu votre signalement et contactons l'artisan aujourd'hui.",
      ],
      [false, "Merci. Je reste joignable en fin de journée."],
    ],
  },
  {
    type: "contact",
    status: "ouvert",
    subject: "Question avant de déposer ma demande",
    message: "Bonjour, le service est-il payant pour les particuliers ? Merci.",
    from: { visitor: 1 },
    ago: 3 * HOUR,
    due: 45 * HOUR,
  },
  {
    type: "suppression_compte",
    status: "ouvert",
    subject: "Suppression de mon compte",
    message: "Je souhaite supprimer mon compte et mes données personnelles.",
    // Particulier inscrit depuis une semaine, sans demande.
    from: { client: 53 },
    ago: 6 * DAY,
    due: 24 * DAY,
    handler: 2,
    notes: [[2, "Vérifier qu'aucun chantier n'est en cours avant l'effacement."]],
  },
  {
    type: "avis",
    status: "ouvert",
    subject: "Avis contesté par l'artisan",
    message:
      "Cet avis ne reflète pas le chantier : le retard vient d'un changement demandé par le client.",
    from: "artisan",
    chantier: 2,
    review: 2,
    ago: 26 * HOUR,
    due: -2 * HOUR,
  },
  {
    type: "message",
    status: "en_cours",
    subject: "Message déplacé de l'artisan",
    message: "Le ton de ce message n'est pas acceptable.",
    from: "client",
    chantier: 14,
    reported: { body: "Si vous n'êtes pas content, allez voir ailleurs." },
    ago: 30 * HOUR,
    due: 18 * HOUR,
    handler: 3,
    notes: [[3, "Premier signalement pour cet artisan."]],
  },
  {
    type: "demande_sans_reponse",
    status: "ouvert",
    subject: "Aucun artisan n'a accepté la demande",
    from: "client",
    project: 46,
    ago: 3 * DAY + 5 * HOUR,
    due: -20 * HOUR,
  },
  {
    type: "dossier_recherche",
    status: "ouvert",
    subject: "Recherche à compléter",
    message: "Je n'ai pas trouvé d'artisan disponible pour ma demande, pouvez-vous m'aider ?",
    from: "client",
    project: 53,
    ago: 40 * HOUR,
    due: 8 * HOUR,
    handler: 4,
  },
  {
    type: "particulier_a_verifier",
    status: "ouvert",
    subject: "Demande retenue avant envoi",
    from: "client",
    project: 55,
    ago: 21 * HOUR - 5,
    due: 3 * HOUR,
  },
  {
    type: "litige",
    status: "resolu",
    subject: "Chantier à l'arrêt depuis deux semaines",
    message:
      "Les travaux ont commencé puis se sont arrêtés : l'artisan ne vient plus depuis deux semaines, sans explication.",
    from: "client",
    chantier: 3,
    category: "retard",
    ago: 30 * DAY,
    resolved: 12 * DAY,
    handler: 2,
    notes: [[2, "Accord trouvé : reprise confirmée et remise de 5 % sur le solde."]],
    thread: [
      [true, "Bonjour, nous contactons l'artisan pour connaître la date de reprise."],
      [false, "Merci, j'attends votre retour."],
      [true, "L'artisan s'engage à reprendre lundi et vous accorde une remise sur le solde."],
      [false, "Cela me convient, merci pour votre aide."],
    ],
  },
  {
    type: "contact",
    status: "en_cours",
    subject: "Je ne retrouve pas mon devis signé",
    message: "Où puis-je télécharger le devis que j'ai signé ?",
    from: { client: 25 },
    ago: 20 * HOUR,
    due: 28 * HOUR,
    handler: 1,
    thread: [
      [true, "Bonjour, votre devis signé se trouve dans « Mes chantiers », onglet Documents."],
      [false, "Merci, je l'ai trouvé !"],
    ],
  },
  {
    type: "expertise",
    status: "ouvert",
    subject: "Un autre corps de métier est nécessaire",
    message:
      "Une partie des travaux sort de mon métier : il faut l'intervention d'un autre artisan avant de poursuivre.",
    from: "artisan",
    chantier: 16,
    ago: 9 * HOUR,
    due: 39 * HOUR,
  },
  {
    type: "reserves",
    status: "ouvert",
    subject: "Levée des réserves non confirmée",
    from: "client",
    chantier: 7,
    ago: 2 * DAY,
    due: 5 * DAY,
    handler: 3,
  },
  {
    type: "recompense",
    status: "en_cours",
    subject: "Tenue de niveau à expédier",
    message: "Niveau atteint ce mois-ci : polo, taille L.",
    from: { artisan: 5 },
    ago: 4 * DAY,
    due: 3 * DAY,
    handler: 4,
    notes: [[4, "Colis préparé, départ lundi."]],
  },
  {
    type: "faux_particulier",
    status: "ouvert",
    subject: "Demande douteuse signalée",
    message: "Numéro injoignable et adresse introuvable : la demande semble fausse.",
    from: "artisan",
    project: 47,
    ago: 15 * HOUR,
    due: 33 * HOUR,
  },
  {
    type: "accompagnement",
    status: "ouvert",
    subject: "Nouvel artisan à accompagner",
    from: { artisan: 12 },
    ago: DAY,
    due: 6 * DAY,
    handler: 2,
  },
  {
    type: "invitation_artisan",
    status: "ouvert",
    subject: "Un client recommande son plombier",
    message: "Mon plombier habituel n'est pas inscrit. Pouvez-vous l'inviter ?",
    from: { client: 31 },
    ago: 7 * HOUR,
    due: 41 * HOUR,
  },
  {
    type: "rappel_pro",
    status: "ouvert",
    subject: "Artisan à rappeler",
    message: "Souhaite être rappelé entre 12 h et 14 h au sujet des formules.",
    from: { visitor: 2 },
    phone: true,
    ago: 90,
    due: 22 * HOUR,
  },
  {
    type: "avis",
    status: "resolu",
    subject: "Avis injurieux",
    message: "Cet avis est insultant et sans rapport avec le chantier.",
    from: "artisan",
    chantier: 4,
    review: 4,
    ago: 10 * DAY,
    resolved: 8 * DAY,
    handler: 1,
    notes: [[1, "Avis masqué : propos injurieux."]],
  },
  {
    type: "message",
    status: "resolu",
    subject: "Message insultant du client",
    message: "Je signale ce message reçu dans la conversation du chantier.",
    from: "artisan",
    chantier: 20,
    reported: { body: "Vous êtes un incapable.", hiddenReason: "Propos injurieux" },
    ago: 17 * DAY,
    resolved: 15 * DAY,
    handler: 3,
  },
  {
    type: "contact",
    status: "resolu",
    subject: "Zone couverte",
    message: "Bonjour, intervenez-vous à Menton ?",
    from: { visitor: 3 },
    ago: 4 * DAY,
    resolved: 3 * DAY,
    handler: 4,
    thread: [[true, "Bonjour, oui : nos artisans couvrent tout le département."]],
  },
  {
    type: "suppression_compte",
    status: "resolu",
    subject: "Suppression de mon compte",
    message: "Merci de supprimer mon compte.",
    // Compte effacé depuis : il ne reste que l'adresse de contact.
    from: { visitor: 4 },
    ago: 28 * DAY,
    resolved: 20 * DAY,
    handler: 2,
  },
  {
    type: "demande_sans_reponse",
    status: "en_cours",
    subject: "Aucun artisan n'a accepté la demande",
    from: "client",
    project: 44,
    ago: 7 * DAY,
    due: -1 * DAY,
    handler: 1,
    notes: [[1, "Deux artisans du secteur voisin contactés par téléphone."]],
  },
  {
    type: "dossier_recherche",
    status: "resolu",
    subject: "Recherche à compléter",
    message: "Aucun artisan proposé pour ma demande.",
    from: "client",
    project: 45,
    ago: 7 * DAY,
    resolved: 6 * DAY,
    handler: 4,
  },
  {
    type: "contact",
    status: "ouvert",
    subject: "Modifier mon adresse e-mail",
    message: "Comment changer l'adresse e-mail de mon compte ?",
    from: { client: 8 },
    ago: 50,
    due: 47 * HOUR,
  },
];

function buildTickets(world: {
  artisans: DemoArtisan[];
  clients: DemoClient[];
  staff: DemoStaff[];
  projects: DemoProject[];
  chantiers: DemoChantier[];
  reviews: DemoReview[];
}): DemoTicket[] {
  const staffOf = (n: number | undefined) => world.staff.find((s) => s.n === n) ?? null;
  return TICKETS.map((seed, index) => {
    const n = index + 1;
    const chantier = world.chantiers.find((c) => c.n === seed.chantier) ?? null;
    const project = world.projects.find((p) => p.n === seed.project) ?? null;
    const from = seed.from;
    const clientN = typeof from === "object" && "client" in from ? from.client : null;
    const artisanIndex = typeof from === "object" && "artisan" in from ? from.artisan : null;
    const visitor = typeof from === "object" && "visitor" in from ? from.visitor : n;
    const client =
      clientN !== null
        ? (world.clients.find((c) => c.n === clientN) ?? null)
        : from === "client"
          ? (chantier?.client ?? project?.client ?? null)
          : null;
    const artisan =
      artisanIndex !== null
        ? (world.artisans[artisanIndex % Math.max(1, world.artisans.length)] ?? null)
        : from === "artisan"
          ? (chantier?.artisan ?? project?.requests[0]?.artisan ?? null)
          : null;
    // Litige : ouvert et résolu aux instants de l'historique du chantier.
    const eventAgo = (event: ChantierEvent) =>
      seed.type === "litige"
        ? (chantier?.events.find((e) => e.event === event)?.ago ?? null)
        : null;
    const openedAgo = eventAgo("litige_ouvert") ?? seed.ago;
    const resolvedAgo =
      seed.status === "resolu"
        ? (eventAgo("litige_resolu") ?? Math.min(seed.resolved ?? 0, openedAgo))
        : null;
    // Notes et messages du fil, répartis entre l'ouverture et la résolution (ou maintenant).
    const spread = (i: number, count: number) => {
      const end = resolvedAgo ?? 0;
      return Math.max(1, Math.round(end + (openedAgo - end) * (1 - (i + 1) / (count + 1))));
    };
    const notes = seed.notes ?? [];
    const thread = seed.thread ?? [];
    return {
      n,
      id: demoId("f1", n),
      type: seed.type,
      status: seed.status,
      subject: seed.subject,
      message: seed.message ?? null,
      userId: client?.id ?? artisan?.id ?? null,
      declarant: client?.name ?? artisan?.manager ?? null,
      email: client?.email ?? artisan?.email ?? `visiteur${visitor}@example.test`,
      phone: seed.phone ? `+3360000${3000 + visitor}` : null,
      category: seed.category ?? null,
      createdAgo: openedAgo,
      resolvedAgo,
      // Ticket clos : l'échéance d'origine, deux jours après la création.
      dueIn: seed.due ?? 2 * DAY - openedAgo,
      handler: staffOf(seed.handler),
      project,
      chantier,
      review: world.reviews.find((r) => r.chantier.n === seed.review) ?? null,
      reported: seed.reported
        ? {
            id: demoId("f4", n),
            body: seed.reported.body,
            hiddenReason: seed.reported.hiddenReason ?? null,
          }
        : null,
      notes: notes.flatMap(([author, body], i) => {
        const member = staffOf(author);
        return member
          ? [
              {
                id: demoId("f2", n * 10 + i + 1),
                body,
                author: member,
                ago: spread(i, notes.length),
              },
            ]
          : [];
      }),
      thread: thread.map(([fromStaff, body], i) => ({
        id: demoId("f3", n * 10 + i + 1),
        fromStaff,
        body,
        ago: spread(i, thread.length),
      })),
    };
  });
}

// ---------------------------------------------------------------------------
// Comptes (écran « Personnes »)
// ---------------------------------------------------------------------------

export type DemoPerson = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Enums["app_role"];
  /** Minutes écoulées depuis l'inscription et la dernière connexion (null : jamais connecté). */
  createdAgo: number;
  lastSignInAgo: number | null;
  emailConfirmed: boolean;
  marketingOptIn: boolean;
  /** Compte suspendu : minutes avant la fin de la suspension. */
  bannedIn: number | null;
  /** Fiche artisan liée (même identifiant que le compte, dans la démonstration). */
  artisanId: string | null;
};

function buildPeople(world: {
  today: string;
  artisans: DemoArtisan[];
  clients: DemoClient[];
  staff: DemoStaff[];
  projects: DemoProject[];
}): DemoPerson[] {
  // Le particulier signalé comme faux par un artisan (ticket n° 14) a été suspendu.
  const suspended = world.projects.find((p) => p.n === 47)?.client?.id ?? null;
  const todayMs = Date.parse(`${world.today}T00:00:00Z`);
  const clients = world.clients.map((client): DemoPerson => {
    const first = Math.max(
      0,
      ...world.projects.filter((p) => p.client?.id === client.id).map((p) => p.createdAgo),
    );
    const createdAgo =
      first > 0 ? first + 2 * DAY + ((client.n * 37) % 600) : (client.n % 9) * DAY + 200 + client.n;
    return {
      id: client.id,
      name: client.name,
      email: client.email,
      phone: client.phone,
      role: "particulier",
      createdAgo,
      lastSignInAgo:
        client.n % 17 === 0 ? null : Math.min(createdAgo, 20 + ((client.n * 53) % (6 * DAY))),
      emailConfirmed: client.n % 29 !== 0,
      marketingOptIn: client.n % 3 === 0,
      bannedIn: client.id === suspended ? 3650 * DAY : null,
      artisanId: null,
    };
  });
  const artisans = world.artisans.map((artisan): DemoPerson => {
    // Inscrit quatre jours avant la validation de son dossier, datée du jour de la démonstration.
    const validatedDays = Math.max(
      0,
      Math.round((todayMs - Date.parse(`${artisan.validatedOn}T00:00:00Z`)) / 86_400_000),
    );
    return {
      id: artisan.id,
      name: artisan.manager,
      email: artisan.email,
      phone: artisan.phone,
      role: "artisan",
      createdAgo: (validatedDays + 4) * DAY + ((artisan.n * 97) % DAY),
      lastSignInAgo: 10 + ((artisan.n * 31) % (3 * DAY)),
      emailConfirmed: true,
      marketingOptIn: artisan.n % 2 === 0,
      bannedIn: null,
      artisanId: artisan.id,
    };
  });
  const staff = world.staff.map((member): DemoPerson => ({
    id: member.id,
    name: member.name,
    email: member.email,
    phone: null,
    role: member.role,
    createdAgo: member.invitedDays * DAY + 30,
    lastSignInAgo: member.lastSeenMinutes,
    emailConfirmed: member.lastSeenMinutes !== null,
    marketingOptIn: false,
    bannedIn: null,
    artisanId: null,
  }));
  return [...clients, ...artisans, ...staff].sort((a, b) => a.createdAgo - b.createdAgo);
}

// ---------------------------------------------------------------------------
// Le monde du groupe
// ---------------------------------------------------------------------------

export type DemoSuivi = {
  artisans: DemoArtisan[];
  clients: DemoClient[];
  staff: DemoStaff[];
  projects: DemoProject[];
  chantiers: DemoChantier[];
  reviews: DemoReview[];
  ratings: DemoClientRating[];
  tickets: DemoTicket[];
  people: DemoPerson[];
};

/** Tout le monde fictif du suivi : mêmes demandes, chantiers et tickets à chaque appel. */
export function demoSuivi(): DemoSuivi {
  const today = demoToday();
  const artisans = demoArtisans(today);
  const clients = demoClients();
  const staff = demoStaff();
  const projects = buildProjects(artisans, clients);
  const chantiers = buildChantiers(projects, today.slice(0, 4));
  const closed = chantiers.filter((c) => c.status === "cloture");
  const reviews = closed.flatMap((chantier, index): DemoReview[] => {
    const seed = REVIEWS[index];
    if (!seed) return [];
    const [score, comment, moderationReason] = seed;
    return [
      {
        id: demoId("b5", chantier.n),
        chantier,
        score,
        comment,
        status: moderationReason ? "masque" : "publie",
        moderationReason,
        ago: Math.max(30, Math.round(chantier.lastAgo * 0.7)),
      },
    ];
  });
  const ratings = closed.flatMap((chantier, index): DemoClientRating[] => {
    const seed = RATINGS[index];
    if (!seed) return [];
    const [welcome, clarity, payment, comment] = seed;
    return [
      {
        id: demoId("b6", chantier.n),
        chantier,
        welcome,
        clarity,
        payment,
        comment,
        ago: Math.max(20, Math.round(chantier.lastAgo * 0.8)),
      },
    ];
  });
  const tickets = buildTickets({ artisans, clients, staff, projects, chantiers, reviews });
  const people = buildPeople({ today, artisans, clients, staff, projects });
  return { artisans, clients, staff, projects, chantiers, reviews, ratings, tickets, people };
}

/** Les 60 demandes fictives (identifiants `demoId("b1", 1…60)`). */
export const demoProjects = () => demoSuivi().projects;
/** Les 42 chantiers fictifs (identifiants `demoId("e1", 1…42)`). */
export const demoChantiers = () => demoSuivi().chantiers;
/** Les 24 tickets fictifs (identifiants `demoId("f1", 1…24)`). */
export const demoTickets = () => demoSuivi().tickets;

// ---------------------------------------------------------------------------
// Horaires d'accueil de l'équipe
// ---------------------------------------------------------------------------

const OPEN_DAYS: readonly HoursRange["weekday"][] = [1, 2, 3, 4, 5];
const OPENS = "09:00";
const CLOSES = "18:00";
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Horaires d'accueil fictifs (du lundi au vendredi, 9 h à 18 h) et état du moment. */
export function demoReception(now: Date = new Date()): {
  settings: ReceptionSettings;
  state: ReceptionState;
} {
  const settings: ReceptionSettings = {
    hours: OPEN_DAYS.map((weekday) => ({ weekday, start: OPENS, end: CLOSES })),
    closedDates: [],
    holidaysClosed: true,
  };
  const { date, minutes } = parisDateTime(now);
  const dayAfter = (days: number) =>
    new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const opensOn = (day: string) =>
    OPEN_DAYS.some((weekday) => weekday === (new Date(`${day}T12:00:00Z`).getUTCDay() || 7));
  if (opensOn(date) && minutes >= minutesOf(OPENS) && minutes < minutesOf(CLOSES)) {
    return {
      settings,
      state: {
        open: true,
        closesAt: parisLocalToDate(date, CLOSES).toISOString(),
        nextOpening: null,
      },
    };
  }
  const next = Array.from({ length: 8 }, (_, days) => days)
    .filter((days) => days > 0 || minutes < minutesOf(OPENS))
    .map(dayAfter)
    .find(opensOn);
  return {
    settings,
    state: {
      open: false,
      closesAt: null,
      nextOpening: next ? parisLocalToDate(next, OPENS).toISOString() : null,
    },
  };
}
