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

  // 2. Plages de jours : « du 8 au 10 déc », « lundi à mercredi ».
  const days = take(`(?:du\\s+)?(\\d{1,2})(?:er)?\\s+au\\s+(\\d{1,2})(?:er)?(?:\\s+${MONTH})?`);
  if (days) {
    const month = days[3] ? monthOf(days[3]) : null;
    const first = nextDayOfMonth(Number(days[1]), month);
    const last = nextDayOfMonth(Number(days[2]), month);
    if (first && last && last >= first) {
      result.date = first;
      result.endDate = last;
    }
  }
  if (!result.date) {
    const span = take(`(?:de\\s+|du\\s+)?${DAY}\\s+(?:à|a|au)\\s+${DAY}`);
    if (span?.[1] && span[2]) {
      const first = nextWeekday(weekdayIndex(span[1]));
      result.date = first;
      result.endDate = addDays(first, (weekdayIndex(span[2]) - weekdayIndex(span[1]) + 7) % 7);
    }
  }

  // 3. Un jour.
  if (!result.date) {
    if (take("aujourd'hui")) result.date = today;
    else if (take("apr[èe]s[- ]demain")) result.date = addDays(today, 2);
    else if (take("demain")) result.date = addDays(today, 1);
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
    const named = take(`(?:le\\s+)?(\\d{1,2})(?:er)?\\s+${MONTH}`);
    if (named?.[2]) result.date = nextDayOfMonth(Number(named[1]), monthOf(named[2]));
  }
  if (!result.date) {
    const dayOnly = take("le\\s+(\\d{1,2})(?:er)?");
    if (dayOnly) result.date = nextDayOfMonth(Number(dayOnly[1]), null);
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
