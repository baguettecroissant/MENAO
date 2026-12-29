/**
 * Le client qui appelle la secrétaire (F-425, ADR 0593) : ce qu'elle sait de lui quand son numéro
 * est connu de l'artisan (prénom, chantier en cours, prochain passage, rendez-vous déjà pris), le
 * jour et le moment qu'il souhaite, lus tels qu'il les dit (« jeudi matin », « la semaine prochaine
 * en fin de journée », « vers dix heures »), et les créneaux libres qui y répondent.
 *
 * Le modèle ne calcule jamais une date : il passe les mots du client, le serveur les comprend.
 * Jamais de montant, d'adresse ni de nom de famille dans ce qui est dit au téléphone.
 */
import { isPublicHoliday } from "./public-holidays";
import {
  frenchNumberWords,
  nextArtisanSlots,
  parisInstant,
  parisSlotSpoken,
  slotCode,
  type ArtisanHours,
} from "./voice-assistant";

const PARIS = "Europe/Paris";
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = [
  "janvier",
  "fevrier",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "aout",
  "septembre",
  "octobre",
  "novembre",
  "decembre",
];

/** Réservation au plus 30 jours à l'avance (même limite que la base) : un jour de marge. */
export const SECRETARY_WISH_HORIZON_DAYS = 29;

const parisDay = (at: Date): string =>
  new Intl.DateTimeFormat("fr-CA", { timeZone: PARIS }).format(at);

function plusDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Jour de la semaine, de 0 (dimanche) à 6 (samedi). */
const weekdayOf = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay();

/** `count` jours à partir de `from`. */
const run = (from: string, count: number): string[] =>
  Array.from({ length: Math.max(0, count) }, (_, i) => plusDays(from, i));

const plain = (value: string): string =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'\-–]/g, " ")
    .replace(/[^a-z0-9/: ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Nombres dits en lettres, du plus long au plus court (« vingt et un » avant « vingt »). */
const NUMBER_WORDS: [RegExp, string][] = Array.from({ length: 58 }, (_, i) => i + 2)
  .map((n) => [plain(frenchNumberWords(n)), String(n)] as const)
  .sort((a, b) => b[0].length - a[0].length)
  .map(([words, n]) => [new RegExp(`\\b${words}\\b`, "g"), n]);

/** Texte simplifié, nombres en chiffres : « le quatorze janvier » → « le 14 janvier ». */
function simplify(value: string): string {
  let out = plain(value)
    .replace(/\b(premier|1er)\b/g, "1")
    .replace(/\bune heure\b/g, "13 heures");
  for (const [words, n] of NUMBER_WORDS) out = out.replace(words, n);
  return out;
}

export type SpokenWish = {
  /** Jours acceptés (AAAA-MM-JJ), dans l'ordre ; null : aucun jour demandé. */
  days: string[] | null;
  /** Moment de la journée, en minutes depuis minuit ; `around` : heure visée. */
  time: { from: number; to: number; around?: number } | null;
};

const DAY_END = 24 * 60;

/** « 14 h 30 » → 870. Une heure seule entre 1 et 6 est l'après-midi (« à trois heures »). */
function clockMinutes(hour: string, minute: string | undefined, afternoon: boolean): number | null {
  let h = Number(hour);
  const m = minute ? Number(minute) : 0;
  if (h > 23 || m > 59) return null;
  if ((h >= 1 && h <= 6) || (afternoon && h >= 1 && h <= 8)) h += 12;
  return h * 60 + m;
}

const CLOCK = "(\\d{1,2}) ?(?:heures?|h|:)(?: ?(\\d{2})(?!\\d))?";

function readTime(text: string): SpokenWish["time"] {
  const afternoon = /\bapres midi\b|\bsoir\b|\bfin de (journee|l apres midi|d apres midi)\b/.test(
    text,
  );
  const clock = (pattern: string) => {
    const found = new RegExp(pattern).exec(text);
    return found?.[1] ? clockMinutes(found[1], found[2], afternoon) : null;
  };
  // « dans deux heures » est une attente, pas une heure de rendez-vous.
  if (/\bdans \d{1,2} ?h(eures?)?\b/.test(text)) return null;
  const between = new RegExp(`\\bentre ${CLOCK} et ${CLOCK}`).exec(text);
  if (between?.[1] && between[3]) {
    const from = clockMinutes(between[1], between[2], afternoon);
    const to = clockMinutes(between[3], between[4], afternoon);
    if (from !== null && to !== null && to > from) return { from, to };
  }
  const after = clock(`\\b(?:apres|a partir de|des|pas avant) ${CLOCK}`);
  if (after !== null) return { from: after, to: DAY_END };
  const before = clock(`\\b(?:avant|jusqu a) ${CLOCK}`);
  if (before !== null) return { from: 0, to: before };
  const at = clock(`\\b${CLOCK}`);
  if (at !== null) return { from: at - 90, to: at + 90, around: at };
  if (/\bfin de (journee|l apres midi|d apres midi)\b|\bsoir\b|\btard\b/.test(text)) {
    return { from: 16 * 60, to: DAY_END };
  }
  if (/\bdebut (de l|d) ?apres midi\b/.test(text)) return { from: 12 * 60, to: 15 * 60 };
  if (/\bapres midi\b/.test(text)) return { from: 12 * 60, to: DAY_END };
  if (/\bfin de (la )?matinee\b/.test(text)) return { from: 10 * 60, to: 13 * 60 };
  if (/\bdebut de (la )?matinee\b|\btot\b/.test(text) && !/plus tot/.test(text)) {
    return { from: 0, to: 9 * 60 + 30 };
  }
  if (/\bmatin(ee|s)?\b/.test(text)) return { from: 0, to: 12 * 60 };
  if (/\bmidi\b/.test(text)) return { from: 11 * 60 + 30, to: 14 * 60 };
  return null;
}

/** Prochain jour de semaine demandé, après aujourd'hui. */
function nextWeekday(today: string, weekday: number): string {
  const ahead = (weekday - weekdayOf(today) + 7) % 7 || 7;
  return plusDays(today, ahead);
}

/** Lundi de la semaine en cours (décalé de `weeks` semaines). */
function monday(today: string, weeks = 0): string {
  return plusDays(today, -((weekdayOf(today) + 6) % 7) + 7 * weeks);
}

/** « 14 janvier », « 14/01 », « le 14 » : la prochaine date qui correspond. */
function readDate(text: string, today: string): string | null {
  const iso = /\b(\d{4}) (\d{2}) (\d{2})\b/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const [year, month] = today.split("-").map(Number) as [number, number, number];
  const build = (d: number, m: number, y: number): string | null => {
    const at = new Date(Date.UTC(y, m - 1, d));
    return at.getUTCMonth() === m - 1 && at.getUTCDate() === d
      ? at.toISOString().slice(0, 10)
      : null;
  };
  const named = new RegExp(`\\b(\\d{1,2}) (${MONTHS.join("|")})\\b`).exec(text);
  const slashed = /\b(\d{1,2})\/(\d{1,2})\b/.exec(text);
  const found = named
    ? { d: Number(named[1]), m: MONTHS.indexOf(named[2] as string) + 1 }
    : slashed
      ? { d: Number(slashed[1]), m: Number(slashed[2]) }
      : null;
  if (found) {
    const day = build(found.d, found.m, year);
    return day && day < today ? build(found.d, found.m, year + 1) : day;
  }
  const alone =
    /\ble (?:(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) )?(\d{1,2})\b(?! ?(?:h|heures?|:))/.exec(
      text,
    );
  if (alone) {
    const d = Number(alone[1]);
    const day = build(d, month, year);
    if (day && day >= today) return day;
    return month === 12 ? build(d, 1, year + 1) : build(d, month + 1, year);
  }
  return null;
}

function readDays(text: string, today: string): string[] | null {
  const horizon = plusDays(today, SECRETARY_WISH_HORIZON_DAYS);
  const from = (day: string, count = 14) => run(day, count).filter((d) => d <= horizon);

  const date = readDate(text, today);
  if (date) {
    if (/\bsemaine du\b/.test(text)) return run(monday(date), 7);
    if (/\b(a partir du|des le|pas avant le)\b/.test(text)) return from(date);
    if (/\bapres le\b/.test(text)) return from(plusDays(date, 1));
    if (/\bavant le\b/.test(text)) {
      return run(today, SECRETARY_WISH_HORIZON_DAYS + 1).filter((d) => d < date);
    }
    return [date];
  }

  const named = WEEKDAYS.flatMap((name, weekday) =>
    new RegExp(`\\b${name}s?\\b`).test(text) ? [weekday] : [],
  );
  const nextWeek = /\bsemaine (prochaine|suivante|d apres)\b/.test(text);
  if (named.length) {
    const days = named
      .map((weekday) => {
        if (nextWeek) return plusDays(monday(today, 1), (weekday + 6) % 7);
        const next = nextWeekday(today, weekday);
        return plusDays(next, /\ben 8\b/.test(text) ? 7 : /\ben 15\b/.test(text) ? 14 : 0);
      })
      .sort();
    const first = days[0] as string;
    if (/\b(a partir de|des|pas avant)\b/.test(text)) return from(first);
    if (/\bapres (lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/.test(text)) {
      return from(plusDays(first, 1));
    }
    return days;
  }

  if (/\bapres demain\b/.test(text)) return [plusDays(today, 2)];
  if (/\bdemain\b/.test(text)) return [plusDays(today, 1)];
  if (
    /\baujourd hui\b|\bce (matin|soir|midi)\b|\bcet apres midi\b|\btout de suite\b|\bdans \d{1,2} ?h(eures?)?\b/.test(
      text,
    )
  ) {
    return [today];
  }
  if (/\bfin de semaine\b/.test(text)) {
    const start = plusDays(monday(today, nextWeek ? 1 : 0), 3);
    const days = run(start, 3).filter((d) => d > today);
    return days.length ? days : run(plusDays(start, 7), 3);
  }
  if (/\bdebut de (la )?semaine\b/.test(text)) return run(monday(today, 1), 2);
  if (/\bweek ?end\b/.test(text)) {
    const start = plusDays(monday(today, 0), 5);
    const days = run(start, 2).filter((d) => d > today);
    return days.length ? days : run(plusDays(start, 7), 2);
  }
  if (nextWeek) return run(monday(today, 1), 7);
  const weeks = /\bdans (\d) semaines?\b/.exec(text);
  if (weeks) return run(monday(today, Number(weeks[1])), 7).filter((d) => d <= horizon);
  const inDays = /\bdans (\d{1,2}) jours?\b/.exec(text);
  if (inDays) return from(plusDays(today, Math.max(0, Number(inDays[1]) - 1)), 4);
  if (/\bcette semaine\b|\bdans la semaine\b/.test(text)) {
    return run(today, 7).filter((d) => d <= plusDays(monday(today, 0), 6));
  }
  if (/\bmois prochain\b/.test(text)) {
    const [y, m] = today.split("-").map(Number) as [number, number];
    const start = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    return from(start, 31);
  }
  return null;
}

/**
 * Le souhait du client, tel qu'il le dit : jours et moment. Null si rien n'est compris (« le plus
 * tôt possible », « peu importe ») : la secrétaire propose alors les prochains créneaux libres.
 */
export function spokenWish(value: unknown, now: Date): SpokenWish | null {
  if (typeof value !== "string") return null;
  const text = simplify(value.slice(0, 200));
  if (!text) return null;
  const days = readDays(text, parisDay(now));
  const time = readTime(text);
  return days || time ? { days, time } : null;
}

type SlotSearch = {
  hours: readonly ArtisanHours[];
  absences: readonly { startsOn: string; endsOn: string }[];
  busy: readonly { start: Date; end: Date }[];
  now: Date;
  durationMinutes: number;
  wish: SpokenWish | null;
  count?: number;
};

const toMinutes = (time: string): number => {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return h * 60 + m;
};
const toClock = (total: number): string =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

/** Débuts libres d'un jour, par pas de 30 minutes, deux heures d'avance. */
function freeStarts(search: SlotSearch, day: string): { at: Date; minutes: number }[] {
  if (search.absences.some((a) => day >= a.startsOn && day <= a.endsOn)) return [];
  const weekday = weekdayOf(day) || 7;
  const earliest = search.now.getTime() + 2 * 60 * 60_000;
  return search.hours
    .filter((h) => h.weekday === weekday)
    .flatMap((h) => {
      const list: number[] = [];
      for (let m = toMinutes(h.start); m + search.durationMinutes <= toMinutes(h.end); m += 30) {
        list.push(m);
      }
      return list;
    })
    .sort((a, b) => a - b)
    .map((minutes) => ({ at: parisInstant(day, toClock(minutes)), minutes }))
    .filter(({ at }) => {
      const end = at.getTime() + search.durationMinutes * 60_000;
      return (
        at.getTime() >= earliest &&
        !search.busy.some((b) => b.start.getTime() < end && b.end.getTime() > at.getTime())
      );
    });
}

/** Créneaux libres de ces jours et de ce moment, espacés d'au moins une heure. */
function within(search: SlotSearch, days: readonly string[], time: SpokenWish["time"]): Date[] {
  const count = search.count ?? 3;
  const found: Date[] = [];
  for (const day of days) {
    let starts = freeStarts(search, day).filter(
      ({ minutes }) => !time || (minutes >= time.from && minutes < time.to),
    );
    if (time?.around !== undefined) {
      const around = time.around;
      starts = starts.sort((a, b) => Math.abs(a.minutes - around) - Math.abs(b.minutes - around));
    }
    // Plusieurs jours possibles : le matin et l'après-midi d'abord, pour offrir un vrai choix.
    const gap = days.length > 2 && !time ? 4 * 60 : 60;
    const kept: number[] = [];
    for (const { at, minutes } of starts) {
      if (kept.length >= (days.length > 2 ? 2 : count)) break;
      if (kept.some((k) => Math.abs(k - minutes) < gap)) continue;
      kept.push(minutes);
      found.push(at);
    }
    if (found.length >= count) break;
  }
  return found.slice(0, count).sort((a, b) => a.getTime() - b.getTime());
}

/**
 * Créneaux à proposer pour ce souhait. `wished` : vrai s'ils y répondent, faux si rien n'est libre
 * à ce moment-là (les plus proches sont rendus), null sans souhait. Les jours fériés comptent comme
 * des absences : la secrétaire n'y prend jamais de rendez-vous.
 */
export function secretarySlots(asked: SlotSearch): { slots: Date[]; wished: boolean | null } {
  const { wish } = asked;
  const today = parisDay(asked.now);
  const horizon = run(today, SECRETARY_WISH_HORIZON_DAYS + 1);
  const search: SlotSearch = {
    ...asked,
    absences: [
      ...asked.absences,
      ...horizon.filter(isPublicHoliday).map((day) => ({ startsOn: day, endsOn: day })),
    ],
  };
  const general = () =>
    nextArtisanSlots({
      hours: search.hours,
      absences: search.absences,
      busy: search.busy,
      now: search.now,
      durationMinutes: search.durationMinutes,
      count: search.count,
      // Jours libres d'abord, dans la semaine qui vient (F-203).
      preferFree: true,
    });
  if (!wish) return { slots: general(), wished: null };
  const wanted = (wish.days ?? horizon).filter((d) => d >= today && d <= (horizon.at(-1) ?? today));
  const exact = within(search, wanted, wish.time);
  if (exact.length) return { slots: exact, wished: true };
  // Rien à ce moment-là : le même jour à une autre heure, puis les jours suivants.
  const start = wanted[0] ?? today;
  const later = horizon.filter((d) => d >= start);
  for (const [days, time] of [
    [wanted, null],
    [later, wish.time],
    [later, null],
  ] as const) {
    const near = within(search, days, time);
    if (near.length) return { slots: near, wished: false };
  }
  return { slots: general(), wished: false };
}

/** Réponse de secretaire_creneaux, lue par le modèle. */
export function secretarySlotsResult(found: { slots: Date[]; wished: boolean | null }): string {
  if (!found.slots.length) {
    return "Aucun créneau libre dans les semaines qui viennent : prends un message.";
  }
  const list = found.slots.map((at) => `${parisSlotSpoken(at)} (code ${slotCode(at)})`).join(" ; ");
  const head =
    found.wished === false
      ? "Rien de libre au moment demandé : dis-le, puis propose les créneaux les plus proches (heure de Paris), un par un"
      : "Créneaux libres (heure de Paris), à proposer un par un";
  return `${head} : ${list}. Pour réserver, appelle secretaire_reserver avec le code exact du créneau choisi (secretaire_deplacer si la personne déplace un rendez-vous déjà pris). Si aucun ne convient, demande quel jour l'arrange et rappelle secretaire_creneaux avec ses mots.`;
}

// ---------------------------------------------------------------------------
// Ce que la secrétaire sait de la personne qui appelle
// ---------------------------------------------------------------------------

/** « dimanche vingt-sept décembre, dix heures douze » : variable `aujourdhui` de l'appel. */
export function todaySpoken(now: Date): string {
  return parisSlotSpoken(now).replace(" à ", ", ");
}

/** Avancement dit au téléphone : l'étape, jamais un montant. */
const PROGRESS: Record<string, string> = {
  rdv_planifie: "visite prévue",
  devis_envoye: "devis envoyé, en attente de sa réponse",
  devis_en_revision: "devis en cours de modification",
  devis_signe: "devis signé",
  acompte_paye: "devis signé, travaux à planifier",
  planifie: "travaux planifiés",
  en_cours: "travaux en cours",
  travaux_termines: "travaux terminés",
  reserves_a_lever: "travaux terminés, finitions à faire",
  receptionne: "travaux terminés",
  cloture: "travaux terminés",
};

const text = (value: unknown, max: number): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max).trim() : "";

const instant = (value: unknown): Date | null => {
  if (typeof value !== "string") return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at;
};

export type SecretaryCaller = {
  firstName: string;
  /** Rendez-vous pris au téléphone, encore à venir : la secrétaire peut le déplacer ou l'annuler. */
  visitAt: Date | null;
  /** Texte de la variable `client`, lu par le modèle ; vide : personne inconnue. */
  text: string;
};

/** Réponse de `voice_secretary_caller`, lue défensivement. */
export function parseSecretaryCaller(raw: unknown): SecretaryCaller {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const site = (r.chantier && typeof r.chantier === "object" ? r.chantier : {}) as Record<
    string,
    unknown
  >;
  const message = (r.message && typeof r.message === "object" ? r.message : {}) as Record<
    string,
    unknown
  >;
  const firstName = text(r.prenom, 40);
  const visitAt = instant(r.rendez_vous);
  const lines: string[] = [];
  if (firstName) lines.push(`Prénom : ${firstName}.`);
  const title = text(site.titre, 120);
  if (title) {
    const progress = PROGRESS[String(site.statut)];
    lines.push(`Chantier : « ${title} »${progress ? ` (${progress})` : ""}.`);
    const next = instant(site.passage);
    if (next) lines.push(`Prochain passage prévu : ${parisSlotSpoken(next)}.`);
  }
  if (visitAt) lines.push(`Rendez-vous déjà pris par téléphone : ${parisSlotSpoken(visitAt)}.`);
  const reason = text(message.motif, 160);
  const at = instant(message.date);
  if (reason && at) {
    lines.push(
      `Message déjà transmis à l'artisan le ${parisSlotSpoken(at).split(" à ")[0]}, encore sans réponse : « ${reason} ».`,
    );
  }
  return { firstName, visitAt, text: lines.join(" ") };
}

/** Aucun rendez-vous retrouvé avec le numéro qui appelle. */
export const SECRETARY_NO_VISIT_RESULT =
  "Aucun rendez-vous retrouvé avec le numéro qui appelle. N'en dis rien à la personne (jamais « je ne retrouve pas ») : dis que tu transmets sa demande à l'artisan, puis prends un message (nom, date du rendez-vous, ce qu'elle souhaite) avec secretaire_message.";

/** Réponse de secretaire_deplacer ou de secretaire_annuler, lue par le modèle. */
export function secretaryChangedResult(input: {
  change: "deplace" | "annule";
  /** Nouvel horaire (déplacé), ou celui qui est libéré (annulé). */
  at: Date;
  callerSms: boolean;
}): string {
  const sms = input.callerSms
    ? "Dis-lui qu'il va recevoir un SMS de confirmation."
    : "Ne parle pas de SMS.";
  return input.change === "deplace"
    ? `Rendez-vous déplacé au ${parisSlotSpoken(input.at)}. L'artisan est prévenu dans son application. Confirme-le au client en une phrase. ${sms}`
    : `Rendez-vous du ${parisSlotSpoken(input.at)} annulé. L'artisan est prévenu dans son application. Confirme-le au client en une phrase, sans lui demander pourquoi ; propose un autre moment seulement s'il en parle. ${sms}`;
}
