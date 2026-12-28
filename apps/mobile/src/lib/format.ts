import { firstOfMonth, formatFrenchPhone, frenchSpacing, normalizeFrenchPhone } from "@menao/core";
import { fr } from "@/i18n/fr";

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const numeric = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Paris",
});
const dayLong = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });
const dayFull = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});
const parisDay = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });
const longDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});
const hourMinute = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

/** « Samedi 7 novembre », au-dessus de la salutation de l'accueil (ADR 0245). */
export function formatToday(date: Date = new Date()): string {
  const text = firstOfMonth(longDay.format(date));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Montant en centimes (CLAUDE.md règle 5) affiché en euros : « 91,85 € ». */
export function formatCents(cents: number): string {
  return euros.format(cents / 100);
}

/**
 * Montant en centimes arrondi à l'euro pour les chiffres « en bref » : « 4 820 € ». Fait avec le
 * format au centime (sans ses « ,00 ») : sur iPhone, le format sans décimales oubliait l'espace des
 * milliers (« 18016 € », F-268).
 */
export function formatCentsWhole(cents: number): string {
  return formatCents(Math.round(cents / 100) * 100).replace(/,00(?=\s*€)/u, "");
}

/** « 940 € », et les centimes seulement quand il y en a : « 3 133,35 € », comme sur le site. */
export const formatEuros = (cents: number): string =>
  cents % 100 === 0 ? formatCentsWhole(cents) : formatCents(cents);

/**
 * Montant au centime : « 48,00 € », et « −48,00 € » avec un vrai signe moins pour l'avoir d'un
 * fournisseur (facture électronique, lot 119), comme sur le site.
 */
export function formatCentsMinus(cents: number): string {
  return cents < 0 ? `−${formatCents(-cents)}` : formatCents(cents);
}

/** Montant signé au centime : « +1 240,00 € », « −980,00 € » (vrai signe moins). */
export function formatSignedCents(cents: number): string {
  const text = formatCents(Math.abs(cents));
  return cents < 0 ? `−${text}` : `+${text}`;
}

/** Écart signé arrondi à l'euro : « +1 240 € », « −980 € » (vrai signe moins). */
export function formatSignedCentsWhole(cents: number): string {
  const text = formatCentsWhole(Math.abs(cents));
  return cents > 0 ? `+${text}` : cents < 0 ? `−${text}` : text;
}

/** « 25/10/2026 » (heure de Paris). */
export function formatDateNumeric(iso: string): string {
  return numeric.format(new Date(iso));
}

const dayMonthNumeric = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Europe/Paris",
});

/** « 25/10 » (heure de Paris), dans les listes de devis comme sur le site. */
export function formatDayMonthNumeric(iso: string): string {
  return dayMonthNumeric.format(new Date(iso));
}

/** « 25 octobre 2026 » (heure de Paris), comme sur le site. */
export function formatDay(iso: string): string {
  return firstOfMonth(dayLong.format(new Date(iso)));
}

/** Jour civil (AAAA-MM-JJ) en toutes lettres : « 15 mars 2027 », sans décalage d'heure. */
export function formatCivilDay(day: string): string {
  return firstOfMonth(dayLong.format(new Date(`${day}T12:00:00Z`)));
}

/** « dimanche 25 octobre » et « 08h30 », comme sur le site (heure de Paris). */
export function formatDayAndTime(iso: string): { day: string; time: string } {
  const date = new Date(iso);
  return {
    day: firstOfMonth(longDay.format(date)),
    time: hourMinute.format(date).replace(":", "h"),
  };
}

/** « 08h30 » (heure de Paris). */
export function formatTime(iso: string): string {
  return hourMinute.format(new Date(iso)).replace(":", "h");
}

/** Instant du jour même, à l'heure de Paris : groupe « Aujourd'hui » des notifications. */
export function isParisToday(iso: string, now: Date = new Date()): boolean {
  return parisDay.format(new Date(iso)) === parisDay.format(now);
}

/**
 * Séparateur de jour d'une conversation : « Aujourd'hui », « Hier » ou « lundi 12 octobre » ; l'année
 * seulement quand ce n'est pas celle en cours (F-376).
 */
export function formatDayLabel(iso: string, now: Date = new Date()): string {
  const day = parisDay.format(new Date(iso));
  if (day === parisDay.format(now)) return fr.ago.today;
  if (day === parisDay.format(new Date(now.getTime() - 86_400_000))) return fr.ago.yesterday;
  const sameYear = day.slice(0, 4) === parisDay.format(now).slice(0, 4);
  return firstOfMonth((sameYear ? longDay : dayFull).format(new Date(iso)));
}

const parisParts = new Intl.DateTimeFormat("fr-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Date (AAAA-MM-JJ) et heure (HH:MM) de Paris d'un instant : pré-remplissage des champs. */
export function parisDateTime(iso: string): { date: string; time: string } {
  const parts = Object.fromEntries(
    parisParts.formatToParts(new Date(iso)).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});

/** « 12 octobre » (date AAAA-MM-JJ ou instant, heure de Paris), comme sur le site. */
export function formatDayMonth(iso: string): string {
  return firstOfMonth(dayMonth.format(new Date(iso)));
}

const dayMonthShort = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

/** « mar. 13 oct. », au fil d'une phrase (absences), comme sur le site. */
export function formatDayMonthShort(iso: string): string {
  return firstOfMonth(dayMonthShort.format(new Date(iso)));
}

const leafDay = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

/** Jour et mois d'une feuille d'éphéméride : « 26 », « déc. » (heure de Paris). */
export function formatLeafDay(iso: string): readonly [day: string, month: string] {
  const [day = "", month = ""] = leafDay.format(new Date(iso)).split(" ");
  return [day, month];
}

const weekdayDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  timeZone: "Europe/Paris",
});

/** « Mar. 10 » (heure de Paris) : prochain rendez-vous dans les chiffres de l'accueil client. */
export function formatWeekdayDay(iso: string): string {
  const text = weekdayDay.format(new Date(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Heure HH:MM → « 09h00 », comme sur le site. */
export function formatClock(hhmm: string): string {
  return hhmm.slice(0, 5).replace(":", "h");
}

/** Heure HH:MM → « 8 h », « 10 h 30 » (espaces insécables), dans l'agenda « Nette ». */
export function formatHour(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  const m = hhmm.slice(3, 5);
  return m === "00" ? `${h}\u00a0h` : `${h}\u00a0h\u00a0${m}`;
}

const dayShortMonth = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** Semaine (lundi, dimanche AAAA-MM-JJ) → « 9 – 15 nov. », « 26 oct. – 1 nov. ». */
export function formatWeekShort(monday: string, sunday: string): string {
  const to = firstOfMonth(dayShortMonth.format(new Date(`${sunday}T12:00:00Z`)));
  if (monday.slice(0, 7) === sunday.slice(0, 7)) {
    const from = Number(monday.slice(8, 10));
    return fr.proAgenda.weekShort(from === 1 ? "1er" : String(from), to);
  }
  const from = firstOfMonth(dayShortMonth.format(new Date(`${monday}T12:00:00Z`)));
  return fr.proAgenda.weekShort(from, to);
}

const monthShort = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });

/** Mois AAAA-MM → « sept. », « déc. » (barres des encaissements, lot 101). */
export function formatMonthShort(month: string): string {
  return monthShort.format(new Date(`${month}-15T12:00:00Z`));
}

/** Mois AAAA-MM → « septembre », comme sur le site. */
export function formatMonthName(month: string): string {
  return monthName.format(new Date(`${month}-15T12:00:00Z`));
}

/** Durée en minutes → « 35 min », « 2 h 15 », « 1 j 3 h » (espaces insécables), comme sur le site. */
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

/** « à l'instant », « il y a 5 min », « il y a 3 h », « hier », « il y a 4 jours ». */
export function formatAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return fr.ago.now;
  if (minutes < 60) return fr.ago.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return fr.ago.hours(hours);
  return fr.ago.days(Math.floor(hours / 24));
}

/** Numéro français, avec ou sans +33 → « 06 12 34 56 78 » ; autres numéros tels quels. */
export function formatPhone(phone: string): string {
  const e164 = normalizeFrenchPhone(phone);
  return e164 ? formatFrenchPhone(e164) : phone;
}

const weekdayShort = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  timeZone: "Europe/Paris",
});
const dayMonthNoWeekday = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

/**
 * Date d'une ligne de liste (messages), comme dans les messageries : l'heure aujourd'hui, « Hier »,
 * le jour de la semaine (« ven. ») jusqu'à 6 jours, puis « 2 déc. », et la date complète une autre
 * année.
 */
export function formatListDate(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const label = formatDayLabel(iso, now);
  if (label === fr.ago.today) return formatTime(iso);
  if (label === fr.ago.yesterday) return label;
  const days = (Date.parse(parisDay.format(now)) - Date.parse(parisDay.format(at))) / 86_400_000;
  if (days > 0 && days < 7) return weekdayShort.format(at);
  if (parisDay.format(at).slice(0, 4) !== parisDay.format(now).slice(0, 4)) {
    return formatDateNumeric(iso);
  }
  return firstOfMonth(dayMonthNoWeekday.format(at));
}

/**
 * Titre qui ne se coupe pas au mauvais endroit en bout de ligne : trait d'union insécable entre deux
 * lettres (« chauffe‑eau »), nombre et son unité (« 32 m² »), ponctuation double.
 */
export function keepTogether(text: string): string {
  return frenchSpacing(text)
    .replace(/(\p{L})-(?=\p{L})/gu, "$1‑")
    .replace(/(\d) (?=(?:m²|m³|m|cm|mm|kW|W|L|litres)(?![\p{L}\d]))/gu, "$1\u00a0");
}

/** « 2 déc. » (heure de Paris) : paiements du chantier (F-297, maquette P112F2Acompte). */
export function formatDayMonthAbbr(iso: string): string {
  return firstOfMonth(dayMonthNoWeekday.format(new Date(iso)));
}

/** Taux de TVA en points de base : « 5,5 % ». */
export const formatVatRate = (bp: number) => `${(bp / 100).toLocaleString("fr-FR")} %`;

const weekdayMonth = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});

/** « jeudi 7 janvier » ; avec l'année à plus de six mois (« 7 janvier 2026 »), comme sur le site. */
export function formatDayNear(iso: string, now: Date = new Date()): string {
  return Math.abs(Date.parse(iso) - now.getTime()) > 183 * 86_400_000
    ? formatDay(iso)
    : firstOfMonth(weekdayMonth.format(new Date(iso)));
}

/** « aujourd'hui », « demain », sinon « jeudi 7 janvier », au fil d'une phrase. */
export function formatDayRelative(iso: string, now: Date = new Date()): string {
  const day = parisDay.format(new Date(iso));
  if (day === parisDay.format(now)) return fr.ago.today.toLowerCase();
  if (day === parisDay.format(new Date(now.getTime() + 86_400_000))) return fr.ago.tomorrow;
  return formatDayNear(iso, now);
}

/**
 * Adresse suivie de la ville, sans la répéter : la recherche d'adresse l'écrit déjà
 * (« Rue de France 06000 Nice »), comme sur le site.
 */
export function addressLine(address: string, town: string | null, separator = ", "): string {
  const known = !town || address.toLowerCase().includes(town.toLowerCase());
  return known ? address : `${address}${separator}${town}`;
}
