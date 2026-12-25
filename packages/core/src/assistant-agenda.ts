/**
 * Agenda des prochains jours pour l'assistant de l'espace artisan (F-269, ADR 0465, points 92 et
 * P2-35 du test de A à Z) : visites planifiées, jours de travaux des chantiers, démarrages, créneaux
 * bloqués (répétés chaque semaine au besoin) et absences, avec le client (prénom et initiale) et
 * l'adresse du chantier, en lignes de texte triées par heure de Paris. Le modèle répond ainsi à
 * « Qu'est-ce que j'ai demain ? » sans rien inventer. Les données sont lues avec la session de
 * l'artisan (RLS) : un ouvrier n'a que ses chantiers.
 * Fichier autonome (aucun import) : il est aussi importé par l'Edge Function artisan-assistant.
 */

export type AssistantAgendaChantier = {
  chantier_id: string;
  title: string;
  status: string;
  client_first_name: string | null;
  client_last_name: string | null;
  adresse: string | null;
  code_postal: string | null;
  ville_nom: string | null;
  start_at: string | null;
};

export type AssistantAgendaInput = {
  now: Date;
  chantiers: readonly AssistantAgendaChantier[];
  /** Visites planifiées (status « planifie »). */
  appointments: readonly {
    chantier_id: string;
    starts_at: string;
    duration_minutes: number | null;
  }[];
  /** Jours de travaux des chantiers ; ceux d'avant la période servent à compter « jour 2 sur 3 ». */
  workSlots: readonly { chantier_id: string; starts_at: string; ends_at: string }[];
  blocked: readonly {
    starts_at: string;
    ends_at: string;
    label: string | null;
    place: string | null;
    repeat_until: string | null;
    /** Jours retirés de la série (F-323). */
    skipped_dates?: readonly string[] | null;
  }[];
  absences: readonly { starts_on: string; ends_on: string; label: string | null }[];
};

/** Jours couverts : aujourd'hui et les six suivants. */
export const ASSISTANT_AGENDA_DAYS = 7;
/** Au-delà, l'agenda est coupé (le modèle propose d'ouvrir l'agenda). */
const MAX_LINES = 40;
const DEFAULT_VISIT_MINUTES = 60;
const DAY_MS = 86_400_000;

const ZONE = "Europe/Paris";
const longDay = new Intl.DateTimeFormat("fr-FR", {
  timeZone: ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});
/** « vendredi 1er janvier » : `Intl` écrit « 1 janvier » (comme `firstOfMonth`, sans import). */
const dayFormat = {
  format: (date: Date) => longDay.format(date).replace(/ 1 (?=\p{L})/u, " 1er "),
};
const timeFormat = new Intl.DateTimeFormat("fr-FR", {
  timeZone: ZONE,
  hour: "2-digit",
  minute: "2-digit",
});
const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Écart de Paris avec UTC à cet instant, en millisecondes (heure d'été comprise). */
function parisOffset(date: Date): number {
  const p: Record<string, number> = Object.fromEntries(
    partsFormat.formatToParts(date).map((x) => [x.type, Number(x.value)]),
  );
  const part = (name: string) => p[name] ?? 0;
  const wall = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return wall - Math.floor(date.getTime() / 1000) * 1000;
}

/** Date AAAA-MM-JJ de Paris. */
function parisDate(date: Date): string {
  return new Date(date.getTime() + parisOffset(date)).toISOString().slice(0, 10);
}

/** Minuit (heure de Paris) du jour donné. */
function parisMidnight(day: string): Date {
  const guess = new Date(`${day}T00:00:00Z`);
  const first = new Date(guess.getTime() - parisOffset(guess));
  return new Date(guess.getTime() - parisOffset(first));
}

const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

const clean = (value: string | null | undefined) => value?.replace(/\s+/g, " ").trim() ?? "";

/** Client du chantier : prénom et initiale du nom (« Nolwenn G. »). */
function clientName(c: AssistantAgendaChantier): string {
  const last = clean(c.client_last_name);
  return [clean(c.client_first_name), last ? `${last.charAt(0).toUpperCase()}.` : ""]
    .filter(Boolean)
    .join(" ");
}

/** Adresse du chantier, sans répéter le code postal ou la ville déjà écrits dans la rue. */
function chantierAddress(c: AssistantAgendaChantier): string {
  const street = clean(c.adresse);
  const city = [clean(c.code_postal), clean(c.ville_nom)].filter(Boolean).join(" ");
  if (!street) return city;
  const lower = street.toLowerCase();
  const known =
    (clean(c.code_postal) && lower.includes(clean(c.code_postal))) ||
    (clean(c.ville_nom) && lower.includes(clean(c.ville_nom).toLowerCase()));
  return known || !city ? street : `${street}, ${city}`;
}

function chantierText(c: AssistantAgendaChantier | undefined): string {
  if (!c) return "";
  const title = clean(c.title);
  const short = title.length > 70 ? `${title.slice(0, 69).trimEnd()}…` : title;
  return [`« ${short} »`, clientName(c), chantierAddress(c)].filter(Boolean).join(", ");
}

type Entry = { start: number; text: string };

const span = (start: Date, end: Date) =>
  `${dayFormat.format(start)}, ${timeFormat.format(start)}-${timeFormat.format(end)}`;

/**
 * Lignes de l'agenda d'aujourd'hui et des six jours suivants (heure de Paris), triées par heure ;
 * chantiers annulés exclus. Chaîne vide si rien n'est prévu (le résumé le dit alors).
 */
export function assistantAgendaText(input: AssistantAgendaInput): string {
  const today = parisDate(input.now);
  const from = parisMidnight(today);
  const to = parisMidnight(addDays(today, ASSISTANT_AGENDA_DAYS));
  const inWindow = (start: Date, end: Date) =>
    start.getTime() < to.getTime() && end.getTime() > from.getTime();
  const chantiers = new Map(
    input.chantiers.filter((c) => c.status !== "annule").map((c) => [c.chantier_id, c]),
  );
  const entries: Entry[] = [];

  for (const a of input.appointments) {
    const c = chantiers.get(a.chantier_id);
    if (!c) continue;
    const start = new Date(a.starts_at);
    const end = new Date(start.getTime() + (a.duration_minutes ?? DEFAULT_VISIT_MINUTES) * 60_000);
    if (Number.isNaN(start.getTime()) || !inWindow(start, end)) continue;
    entries.push({
      start: start.getTime(),
      text: `${span(start, end)} : visite — ${chantierText(c)}`,
    });
  }

  const slotsByChantier = new Map<string, { start: Date; end: Date }[]>();
  for (const w of input.workSlots) {
    if (!chantiers.has(w.chantier_id)) continue;
    const slot = { start: new Date(w.starts_at), end: new Date(w.ends_at) };
    if (Number.isNaN(slot.start.getTime()) || Number.isNaN(slot.end.getTime())) continue;
    slotsByChantier.set(w.chantier_id, [...(slotsByChantier.get(w.chantier_id) ?? []), slot]);
  }
  for (const [id, slots] of slotsByChantier) {
    const sorted = [...slots].sort((a, b) => a.start.getTime() - b.start.getTime());
    sorted.forEach((slot, i) => {
      if (!inWindow(slot.start, slot.end)) return;
      const rank = sorted.length > 1 ? ` (jour ${i + 1} sur ${sorted.length})` : "";
      entries.push({
        start: slot.start.getTime(),
        text: `${span(slot.start, slot.end)} : travaux${rank} — ${chantierText(chantiers.get(id))}`,
      });
    });
  }

  // Démarrage d'un chantier sans jour de travaux ce jour-là.
  for (const c of chantiers.values()) {
    if (!c.start_at) continue;
    const start = new Date(c.start_at);
    if (Number.isNaN(start.getTime()) || !inWindow(start, new Date(start.getTime() + 1))) continue;
    const day = parisDate(start);
    const covered = (slotsByChantier.get(c.chantier_id) ?? []).some(
      (s) => parisDate(s.start) === day,
    );
    if (covered) continue;
    entries.push({
      start: start.getTime(),
      text: `${dayFormat.format(start)}, ${timeFormat.format(start)} : démarrage des travaux — ${chantierText(c)}`,
    });
  }

  for (const b of input.blocked) {
    const first = new Date(b.starts_at);
    const duration = Date.parse(b.ends_at) - first.getTime();
    if (Number.isNaN(first.getTime()) || !(duration > 0)) continue;
    const what = [clean(b.label) ? `« ${clean(b.label)} »` : "", clean(b.place)]
      .filter(Boolean)
      .join(", ");
    const label = `créneau bloqué${what ? ` ${what}` : ""}`;
    const last = b.repeat_until ?? parisDate(first);
    // Chaque semaine à la même heure de Paris, jusqu'au dernier jour inclus.
    const skip = Math.max(0, Math.floor((from.getTime() - first.getTime()) / (7 * DAY_MS)) - 1);
    for (let k = skip; k <= skip + 3; k++) {
      const naive = new Date(first.getTime() + k * 7 * DAY_MS);
      const start = new Date(naive.getTime() + parisOffset(first) - parisOffset(naive));
      if (parisDate(start) > last || start.getTime() >= to.getTime()) break;
      if (b.skipped_dates?.includes(parisDate(start))) continue;
      const end = new Date(start.getTime() + duration);
      if (inWindow(start, end))
        entries.push({ start: start.getTime(), text: `${span(start, end)} : ${label}` });
    }
  }

  for (const a of input.absences) {
    if (a.ends_on < today || a.starts_on >= addDays(today, ASSISTANT_AGENDA_DAYS)) continue;
    const start = parisMidnight(a.starts_on);
    const end = parisMidnight(a.ends_on);
    const range =
      a.starts_on === a.ends_on
        ? dayFormat.format(start)
        : `du ${dayFormat.format(start)} au ${dayFormat.format(end)}`;
    entries.push({
      start: start.getTime(),
      text: `${range} : absence${clean(a.label) ? ` « ${clean(a.label)} »` : ""}`,
    });
  }

  if (entries.length === 0) return "";
  const lines = entries
    .sort((a, b) => a.start - b.start)
    .slice(0, MAX_LINES)
    .map((e) => `- ${e.text}`);
  if (entries.length > MAX_LINES) lines.push("- (et d'autres éléments : voir l'agenda)");
  return lines.join("\n");
}

/**
 * Bloc « agenda » du résumé de compte : le jour et l'heure de Paris (pour « demain », « jeudi »),
 * puis les lignes de `assistantAgendaText`, ou « rien de prévu ».
 */
export function assistantAgendaBlock(input: AssistantAgendaInput): string {
  const now = `${dayFormat.format(input.now)} ${parisDate(input.now).slice(0, 4)}, ${timeFormat.format(input.now)}`;
  const lines = assistantAgendaText(input);
  return [
    `Aujourd'hui : ${now} (heure de Paris).`,
    `Agenda d'aujourd'hui et des ${ASSISTANT_AGENDA_DAYS - 1} jours suivants${
      lines
        ? " :"
        : " : rien de prévu (ni visite, ni jour de travaux, ni créneau bloqué, ni absence)."
    }`,
    ...(lines ? [lines] : []),
  ].join("\n");
}
