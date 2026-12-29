/**
 * « Mes logements » (F-477, ADR 0638) : un particulier a un logement, un investisseur en a plusieurs,
 * un architecte ceux de ses clients. Usage de chaque bien, nom affiché, filtres, recherche et ce qui
 * s'y passe. Règles et mots partagés par le site et l'application.
 */
import type { ChantierStatus } from "./chantier-state";

export const LOGEMENT_USAGES = ["principale", "secondaire", "location", "client", "autre"] as const;
export type LogementUsage = (typeof LOGEMENT_USAGES)[number];

/** Au-delà, la base refuse (`too_many_logements`). */
export const MAX_LOGEMENTS = 300;

/** Choix de l'écran « À quoi correspond ce logement ? », et pastille de la liste. */
export const LOGEMENT_USAGE_TEXTS: Record<
  LogementUsage,
  { choice: string; hint: string; badge: string | null }
> = {
  principale: { choice: "J'y habite", hint: "Ma résidence principale", badge: null },
  secondaire: {
    choice: "Résidence secondaire",
    hint: "Vacances, week-ends, famille",
    badge: "Secondaire",
  },
  location: {
    choice: "Je le loue",
    hint: "Investissement, location à l'année ou saisonnière",
    badge: "En location",
  },
  client: {
    choice: "C'est pour un client",
    hint: "Architecte, décorateur, gestionnaire de biens",
    badge: "Client",
  },
  autre: { choice: "Autre bien", hint: "Local, immeuble, bien d'un proche", badge: "Autre bien" },
};

export function isLogementUsage(value: unknown): value is LogementUsage {
  return (LOGEMENT_USAGES as readonly unknown[]).includes(value);
}

export type ClientHome = {
  usage: string;
  nom: string | null;
  adresse: string | null;
  code_postal: string | null;
  ville_nom: string | null;
};

const UNNAMED: Partial<Record<LogementUsage, string>> = {
  secondaire: "Résidence secondaire",
  location: "Bien en location",
  client: "Bien d'un client",
};

/** Nom affiché : celui donné, sinon « Chez moi », la rue, ou l'usage. */
export function homeName(home: ClientHome): string {
  const given = home.nom?.trim();
  if (given) return given;
  if (home.usage === "principale") return "Chez moi";
  const street = home.adresse?.trim();
  if (street) return street;
  return (isLogementUsage(home.usage) && UNNAMED[home.usage]) || "Bien sans nom";
}

/** « 24 avenue des Exemples, Nice » : la rue est omise quand elle sert déjà de nom. */
export function homePlaceLine(home: ClientHome): string | null {
  const street = home.adresse?.trim() || null;
  const parts = [street === homeName(home) ? null : street, home.ville_nom?.trim() || null];
  return parts.filter(Boolean).join(", ") || home.code_postal || null;
}

// ---------- Filtres et recherche ----------

export const HOME_FILTERS = ["tous", "moi", "location", "client", "autre"] as const;
export type HomeFilter = (typeof HOME_FILTERS)[number];

export const HOME_FILTER_LABELS: Record<HomeFilter, string> = {
  tous: "Tous",
  moi: "Chez moi",
  location: "En location",
  client: "Clients",
  autre: "Autres",
};

function filterOf(usage: string): HomeFilter {
  if (usage === "principale" || usage === "secondaire") return "moi";
  return usage === "location" || usage === "client" ? usage : "autre";
}

/** Filtres utiles seulement : « Tous », puis ceux qui ont au moins un bien. */
export function homeFilters(homes: readonly ClientHome[]): { key: HomeFilter; count: number }[] {
  const counts = new Map<HomeFilter, number>();
  for (const home of homes) {
    const key = filterOf(home.usage);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const used = HOME_FILTERS.filter((key) => counts.has(key));
  return [
    { key: "tous" as const, count: homes.length },
    ...(used.length > 1 ? used.map((key) => ({ key, count: counts.get(key) ?? 0 })) : []),
  ];
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Biens d'un filtre dont le nom, l'adresse ou la ville contient tous les mots cherchés. */
export function findHomes<T extends ClientHome>(
  homes: readonly T[],
  filter: HomeFilter,
  query: string,
): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return homes.filter((home) => {
    if (filter !== "tous" && filterOf(home.usage) !== filter) return false;
    const text = plain(
      [homeName(home), home.adresse, home.code_postal, home.ville_nom].filter(Boolean).join(" "),
    );
    return words.every((word) => text.includes(word));
  });
}

/** Chez soi d'abord, puis secondaire, puis le reste, du plus récent au plus ancien. */
export function sortHomes<T extends ClientHome & { created_at: string }>(homes: readonly T[]): T[] {
  const rank = (home: T) => (home.usage === "principale" ? 0 : home.usage === "secondaire" ? 1 : 2);
  return [...homes].sort((a, b) => rank(a) - rank(b) || b.created_at.localeCompare(a.created_at));
}

// ---------- Ce qui se passe dans un bien ----------

export type HomeJob = {
  projectId: string;
  chantierStatus: ChantierStatus | null;
  quoteStatus: string | null;
  requestStatus: string | null;
};

export type HomeActivity = { kind: "devis" | "chantier" | "demande" | "fini"; label: string };

const OVER: ReadonlySet<ChantierStatus> = new Set(["receptionne", "cloture"]);
const DROPPED: ReadonlySet<ChantierStatus> = new Set(["annule", "devis_refuse"]);
const BEFORE_QUOTE: ReadonlySet<ChantierStatus> = new Set([
  "demande_envoyee",
  "rdv_planifie",
  "devis_envoye",
  "devis_en_revision",
]);

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Une seule ligne par bien, la plus utile : devis à signer, chantier en cours, demande, terminé. */
export function homeActivity(jobs: readonly HomeJob[]): HomeActivity | null {
  let quotes = 0;
  let running = 0;
  const asked = new Set<string>();
  const over = new Set<string>();
  for (const job of jobs) {
    const status = job.chantierStatus;
    if (status === null) {
      if (job.requestStatus === "envoyee" || job.requestStatus === "a_verifier")
        asked.add(job.projectId);
    } else if (OVER.has(status)) over.add(job.projectId);
    else if (DROPPED.has(status)) continue;
    else if (!BEFORE_QUOTE.has(status)) running += 1;
    else if (job.quoteStatus === "envoye") quotes += 1;
    else asked.add(job.projectId);
  }
  if (quotes)
    return { kind: "devis", label: quotes > 1 ? `${quotes} devis reçus` : "1 devis à signer" };
  if (running)
    return { kind: "chantier", label: plural(running, "chantier en cours", "chantiers en cours") };
  if (asked.size)
    return { kind: "demande", label: plural(asked.size, "demande en cours", "demandes en cours") };
  if (over.size)
    return { kind: "fini", label: plural(over.size, "chantier terminé", "chantiers terminés") };
  return null;
}
