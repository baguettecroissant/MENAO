/**
 * Dépenses de l'artisan (F-62, ADR 0186) : achats de fournitures, d'outillage, locations… avec leur
 * pièce, rattachés à un chantier ou « à classer ». MENAO ne paie rien : c'est un suivi, le statut
 * de paiement est indiqué par l'artisan. Montants en centimes, TTC toujours calculé (HT + TVA).
 * Catégories, types de pièce et limites : expense-reading.ts (partagé avec l'Edge Function).
 */
import type {
  ExpenseCategory,
  ExpenseChantierHint,
  ExpensePrefill,
  ExpenseRecordKind,
} from "./expense-reading";
import { formatEurosInput } from "./quote";

/** Dépense de la liste et de la fiche (table expenses, avec le titre du chantier). */
export type ExpenseRow = {
  id: string;
  title: string;
  supplier_name: string | null;
  reference: string | null;
  /** « avoir » : avoir d'un fournisseur reçu par facture électronique, montants négatifs. */
  kind: ExpenseRecordKind;
  category: ExpenseCategory | null;
  issued_on: string;
  due_on: string | null;
  paid_on: string | null;
  total_ht_cents: number;
  total_tva_cents: number;
  total_ttc_cents: number;
  chantier_id: string | null;
  chantier_title: string | null;
  /** Type de la pièce rangée (null : sans pièce). */
  document_mime: string | null;
};

export const EXPENSE_STATUSES = ["a_payer", "en_retard", "paye"] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

/** Onglets de la liste : toutes les dépenses, un statut, ou celles sans chantier. */
export const EXPENSE_FILTERS = ["toutes", ...EXPENSE_STATUSES, "a_classer"] as const;
export type ExpenseFilter = (typeof EXPENSE_FILTERS)[number];

type Dated = { paid_on: string | null; due_on: string | null };

/** Payée (date de paiement indiquée), en retard (échéance passée), sinon à payer. */
export function expenseStatus(expense: Dated, today: string): ExpenseStatus {
  if (expense.paid_on) return "paye";
  if (expense.due_on && expense.due_on < today) return "en_retard";
  return "a_payer";
}

export function parseExpenseFilter(value: unknown): ExpenseFilter {
  return EXPENSE_FILTERS.find((filter) => filter === value) ?? "toutes";
}

/** Une dépense en retard reste à payer : l'onglet « À payer » la montre aussi. */
export function matchesExpenseFilter(
  expense: Dated & { chantier_id?: string | null },
  filter: ExpenseFilter,
  today: string,
): boolean {
  if (filter === "toutes") return true;
  if (filter === "a_classer") return !expense.chantier_id;
  const status = expenseStatus(expense, today);
  return filter === "a_payer" ? status !== "paye" : status === filter;
}

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Recherche dans le titre, le fournisseur et le numéro de la pièce, sans accents ni majuscules. */
export function matchesExpenseQuery(
  expense: { title: string; supplier_name: string | null; reference: string | null },
  query: string,
): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold(
    [expense.title, expense.supplier_name, expense.reference].filter(Boolean).join(" "),
  );
  return words.every((word) => haystack.includes(word));
}

/** Reste à payer (TTC), dont la part en retard, pour l'en-tête de la liste. */
export function expensesSummary(
  expenses: readonly (Dated & { total_ttc_cents: number })[],
  today: string,
): { toPayCents: number; toPayCount: number; overdueCents: number; overdueCount: number } {
  const summary = { toPayCents: 0, toPayCount: 0, overdueCents: 0, overdueCount: 0 };
  for (const expense of expenses) {
    const status = expenseStatus(expense, today);
    if (status === "paye") continue;
    summary.toPayCents += expense.total_ttc_cents;
    summary.toPayCount += 1;
    if (status === "en_retard") {
      summary.overdueCents += expense.total_ttc_cents;
      summary.overdueCount += 1;
    }
  }
  return summary;
}

/**
 * Valeurs texte du formulaire de dépense pré-remplies par la lecture de la pièce (site et appli) :
 * les champs non lus restent tels quels. Une pièce réglée (ticket payé par CB, en espèces…) coche
 * « Déjà payée », à la date de la pièce quand elle est lue (F-269).
 */
export type ExpensePrefillValues = Partial<
  Record<
    | "title"
    | "supplierName"
    | "reference"
    | "kind"
    | "category"
    | "issuedOn"
    | "dueOn"
    | "paidOn"
    | "totalHt"
    | "totalTva",
    string
  >
> & { paid?: true };

export function expensePrefillValues(fields: ExpensePrefill): ExpensePrefillValues {
  return {
    ...(fields.title && { title: fields.title }),
    ...(fields.supplierName && { supplierName: fields.supplierName }),
    ...(fields.reference && { reference: fields.reference }),
    ...(fields.kind && { kind: fields.kind }),
    ...(fields.category && { category: fields.category }),
    ...(fields.issuedOn && { issuedOn: fields.issuedOn }),
    ...(fields.dueOn && { dueOn: fields.dueOn }),
    ...(fields.totalHtCents !== undefined && { totalHt: formatEurosInput(fields.totalHtCents) }),
    ...(fields.totalTvaCents !== undefined && { totalTva: formatEurosInput(fields.totalTvaCents) }),
    ...(fields.paid && { paid: true as const }),
    ...(fields.paid && fields.paidOn && { paidOn: fields.paidOn }),
  };
}

/**
 * Valeurs lues sur la pièce à reporter dans le formulaire (F-491) : seulement dans les champs vides
 * ou encore tels qu'ils ont été préremplis (`auto`). Ce que l'artisan a écrit pendant la lecture
 * reste.
 */
export function keepTypedValues<V extends object>(
  current: V,
  prefill: Partial<V>,
  auto: Partial<V>,
): Partial<V> {
  const names = (Object.keys(prefill) as (keyof V)[]).filter(
    (name) => !current[name] || current[name] === auto[name],
  );
  return Object.fromEntries(names.map((name) => [name, prefill[name]])) as Partial<V>;
}

/**
 * Origine enregistrée d'une dépense (F-269) : « lecture_ia » quand la pièce a été lue par l'IA
 * et a pré-rempli le formulaire, sinon « manuelle ». La facture électronique (réception par la
 * plateforme agréée) n'est jamais posée par le formulaire.
 */
export const EXPENSE_FORM_ORIGINS = ["manuelle", "lecture_ia"] as const;
export type ExpenseFormOrigin = (typeof EXPENSE_FORM_ORIGINS)[number];

export function expenseFormOrigin(readByAi: boolean): ExpenseFormOrigin {
  return readByAi ? "lecture_ia" : "manuelle";
}

/** Longueur d'un titre de chantier dans une liste de choix. */
const CHANTIER_TITLE_MAX = 42;

/**
 * Titre court d'un chantier pour une liste de choix : la première phrase de sa description, coupée
 * au dernier mot entier avant 42 caractères, avec « … » (F-269, P2-34).
 */
export function shortChantierTitle(title: string, max = CHANTIER_TITLE_MAX): string {
  const clean = title.replace(/\s+/g, " ").trim();
  const sentence = (clean.split(/(?<=[.!?])\s/)[0] ?? clean).replace(/\s*[.!;:]$/, "");
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.–—-]+$/, "")}…`;
}

/**
 * Libellé d'un chantier dans le choix du chantier d'une dépense (site et appli) : titre court, client
 * (prénom et initiale du nom) et ville, pour distinguer deux chantiers semblables (F-269, point 88).
 */
export function expenseChantierLabel(chantier: {
  title: string;
  client_first_name?: string | null;
  client_last_name?: string | null;
  ville_nom?: string | null;
}): string {
  const last = chantier.client_last_name?.trim();
  const client = [
    chantier.client_first_name?.trim(),
    last ? `${last.charAt(0).toUpperCase()}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return [shortChantierTitle(chantier.title), client, chantier.ville_nom?.trim()]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Chantier proposé d'office pour une nouvelle dépense : celui demandé (lien depuis un chantier),
 * sinon le chantier du jour (`artisanDay(…).focus`), s'il fait partie des chantiers proposés ;
 * sinon « À classer » (F-269, points 88 et P2-33).
 */
export function defaultExpenseChantier(
  options: readonly { id: string }[],
  asked: string | null | undefined,
  todayChantierId: string | null | undefined,
): string {
  const known = (id: string | null | undefined) =>
    id && options.some((option) => option.id === id) ? id : null;
  return known(asked) ?? known(todayChantierId) ?? "";
}

/** Chantier comparé à ce qui est écrit sur une pièce (colonnes de `artisan_chantiers`). */
export type ExpenseChantierCandidate = {
  id: string;
  title: string;
  client_first_name?: string | null;
  client_last_name?: string | null;
  adresse?: string | null;
  ville_nom?: string | null;
  code_postal?: string | null;
  status?: string | null;
};

/** Chantier du choix d'une dépense : son libellé, et de quoi le rapprocher d'une pièce. */
export type ExpenseChantierOption = ExpenseChantierCandidate & { label: string };

/** Ligne de `artisan_chantiers` → chantier du formulaire d'une dépense (site et appli). */
export function expenseChantierOption(chantier: {
  chantier_id: string;
  title: string;
  client_first_name?: string | null;
  client_last_name?: string | null;
  adresse?: string | null;
  ville_nom?: string | null;
  code_postal?: string | null;
  status?: string | null;
}): ExpenseChantierOption {
  return {
    id: chantier.chantier_id,
    label: expenseChantierLabel(chantier),
    title: chantier.title,
    client_first_name: chantier.client_first_name ?? null,
    client_last_name: chantier.client_last_name ?? null,
    adresse: chantier.adresse ?? null,
    ville_nom: chantier.ville_nom ?? null,
    code_postal: chantier.code_postal ?? null,
    status: chantier.status ?? null,
  };
}

/** Chantier proposé pour une dépense, avec ce qui est écrit sur la pièce (affiché à l'artisan). */
export type ExpenseChantierProposal = { chantierId: string; hint: ExpenseChantierHint };

/** Chantiers hors du rapprochement : terminés, refusés ou annulés. */
const CLOSED_FOR_PROPOSAL: ReadonlySet<string> = new Set(["cloture", "annule", "devis_refuse"]);

/** Mots qui ne désignent personne : articles, civilités, formes juridiques. */
const NAME_STOP_WORDS: ReadonlySet<string> = new Set([
  ...["de", "du", "des", "la", "le", "les", "et", "mr", "mme", "mlle", "monsieur", "madame"],
  ...["sci", "sarl", "sas", "sasu", "eurl", "sa", "snc", "scp", "ste", "societe", "ets"],
  ...["entreprise", "chantier", "client", "ref", "reference"],
]);

/** Mots d'une adresse qui ne désignent aucune rue. */
const STREET_STOP_WORDS: ReadonlySet<string> = new Set([
  ...["rue", "avenue", "av", "boulevard", "bd", "chemin", "route", "place", "impasse", "allee"],
  ...["quai", "cours", "square", "passage", "voie", "lotissement", "residence", "bis", "ter"],
  ...NAME_STOP_WORDS,
]);

/** Mots d'un texte, sans accents ni majuscules (lettres et chiffres seulement). */
const wordsOf = (value: string | null | undefined): string[] =>
  fold(value ?? "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const significant = (words: readonly string[], stop: ReadonlySet<string>, min: number) =>
  words.filter((word) => word.length >= min && !stop.has(word) && !/^\d+$/.test(word));

/**
 * Chantier proposé pour une dépense d'après ce qui est écrit sur la pièce (F-301, ADR 0494) :
 * référence, nom du client, adresse de livraison relevés par l'IA, comparés ici aux chantiers en
 * cours de l'artisan, sans accents ni majuscules, par mots entiers.
 *  - le nom du client (nom de famille, ou tous les mots du nom d'une société) figure dans la
 *    référence ou le nom relevé ;
 *  - ou la rue du chantier (et son numéro) figure dans l'adresse de livraison ;
 *  - la ville ou le code postal ne font que départager : seuls, ils ne proposent rien.
 * Un seul chantier doit ressortir ; à égalité, rien n'est proposé. Ce n'est qu'une proposition :
 * l'artisan confirme, la dépense n'est jamais rangée toute seule.
 */
export function proposeExpenseChantier(
  hint: ExpenseChantierHint | null | undefined,
  chantiers: readonly ExpenseChantierCandidate[],
): ExpenseChantierProposal | null {
  if (!hint) return null;
  const named = new Set([...wordsOf(hint.reference), ...wordsOf(hint.clientName)]);
  const delivered = new Set(wordsOf(hint.deliveryAddress));
  if (named.size === 0 && delivered.size === 0) return null;

  let best: { id: string; score: number } | null = null;
  let tied = false;
  for (const chantier of chantiers) {
    if (chantier.status && CLOSED_FOR_PROPOSAL.has(chantier.status)) continue;
    // Particulier : son nom de famille ; société (nom rangé dans le prénom) : tous ses mots.
    const name = significant(
      wordsOf(
        chantier.client_last_name?.trim() ? chantier.client_last_name : chantier.client_first_name,
      ),
      NAME_STOP_WORDS,
      3,
    );
    const byName = name.length > 0 && name.every((word) => named.has(word));
    // La rue, avec son numéro quand le chantier en a un (« France » seul ne désigne rien).
    const address = wordsOf(chantier.adresse);
    const street = significant(address, STREET_STOP_WORDS, 4);
    const numbers = address.filter((word) => /^\d+$/.test(word));
    const byStreet =
      street.length > 0 && [...street, ...numbers].every((word) => delivered.has(word));
    if (!byName && !byStreet) continue;
    const city = wordsOf(chantier.ville_nom);
    const byCity =
      (city.length > 0 && city.every((word) => delivered.has(word))) ||
      Boolean(chantier.code_postal && delivered.has(chantier.code_postal.trim()));
    const score = (byName ? 2 : 0) + (byStreet ? 2 : 0) + (byCity ? 1 : 0);
    if (!best || score > best.score) {
      best = { id: chantier.id, score };
      tied = false;
    } else if (score === best.score) {
      tied = true;
    }
  }
  return best && !tied ? { chantierId: best.id, hint } : null;
}
