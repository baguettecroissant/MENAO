/** Formats d'affichage des dates et heures, toujours à l'heure de Paris. */
import { firstOfMonth } from "@menao/core";

export { firstOfMonth };

const PARIS = "Europe/Paris";
const dayLong = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: PARIS,
});
const today = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: PARIS,
});
const dayMedium = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: PARIS });
const clock = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: PARIS,
});
const isoDay = new Intl.DateTimeFormat("fr-CA", { timeZone: PARIS });
const numeric = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: PARIS,
});
const dayFull = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: PARIS,
});
const dayShort = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "short",
  timeZone: PARIS,
});

const dayMonth = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: PARIS,
});
const dayMonthShort = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: PARIS,
});

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });

/** Mois AAAA-MM → « septembre ». */
export const formatMonthName = (month: string) =>
  monthName.format(new Date(`${month}-15T12:00:00Z`));

const monthShort = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });

/** Mois AAAA-MM → « sept. », sous les barres des encaissements (lot 102). */
export const formatMonthShort = (month: string) =>
  monthShort.format(new Date(`${month}-15T12:00:00Z`));

/** Durée en minutes → « 35 min », « 2 h 15 », « 1 j 3 h » (espaces insécables). */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m}\u00a0min`;
  if (m < 24 * 60) {
    const rest = m % 60;
    return rest
      ? `${Math.floor(m / 60)}\u00a0h\u00a0${String(rest).padStart(2, "0")}`
      : `${m / 60}\u00a0h`;
  }
  const hours = Math.floor((m % (24 * 60)) / 60);
  return `${Math.floor(m / (24 * 60))}\u00a0j${hours ? `\u00a0${hours}\u00a0h` : ""}`;
}

/** « 12 octobre » (date AAAA-MM-JJ ou instant). */
export const formatDayMonth = (iso: string) => firstOfMonth(dayMonth.format(new Date(iso)));

/** « mar. 13 oct. », au fil d'une phrase (créneaux proposés, absences). */
export const formatDayMonthShort = (iso: string) =>
  firstOfMonth(dayMonthShort.format(new Date(iso)));

/** « Vendredi 20 févr. 2026 » (maquette « Informations du rendez-vous »). */
/** « Samedi 7 novembre », au-dessus de la salutation de l'accueil. */
export const formatToday = (date: Date) => capitalize(firstOfMonth(today.format(date)));

const weekdayDayMonth = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
/** Jour civil AAAA-MM-JJ → « Vendredi 27 novembre » (agenda sur téléphone, F-204). */
export const formatWeekdayDayMonth = (day: string) =>
  capitalize(firstOfMonth(weekdayDayMonth.format(new Date(`${day}T12:00:00Z`))));

const dayParts = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});
/** « vendredi », « 26 », « décembre » (heure de Paris) : l'éphéméride du mur (F-358). */
export function formatDayParts(iso: string): { weekday: string; day: string; month: string } {
  const parts = dayParts.formatToParts(new Date(iso));
  const of = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return { weekday: of("weekday"), day: of("day"), month: of("month") };
}

export const formatDayLong = (iso: string) =>
  capitalize(firstOfMonth(dayLong.format(new Date(iso))));

/** « vendredi 20 févr. 2026 », au fil d'une phrase. */
export const formatDayInline = (iso: string) => firstOfMonth(dayLong.format(new Date(iso)));

const weekdayMonthParis = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: PARIS,
});
/**
 * « jeudi 7 janvier », au fil d'une phrase (heure de Paris) ; avec l'année seulement quand la date
 * est à plus de six mois, sinon elle ne sert à rien (F-454).
 */
export const formatDayNear = (iso: string, now: Date = new Date()): string =>
  Math.abs(Date.parse(iso) - now.getTime()) > 183 * 86_400_000
    ? formatDay(iso)
    : firstOfMonth(weekdayMonthParis.format(new Date(iso)));

/** Le même en tête de ligne : « Jeudi 7 janvier ». */
export const formatDayNearTitle = (iso: string, now?: Date) => capitalize(formatDayNear(iso, now));

/** « 20 février 2026 ». */
export const formatDay = (iso: string) => firstOfMonth(dayMedium.format(new Date(iso)));

/** « 16h30 ». */
export const formatTime = (iso: string) => clock.format(new Date(iso)).replace(":", "h");

/** Heure saisie « 16:30 » (ou « 16:30:00 ») → « 16h30 ». */
export const formatClock = (hhmm: string) => hhmm.slice(0, 5).replace(":", "h");

/** Valeurs des champs date (AAAA-MM-JJ) et heure (HH:MM) pour un instant donné. */
export function parisInputValues(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return { date: isoDay.format(d), time: clock.format(d) };
}

/** « 28/02/2026 » (pastilles des maquettes « Mes chantiers »). */
export const formatDateNumeric = (iso: string) => numeric.format(new Date(iso));

/** « jeudi 28 févr. », au fil d'une phrase. */
export const formatDayShort = (iso: string) => firstOfMonth(dayShort.format(new Date(iso)));

/** « jeudi 28 février 2026 ». */
export const formatDayFull = (iso: string) => firstOfMonth(dayFull.format(new Date(iso)));

/** « Jeudi 28 févr. à 08h30 » (maquette « Prochaine intervention »). */
export const formatDayTime = (iso: string) =>
  `${capitalize(firstOfMonth(dayShort.format(new Date(iso))))} à ${formatTime(iso)}`;

/** « jeudi 28 févr. à 08h30 », dans une phrase. */
export const formatDayTimeInline = (iso: string) =>
  `${firstOfMonth(dayShort.format(new Date(iso)))} à ${formatTime(iso)}`;

/** « à l'instant », « il y a 12 min », « il y a 3 h », « hier », « il y a 2 jours », puis la date. */
export function formatTimeAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  // Jours comptés au calendrier de Paris, comme les groupes des notifications (« Hier »…), et en
  // toutes lettres (check-up particulier, ADR 0454).
  const days = Math.round(
    (Date.parse(isoDay.format(now)) - Date.parse(isoDay.format(new Date(iso)))) / 86_400_000,
  );
  if (days <= 0) return `il y a ${Math.floor(minutes / 60)} h`;
  if (days === 1) return "hier";
  if (days < 30) return `il y a ${days} jours`;
  return `le ${formatDay(iso)}`;
}

/** Numéro français au format international (+33…) → « 06 12 34 56 78 » ; autres numéros tels quels. */
export function formatPhone(e164: string): string {
  return e164.replace(/^(?:\+33|0)(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, "0$1 $2 $3 $4 $5");
}

const weekdayShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: PARIS });
const dayMonthNoWeekday = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: PARIS,
});

/**
 * Date d'une conversation dans une liste, comme dans une messagerie (même règle que l'appli,
 * ADR 0439) : l'heure aujourd'hui, « Hier », le jour de la semaine (« ven. ») les six jours
 * d'avant, puis « 20 nov. » ; la date en chiffres pour une autre année.
 */
export function formatListDate(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const days = Math.round(
    (Date.parse(isoDay.format(now)) - Date.parse(isoDay.format(at))) / 86_400_000,
  );
  if (days <= 0) return formatTime(iso);
  if (days === 1) return "Hier";
  if (days < 7) return weekdayShort.format(at);
  if (isoDay.format(at).slice(0, 4) !== isoDay.format(now).slice(0, 4)) {
    return formatDateNumeric(iso);
  }
  return dayMonthNoWeekday.format(at);
}

/**
 * Trait d'union insécable entre deux lettres (« chauffe‑eau ») : le titre ne se coupe plus en
 * « chauffe- / eau » en bout de ligne (ADR 0439).
 */
export function keepHyphens(text: string): string {
  return text.replace(/(\p{L})-(?=\p{L})/gu, "$1‑");
}

/**
 * « Aujourd'hui », « Demain » ou la date (« 12 octobre » par défaut) (prochain passage de l'accueil particulier,
 * check-up ADR 0454) ; les deux libellés viennent des textes de l'interface.
 */
export function formatDayRelative(
  iso: string,
  labels: { today: string; tomorrow: string },
  otherwise: (iso: string) => string = formatDayMonth,
  now: Date = new Date(),
): string {
  const day = isoDay.format(new Date(iso));
  if (day === isoDay.format(now)) return labels.today;
  if (day === isoDay.format(new Date(now.getTime() + 86_400_000))) return labels.tomorrow;
  return otherwise(iso);
}

/** « 2 déc. » (heure de Paris) : paiements du chantier (F-297, maquette P112F2Acompte). */
export const formatDayMonthAbbr = (iso: string) =>
  firstOfMonth(dayMonthNoWeekday.format(new Date(iso)));

const eurosCents = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/**
 * Montant en centimes : « 48,00 € », et « −48,00 € » avec un vrai signe moins pour l'avoir d'un
 * fournisseur (facture électronique, lot 119).
 */
export const formatCentsSigned = (cents: number) =>
  cents < 0 ? `−${eurosCents.format(-cents / 100)}` : eurosCents.format(cents / 100);

const eurosRound = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/** « 940 € », « 3 133,35 € » : les centimes seulement quand il y en a. */
export const formatEuros = (cents: number) =>
  (cents % 100 === 0 ? eurosRound : eurosCents).format(cents / 100);

/**
 * Adresse suivie de la ville, sans la répéter : la recherche d'adresse l'écrit déjà
 * (« Rue de France 06000 Nice »).
 */
export function addressLine(address: string, town: string | null, separator = ", "): string {
  const known = !town || address.toLowerCase().includes(town.toLowerCase());
  return known ? address : `${address}${separator}${town}`;
}
