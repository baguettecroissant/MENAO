/**
 * Échéances fournisseurs du récapitulatif du soir (F-303, ADR 0496) : les dépenses non payées du
 * patron, « à payer cette semaine » (d'aujourd'hui à dans 7 jours) ou « en retard » (échéance
 * passée), et le nombre de pièces « À vérifier ». La base choisit les dépenses
 * (`app.recap_dues`), ce fichier les trie et écrit la phrase. Montants en centimes entiers.
 *
 * Autonome (aucun import) : ce fichier est aussi chargé par Deno, à travers les e-mails.
 */

/** Une dépense non payée : fournisseur (ou titre), montant TTC en centimes, échéance AAAA-MM-JJ. */
export type RecapDue = { supplier: string; amountCents: number; dueOn: string };

/** Échéances lues dans une notification, triées ; les totaux comptent aussi ce qui n'est pas listé. */
export type RecapDues = {
  /** Jour de l'envoi (heure de Paris), AAAA-MM-JJ. */
  today: string;
  week: RecapDue[];
  late: RecapDue[];
  weekTotal: number;
  lateTotal: number;
  /** Pièces « À vérifier » : comptées, jamais listées (ce ne sont pas des dépenses). */
  toCheck: number;
};

/** « À payer cette semaine » : jusqu'à ce nombre de jours après le jour de l'envoi, compris. */
export const RECAP_DUE_DAYS = 7;
/** Fournisseurs cités par groupe dans la notification (titre et corps courts). */
export const RECAP_DUES_SHORT = 2;
/** Fournisseurs cités par groupe dans l'e-mail. */
export const RECAP_DUES_LONG = 5;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const parisIso = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** « vendredi 1 janvier » → « vendredi 1er janvier » (comme `firstOfMonth`, sans import). */
const ordinal = (day: string) => day.replace(/ 1 (?=\p{L})/u, " 1er ");

/** Le jour qu'il est à Paris, AAAA-MM-JJ. */
export function recapDuesToday(now: Date = new Date()): string {
  return parisIso.format(now);
}

/** Centimes entiers → « 1 284,60 € ». */
export function recapEuros(cents: number): string {
  return euros.format(cents / 100);
}

const noon = (day: string) => new Date(`${day}T12:00:00Z`);

function shift(day: string, days: number): string {
  const date = noon(day);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function validDay(value: unknown): value is string {
  return typeof value === "string" && ISO_DAY.test(value) && !Number.isNaN(noon(value).getTime());
}

function validDue(item: RecapDue): boolean {
  return (
    item.supplier.trim() !== "" &&
    Number.isInteger(item.amountCents) &&
    item.amountCents >= 0 &&
    validDay(item.dueOn)
  );
}

/**
 * Tri des dépenses non payées : en retard (échéance avant `today`, la plus ancienne d'abord), à
 * payer cette semaine (de `today` à `today` + 7 jours compris, la plus proche d'abord). Au-delà,
 * rien. Les lignes incomplètes sont ignorées.
 */
export function splitRecapDues(
  items: readonly RecapDue[],
  today: string,
): { week: RecapDue[]; late: RecapDue[] } {
  const last = shift(today, RECAP_DUE_DAYS);
  const sorted = items.filter(validDue).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  return {
    week: sorted.filter((d) => d.dueOn >= today && d.dueOn <= last),
    late: sorted.filter((d) => d.dueOn < today),
  };
}

function positiveInt(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0;
}

/**
 * Échéances d'une notification de récapitulatif, lues sans rien supposer du contenu. `jour` est
 * le lendemain de l'envoi : le jour de référence est la veille. Rien si rien n'est dû et si
 * aucune pièce n'attend : le récapitulatif reste alors celui d'avant.
 */
export function readRecapDues(data: Record<string, unknown>, now?: Date): RecapDues | null {
  const jour = data["jour"];
  const today = validDay(jour) ? shift(jour, -1) : recapDuesToday(now);
  const list = Array.isArray(data["echeances"]) ? (data["echeances"] as unknown[]) : [];
  const items: RecapDue[] = [];
  for (const raw of list.slice(0, 60)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const supplier = item["fournisseur"];
    const amountCents = item["montant_cents"];
    const dueOn = item["echeance"];
    if (typeof supplier !== "string" || typeof amountCents !== "number") continue;
    if (typeof dueOn !== "string") continue;
    items.push({ supplier: supplier.trim(), amountCents, dueOn });
  }
  const { week, late } = splitRecapDues(items, today);
  const toCheck = positiveInt(data["a_verifier"]);
  if (!week.length && !late.length && !toCheck) return null;
  return {
    today,
    week,
    late,
    // Un total sans aucune ligne ne permet pas d'écrire la phrase : il est ignoré.
    weekTotal: week.length ? Math.max(week.length, positiveInt(data["echeances_semaine"])) : 0,
    lateTotal: late.length ? Math.max(late.length, positiveInt(data["echeances_retard"])) : 0,
    toCheck,
  };
}

/** « aujourd'hui », « demain », « vendredi », ou la date entière quand le jour prêterait à confusion. */
function dueDayLabel(dueOn: string, today: string): string {
  if (dueOn === today) return "aujourd'hui";
  if (dueOn === shift(today, 1)) return "demain";
  if (dueOn >= shift(today, RECAP_DUE_DAYS)) return ordinal(fullDay.format(noon(dueOn)));
  return weekday.format(noon(dueOn));
}

function group(label: string, lines: string[], total: number, max: number): string | null {
  if (!lines.length) return null;
  const shown = lines.slice(0, Math.max(1, max));
  const others = Math.max(total, lines.length) - shown.length;
  const more = others > 0 ? ` et ${others} autre${others > 1 ? "s" : ""}` : "";
  return `${label} : ${shown.join(" ; ")}${more}.`;
}

/**
 * La phrase du récapitulatif : « À payer cette semaine : Point P, 1 284,60 €, vendredi. En
 * retard : Kiloutou, 186,00 €. 2 pièces à vérifier. » Au plus `max` fournisseurs cités par
 * groupe, puis « et n autres ». Rien si rien n'est à dire.
 */
export function recapDuesSentence(
  dues: RecapDues | null,
  max: number = RECAP_DUES_SHORT,
): string | null {
  if (!dues) return null;
  const parts = [
    group(
      "À payer cette semaine",
      dues.week.map(
        (d) => `${d.supplier}, ${recapEuros(d.amountCents)}, ${dueDayLabel(d.dueOn, dues.today)}`,
      ),
      dues.weekTotal,
      max,
    ),
    group(
      "En retard",
      dues.late.map((d) => `${d.supplier}, ${recapEuros(d.amountCents)}`),
      dues.lateTotal,
      max,
    ),
    dues.toCheck ? `${dues.toCheck} pièce${dues.toCheck > 1 ? "s" : ""} à vérifier.` : null,
  ].filter((part): part is string => part !== null);
  return parts.length ? parts.join(" ") : null;
}
