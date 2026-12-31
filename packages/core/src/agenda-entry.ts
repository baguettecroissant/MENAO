/**
 * Saisie rapide de l'agenda en langage naturel (F-200) : « Visite Mme Leroy terrasse 1h30 »,
 * « chantier Martin lundi à mercredi 8h », « dentiste jeudi 9h ». Lecture locale et déterministe,
 * sans IA : ce qui n'est pas reconnu reste dans le titre, et l'artisan corrige avant d'enregistrer.
 * Dates AAAA-MM-JJ et heures HH:MM à Paris.
 */
import { addDays, minutesToTime, parisDateTime, weekdayOf, type AgendaItemKind } from "./agenda";
import { isValidDate } from "./appointment";

export type QuickEntry = {
  /** Type reconnu par un mot du texte (visite, chantier, perso), sinon null. */
  kind: Extract<AgendaItemKind, "visite" | "chantier" | "creneau"> | null;
  /** Le texte sans ce qui a été compris (date, heure, durée). */
  title: string;
  date: string | null;
  /** Dernier jour d'une plage de jours (« du 8 au 10 », « lundi à mercredi »). */
  endDate: string | null;
  start: string | null;
  durationMinutes: number | null;
};

const B = "(?<![\\p{L}\\d])";
const E = "(?![\\p{L}\\d])";
const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const DAY = `(${WEEKDAYS.join("|")})`;
const MONTHS: [RegExp, number][] = [
  [/^janv/, 1],
  [/^f[ée]v/, 2],
  [/^mars/, 3],
  [/^avr/, 4],
  [/^mai/, 5],
  [/^juin/, 6],
  [/^juil/, 7],
  [/^ao[uû]/, 8],
  [/^sept/, 9],
  [/^oct/, 10],
  [/^nov/, 11],
  [/^d[ée]c/, 12],
];
const MONTH =
  "(janvier|janv\\.?|f[ée]vrier|f[ée]vr?\\.?|mars|avril|avr\\.?|mai|juin|juillet|juil\\.?|ao[uû]t|septembre|sept\\.?|octobre|oct\\.?|novembre|nov\\.?|d[ée]cembre|d[ée]c\\.?)";
/** Le jour du mois, « premier » compris : c'est ainsi que la dictée l'écrit. */
const DAY_NUMBER = "(\\d{1,2}|premier)";
const dayNumber = (word: string | undefined) => (word === "premier" ? 1 : Number(word));
/** Un nombre suivi d'une unité n'est pas un jour du mois : « lundi 8 h », « lundi 3 jours ». */
const NOT_UNIT = "(?!\\s*(?:h|:|min|heures?|jours?|semaines?|mois)(?![\\p{L}]))";
/** « lundi 4 », « 1er mars », « 7 janvier 2028 », « 28/5 » : jour, mois, année, mois chiffré, année. */
const DATE = `(?:(?:${WEEKDAYS.join("|")})\\s+)?${DAY_NUMBER}(?:er)?(?:\\s+${MONTH}(?:\\s+(\\d{4}))?|/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?)?${NOT_UNIT}`;
const COUNT = "(\\d{1,2}|une?|deux|trois|quatre|cinq|six)";
const COUNTS: Record<string, number> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
};
/** Une plage déjà commencée depuis plus de deux semaines est celle de l'an prochain. */
const STARTED_MAX_DAYS = 14;
const HOUR = "(\\d{1,2})\\s*(?:h|:)\\s*(\\d{2})?";

const KINDS: [RegExp, QuickEntry["kind"]][] = [
  [/^(visite|rdv|rendez-vous|devis|m[ée]tr[ée]|diagnostic|estimation)$/, "visite"],
  [/^(chantier|travaux|pose|intervention|d[ée]pannage|r[ée]paration)$/, "chantier"],
  [
    /^(perso|dentiste|m[ée]decin|docteur|banque|bureau|fournisseur|r[ée]union|retrait|comptable|garage|[ée]cole|appel|cong[ée])$/,
    "creneau",
  ],
];

const pad = (n: number) => String(n).padStart(2, "0");
const monthOf = (word: string) => MONTHS.find(([re]) => re.test(word))?.[1] ?? null;
const countOf = (word: string) => COUNTS[word] ?? Number(word);
type DatePart = { day: number; month: number | null; year: number | null };
const datePart = (g: readonly (string | undefined)[]): DatePart => {
  const year = g[2] ?? g[4];
  return {
    day: dayNumber(g[0]),
    month: g[1] ? monthOf(g[1]) : g[3] ? Number(g[3]) : null,
    year: year ? Number(year) + (year.length === 2 ? 2000 : 0) : null,
  };
};
/** Mois compté depuis l'an 0, pour passer d'une année à l'autre sans calcul. */
const dayIn = (monthIndex: number, day: number): string | null => {
  const date = `${Math.floor(monthIndex / 12)}-${pad((monthIndex % 12) + 1)}-${pad(day)}`;
  return isValidDate(date) ? date : null;
};
const monthIndexOf = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;

/** Premier jour donné par `part`, à partir de `from` compris, dans l'année qui suit. */
function dayFrom(part: DatePart, from: string): string | null {
  if (part.month && part.year) return dayIn(part.year * 12 + part.month - 1, part.day);
  const start = monthIndexOf(from);
  for (let i = start; i <= start + 12; i++) {
    if (part.month && (i % 12) + 1 !== part.month) continue;
    const date = dayIn(i, part.day);
    if (date && date >= from) return date;
  }
  return null;
}

/** « du 1er mars au 28 mai » : les deux bouts, même à cheval sur deux mois ou deux années. */
function dateSpan(a: DatePart, b: DatePart, today: string): [string, string] | null {
  // « du 28 au 3 avril » : le premier jour est du même mois, ou du mois d'avant.
  const month = a.month ?? (b.month && (a.day <= b.day ? b.month : ((b.month + 10) % 12) + 1));
  const year =
    a.year ?? (b.year && b.month && month ? (month <= b.month ? b.year : b.year - 1) : null);
  const first = dayFrom({ day: a.day, month, year }, addDays(today, -STARTED_MAX_DAYS));
  if (!first) return null;
  const last = dayFrom(b, first);
  if (!last || last < first) return null;
  if (last >= today || a.year || b.year) return [first, last];
  // Plage tout juste finie : la suivante.
  const next = dayFrom({ day: a.day, month, year }, today);
  const end = next && dayFrom(b, next);
  return next && end && end >= next ? [next, end] : null;
}

/** Dernier jour de « 3 jours » (jours de semaine), « 2 semaines » ou « 2 mois » à partir de `first`. */
function lastDayOf(first: string, count: number, unit: string): string {
  if (unit.startsWith("semaine")) return addDays(first, count * 7 - 1);
  if (unit === "mois") {
    const day = Number(first.slice(8, 10));
    const index = monthIndexOf(first) + count;
    for (let d = day; d > 27; d--) {
      const same = dayIn(index, d);
      if (same) return d === day ? addDays(same, -1) : same;
    }
    return addDays(dayIn(index, Math.min(day, 27)) ?? first, -1);
  }
  let last = first;
  for (let left = count - 1; left > 0;) {
    last = addDays(last, 1);
    if (weekdayOf(first) > 5 || weekdayOf(last) <= 5) left -= 1;
  }
  return last;
}
const weekdayIndex = (word: string) => WEEKDAYS.indexOf(word) + 1;

export function parseQuickEntry(text: string, now: Date): QuickEntry {
  const today = parisDateTime(now).date;
  const year = Number(today.slice(0, 4));
  // Texte en minuscules de même longueur, et masque où l'on efface ce qui est compris.
  const low = text.toLowerCase().replace(/[’`]/g, "'");
  const mask = text.split("");
  const lowChars = low.length === text.length ? low.split("") : text.split("");
  const result: QuickEntry = {
    kind: null,
    title: "",
    date: null,
    endDate: null,
    start: null,
    durationMinutes: null,
  };

  /** Cherche le motif dans ce qui n'est pas encore compris, l'efface et rend ses groupes. */
  const take = (pattern: string): RegExpExecArray | null => {
    const re = new RegExp(`${B}${pattern}${E}`, "u");
    const m = re.exec(lowChars.join(""));
    if (!m) return null;
    for (let i = m.index; i < m.index + m[0].length; i++) {
      mask[i] = " ";
      lowChars[i] = "\u0000";
    }
    return m;
  };

  /** Jour du mois à venir (ce mois-ci, sinon le suivant). */
  const nextDayOfMonth = (day: number, month: number | null): string | null => {
    const build = (y: number, m: number) => `${y}-${pad(m)}-${pad(day)}`;
    if (month) {
      const date = build(year, month);
      if (!isValidDate(date)) return null;
      return date < today ? build(year + 1, month) : date;
    }
    const m = Number(today.slice(5, 7));
    const here = build(year, m);
    if (isValidDate(here) && here >= today) return here;
    const next = m === 12 ? build(year + 1, 1) : build(year, m + 1);
    return isValidDate(next) ? next : null;
  };
  const nextWeekday = (index: number) => addDays(today, (index - weekdayOf(today) + 7) % 7);

  // 1. Plage horaire : « de 14h à 15h30 », « 8h-17h ».
  const range = take(`(?:de\\s+)?${HOUR}\\s*(?:à|a|-)\\s*${HOUR}`);
  if (range) {
    const start = Number(range[1]) * 60 + Number(range[2] ?? 0);
    const end = Number(range[3]) * 60 + Number(range[4] ?? 0);
    if (start < 24 * 60 && end > start && end <= 24 * 60) {
      result.start = minutesToTime(start);
      result.durationMinutes = end - start;
    }
  }

  // 2. Plages de jours : « du 8 au 10 déc », « du 1er mars au 28 mai », « lundi à mercredi ».
  const days = take(`(?:du\\s+)?${DATE}\\s+au\\s+${DATE}`);
  if (days) {
    const span = dateSpan(datePart(days.slice(1, 6)), datePart(days.slice(6, 11)), today);
    if (span) [result.date, result.endDate] = span;
  }
  if (!result.date) {
    const span = take(`(?:de\\s+|du\\s+)?${DAY}\\s+(?:à|a|au)\\s+${DAY}`);
    if (span?.[1] && span[2]) {
      const first = nextWeekday(weekdayIndex(span[1]));
      result.date = first;
      result.endDate = addDays(first, (weekdayIndex(span[2]) - weekdayIndex(span[1]) + 7) % 7);
    }
  }

  // Fin seule, lue avant le jour : « lundi jusqu'au 20 janvier », « jusqu'à vendredi ».
  const untilDate = result.date ? null : take(`jusqu'au\\s+${DATE}`);
  const untilDay = result.date || untilDate ? null : take(`jusqu'(?:à|a|au)\\s+${DAY}`);

  // 3. Un jour.
  if (!result.date) {
    const wait = take(`dans\\s+${COUNT}\\s+(jours?|semaines?)`);
    if (wait?.[1] && wait[2]) {
      result.date = addDays(today, countOf(wait[1]) * (wait[2].startsWith("semaine") ? 7 : 1));
    }
  }
  if (!result.date) {
    const named = take(
      `(?:le\\s+)?(?:${DAY}\\s+)?${DAY_NUMBER}(?:er)?\\s+${MONTH}(?:\\s+(\\d{4}))?`,
    );
    if (named) result.date = dayFrom(datePart(named.slice(2, 5)), today);
  }
  if (!result.date) {
    if (take("aujourd'hui")) result.date = today;
    else if (take("apr[èe]s[- ]demain")) result.date = addDays(today, 2);
    else if (take("demain")) result.date = addDays(today, 1);
  }
  if (!result.date) {
    // « lundi 4 » : seulement si le 4 est bien un lundi (« lundi 2 chambres » reste un lundi).
    const near = new RegExp(`${B}${DAY}\\s+(\\d{1,2})${NOT_UNIT}${E}`, "u").exec(lowChars.join(""));
    const date = near && dayFrom({ day: Number(near[2]), month: null, year: null }, today);
    if (near?.[1] && date && weekdayOf(date) === weekdayIndex(near[1])) {
      take(`(?:le\\s+)?${DAY}\\s+(\\d{1,2})`);
      result.date = date;
    }
  }
  if (!result.date) {
    const wd = take(`(?:le\\s+)?${DAY}`);
    if (wd?.[1]) result.date = nextWeekday(weekdayIndex(wd[1]));
  }
  if (!result.date) {
    const numeric = take("(?:le\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?");
    if (numeric) {
      const [d, m] = [Number(numeric[1]), Number(numeric[2])];
      if (numeric[3]) {
        const y = numeric[3].length === 2 ? 2000 + Number(numeric[3]) : Number(numeric[3]);
        const date = `${y}-${pad(m)}-${pad(d)}`;
        result.date = isValidDate(date) ? date : null;
      } else {
        result.date = m >= 1 && m <= 12 ? nextDayOfMonth(d, m) : null;
      }
    }
  }
  if (!result.date) {
    const dayOnly = take(`le\\s+(\\d{1,2})(?:er)?${NOT_UNIT}`);
    if (dayOnly) result.date = nextDayOfMonth(Number(dayOnly[1]), null);
  }

  // Dernier jour : « jusqu'au 20 janvier », « pendant 3 semaines », « 3 jours ».
  const from = result.date ?? today;
  if (untilDate) {
    const last = dayFrom(datePart(untilDate.slice(1, 6)), from);
    // Une fin d'avant le début ne saute pas à l'année suivante.
    if (last && last >= from && last <= addDays(from, 300)) result.endDate = last;
  } else if (untilDay?.[1]) {
    result.endDate = addDays(from, (weekdayIndex(untilDay[1]) - weekdayOf(from) + 7) % 7);
  } else if (result.date && !result.endDate) {
    const length = take(`(?:pendant\\s+|sur\\s+)?${COUNT}\\s+(jours?|semaines?|mois)`);
    if (length?.[1] && length[2] && countOf(length[1]) > 0) {
      result.endDate = lastDayOf(result.date, countOf(length[1]), length[2]);
    }
  }

  // 4. Durées : demi-journée, journée, minutes, « 1h30 » (moins de 6 heures).
  if (result.durationMinutes === null) {
    if (take("(?:une\\s+)?(?:demi[- ]journ[ée]e|½\\s*journ[ée]e)")) result.durationMinutes = 240;
    else if (take("(?:toute\\s+la\\s+)?journ[ée]e")) {
      result.durationMinutes = 480;
      result.start ??= "08:00";
    }
  }
  if (result.durationMinutes === null) {
    const minutes = take("(?:pendant\\s+)?(\\d{1,3})\\s*min(?:utes?)?");
    if (minutes) result.durationMinutes = Number(minutes[1]);
  }
  if (result.durationMinutes === null) {
    const during = take(`pendant\\s+(\\d{1,2})\\s*(?:h|heures?)\\s*(\\d{2})?`);
    const short = during ?? take(`(?<!à\\s|a\\s)([0-5])\\s*(?:h|heures?)\\s*(\\d{2})?`);
    if (short) result.durationMinutes = Number(short[1]) * 60 + Number(short[2] ?? 0);
  }

  // 5. Heure de début : « 8h », « à 7h45 », « 16:15 ».
  if (!result.start) {
    const at = take(`(?:à\\s+|a\\s+)?${HOUR}`);
    if (at) {
      const minutes = Number(at[1]) * 60 + Number(at[2] ?? 0);
      if (Number(at[1]) < 24 && Number(at[2] ?? 0) < 60) result.start = minutesToTime(minutes);
    }
  }

  // Type : premier mot-clé du texte.
  for (const word of low.split(/[^\p{L}-]+/u)) {
    const found = KINDS.find(([re]) => re.test(word));
    if (found) {
      result.kind = found[1];
      break;
    }
  }

  const title = mask
    .join("")
    .replace(/\s+/g, " ")
    .replace(/(^|\s)(le|à|a|de|du|au|pendant|,|-)(?=\s*$)/giu, "")
    .trim();
  result.title = title.charAt(0).toUpperCase() + title.slice(1);
  return result;
}
