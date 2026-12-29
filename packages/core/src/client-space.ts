/**
 * Espace du particulier « vivant » (F-237, lot 96, ADR 0435) : « Mon logement », jauge de chantier
 * en quatre étapes, idées de travaux du mois, nom du domaine d'un métier et « Mes artisans ».
 * Règles partagées par le site et l'application. Fichier autonome (types importés seulement).
 */
import type { ChantierStatus } from "./chantier-state";
import type { ClientTodoKind } from "./client-home";

// ---------- Mon logement ----------

export const LOGEMENT_TYPES = ["appartement", "maison"] as const;
export type LogementType = (typeof LOGEMENT_TYPES)[number];

export const LOGEMENT_CHAUFFAGES = [
  "gaz_individuel",
  "gaz_collectif",
  "electrique",
  "pompe_a_chaleur",
  "fioul",
  "bois_granules",
  "reseau_chaleur",
  "autre",
] as const;
export type LogementChauffage = (typeof LOGEMENT_CHAUFFAGES)[number];

export const LOGEMENT_STATUTS = [
  "proprietaire_occupant",
  "proprietaire_bailleur",
  "locataire",
] as const;
export type LogementStatut = (typeof LOGEMENT_STATUTS)[number];

/** Places connues de l'application installée avant « Mes logements » (F-477). */
export const LOGEMENT_KINDS = ["principale", "secondaire"] as const;
export type LogementKind = (typeof LOGEMENT_KINDS)[number];

/** Champs d'un logement (table `client_logements`, sans identifiants). */
export type ClientLogement = {
  adresse: string | null;
  code_postal: string | null;
  ville_nom: string | null;
  type: string | null;
  etage: number | null;
  ascenseur: boolean | null;
  surface_m2: number | null;
  pieces: number | null;
  annee_construction: number | null;
  chauffage: string | null;
  statut: string | null;
};

/** Copie jointe à une demande (`projects.logement`) : jamais l'adresse. */
export type LogementSnapshot = Partial<
  Pick<
    ClientLogement,
    | "type"
    | "etage"
    | "ascenseur"
    | "surface_m2"
    | "pieces"
    | "annee_construction"
    | "chauffage"
    | "statut"
  >
>;

export const LOGEMENT_ITEMS = ["adresse", "type", "surface", "chauffage"] as const;
export type LogementItem = (typeof LOGEMENT_ITEMS)[number];

export type LogementProgress = {
  done: number;
  total: number;
  items: Record<LogementItem, boolean>;
};

/**
 * Avancement de « Mon logement » en quatre rubriques : adresse (avec le code postal), type (et
 * l'étage pour un appartement), surface et année de construction, chauffage.
 */
export function logementProgress(
  l: Pick<
    ClientLogement,
    "adresse" | "code_postal" | "type" | "etage" | "surface_m2" | "annee_construction" | "chauffage"
  > | null,
): LogementProgress {
  const items: Record<LogementItem, boolean> = {
    adresse: Boolean(l?.adresse && l.code_postal),
    type: Boolean(l?.type && (l.type !== "appartement" || l.etage !== null)),
    surface: Boolean(l?.surface_m2 && l.annee_construction),
    chauffage: Boolean(l?.chauffage),
  };
  return {
    done: LOGEMENT_ITEMS.filter((item) => items[item]).length,
    total: LOGEMENT_ITEMS.length,
    items,
  };
}

// ---------- Jauge du chantier ----------

export const CLIENT_GAUGE_STEPS = ["devis", "signe", "travaux", "reception"] as const;
export type ClientGaugeStep = (typeof CLIENT_GAUGE_STEPS)[number];

/**
 * Étape en cours de la jauge Devis / Signé / Travaux / Réception (cartes de l'accueil) : index
 * dans CLIENT_GAUGE_STEPS, 4 quand tout est fait (clôturé), null sans jauge (annulé, refusé,
 * litige). Signé tant que l'acompte n'est pas payé ; Travaux de l'acompte à la fin des travaux.
 */
export function clientChantierGauge(status: ChantierStatus): number | null {
  switch (status) {
    case "demande_envoyee":
    case "rdv_planifie":
    case "devis_envoye":
    case "devis_en_revision":
      return 0;
    case "devis_signe":
      return 1;
    case "acompte_paye":
    case "planifie":
    case "en_cours":
      return 2;
    case "travaux_termines":
    case "reserves_a_lever":
    case "receptionne":
      return 3;
    case "cloture":
      return CLIENT_GAUGE_STEPS.length;
    default:
      return null;
  }
}

// ---------- Domaines des métiers ----------

/** Nom du domaine d'un métier, pour les pastilles (« Plomberie » pour le plombier). */
export const TRADE_DOMAINS: Record<string, string> = {
  plombier: "Plomberie, chauffage",
  electricien: "Électricité",
  peintre: "Peinture",
  carreleur: "Carrelage",
  plaquiste: "Plâtrerie, staff",
  macon: "Maçonnerie",
  menuisier: "Menuiserie, fermetures",
  couvreur: "Toiture, charpente",
  etancheur: "Étanchéité",
  climaticien: "Climatisation",
  facadier: "Façade",
  paysagiste: "Jardin, paysage",
  serrurier: "Serrurerie",
  terrassier: "Terrassement",
};

export function tradeDomain(code: string | null | undefined): string | null {
  return (code && TRADE_DOMAINS[code]) || null;
}

// ---------- Idées de travaux du mois ----------

export type SeasonIdea = {
  id: string;
  trade: string;
  /** Domaine affiché sur la pastille, s'il diffère de celui du métier. */
  domain?: string;
  title: string;
  hint: string;
  /** Demande toute prête, reprise dans la saisie. */
  need: string;
};

const idea = (id: string, i: Omit<SeasonIdea, "id">): SeasonIdea => ({ id, ...i });

export const SEASON_IDEAS = {
  chaudiere: idea("chaudiere", {
    trade: "plombier",
    domain: "Chauffage",
    title: "Entretien de la chaudière",
    hint: "Avant les grands froids",
    need: "Entretien annuel de ma chaudière",
  }),
  combles: idea("combles", {
    trade: "plaquiste",
    domain: "Isolation",
    title: "Isolation des combles",
    hint: "Moins de chaleur perdue par le toit",
    need: "Isoler les combles de mon logement",
  }),
  normes: idea("normes", {
    trade: "electricien",
    title: "Mise aux normes électriques",
    hint: "Tableau, prises, différentiels",
    need: "Mise aux normes de mon installation électrique",
  }),
  fuite: idea("fuite", {
    trade: "plombier",
    title: "Fuite ou dégât des eaux",
    hint: "Intervention rapide possible",
    need: "Fuite d'eau à réparer",
  }),
  peinture: idea("peinture", {
    trade: "peintre",
    title: "Rafraîchir une pièce",
    hint: "Murs et plafonds",
    need: "Repeindre une pièce de mon logement",
  }),
  salleDeBains: idea("salleDeBains", {
    trade: "carreleur",
    title: "Salle de bains",
    hint: "Carrelage, douche à l'italienne",
    need: "Refaire le carrelage de ma salle de bains",
  }),
  clim: idea("clim", {
    trade: "climaticien",
    title: "Climatisation",
    hint: "À installer avant l'été",
    need: "Installer une climatisation",
  }),
  toiture: idea("toiture", {
    trade: "couvreur",
    title: "Vérifier la toiture",
    hint: "Tuiles, gouttières, étanchéité",
    need: "Vérifier et réparer ma toiture",
  }),
  facade: idea("facade", {
    trade: "facadier",
    title: "Ravalement de façade",
    hint: "Par beau temps",
    need: "Ravalement de la façade de ma maison",
  }),
  jardin: idea("jardin", {
    trade: "paysagiste",
    title: "Aménager le jardin",
    hint: "Plantations, terrasse, arrosage",
    need: "Aménager mon jardin",
  }),
  menuiserie: idea("menuiserie", {
    trade: "menuisier",
    title: "Changer les fenêtres",
    hint: "Double vitrage, moins de bruit",
    need: "Remplacer mes fenêtres",
  }),
  serrure: idea("serrure", {
    trade: "serrurier",
    title: "Sécuriser la porte",
    hint: "Serrure trois points, blindage",
    need: "Changer la serrure de ma porte d'entrée",
  }),
} as const satisfies Record<string, SeasonIdea>;

type IdeaId = keyof typeof SEASON_IDEAS;

/** Quatre idées par mois (janvier = 0), dans l'ordre d'affichage. */
const BY_MONTH: readonly (readonly [IdeaId, IdeaId, IdeaId, IdeaId])[] = [
  ["chaudiere", "combles", "normes", "fuite"],
  ["combles", "menuiserie", "chaudiere", "peinture"],
  ["toiture", "peinture", "menuiserie", "jardin"],
  ["jardin", "facade", "peinture", "salleDeBains"],
  ["facade", "jardin", "clim", "salleDeBains"],
  ["clim", "facade", "salleDeBains", "serrure"],
  ["clim", "serrure", "salleDeBains", "peinture"],
  ["serrure", "clim", "peinture", "salleDeBains"],
  ["peinture", "toiture", "menuiserie", "normes"],
  ["toiture", "chaudiere", "combles", "menuiserie"],
  ["chaudiere", "combles", "toiture", "fuite"],
  ["chaudiere", "combles", "normes", "fuite"],
];

export function seasonIdeas(month: number): SeasonIdea[] {
  const ids = BY_MONTH[((month % 12) + 12) % 12] ?? [];
  return ids.map((id) => SEASON_IDEAS[id]);
}

// ---------- Mes artisans ----------

export type ClientArtisanRow = {
  artisan_id: string;
  artisan_name: string;
  chantier_id: string;
  status: ChantierStatus;
  created_at: string;
};

const NOT_WORKED: readonly ChantierStatus[] = ["annule", "devis_refuse"];

/**
 * Artisans avec qui le particulier a travaillé, une carte chacun : son chantier le plus récent
 * (hors annulés et devis refusés), le nombre de chantiers, le plus récent en premier.
 */
export function clientArtisans<T extends ClientArtisanRow>(
  rows: readonly T[],
): (T & { count: number })[] {
  const byArtisan = new Map<string, T & { count: number }>();
  for (const row of rows) {
    if (NOT_WORKED.includes(row.status)) continue;
    const known = byArtisan.get(row.artisan_id);
    if (!known) byArtisan.set(row.artisan_id, { ...row, count: 1 });
    else {
      const latest = row.created_at > known.created_at ? row : known;
      byArtisan.set(row.artisan_id, { ...latest, count: known.count + 1 });
    }
  }
  return [...byArtisan.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// ---------- Lumière du bandeau (F-238, lot 97) ----------

/**
 * Lumière du logo MENAO en verre, dans le bandeau de l'accueil (lot 97, ADR 0436) :
 * `accueil` pour un nouveau particulier, `urgent` (lueur orangée) tant qu'une demande urgente
 * attend la réponse d'un artisan, `termine` (éclats dorés) quand il ne reste qu'à noter
 * l'artisan d'un chantier fini, sinon `en_cours` (lumière douce).
 */
export const CLIENT_HERO_MOODS = ["accueil", "en_cours", "urgent", "termine"] as const;
export type ClientHeroMood = (typeof CLIENT_HERO_MOODS)[number];

export function clientHeroMood(input: {
  /** Nombre de chantiers et de demandes du particulier (tous statuts). */
  chantiers: number;
  requests: number;
  /** Demandes urgentes encore ouvertes, sans réponse de l'artisan (`requestsAwaitingAnswer`). */
  urgentAwaiting: number;
  /** Choses à faire, dans l'ordre de `clientTodos`. */
  todoKinds: readonly ClientTodoKind[];
}): ClientHeroMood {
  if (input.chantiers === 0 && input.requests === 0) return "accueil";
  if (input.urgentAwaiting > 0) return "urgent";
  if (input.todoKinds[0] === "donner_avis") return "termine";
  return "en_cours";
}
