/**
 * Exemples de l'espace artisan (ADR 0184) : demandes et chantiers fictifs pour découvrir son
 * espace pendant la vérification du dossier, puis tant qu'aucune vraie demande n'est arrivée.
 * Rien n'est enregistré : les écrans affichent ces données en lecture seule, actions désactivées.
 * Mêmes formes que les fonctions de la base (artisan_inbox, artisan_chantiers,
 * artisan_request_detail, artisan_chantier_detail), dates relatives à `now`. Personnes, adresses
 * et numéros fictifs.
 */

import { HOURS_PRESETS, agendaItemsFrom, type AgendaItem, type HoursRange } from "./agenda";
import type { ActivityChantier, ActivityPayment, ActivityQuote } from "./artisan-activity";
import type { ArtisanNote, ArtisanNoteLink } from "./artisan-notes";
import type { VoiceGauge } from "./ai-agents";
import type { ExpenseRow } from "./expenses";
import type { ComponentKind, LibrarySettings } from "./library";
import type { MoneyOverview } from "./money-overview";
import { REQUIRED_DOCUMENT_TYPES, type ArtisanOnboardingSnapshot } from "./onboarding";
import type { ProfileHubFacts } from "./profile-hub";
import { parisToday } from "./project";
import { quoteTotals, type QuoteLineType, type QuoteUnit } from "./quote";
import type { ValueForMoney } from "./review";
import type { SecretaryCallSheetRow } from "./secretary-calls";
import { DEFAULT_SECRETARY_VOICE, type SecretaryVoiceKey } from "./secretary-voice";

const PREFIX = "00000000-0000-4000-8000-00000000e";

/** Identifiants fixes des exemples, reconnaissables (jamais générés par la base). */
export const EXAMPLE_IDS = {
  demandeSalleDeBains: `${PREFIX}101`,
  demandeFuite: `${PREFIX}102`,
  demandeChauffeEau: `${PREFIX}103`,
  demandeCuisine: `${PREFIX}104`,
  demandeSalleDEau: `${PREFIX}105`,
  chantierChauffeEau: `${PREFIX}201`,
  chantierCuisine: `${PREFIX}202`,
  chantierSalleDEau: `${PREFIX}203`,
  devisCuisine: `${PREFIX}301`,
  devisSalleDEau: `${PREFIX}302`,
  devisChauffeEau: `${PREFIX}303`,
  factureAcompte: `${PREFIX}401`,
  creneauFournisseur: `${PREFIX}601`,
  depenseCarrelage: `${PREFIX}551`,
  depenseSanitaire: `${PREFIX}552`,
  depenseCarburant: `${PREFIX}553`,
  depenseLocation: `${PREFIX}554`,
  depenseOutillage: `${PREFIX}555`,
  ficheArtisan: `${PREFIX}901`,
} as const;

const EXAMPLE_ID = /^00000000-0000-4000-8000-00000000e\d{3}$/;

export function isExampleId(id: string): boolean {
  return EXAMPLE_ID.test(id);
}

/**
 * Exemples visibles dans l'espace d'un artisan validé : tant qu'il n'a reçu aucune demande ni
 * aucun chantier, et qu'il ne les a pas masqués.
 */
export function spaceExamplesShown(input: {
  requests: number;
  chantiers: number;
  hiddenAt: string | null;
}): boolean {
  return input.requests === 0 && input.chantiers === 0 && input.hiddenAt === null;
}

/** Photos des exemples : clés traduites en images fournies avec le site et l'application. */
export type ExamplePhoto = "carrelage" | "plomberie" | "chauffage";
export const EXAMPLE_PHOTO_PREFIX = "exemple/";

export function examplePhotoKey(path: string): ExamplePhoto | null {
  if (!path.startsWith(EXAMPLE_PHOTO_PREFIX)) return null;
  const key = path.slice(EXAMPLE_PHOTO_PREFIX.length);
  return key === "carrelage" || key === "plomberie" || key === "chauffage" ? key : null;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();

/** Heure de Paris (« HH:MM ») d'un jour décalé de `days` par rapport à aujourd'hui, en ISO. */
function parisAt(now: Date, days: number, time: string): string {
  const [y, m, d] = parisToday(now).split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  // Midi UTC du jour voulu, puis décalage de Paris ce jour-là (heure d'été ou d'hiver).
  const noon = new Date(Date.UTC(y, m - 1, d + days, 12));
  const parisNoon = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(noon),
  );
  const offset = parisNoon - 12;
  return iso(Date.UTC(y, m - 1, d + days, hh - offset, mm));
}

const dateOnly = (now: Date, days: number) => parisAt(now, days, "12:00").slice(0, 10);

/**
 * Décalage en jours du n-ième jour ouvré (lundi à vendredi) après (n > 0) ou avant (n < 0)
 * aujourd'hui : rendez-vous et démarrages des exemples ne tombent jamais un week-end.
 */
function workday(now: Date, n: number): number {
  const [y, m, d] = parisToday(now).split("-").map(Number) as [number, number, number];
  const step = n < 0 ? -1 : 1;
  let offset = 0;
  for (let left = Math.abs(n); left > 0;) {
    offset += step;
    const weekday = new Date(Date.UTC(y, m - 1, d + offset)).getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  return offset;
}

type Client = { first_name: string; last_name: string; phone: string; email: string };

const CLIENTS = {
  camille: {
    first_name: "Camille",
    last_name: "Morel",
    phone: "+33600000001",
    email: "camille@example.com",
  },
  sophie: {
    first_name: "Sophie",
    last_name: "Lambert",
    phone: "+33600000002",
    email: "sophie@example.com",
  },
  marc: {
    first_name: "Marc",
    last_name: "Fabre",
    phone: "+33600000003",
    email: "marc@example.com",
  },
  nathalie: {
    first_name: "Nathalie",
    last_name: "Roux",
    phone: "+33600000004",
    email: "nathalie@example.com",
  },
  thomas: {
    first_name: "Thomas",
    last_name: "Girard",
    phone: "+33600000005",
    email: "thomas@example.com",
  },
} satisfies Record<string, Client>;

const PLACE = {
  nice: { ville_nom: "Nice", code_postal: "06000", lat: 43.7, lon: 7.27 },
  antibes: { ville_nom: "Antibes", code_postal: "06600", lat: 43.58, lon: 7.12 },
  cagnes: { ville_nom: "Cagnes-sur-Mer", code_postal: "06800", lat: 43.66, lon: 7.15 },
};

type Budget = "moins_1000" | "1000_5000" | "5000_15000" | "15000_50000" | "plus_50000";
type DateMode = "des_que_possible" | "date" | "inconnue";

/** Détail d'une demande (forme de artisan_request_detail). */
export type ExampleRequestDetail = {
  id: string;
  status: "envoyee" | "acceptee";
  created_at: string;
  expires_at: string;
  refusal_reason: null;
  callback_mode: "des_que_possible" | "plage";
  callback_from: string | null;
  callback_to: string | null;
  message: string | null;
  description: string;
  summary: string | null;
  artisan_brief: string | null;
  budget: Budget | null;
  trade: string | null;
  hors_zone: boolean;
  autres_metiers: string[];
  lieu_type: "appartement" | "maison" | "jardin" | "entreprise" | null;
  surface: "moins_10" | "10_20" | "20_50" | "plus_50" | null;
  rooms: string[];
  work_types: string[];
  urgence: boolean;
  /** Logement du client (« Mon logement », F-237) : aucun dans les exemples. */
  logement: null;
  date_mode: DateMode;
  date_souhaitee: string | null;
  ville_nom: string | null;
  code_postal: string | null;
  adresse: string | null;
  lat: number | null;
  lon: number | null;
  photos: string[];
  client: {
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    email: string | null;
  };
  chantier_id: string | null;
  /** Lot 117 (ADR 0501) : numéro vérifié, artisans contactés, aucun signalement ni essai. */
  phone_verified: boolean;
  artisans_contactes: number | null;
  signalement: null;
  essais: null;
};

/** Champs du lot 117 communs aux exemples : numéro vérifié par SMS, rien de signalé. */
const REPORT_FIELDS = {
  phone_verified: true,
  artisans_contactes: 3,
  signalement: null,
  essais: null,
} as const;

type ExampleChantierStatus = "rdv_planifie" | "devis_envoye" | "en_cours";

/** Détail d'un chantier (forme de artisan_chantier_detail). */
export type ExampleChantierDetail = ExampleRequestDetail & {
  origin: "menao";
  carnet: null;
  liens: null;
  chantier: {
    id: string;
    status: ExampleChantierStatus;
    title: string;
    created_at: string;
    start_at: string | null;
    cancelled_at: null;
  };
  appointment: { starts_at: string; status: "planifie"; notes: string | null } | null;
};

/** Ligne de la liste des demandes (forme de artisan_inbox). */
export type ExampleInboxRow = {
  request_id: string;
  status: "envoyee";
  created_at: string;
  expires_at: string;
  summary: string;
  trade_label: string;
  code_postal: string;
  ville_nom: string;
  client_first_name: string;
  date_mode: DateMode;
  date_souhaitee: string | null;
  urgence: boolean;
  photo_path: string | null;
  budget: Budget | null;
  /** Distance fictive depuis la base de l'artisan (km). */
  distance_km: number;
  trade_code: string;
};

/** Ligne de la liste des chantiers (forme de artisan_chantiers). */
export type ExampleChantierRow = {
  chantier_id: string;
  request_id: string;
  particulier_id: string;
  status: ExampleChantierStatus;
  title: string;
  created_at: string;
  appointment_at: string | null;
  start_at: string | null;
  adresse: string | null;
  code_postal: string;
  ville_nom: string;
  client_first_name: string;
  client_last_name: string;
  /** Métier des exemples : plombier (tuile du métier, pas de photo). */
  trade_code: string;
  photo_path: string | null;
  request_photo_path: string | null;
  works_end_at: string | null;
};

/** Demandes reçues, en attente de réponse. */
export function exampleRequests(now: Date = new Date()): ExampleRequestDetail[] {
  const t = now.getTime();
  return [
    {
      id: EXAMPLE_IDS.demandeSalleDeBains,
      status: "envoyee",
      created_at: iso(t - 2 * HOUR),
      expires_at: iso(t + 46 * HOUR),
      refusal_reason: null,
      callback_mode: "plage",
      callback_from: "17:00:00",
      callback_to: "19:00:00",
      message: "Je suis disponible en fin de journée pour une visite.",
      description:
        "Je souhaite refaire ma salle de bains de 6 m² : remplacer la baignoire par une douche à l'italienne, changer le lavabo et refaire la faïence.",
      summary: "Rénovation de salle de bains",
      artisan_brief:
        "Rénovation d'une salle de bains de 6 m² en appartement : dépose de la baignoire, création d'une douche à l'italienne, remplacement du lavabo et pose de faïence.",
      budget: "5000_15000",
      trade: "Plombier",
      hors_zone: false,
      autres_metiers: ["Carreleur"],
      lieu_type: "appartement",
      surface: "moins_10",
      rooms: ["Salle de bains"],
      work_types: ["Douche à l'italienne", "Remplacement de sanitaires"],
      urgence: false,
      logement: null,
      date_mode: "des_que_possible",
      date_souhaitee: null,
      ...PLACE.nice,
      adresse: null,
      photos: [],
      client: { first_name: CLIENTS.camille.first_name, last_name: null, phone: null, email: null },
      chantier_id: null,
      ...REPORT_FIELDS,
    },
    {
      id: EXAMPLE_IDS.demandeFuite,
      status: "envoyee",
      created_at: iso(t - 35 * 60_000),
      expires_at: iso(t + 23 * HOUR),
      refusal_reason: null,
      callback_mode: "des_que_possible",
      callback_from: null,
      callback_to: null,
      message: null,
      description:
        "De l'eau coule sous l'évier de la cuisine depuis ce matin, j'ai fermé le robinet d'arrivée.",
      summary: "Fuite sous l'évier",
      artisan_brief:
        "Fuite d'eau sous l'évier de la cuisine, arrivée d'eau coupée par le client : recherche et réparation de la fuite.",
      budget: "moins_1000",
      trade: "Plombier",
      hors_zone: false,
      autres_metiers: [],
      lieu_type: "maison",
      surface: null,
      rooms: ["Cuisine"],
      work_types: ["Recherche de fuite"],
      urgence: true,
      logement: null,
      date_mode: "des_que_possible",
      date_souhaitee: null,
      ...PLACE.antibes,
      adresse: null,
      photos: [],
      client: { first_name: CLIENTS.sophie.first_name, last_name: null, phone: null, email: null },
      chantier_id: null,
      ...REPORT_FIELDS,
    },
  ];
}

const accepted = (
  client: Client,
  place: (typeof PLACE)[keyof typeof PLACE],
  street: string,
  chantierId: string,
) => ({
  status: "acceptee" as const,
  ...place,
  adresse: `${street}\n${place.code_postal} ${place.ville_nom}`,
  client: { ...client },
  chantier_id: chantierId,
});

/** Chantiers : rendez-vous demain, devis envoyé, travaux en cours (acompte payé). */
export function exampleChantiers(now: Date = new Date()): ExampleChantierDetail[] {
  const t = now.getTime();
  const base = {
    ...REPORT_FIELDS,
    refusal_reason: null,
    callback_mode: "des_que_possible" as const,
    callback_from: null,
    callback_to: null,
    message: null,
    hors_zone: false,
    autres_metiers: [],
    date_souhaitee: null,
    photos: [],
    origin: "menao" as const,
    carnet: null,
    liens: null,
  };
  return [
    {
      ...base,
      id: EXAMPLE_IDS.demandeChauffeEau,
      created_at: iso(t - 3 * DAY),
      expires_at: iso(t - DAY),
      description: "Mon chauffe-eau de 200 litres a 15 ans et l'eau n'est plus assez chaude.",
      summary: "Remplacement d'un chauffe-eau",
      artisan_brief: "Remplacement d'un chauffe-eau électrique de 200 litres âgé de 15 ans.",
      budget: "1000_5000",
      trade: "Plombier",
      lieu_type: "maison",
      surface: null,
      rooms: ["Buanderie"],
      work_types: ["Chauffe-eau"],
      urgence: false,
      logement: null,
      date_mode: "des_que_possible",
      ...accepted(CLIENTS.marc, PLACE.cagnes, "8 rue de l'Exemple", EXAMPLE_IDS.chantierChauffeEau),
      chantier: {
        id: EXAMPLE_IDS.chantierChauffeEau,
        status: "rdv_planifie",
        title: "Remplacement d'un chauffe-eau",
        created_at: iso(t - 2 * DAY),
        start_at: null,
        cancelled_at: null,
      },
      appointment: {
        starts_at: parisAt(now, workday(now, 1), "10:00"),
        status: "planifie",
        notes: "Prévoir la mesure de l'emplacement et vérifier l'évacuation.",
      },
    },
    {
      ...base,
      id: EXAMPLE_IDS.demandeCuisine,
      created_at: iso(t - 9 * DAY),
      expires_at: iso(t - 7 * DAY),
      description:
        "Je fais refaire ma cuisine : il faut déplacer l'évier de deux mètres et raccorder le lave-vaisselle.",
      summary: "Plomberie d'une cuisine",
      artisan_brief:
        "Rénovation de cuisine : déplacement de l'évier d'environ deux mètres et raccordement du lave-vaisselle.",
      budget: "1000_5000",
      trade: "Plombier",
      lieu_type: "appartement",
      surface: "10_20",
      rooms: ["Cuisine"],
      work_types: ["Raccordements", "Déplacement d'évier"],
      urgence: false,
      logement: null,
      date_mode: "date",
      ...accepted(
        CLIENTS.nathalie,
        PLACE.nice,
        "21 avenue de l'Exemple",
        EXAMPLE_IDS.chantierCuisine,
      ),
      date_souhaitee: dateOnly(now, 20),
      chantier: {
        id: EXAMPLE_IDS.chantierCuisine,
        status: "devis_envoye",
        title: "Plomberie d'une cuisine",
        created_at: iso(t - 8 * DAY),
        start_at: null,
        cancelled_at: null,
      },
      appointment: {
        starts_at: parisAt(now, workday(now, -5), "14:00"),
        status: "planifie",
        notes: null,
      },
    },
    {
      ...base,
      id: EXAMPLE_IDS.demandeSalleDEau,
      created_at: iso(t - 10 * DAY),
      expires_at: iso(t - 8 * DAY),
      description: "Création d'une salle d'eau dans une ancienne chambre : douche, lavabo et WC.",
      summary: "Création d'une salle d'eau",
      artisan_brief:
        "Création complète d'une salle d'eau dans une chambre : alimentation, évacuations, douche, lavabo et WC.",
      budget: "5000_15000",
      trade: "Plombier",
      lieu_type: "maison",
      surface: "moins_10",
      rooms: ["Salle d'eau"],
      work_types: ["Création de salle d'eau"],
      urgence: false,
      logement: null,
      date_mode: "des_que_possible",
      ...accepted(
        CLIENTS.thomas,
        PLACE.antibes,
        "3 chemin de l'Exemple",
        EXAMPLE_IDS.chantierSalleDEau,
      ),
      chantier: {
        id: EXAMPLE_IDS.chantierSalleDEau,
        status: "en_cours",
        title: "Création d'une salle d'eau",
        created_at: iso(t - 9 * DAY),
        start_at: parisAt(now, workday(now, -1), "08:00"),
        cancelled_at: null,
      },
      appointment: {
        starts_at: parisAt(now, workday(now, -7), "09:30"),
        status: "planifie",
        notes: null,
      },
    },
  ];
}

/** Liste des demandes (artisan_inbox). */
export function exampleInbox(now: Date = new Date()): ExampleInboxRow[] {
  return exampleRequests(now).map((r, i) => ({
    request_id: r.id,
    status: "envoyee",
    created_at: r.created_at,
    expires_at: r.expires_at,
    summary: r.summary ?? "",
    trade_label: r.trade ?? "",
    code_postal: r.code_postal ?? "",
    ville_nom: r.ville_nom ?? "",
    client_first_name: r.client.first_name ?? "",
    date_mode: r.date_mode,
    date_souhaitee: r.date_souhaitee,
    urgence: r.urgence,
    photo_path: null,
    budget: r.budget,
    distance_km: [6, 12, 19, 8, 24][i % 5] ?? 10,
    trade_code: "plombier",
  }));
}

/** Liste des chantiers (artisan_chantiers), du plus récent au plus ancien. */
export function exampleChantierRows(now: Date = new Date()): ExampleChantierRow[] {
  return exampleChantiers(now).map((c) => ({
    chantier_id: c.chantier.id,
    request_id: c.id,
    // Un client fictif par chantier (compte des clients en attente de devis).
    particulier_id: c.id,
    status: c.chantier.status,
    title: c.chantier.title,
    created_at: c.chantier.created_at,
    appointment_at:
      c.chantier.status === "rdv_planifie" ? (c.appointment?.starts_at ?? null) : null,
    start_at: c.chantier.start_at,
    adresse: c.adresse,
    code_postal: c.code_postal ?? "",
    ville_nom: c.ville_nom ?? "",
    client_first_name: c.client.first_name ?? "",
    client_last_name: c.client.last_name ?? "",
    trade_code: "plombier",
    photo_path: null,
    request_photo_path: null,
    works_end_at: null,
  }));
}

export function exampleRequest(id: string, now: Date = new Date()): ExampleRequestDetail | null {
  return exampleRequests(now).find((r) => r.id === id) ?? null;
}

export function exampleChantier(id: string, now: Date = new Date()): ExampleChantierDetail | null {
  return exampleChantiers(now).find((c) => c.chantier.id === id) ?? null;
}

/** Devis envoyé du chantier « Plomberie d'une cuisine », en attente de réponse. */
export function exampleSentQuote(now: Date = new Date()) {
  return {
    id: EXAMPLE_IDS.devisCuisine,
    status: "envoye" as const,
    numero: "DEVIS-EXEMPLE-0002",
    total_ttc_cents: 186_120,
    sent_at: iso(now.getTime() - 2 * DAY),
    valid_until: dateOnly(now, 28),
    refusal_reason: null,
    client_message: null,
    signed_at: null,
  };
}

/** Données du suivi du chantier « Création d'une salle d'eau » (travaux en cours). */
export function exampleFollowUp(now: Date = new Date()) {
  const t = now.getTime();
  const total = 792_000;
  const deposit = 237_600;
  const signedAt = iso(t - 4 * DAY);
  const depositPaidAt = iso(t - 3 * DAY);
  return {
    quote: {
      id: EXAMPLE_IDS.devisSalleDEau,
      status: "signe" as const,
      numero: "DEVIS-EXEMPLE-0001",
      sent_at: iso(t - 6 * DAY),
      signed_at: signedAt,
      total_ttc_cents: total,
      start_date: dateOnly(now, workday(now, -1)),
    },
    payments: [
      {
        quote_id: EXAMPLE_IDS.devisSalleDEau,
        kind: "acompte" as const,
        status: "paye" as const,
        amount_cents: deposit,
        paid_at: depositPaidAt,
      },
    ],
    invoices: [
      {
        id: EXAMPLE_IDS.factureAcompte,
        numero: "FAC-EXEMPLE-0001",
        kind: "acompte" as const,
        issued_on: depositPaidAt.slice(0, 10),
      },
    ],
    updates: [
      {
        id: `${PREFIX}501`,
        kind: "photo" as const,
        message: null,
        storage_path: `${EXAMPLE_PHOTO_PREFIX}plomberie`,
        created_at: iso(t - 5 * HOUR),
      },
      {
        id: `${PREFIX}502`,
        kind: "message" as const,
        message: "Évacuations posées et testées. Demain : pose du receveur de douche.",
        storage_path: null,
        created_at: iso(t - 4 * HOUR),
      },
      {
        id: `${PREFIX}503`,
        kind: "message" as const,
        message: "Ancienne cloison déposée, arrivées d'eau en place.",
        storage_path: null,
        created_at: iso(t - 26 * HOUR),
      },
    ],
    conversation: { last_at: iso(t - 3 * HOUR), unread: 1, closed: false },
  };
}

/** Paiements encaissés des exemples (« Encaissé ce mois » du tableau de bord). */
export function examplePayments(now: Date = new Date()) {
  return exampleFollowUp(now).payments.map((p) => ({
    amountCents: p.amount_cents,
    paidAt: p.paid_at,
  }));
}

// ---------------------------------------------------------------------------------------------
// Autres rubriques de l'espace : devis, messages, agenda, factures, avis, grade, profil, fiche
// ---------------------------------------------------------------------------------------------

type ExampleQuoteLine = {
  type: QuoteLineType;
  designation: string;
  description: string;
  quantityMilli: number;
  unit: QuoteUnit;
  unitPriceHtCents: number;
  vatRateBp: number;
};

/** Brouillon du devis « Remplacement d'un chauffe-eau » (éditeur de devis, après la visite). */
export function exampleQuoteDraftLines(): ExampleQuoteLine[] {
  return [
    {
      type: "materiel",
      designation: "Chauffe-eau électrique 200 litres",
      description: "Chauffe-eau vertical mural, résistance stéatite.",
      quantityMilli: 1000,
      unit: "u",
      unitPriceHtCents: 68_000,
      vatRateBp: 1000,
    },
    {
      type: "main_oeuvre",
      designation: "Dépose de l'ancien chauffe-eau et pose du nouveau",
      description: "",
      quantityMilli: 3000,
      unit: "h",
      unitPriceHtCents: 5_500,
      vatRateBp: 1000,
    },
    {
      type: "materiel",
      designation: "Groupe de sécurité et raccords",
      description: "",
      quantityMilli: 1000,
      unit: "forfait",
      unitPriceHtCents: 4_500,
      vatRateBp: 1000,
    },
    {
      type: "autre",
      designation: "Évacuation de l'ancien appareil",
      description: "",
      quantityMilli: 1000,
      unit: "forfait",
      unitPriceHtCents: 3_000,
      vatRateBp: 1000,
    },
  ];
}

/** Ligne de la liste des devis (forme de artisan_quotes). */
export type ExampleQuoteRow = {
  quote_id: string;
  chantier_id: string;
  status: "brouillon" | "envoye" | "signe";
  title: string;
  client_name: string;
  line_count: number;
  total_ttc_cents: number;
  numero: string | null;
  sent_at: string | null;
  appointment_at: string | null;
  version: number;
  updated_at: string;
};

/** Devis : brouillon à envoyer, devis envoyé, devis signé. */
export function exampleQuoteRows(now: Date = new Date()): ExampleQuoteRow[] {
  const [chauffeEau, cuisine, salleDEau] = exampleChantiers(now);
  const sent = exampleSentQuote(now);
  const signed = exampleFollowUp(now).quote;
  const draft = exampleQuoteDraftLines();
  const client = (c: ExampleChantierDetail | undefined) =>
    [c?.client.first_name, c?.client.last_name].filter(Boolean).join(" ");
  return [
    {
      quote_id: EXAMPLE_IDS.devisChauffeEau,
      chantier_id: EXAMPLE_IDS.chantierChauffeEau,
      status: "brouillon",
      title: "Remplacement d'un chauffe-eau",
      client_name: client(chauffeEau),
      line_count: draft.length,
      total_ttc_cents: quoteTotals(draft).totalTtcCents,
      numero: null,
      sent_at: null,
      appointment_at: chauffeEau?.appointment?.starts_at ?? null,
      version: 1,
      updated_at: iso(now.getTime() - HOUR),
    },
    {
      quote_id: EXAMPLE_IDS.devisCuisine,
      chantier_id: EXAMPLE_IDS.chantierCuisine,
      status: "envoye",
      title: "Plomberie d'une cuisine",
      client_name: client(cuisine),
      line_count: 5,
      total_ttc_cents: sent.total_ttc_cents,
      numero: sent.numero,
      sent_at: sent.sent_at,
      appointment_at: cuisine?.appointment?.starts_at ?? null,
      version: 1,
      updated_at: sent.sent_at,
    },
    {
      quote_id: EXAMPLE_IDS.devisSalleDEau,
      chantier_id: EXAMPLE_IDS.chantierSalleDEau,
      status: "signe",
      title: "Création d'une salle d'eau",
      client_name: client(salleDEau),
      line_count: 9,
      total_ttc_cents: signed.total_ttc_cents,
      numero: signed.numero,
      sent_at: signed.sent_at,
      appointment_at: salleDEau?.appointment?.starts_at ?? null,
      version: 1,
      updated_at: signed.signed_at,
    },
  ];
}

/** Conversation de la liste des messages (forme de my_conversations). */
export type ExampleConversationRow = {
  blocked_by_me: boolean;
  chantier_id: string;
  closed: boolean;
  last_at: string;
  last_body: string;
  last_hidden: boolean;
  last_kind: "texte";
  last_mine: boolean;
  other_avatar_path: string;
  other_name: string;
  title: string;
  unread: number;
};

/** Message d'une conversation d'exemple (forme de chantier_messages). */
export type ExampleMessage = {
  id: string;
  mine: boolean;
  body: string;
  created_at: string;
  read: boolean;
};

/** Messages de chaque chantier d'exemple, du plus ancien au plus récent. */
export function exampleMessages(chantierId: string, now: Date = new Date()): ExampleMessage[] {
  const t = now.getTime();
  const at = (hoursAgo: number) => iso(t - hoursAgo * HOUR);
  const messages: Record<string, [mine: boolean, body: string, hoursAgo: number][]> = {
    [EXAMPLE_IDS.chantierSalleDEau]: [
      [false, "Bonjour, à quelle heure arrivez-vous pour le démarrage ?", 50],
      [true, "Bonjour Thomas, je serai là à 8 h avec le matériel.", 49],
      [true, "Les évacuations sont posées, je vous ai mis des photos dans le suivi.", 4],
      [false, "Parfait, merci pour les photos !", 3],
    ],
    [EXAMPLE_IDS.chantierCuisine]: [
      [true, "Bonjour Nathalie, je vous ai envoyé le devis suite à la visite.", 48],
      [false, "Merci, je le regarde ce week-end.", 24],
    ],
    [EXAMPLE_IDS.chantierChauffeEau]: [
      [true, "Bonjour Marc, c'est noté pour la visite, je mesurerai l'emplacement.", 22],
      [false, "Très bien, le portail sera ouvert.", 20],
    ],
  };
  return (messages[chantierId] ?? []).map(([mine, body, hoursAgo], i) => ({
    id: `${chantierId}-${i}`,
    mine,
    body,
    created_at: at(hoursAgo),
    // Le dernier message du client n'est pas encore lu sur le chantier en cours.
    read: mine || chantierId !== EXAMPLE_IDS.chantierSalleDEau || hoursAgo > 3,
  }));
}

/** Carnet « Mes notes » (F-481) de l'espace d'exemple. */
export function exampleNotes(now: Date = new Date()): ArtisanNote[] {
  const t = now.getTime();
  const site = (id: string): ArtisanNoteLink | null => {
    const c = exampleChantier(id, now);
    return c
      ? {
          kind: "chantier",
          id,
          title: c.chantier.title,
          detail: [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") || null,
        }
      : null;
  };
  const rows: [text: string, hoursAgo: number, link: string | null, photos: string[]][] = [
    [
      "Appeler le grossiste avant 11 h : receveur 90 × 120 blanc mat et bonde extra-plate.",
      5,
      null,
      [],
    ],
    [
      "Code du portail : 2580. Se garer devant le garage.\nCompteur d'eau sous l'escalier, vanne un peu dure.",
      26,
      EXAMPLE_IDS.chantierSalleDEau,
      ["carrelage", "plomberie"],
    ],
    [
      "Arrivée d'eau à 62 cm du sol, évacuation à droite.\nPrévoir un flexible plus long pour le lave-vaisselle.",
      50,
      EXAMPLE_IDS.chantierCuisine,
      ["plomberie"],
    ],
    [
      "Largeur du placard : 58 cm. Un modèle de 200 litres passe, pas plus.",
      72,
      EXAMPLE_IDS.chantierChauffeEau,
      [],
    ],
    ["Idée : proposer le mitigeur thermostatique d'office sur les douches.", 170, null, []],
  ];
  return rows.map(([text, hoursAgo, link, photos], i) => ({
    id: `exemple-note-${i}`,
    text,
    pinned: i === 0,
    updatedAt: iso(t - hoursAgo * HOUR),
    link: link ? site(link) : null,
    photos: photos.map((name) => ({ id: `${i}-${name}`, path: `${EXAMPLE_PHOTO_PREFIX}${name}` })),
  }));
}

/** Conversations : une par chantier, la plus récente en premier. */
export function exampleConversations(now: Date = new Date()): ExampleConversationRow[] {
  return exampleChantiers(now)
    .map((c) => {
      const messages = exampleMessages(c.chantier.id, now);
      const last = messages.at(-1);
      return {
        blocked_by_me: false,
        chantier_id: c.chantier.id,
        closed: false,
        last_at: last?.created_at ?? c.chantier.created_at,
        last_body: last?.body ?? "",
        last_hidden: false,
        last_kind: "texte" as const,
        last_mine: last?.mine ?? false,
        other_avatar_path: "",
        other_name: [c.client.first_name, c.client.last_name].filter(Boolean).join(" "),
        title: c.chantier.title,
        unread: messages.filter((m) => !m.mine && !m.read).length,
      };
    })
    .sort((a, b) => b.last_at.localeCompare(a.last_at));
}

/** Horaires de travail des exemples : du lundi au vendredi, 8 h – 12 h et 13 h 30 – 17 h 30. */
export const EXAMPLE_HOURS: readonly HoursRange[] = HOURS_PRESETS.semaine;

/**
 * Agenda entre deux instants : visites des trois chantiers (passées et à venir), démarrage du
 * chantier en cours, créneau bloqué.
 */
export function exampleAgendaItems(from: Date, to: Date, now: Date = new Date()): AgendaItem[] {
  const blockedDay = workday(now, 2);
  return agendaItemsFrom({
    chantiers: exampleChantiers(now).map((c) => ({
      chantierId: c.chantier.id,
      status: c.chantier.status,
      title: c.chantier.title,
      codePostal: c.code_postal,
      villeNom: c.ville_nom,
      appointmentAt: c.appointment?.starts_at ?? null,
      startAt: c.chantier.start_at,
    })),
    blocked: [
      {
        id: EXAMPLE_IDS.creneauFournisseur,
        startsAt: parisAt(now, blockedDay, "14:00"),
        endsAt: parisAt(now, blockedDay, "15:30"),
        label: "Retrait de matériel chez le fournisseur",
      },
    ],
    from,
    to,
  });
}

/** Facture d'acompte du chantier en cours (forme de la table invoices). */
export function exampleInvoices(now: Date = new Date()) {
  const followUp = exampleFollowUp(now);
  return followUp.invoices.map((invoice) => ({
    ...invoice,
    total_ttc_cents: followUp.payments[0]?.amount_cents ?? 0,
    document: {
      client: { first_name: CLIENTS.thomas.first_name, last_name: CLIENTS.thomas.last_name },
      chantier: { title: "Création d'une salle d'eau" },
    },
  }));
}

/**
 * Dépenses (F-62) : deux achats du chantier de la salle d'eau (un à payer, un payé comptant), une
 * location en retard et deux tickets à classer. Fournisseurs fictifs.
 */
export function exampleExpenses(now: Date = new Date()): ExpenseRow[] {
  const salleDEau = {
    chantier_id: EXAMPLE_IDS.chantierSalleDEau,
    chantier_title: "Création d'une salle d'eau",
  };
  const aClasser = { chantier_id: null, chantier_title: null };
  const expense = (
    id: string,
    title: string,
    supplier: string,
    reference: string | null,
    kind: ExpenseRow["kind"],
    category: ExpenseRow["category"],
    issuedDays: number,
    dueDays: number | null,
    paidDays: number | null,
    ht: number,
    tva: number,
    chantier: { chantier_id: string | null; chantier_title: string | null },
  ): ExpenseRow => ({
    id,
    title,
    supplier_name: supplier,
    reference,
    kind,
    category,
    issued_on: dateOnly(now, issuedDays),
    due_on: dueDays === null ? null : dateOnly(now, dueDays),
    paid_on: paidDays === null ? null : dateOnly(now, paidDays),
    total_ht_cents: ht,
    total_tva_cents: tva,
    total_ttc_cents: ht + tva,
    ...chantier,
    document_mime: null,
  });
  return [
    expense(
      EXAMPLE_IDS.depenseCarburant,
      "Carburant du véhicule",
      "Station Exemple",
      null,
      "ticket",
      "carburant",
      -2,
      null,
      -2,
      7_000,
      1_400,
      aClasser,
    ),
    expense(
      EXAMPLE_IDS.depenseCarrelage,
      "Carrelage et faïence de la salle d'eau",
      "Négoce Exemple",
      "FA-EX-0412",
      "facture",
      "materiaux",
      -6,
      24,
      null,
      112_800,
      22_560,
      salleDEau,
    ),
    expense(
      EXAMPLE_IDS.depenseSanitaire,
      "Receveur de douche et mitigeur thermostatique",
      "Sanitaire Exemple",
      "FA-EX-2981",
      "facture",
      "materiaux",
      -9,
      null,
      -9,
      48_650,
      9_730,
      salleDEau,
    ),
    expense(
      EXAMPLE_IDS.depenseOutillage,
      "Petit outillage",
      "Quincaillerie Exemple",
      null,
      "ticket",
      "outillage",
      -14,
      null,
      -14,
      3_990,
      798,
      aClasser,
    ),
    expense(
      EXAMPLE_IDS.depenseLocation,
      "Location d'une carotteuse",
      "Location Exemple",
      "LOC-EX-77",
      "facture",
      "location",
      -40,
      -10,
      null,
      14_500,
      2_900,
      aClasser,
    ),
  ];
}

/** Avis reçus (forme de la table reviews) : un sans réponse, deux avec réponse. */
export function exampleReviews(now: Date = new Date()) {
  const t = now.getTime();
  const review = (
    n: number,
    author: string,
    notes: [quality: number, delays: number, communication: number, cleanliness: number],
    valueForMoney: ValueForMoney,
    comment: string,
    daysAgo: number,
    reply: string | null,
  ) => {
    const [quality, delays, communication, cleanliness] = notes;
    return {
      id: `${PREFIX}7${String(n).padStart(2, "0")}`,
      chantier_id: `${PREFIX}2${String(10 + n)}`,
      author_name: author,
      score: Math.round((quality + delays + communication + cleanliness) / 4),
      quality,
      delays,
      communication,
      cleanliness,
      value_for_money: valueForMoney,
      comment,
      experience_on: dateOnly(now, -daysAgo - 2),
      status: "publie" as const,
      moderation_reason: null,
      reply,
      created_at: iso(t - daysAgo * DAY),
    };
  };
  return [
    review(
      1,
      "Claire B.",
      [98, 95, 96, 95],
      "excellent",
      "Intervention rapide et soignée pour le remplacement de notre mitigeur. Artisan ponctuel, de bon conseil, et chantier laissé propre.",
      6,
      null,
    ),
    review(
      2,
      "Paul R.",
      [95, 90, 96, 92],
      "excellent",
      "Très bon travail sur la rénovation de notre salle d'eau, délais respectés et explications claires à chaque étape. Je recommande.",
      40,
      "Merci beaucoup Paul, ce fut un plaisir de travailler avec vous !",
    ),
    review(
      3,
      "Sandrine L.",
      [94, 95, 93, 90],
      "convenable",
      "Recherche de fuite efficace : le problème a été trouvé et réparé dans la journée, au prix annoncé sur le devis.",
      75,
      "Merci Sandrine pour votre confiance.",
    ),
  ];
}

/** Score MENAO des avis d'exemple (forme de la table artisan_scores). */
export function exampleScore() {
  return {
    review_count: 3,
    quality: 96,
    delays: 93,
    communication: 95,
    value_for_money: 92,
    global_score: 94,
  };
}

type GradeLike = {
  xp: number;
  level: number;
  levels: readonly { level: number; xp_min: number }[];
  objectives: readonly { target: number; progress: number; achieved_at: string | null }[];
  badges: readonly {
    target: number;
    progress: number;
    unlocked_at: string | null;
    seen: boolean;
  }[];
  claims: readonly unknown[];
};

/**
 * Grade d'exemple : le vrai barème (niveaux, objectifs, badges de la base) avec une progression
 * fictive de niveau 2 (trois objectifs atteints, deux badges débloqués, déjà vus).
 */
export function exampleGrade<G extends GradeLike>(grade: G, now: Date = new Date()): G {
  const xp = (grade.levels.find((l) => l.level === 2)?.xp_min ?? 0) + 50;
  const level = grade.levels.reduce((best, l) => (l.xp_min <= xp ? l.level : best), 1);
  const ago = (days: number) => iso(now.getTime() - days * DAY);
  return {
    ...grade,
    xp,
    level,
    objectives: grade.objectives.map((o, i) =>
      i < 3
        ? { ...o, progress: o.target, achieved_at: ago(30 - i * 7) }
        : { ...o, progress: Math.min(o.target - 1, Math.ceil(o.target / 2)), achieved_at: null },
    ),
    badges: grade.badges.map((b, i) =>
      i < 2
        ? { ...b, progress: b.target, unlocked_at: ago(20 - i * 6), seen: true }
        : {
            ...b,
            progress: Math.min(b.target - 1, Math.floor(b.target / 3)),
            unlocked_at: null,
            seen: true,
          },
    ),
    claims: [],
  };
}

/**
 * Fiche publique d'exemple, au nom de l'artisan : présentation, métiers, photos, assurances
 * vérifiées et score des avis d'exemple (forme de my_public_profile).
 */
export function exampleProfile(name: string | null, now: Date = new Date()) {
  const score = exampleScore();
  return {
    id: EXAMPLE_IDS.ficheArtisan,
    display_name: name ?? "Votre nom",
    company_name: "Votre entreprise",
    avatar_path: null,
    image_logo: false,
    experience_years: 12,
    presentation:
      "Plombier chauffagiste depuis 12 ans à Nice et alentours : dépannage, remplacement de chauffe-eau, création et rénovation de salles de bains. Je me déplace pour une visite avant chaque devis, je vous explique les solutions possibles et je m'engage sur les délais annoncés. Chantier protégé et laissé propre, garantie décennale.",
    paused: false,
    available_from: null,
    response_minutes: 38,
    zone: { mode: "rayon" as const, radius_km: 20, city: "Nice", communes: [] },
    trades: [{ code: "plombier", label: "Plombier / chauffagiste" }],
    feminine: false,
    work_types: [
      { code: "chauffe-eau", label: "Chauffe-eau", trade: "plombier" },
      { code: "salle-de-bains", label: "Salle de bains", trade: "plombier" },
      { code: "recherche-de-fuite", label: "Recherche de fuite", trade: "plombier" },
    ],
    verified: true,
    decennale_exempt: false,
    decennale: { valid_until: dateOnly(now, 200), insurer: "Assureur de l'exemple" },
    rc_pro: { valid_until: dateOnly(now, 200), insurer: "Assureur de l'exemple" },
    certifications: [],
    rge: [],
    photos: [
      `${EXAMPLE_PHOTO_PREFIX}plomberie`,
      `${EXAMPLE_PHOTO_PREFIX}carrelage`,
      `${EXAMPLE_PHOTO_PREFIX}chauffage`,
    ],
    menao_score: null,
    diplome: null,
    google: null,
    partners: [],
    recommended_by: null,
    score: {
      review_count: score.review_count,
      quality: score.quality,
      delays: score.delays,
      communication: score.communication,
      value_for_money: score.value_for_money,
      global: score.global_score,
    },
  };
}

/** Dossier complet et vérifié (« Mon profil » d'exemple). */
export function exampleHubFacts(now: Date = new Date()): ProfileHubFacts {
  const today = parisToday(now);
  const documents = Object.fromEntries(
    REQUIRED_DOCUMENT_TYPES.map((type) => [
      type,
      { status: "valide", dateEmission: dateOnly(now, -20), dateFin: dateOnly(now, 200) },
    ]),
  );
  const snapshot: ArtisanOnboardingSnapshot = {
    siretVerified: true,
    sireneActive: true,
    raisonSociale: "Votre entreprise",
    assujettiTva: true,
    tradeCount: 1,
    zoneMode: "rayon",
    radiusKm: 20,
    hasBaseLocation: true,
    communeCount: 0,
    territoryCount: 0,
    documents,
    presentationLength: exampleProfile(null, now).presentation.length,
    hasAvatar: true,
    subscriptionActive: true,
    connectChargesEnabled: true,
    charterAccepted: true,
    decennaleExempt: false,
  };
  return {
    snapshot,
    validated: true,
    documents: REQUIRED_DOCUMENT_TYPES.map((type) => ({
      type,
      status: "valide",
      date_fin: dateOnly(now, 200),
    })),
    photoCount: 3,
    reviewsToAnswer: 1,
    reviewCount: 3,
    level: 2,
    hasRge: false,
    paused: false,
    availableFrom: null,
    today,
  };
}

/**
 * Activité d'exemple du tableau de bord : les chantiers d'exemple, un historique fictif de neuf
 * chantiers terminés (un par mois, acompte puis solde), un chantier réceptionné dont le solde
 * reste à recevoir et deux devis refusés (taux de signature).
 */
export function exampleActivityInput(now: Date = new Date()): {
  payments: ActivityPayment[];
  quotes: ActivityQuote[];
  chantiers: ActivityChantier[];
} {
  const [y, m] = parisToday(now).split("-").map(Number) as [number, number];
  const day = (monthsAgo: number, d: number) => iso(Date.UTC(y, m - 1 - monthsAgo, d, 9));
  const history: [monthsAgo: number, totalCents: number, title: string, client: string][] = [
    [9, 320_000, "Rénovation de salle de bains", "Hélène Vidal"],
    [8, 185_000, "Remplacement d'un ballon d'eau chaude", "Louis Perrin"],
    [7, 640_000, "Plomberie d'une maison neuve", "Inès Garnier"],
    [6, 245_000, "Douche à l'italienne", "Marc Lemoine"],
    [5, 410_000, "Rénovation de cuisine", "Julie Fontaine"],
    [4, 158_000, "Réparation d'une fuite encastrée", "Hugo Bernard"],
    [3, 520_000, "Salle d'eau dans les combles", "Chloé Mercier"],
    [2, 290_000, "Remplacement des colonnes d'eau", "Antoine Robin"],
    [1, 365_000, "Rénovation d'un WC et d'un lave-mains", "Emma Faure"],
  ];
  const id = (n: number) => `${PREFIX}8${String(n).padStart(2, "0")}`;
  const past = history.map(([monthsAgo, total, title, client], i) => {
    const deposit = Math.round(total * 0.3);
    return {
      chantier: {
        chantierId: id(i),
        status: "cloture" as const,
        title,
        clientName: client,
        startAt: null,
      },
      quote: {
        quoteId: id(i + 20),
        chantierId: id(i),
        status: "signe",
        totalTtcCents: total,
        sentAt: day(monthsAgo, 1),
        title,
        clientName: client,
      },
      payments: [
        {
          chantierId: id(i),
          quoteId: id(i + 20),
          kind: "acompte" as const,
          status: "paye",
          amountCents: deposit,
          paidAt: day(monthsAgo, 5),
        },
        {
          chantierId: id(i),
          quoteId: id(i + 20),
          kind: "solde" as const,
          status: "paye",
          amountCents: total - deposit,
          paidAt: day(monthsAgo, 22),
        },
      ],
    };
  });
  // Chantier réceptionné : acompte payé, solde à recevoir.
  const received = {
    chantierId: id(40),
    quoteId: id(41),
    title: "Remplacement d'un mitigeur et des joints",
    client: "Claire Besson",
    total: 84_000,
  };
  const followUp = exampleFollowUp(now);
  const refused = (n: number, daysAgo: number, total: number): ActivityQuote => ({
    quoteId: id(50 + n),
    chantierId: id(60 + n),
    status: "refuse",
    totalTtcCents: total,
    sentAt: iso(now.getTime() - daysAgo * DAY),
    title: "Devis refusé",
    clientName: null,
  });
  const name = (c: ExampleChantierRow) =>
    [c.client_first_name, c.client_last_name].filter(Boolean).join(" ") || null;
  return {
    payments: [
      ...past.flatMap((p) => p.payments),
      {
        chantierId: received.chantierId,
        quoteId: received.quoteId,
        kind: "acompte",
        status: "paye",
        amountCents: Math.round(received.total * 0.3),
        paidAt: iso(now.getTime() - 12 * DAY),
      },
      ...followUp.payments.map((p) => ({
        chantierId: EXAMPLE_IDS.chantierSalleDEau,
        quoteId: p.quote_id,
        kind: p.kind,
        status: p.status,
        amountCents: p.amount_cents,
        paidAt: p.paid_at,
      })),
    ],
    quotes: [
      ...past.map((p) => p.quote),
      {
        quoteId: received.quoteId,
        chantierId: received.chantierId,
        status: "signe",
        totalTtcCents: received.total,
        sentAt: iso(now.getTime() - 20 * DAY),
        title: received.title,
        clientName: received.client,
      },
      ...exampleQuoteRows(now).map((q) => ({
        quoteId: q.quote_id,
        chantierId: q.chantier_id,
        status: q.status,
        totalTtcCents: q.total_ttc_cents,
        sentAt: q.sent_at,
        title: q.title,
        clientName: q.client_name,
      })),
      refused(1, 40, 210_000),
      refused(2, 95, 130_000),
    ],
    chantiers: [
      ...past.map((p) => p.chantier),
      {
        chantierId: received.chantierId,
        status: "receptionne",
        title: received.title,
        clientName: received.client,
        startAt: null,
      },
      ...exampleChantierRows(now).map((c) => ({
        chantierId: c.chantier_id,
        status: c.status,
        title: c.title,
        clientName: name(c),
        startAt: c.start_at,
      })),
    ],
  };
}

/** Appel pris par la secrétaire (mêmes colonnes que `secretary_messages`). */
export type ExampleSecretaryMessage = {
  id: string;
  kind: string;
  caller_name: string;
  caller_phone: string;
  city: string | null;
  reason: string;
  urgent: boolean;
  appointment_at: string | null;
  done_at: string | null;
  created_at: string;
};

/**
 * Rubrique « Secrétaire » d'exemple (ADR 0364) : trois appels à traiter (un urgent à rappeler, un
 * rendez-vous pris, une question), deux appels traités, les réglages et les minutes du mois.
 */
export function exampleSecretary(now: Date = new Date()): {
  todo: ExampleSecretaryMessage[];
  done: ExampleSecretaryMessage[];
  /** Appels du mois (kind, created_at), pour les chiffres. */
  month: { kind: string; created_at: string }[];
  settings: {
    display_name: string | null;
    can_book: boolean;
    visit_minutes: number;
    instructions: string | null;
    /** Voix choisie (F-273). */
    voice: SecretaryVoiceKey;
  };
  gauge: VoiceGauge;
} {
  const t = now.getTime();
  const call = (
    n: number,
    name: string,
    city: string,
    reason: string,
    hoursAgo: number,
    extra: Partial<ExampleSecretaryMessage> = {},
  ): ExampleSecretaryMessage => ({
    id: `${PREFIX}7${String(n).padStart(2, "0")}`,
    kind: "message",
    caller_name: name,
    caller_phone: `+3360000000${n}`,
    city,
    reason,
    urgent: false,
    appointment_at: null,
    done_at: null,
    created_at: iso(t - hoursAgo * HOUR),
    ...extra,
  });
  const todo = [
    call(1, "Sophie Lambert", "Antibes", "Fuite sous l'évier, l'eau coule dans le meuble.", 1, {
      urgent: true,
    }),
    call(2, "Marc Durand", "Nice", "Devis pour remplacer un chauffe-eau de 200 litres.", 3, {
      kind: "rendez_vous",
      appointment_at: parisAt(now, 2, "14:00"),
    }),
    call(
      3,
      "Nadia Benali",
      "Cagnes-sur-Mer",
      "Question sur l'entretien annuel de la chaudière.",
      22,
    ),
  ];
  const done = [
    call(4, "Paul Roche", "Nice", "Visite pour une salle de bains à refaire.", 3 * 24, {
      kind: "rendez_vous",
      appointment_at: parisAt(now, -1, "09:00"),
      done_at: iso(t - 2 * DAY),
    }),
    call(
      5,
      "Julie Morel",
      "Vence",
      "Robinet de cuisine qui goutte, à rappeler en fin de journée.",
      5 * 24,
      {
        done_at: iso(t - 4 * DAY),
      },
    ),
  ];
  return {
    todo,
    done,
    month: [...todo, ...done].map(({ kind, created_at }) => ({ kind, created_at })),
    settings: {
      display_name: null,
      can_book: true,
      visit_minutes: 60,
      instructions: "Pas de dépannage le week-end. Le devis est gratuit.",
      voice: DEFAULT_SECRETARY_VOICE,
    },
    gauge: {
      usedMinutes: 36,
      includedMinutes: 300,
      topUpMinutes: 0,
      remainingMinutes: 264,
      ratio: 0.12,
      level: "ok",
    },
  };
}

/**
 * Appels d'exemple de la secrétaire (F-276, ADR 0472) : les appels de `exampleSecretary` en fiches
 * (résumé, détails, conversation), plus un démarchage écarté ; chiffres de la semaine.
 */
export function exampleSecretaryCalls(now: Date = new Date()): {
  calls: SecretaryCallSheetRow[];
  week: { appels: number; rendez_vous: number; demarchages: number };
} {
  const { todo, done } = exampleSecretary(now);
  const extra: Record<string, Partial<SecretaryCallSheetRow>> = {
    "Sophie Lambert": {
      summary:
        "Fuite sous l'évier de la cuisine, l'eau coule dans le meuble même robinet fermé. Elle a coupé l'arrivée d'eau. Demande un passage aujourd'hui si possible.",
      details: { metier: "Plomberie · fuite", souhait: "Un passage aujourd'hui" },
      transcript: [
        {
          role: "secretaire",
          text: "Bonjour ! Ici l'assistante de l'entreprise. Que puis-je faire pour vous ?",
        },
        {
          role: "appelant",
          text: "Bonjour, j'ai une fuite sous mon évier, ça coule dans le meuble.",
        },
        {
          role: "secretaire",
          text: "Je comprends. Si c'est sans danger, pouvez-vous couper l'arrivée d'eau ?",
        },
        { role: "appelant", text: "C'est fait. C'est urgent, quelqu'un peut passer aujourd'hui ?" },
      ],
    },
    "Marc Durand": {
      summary:
        "Devis pour remplacer un chauffe-eau de 200 litres. Rendez-vous posé dans votre agenda.",
      details: { metier: "Plomberie · chauffe-eau", souhait: "Un devis sur place" },
    },
    "Nadia Benali": {
      summary: "Question sur l'entretien annuel de sa chaudière. Préfère être rappelée après 18 h.",
      details: { metier: "Chauffage · entretien", souhait: "Rappel après 18 h" },
    },
  };
  const calls: SecretaryCallSheetRow[] = [...todo, ...done].map((m, i) => ({
    id: `${PREFIX}c${String(i + 1).padStart(2, "0")}`,
    channel: "telephone",
    caller_phone: m.caller_phone,
    caller_phone_captured: true,
    caller_name: m.caller_name,
    city: m.city,
    started_at: m.created_at,
    duration_s: 95 + i * 25,
    outcome: m.urgent ? "urgent" : m.kind === "rendez_vous" ? "rendez_vous" : "message",
    summary: null,
    done_at: m.done_at,
    secretary_messages: [
      { kind: m.kind, reason: m.reason, appointment_at: m.appointment_at, urgent: m.urgent },
    ],
    details: {},
    transcript: [],
    ...extra[m.caller_name],
  }));
  calls.push({
    id: `${PREFIX}c${String(calls.length + 1).padStart(2, "0")}`,
    channel: "telephone",
    caller_phone: "+33970000009",
    caller_phone_captured: true,
    caller_name: null,
    city: null,
    started_at: iso(now.getTime() - 5 * HOUR),
    duration_s: 38,
    outcome: "demarchage",
    summary: "Offre commerciale pour des panneaux solaires. Poliment écartée.",
    done_at: null,
    secretary_messages: [],
    details: {},
    transcript: [],
  });
  calls.sort((a, b) => b.started_at.localeCompare(a.started_at));
  return { calls, week: { appels: 6, rendez_vous: 2, demarchages: 1 } };
}

/**
 * « Suivi » d'exemple (ADR 0364) : le mois en cours et le précédent, deux tranches à encaisser sur
 * les chantiers d'exemple (dont une en retard, déjà relancée) et un paiement reçu sans facture.
 */
export function exampleMoneyOverview(now: Date = new Date()): MoneyOverview {
  const month = parisToday(now).slice(0, 7);
  const [year = 0, m = 1] = month.split("-").map(Number);
  const previous = m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`;
  return {
    included: true,
    autoReminders: false,
    current: {
      month,
      signedQuotes: 2,
      signedCents: 684_000,
      collectedCents: 412_500,
      expensesCents: 138_400,
      invoices: 3,
    },
    previous: {
      month: previous,
      signedQuotes: 3,
      signedCents: 521_000,
      collectedCents: 356_000,
      expensesCents: 121_900,
      invoices: 4,
    },
    open: [
      {
        chantierId: EXAMPLE_IDS.chantierCuisine,
        chantier: "Plomberie d'une cuisine",
        kind: "solde",
        amountCents: 186_000,
        since: dateOnly(now, -34),
        failed: false,
        lastReminder: dateOnly(now, -19),
        reminders: 2,
      },
      {
        chantierId: EXAMPLE_IDS.chantierSalleDEau,
        chantier: "Création d'une salle d'eau",
        kind: "acompte",
        amountCents: 147_000,
        since: dateOnly(now, -3),
        failed: false,
        lastReminder: null,
        reminders: 0,
      },
    ],
    openInvoices: [],
    refunds: [],
    transfers: [],
    retentions: [],
    withoutInvoice: [
      {
        chantierId: EXAMPLE_IDS.chantierChauffeEau,
        chantier: "Remplacement d'un chauffe-eau",
        kind: "solde",
        amountCents: 98_500,
        paidAt: dateOnly(now, -2),
      },
    ],
  };
}

/** Fourniture, ouvrage et composant d'exemple : mêmes colonnes que la bibliothèque de l'artisan. */
export type ExampleLibrarySupply = {
  id: string;
  designation: string;
  reference: string | null;
  supplier: string | null;
  unit: QuoteUnit;
  purchase_price_cents: number | null;
  price_on: string | null;
  waste_bp: number;
};
export type ExampleLibraryWork = {
  id: string;
  designation: string;
  description: string | null;
  unit: QuoteUnit;
  line_type: "materiel" | "main_oeuvre" | "autre";
  vat_rate_bp: number;
  detailed: boolean;
  manual_price_cents: number | null;
  source: "devis" | "manuel";
};
export type ExampleLibraryComponent = {
  work_id: string;
  position: number;
  kind: ComponentKind;
  supply_id: string | null;
  label: string | null;
  quantity_milli: number;
  cost_cents: number | null;
};

/**
 * Bibliothèque d'exemple (ADR 0364) d'un plombier-chauffagiste : heure à 38 € de coût et 58 € de
 * vente, fournitures × 1,30 ; six ouvrages composés (fournitures, heures, frais), dont un vendu à
 * perte par un prix fixé à la main, et un prix d'achat ancien à vérifier.
 */
export function exampleLibrary(now: Date = new Date()): {
  settings: LibrarySettings;
  supplies: ExampleLibrarySupply[];
  works: ExampleLibraryWork[];
  components: ExampleLibraryComponent[];
} {
  const supplyId = (n: number) => `${PREFIX}8${String(n).padStart(2, "0")}`;
  const workId = (n: number) => `${PREFIX}9${String(n).padStart(2, "0")}`;
  const supply = (
    n: number,
    designation: string,
    supplier: string,
    unit: QuoteUnit,
    purchase_price_cents: number,
    daysAgo: number,
    waste_bp = 0,
  ): ExampleLibrarySupply => ({
    id: supplyId(n),
    designation,
    reference: `EX-${1000 + n}`,
    supplier,
    unit,
    purchase_price_cents,
    price_on: dateOnly(now, -daysAgo),
    waste_bp,
  });
  const supplies = [
    supply(1, "Chauffe-eau électrique 200 litres", "Négoce d'exemple", "u", 31_500, 20),
    supply(2, "Groupe de sécurité", "Négoce d'exemple", "u", 2_400, 20),
    supply(3, "Mitigeur de lavabo", "Négoce d'exemple", "u", 6_200, 45),
    supply(4, "WC suspendu avec bâti-support", "Comptoir d'exemple", "u", 28_900, 60),
    supply(5, "Tube cuivre 16 mm", "Comptoir d'exemple", "ml", 780, 250, 1_000),
    supply(6, "Receveur de douche extra-plat 90 × 120", "Comptoir d'exemple", "u", 24_500, 75),
    supply(7, "Paroi de douche fixe 120 cm", "Comptoir d'exemple", "u", 26_000, 75),
  ];
  const works: ExampleLibraryWork[] = [];
  const components: ExampleLibraryComponent[] = [];
  const work = (
    n: number,
    designation: string,
    unit: QuoteUnit,
    parts: [kind: ComponentKind, ref: number | string, quantityMilli: number, costCents?: number][],
    extra: Partial<ExampleLibraryWork> = {},
  ) => {
    works.push({
      id: workId(n),
      designation,
      description: null,
      unit,
      line_type: "materiel",
      vat_rate_bp: 1_000,
      detailed: false,
      manual_price_cents: null,
      source: "manuel",
      ...extra,
    });
    parts.forEach(([kind, ref, quantity_milli, cost], position) =>
      components.push({
        work_id: workId(n),
        position,
        kind,
        supply_id: typeof ref === "number" ? supplyId(ref) : null,
        label: typeof ref === "string" ? ref : null,
        quantity_milli,
        cost_cents: cost ?? null,
      }),
    );
  };
  work(
    1,
    "Remplacement d'un chauffe-eau électrique 200 litres",
    "u",
    [
      ["fourniture", 1, 1_000],
      ["fourniture", 2, 1_000],
      ["heures", "Dépose et pose", 3_000],
      ["frais", "Évacuation de l'ancien appareil", 1_000, 2_500],
    ],
    { source: "devis" },
  );
  work(2, "Pose d'un mitigeur de lavabo", "u", [
    ["fourniture", 3, 1_000],
    ["heures", "Pose", 1_000],
  ]);
  work(3, "Pose d'un WC suspendu", "u", [
    ["fourniture", 4, 1_000],
    ["heures", "Pose et raccordement", 4_000],
  ]);
  work(4, "Alimentation en cuivre 16 mm", "ml", [
    ["fourniture", 5, 1_000],
    ["heures", "Pose", 250],
  ]);
  work(5, "Création d'une douche à l'italienne", "u", [
    ["fourniture", 6, 1_000],
    ["fourniture", 7, 1_000],
    ["heures", "Pose et raccordement", 9_000],
  ]);
  // Prix fixé à la main, resté en dessous du coût : la marge négative saute aux yeux.
  work(
    6,
    "Recherche de fuite",
    "forfait",
    [
      ["heures", "Recherche", 2_000],
      ["frais", "Location de la caméra", 1_000, 4_500],
    ],
    { line_type: "main_oeuvre", manual_price_cents: 9_000 },
  );
  return {
    settings: {
      hourCostCents: 3_800,
      hourPriceCents: 5_800,
      supplyCoefBp: 13_000,
      marginAlertBp: 2_000,
      priceMaxAgeMonths: 6,
    },
    supplies,
    works,
    components,
  };
}

/** Appel d'offres et ligne de DPGF d'exemple : mêmes colonnes que `tenders` et `tender_lines`. */
export type ExampleTender = {
  id: string;
  name: string;
  client_name: string | null;
  due_on: string | null;
  status: "en_cours" | "envoye" | "retenu" | "perdu";
  created_at: string;
};
export type ExampleTenderLine = {
  id: string;
  kind: "titre" | "poste";
  lot: string | null;
  code: string | null;
  designation: string;
  unit_label: string | null;
  architect_quantity_milli: number | null;
  quantity_milli: number | null;
  unit_price_ht_cents: number | null;
  price_source: "devis" | "manuel" | "bibliotheque" | "menao" | null;
  price_reference: string | null;
};

/**
 * Appels d'offres d'exemple (ADR 0365) : trois dossiers (en cours, envoyé, retenu) et le DPGF du
 * premier, reçu en Excel : deux lots, des prix repris de sa bibliothèque, d'anciens devis et de la
 * bibliothèque MENAO, un poste à chiffrer et un autre où l'artisan compte plus que l'architecte.
 */
export function exampleTenders(now: Date = new Date()): {
  tenders: ExampleTender[];
  /** DPGF du premier dossier. */
  lines: ExampleTenderLine[];
} {
  const t = now.getTime();
  const tender = (
    n: number,
    name: string,
    client_name: string,
    status: ExampleTender["status"],
    dueDays: number,
    createdDaysAgo: number,
  ): ExampleTender => ({
    id: `${PREFIX}${950 + n}`,
    name,
    client_name,
    due_on: dateOnly(now, dueDays),
    status,
    created_at: iso(t - createdDaysAgo * DAY),
  });
  let n = 0;
  const id = () => `${PREFIX}${960 + ++n}`;
  const title = (lot: string, designation: string): ExampleTenderLine => ({
    id: id(),
    kind: "titre",
    lot,
    code: lot,
    designation,
    unit_label: null,
    architect_quantity_milli: null,
    quantity_milli: null,
    unit_price_ht_cents: null,
    price_source: null,
    price_reference: null,
  });
  const post = (
    lot: string,
    code: string,
    designation: string,
    unit_label: string,
    architect: number,
    quantity: number,
    price: number | null,
    source: ExampleTenderLine["price_source"] = null,
    reference: string | null = null,
  ): ExampleTenderLine => ({
    id: id(),
    kind: "poste",
    lot,
    code,
    designation,
    unit_label,
    architect_quantity_milli: architect,
    quantity_milli: quantity,
    unit_price_ht_cents: price,
    price_source: source,
    price_reference: reference,
  });
  return {
    tenders: [
      tender(
        1,
        "Rénovation de quatre salles de bains",
        "Cabinet d'architecture d'exemple",
        "en_cours",
        9,
        2,
      ),
      tender(2, "Plomberie d'un cabinet médical", "Atelier d'exemple", "envoye", -6, 21),
      tender(3, "Chaufferie d'une petite copropriété", "Syndic d'exemple", "retenu", -40, 62),
    ],
    lines: [
      title("1", "Plomberie sanitaire"),
      post(
        "1",
        "1.1",
        "Dépose des appareils sanitaires existants",
        "ens",
        4_000,
        4_000,
        18_000,
        "manuel",
      ),
      post(
        "1",
        "1.2",
        "Alimentation en cuivre 16 mm",
        "ml",
        60_000,
        72_000,
        2_565,
        "bibliotheque",
        "Alimentation en cuivre 16 mm",
      ),
      post(
        "1",
        "1.3",
        "Évacuations en PVC",
        "ml",
        40_000,
        40_000,
        2_650,
        "menao",
        "Évacuation en PVC 40 mm, pose apparente sur colliers",
      ),
      post(
        "1",
        "1.4",
        "Pose d'un WC suspendu",
        "u",
        4_000,
        4_000,
        60_770,
        "bibliotheque",
        "Pose d'un WC suspendu",
      ),
      post(
        "1",
        "1.5",
        "Pose d'un mitigeur de lavabo",
        "u",
        8_000,
        8_000,
        13_860,
        "bibliotheque",
        "Pose d'un mitigeur de lavabo",
      ),
      post(
        "1",
        "1.6",
        "Création d'une douche à l'italienne",
        "u",
        4_000,
        4_000,
        117_850,
        "bibliotheque",
        "Création d'une douche à l'italienne",
      ),
      title("2", "Production d'eau chaude"),
      post(
        "2",
        "2.1",
        "Remplacement d'un chauffe-eau électrique 200 litres",
        "u",
        4_000,
        4_000,
        64_720,
        "devis",
        "DEV-EXEMPLE-0001",
      ),
      post("2", "2.2", "Calorifugeage des réseaux", "ml", 30_000, 30_000, null),
    ],
  };
}
