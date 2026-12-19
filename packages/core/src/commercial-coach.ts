/**
 * Coach de poche des conseillers (F-198, lot 87, ADR 0398) : la prochaine meilleure action
 * (règles, sans IA), la réponse express à une objection, le numéro trouvé sur le site de
 * l'entreprise (vérifié dans la page), les conseils du lundi et le coût de chaque outil.
 */

// ---------------------------------------------------------------------------------------------
// Prochaine meilleure action
// ---------------------------------------------------------------------------------------------

/** Ordre des priorités : ce qui rapporte et ne peut pas attendre d'abord, la tournée en dernier. */
export const NEXT_ACTION_KINDS = [
  "fin_essai",
  "rdv",
  "bloque",
  "relance",
  "lien",
  "tournee",
] as const;
export type NextActionKind = (typeof NEXT_ACTION_KINDS)[number];

export type NextAction = {
  /** Clé stable (« C'est fait », « Autre chose d'abord ») : sujet de l'alerte ou identifiant. */
  key: string;
  kind: NextActionKind;
  /** Entreprise ou nom du rendez-vous ; null pour la tournée. */
  name: string | null;
  /** Date utile : fin d'essai, heure du rendez-vous, début du blocage, relance prévue, lien. */
  at: string | null;
  phone: string | null;
  /** Étapes manquantes d'un dossier bloqué. */
  steps: readonly string[];
  /** Prospect lié (rendez-vous, relance) : sa fiche. */
  prospectId: string | null;
};

export type NextActionInput = {
  now: Date;
  alerts: readonly {
    kind: "fin_essai" | "bloque" | "lien";
    subject: string;
    entreprise: string;
    phone: string | null;
    at: string;
    steps: readonly string[];
  }[];
  /** Rendez-vous et relances du jour (`commercial_day`). */
  day: readonly {
    id: string;
    kind: string;
    nom: string;
    phone: string | null;
    next_action_at: string;
  }[];
  /** Fin de la journée de Paris (les relances prévues avant comptent). */
  endOfDay: Date;
};

/** Un rendez-vous passé depuis plus d'une heure n'est plus une action. */
const RDV_GRACE_MS = 60 * 60 * 1000;

/**
 * Actions du jour dans l'ordre : fin d'essai proche, rendez-vous du jour (le plus proche d'abord),
 * dossier bloqué (le plus ancien), relance prévue, lien pas ouvert, puis la tournée.
 */
export function nextActions(input: NextActionInput): NextAction[] {
  const rank = (kind: NextActionKind) => NEXT_ACTION_KINDS.indexOf(kind);
  const actions: NextAction[] = [];
  for (const a of input.alerts) {
    actions.push({
      key: a.subject,
      kind: a.kind,
      name: a.entreprise,
      at: a.at,
      phone: a.phone,
      steps: a.steps,
      prospectId: null,
    });
  }
  for (const d of input.day) {
    const at = new Date(d.next_action_at);
    if (d.kind === "rdv") {
      if (at.getTime() < input.now.getTime() - RDV_GRACE_MS || at > input.endOfDay) continue;
    } else if (at > input.endOfDay) {
      continue;
    }
    actions.push({
      key: `${d.kind === "rdv" ? "rdv" : "relance"}:${d.id}`,
      kind: d.kind === "rdv" ? "rdv" : "relance",
      name: d.nom,
      at: d.next_action_at,
      phone: d.phone,
      steps: [],
      prospectId: d.id,
    });
  }
  actions.sort((a, b) => rank(a.kind) - rank(b.kind) || (a.at ?? "").localeCompare(b.at ?? ""));
  actions.push({
    key: "tournee",
    kind: "tournee",
    name: null,
    at: null,
    phone: null,
    steps: [],
    prospectId: null,
  });
  return actions;
}

/**
 * Choix du conseiller sur son téléphone, pour la journée : « C'est fait » retire l'action,
 * « Autre chose d'abord » la remet en fin de liste (avant la tournée, qui reste la dernière).
 */
export function arrangeActions(
  actions: readonly NextAction[],
  choices: { done: readonly string[]; later: readonly string[] },
): NextAction[] {
  const kept = actions.filter((a) => !choices.done.includes(a.key));
  const now = kept.filter((a) => !choices.later.includes(a.key) && a.kind !== "tournee");
  const later = choices.later
    .map((key) => kept.find((a) => a.key === key && a.kind !== "tournee"))
    .filter((a): a is NextAction => Boolean(a));
  const tour = kept.filter((a) => a.kind === "tournee");
  return [...now, ...later, ...tour];
}

// ---------------------------------------------------------------------------------------------
// Objection express
// ---------------------------------------------------------------------------------------------

/** Objections courantes proposées en un toucher. */
export const OBJECTION_PRESETS = [
  "C'est trop cher",
  "Je n'ai pas le temps",
  "J'ai déjà assez de travail",
  "Les plateformes, c'est des arnaques",
  "Je dois réfléchir",
  "J'ai déjà un logiciel de devis",
] as const;
export const OBJECTION_MIN_LENGTH = 3;
export const OBJECTION_MAX_LENGTH = 300;
const SAY_MAX = 320;
const ASK_MAX = 160;

export type ObjectionAnswer = { say: string; ask: string };

/** Réponse du modèle rendue sûre : deux champs non vides, bornés ; sinon null. */
export function parseObjectionAnswer(value: unknown): ObjectionAnswer | null {
  if (!value || typeof value !== "object") return null;
  const { say, ask } = value as { say?: unknown; ask?: unknown };
  if (typeof say !== "string" || typeof ask !== "string") return null;
  const s = say.replace(/\s+/g, " ").trim();
  const a = ask.replace(/\s+/g, " ").trim();
  if (!s || !a || s.length > SAY_MAX || a.length > ASK_MAX) return null;
  return { say: s, ask: a };
}

// ---------------------------------------------------------------------------------------------
// Trouver le numéro
// ---------------------------------------------------------------------------------------------

/** Numéro français (fixe ou portable, avec ou sans +33) au format international ; sinon null. */
export function normalizeFrenchPhone(value: string): string | null {
  const digits = value.replace(/[\s.()\-/]/g, "");
  const m = /^(?:\+33|0033|0)([1-9]\d{8})$/.exec(digits);
  return m ? `+33${m[1]}` : null;
}

/** « 04 93 00 00 00 » */
export function formatFrenchPhone(e164: string): string {
  const national = `0${e164.slice(3)}`;
  return national.replace(/(\d{2})(?=\d)/g, "$1 ").trim();
}

/**
 * La page cite-t-elle ce numéro ? Texte de la page (balises retirées) comparé chiffre à chiffre,
 * sous ses formes nationale (04…) et internationale (+33 4…). Rien n'est gardé sans cette preuve.
 */
export function pageMentionsPhone(pageText: string, e164: string): boolean {
  const national = `0${e164.slice(3)}`;
  const international = e164.slice(1);
  const runs = pageText.replace(/<[^>]*>/g, " ").match(/[+\d][\d\s.()\-/]{8,22}\d/g) ?? [];
  return runs.some((run) => {
    const digits = run.replace(/\D/g, "");
    return digits.endsWith(national) || digits.endsWith(international) || digits === national;
  });
}

/** Formes juridiques et mots creux retirés des noms avant de les chercher dans une page. */
const NAME_NOISE = new Set([
  "sarl",
  "sas",
  "sasu",
  "eurl",
  "sci",
  "snc",
  "sa",
  "eirl",
  "ei",
  "ets",
  "etablissements",
  "entreprise",
  "societe",
  "ste",
  "et",
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "l",
  "d",
]);

/**
 * La page parle-t-elle de cette entreprise ? Sans accents, casse ni forme juridique : le nom entier,
 * ou tous ses mots utiles (« SARL AZUR PLOMBERIE » trouvé dans « Azur Plomberie, Antibes »), ou
 * au moins deux sur trois pour un nom long (ADR 0510).
 */
export function pageMentionsName(pageText: string, names: readonly (string | null)[]): boolean {
  const fold = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const text = ` ${fold(pageText.replace(/<[^>]*>/g, " "))} `;
  return names.some((n) => {
    const folded = n ? fold(n) : "";
    if (folded.length >= 3 && text.includes(` ${folded} `)) return true;
    const words = folded.split(" ").filter((w) => w.length >= 3 && !NAME_NOISE.has(w));
    if (words.length === 0) return false;
    const present = words.filter((w) => text.includes(` ${w} `)).length;
    return words.length >= 3 ? present * 3 >= words.length * 2 : present === words.length;
  });
}

/**
 * Numéro surtaxé ou de mise en relation (08 hors numéros gratuits 0800 à 0805) : jamais proposé,
 * c'est souvent celui d'un annuaire et non celui de l'artisan.
 */
export function isPremiumFrenchPhone(e164: string): boolean {
  return /^\+338/.test(e164) && !/^\+3380[0-5]/.test(e164);
}

/** Adresse de page acceptable pour la vérification : https, nom de domaine public. */
export function isPublicHttpsUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) &&
    !/(^|\.)(localhost|local|internal|lan)$/.test(host)
  );
}

// ---------------------------------------------------------------------------------------------
// Conseils du lundi
// ---------------------------------------------------------------------------------------------

export type WeeklyTip = { title: string; text: string; source: string };
const TIP_TITLE_MAX = 80;
const TIP_TEXT_MAX = 240;
const TIP_SOURCE_MAX = 100;

/** Trois conseils au plus, chacun avec sa source dans les comptes rendus ; le reste est écarté. */
export function parseWeeklyTips(value: unknown): WeeklyTip[] {
  if (!Array.isArray(value)) return [];
  const tips: WeeklyTip[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const { title, text, source } = item as Record<string, unknown>;
    if (typeof title !== "string" || typeof text !== "string" || typeof source !== "string") {
      continue;
    }
    const t = title.trim();
    const x = text.trim();
    const s = source.trim();
    if (!t || !x || !s || t.length > TIP_TITLE_MAX || x.length > TIP_TEXT_MAX) continue;
    tips.push({ title: t, text: x, source: s.slice(0, TIP_SOURCE_MAX) });
    if (tips.length === 3) break;
  }
  return tips;
}

/** Pas de conseil sans matière : au moins deux comptes rendus dans la semaine. */
export const WEEKLY_TIPS_MIN_REPORTS = 2;

// ---------------------------------------------------------------------------------------------
// Coûts et plafonds
// ---------------------------------------------------------------------------------------------

export const COACH_TOOLS = ["objection", "bilan", "numero", "voix"] as const;
export type CoachTool = (typeof COACH_TOOLS)[number];

/**
 * Coût estimé d'une unité, en millièmes de centime (tarifs publics de novembre 2026) : une
 * réponse, un bilan, une recherche (recherche web comprise), une minute de voix.
 */
export const COACH_UNIT_COST_MILLICENTS: Readonly<Record<CoachTool, number>> = {
  objection: 900,
  bilan: 1_000,
  numero: 3_000,
  voix: 18_000,
};

/** Plafonds par défaut, réglables par les admins. */
export const COACH_DEFAULTS = {
  voiceMinutesPerDay: 10,
  phoneSearchesPerDay: 10,
  monthlyBudgetCents: 15_000,
} as const;

/** Coût estimé en centimes (arrondi au centime supérieur). */
export function coachCostCents(tool: CoachTool, units: number): number {
  return Math.ceil((COACH_UNIT_COST_MILLICENTS[tool] * Math.max(0, units)) / 1000);
}
