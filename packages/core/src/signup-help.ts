import { DOCUMENT_HELP_VIDEO, type HelpVideoId } from "./onboarding-help";
import { guidePosition, isGuideStepKey, type GuideStepKey } from "./onboarding-guide";

/**
 * « Besoin d'aide ? » (F-338, ADR 0521) : l'artisan s'inscrit seul et demande un appel ou une visio
 * s'il bloque. Les créneaux et le délai annoncé viennent des horaires d'accueil, calculés par la
 * base (app.help_calendar) ; ici, ce qu'on en dit.
 */
export type HelpChannel = "telephone" | "visio";

export type HelpCalendar = {
  /** Fermeture du jour, si l'on peut encore appeler aujourd'hui ; sinon null. */
  todayUntil: string | null;
  /** Ouverture du prochain jour d'accueil. */
  nextOpening: string | null;
  slots: readonly string[];
  visioSlots: readonly string[];
};

export type HelpRequest = {
  channel: HelpChannel;
  step: GuideStepKey | null;
  phone: string | null;
  /** Heure convenue ; null : dès que possible. */
  at: string | null;
  /** Quand l'équipe doit appeler (« dès que possible » le soir : à la prochaine ouverture). */
  dueAt: string;
  /** L'équipe a appelé sans réponse : une autre heure à choisir. */
  missed: boolean;
  meetUrl: string | null;
};

const PARIS = "Europe/Paris";
const NBSP = "\u00a0";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: PARIS,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const clockFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: PARIS,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const weekdayFormat = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, weekday: "long" });

const parisDate = (at: Date) => dayFormat.format(at);

/** « 18 h », « 10 h 30 », à l'heure de Paris. */
export function clockLabel(iso: string): string {
  const [hour, minute] = clockFormat.format(new Date(iso)).split(":");
  const h = `${Number(hour)}${NBSP}h`;
  return minute === "00" ? h : `${h}${NBSP}${minute}`;
}

/** Jour d'un rendez-vous vu d'aujourd'hui : « aujourd'hui », « demain », « mercredi ». */
export function helpDay(iso: string, now: Date): "aujourd'hui" | "demain" | string {
  const day = parisDate(new Date(iso));
  if (day === parisDate(now)) return "aujourd'hui";
  if (day === parisDate(new Date(now.getTime() + 86_400_000))) return "demain";
  return weekdayFormat.format(new Date(iso));
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export type HelpDelay =
  /** On appelle dans la journée. */
  | { kind: "today"; until: string }
  /** Bureau fermé : au prochain jour d'accueil. */
  | { kind: "next"; from: string; tomorrow: boolean; morning: boolean; weekday: string };

/**
 * Délai annoncé pour « Dès que possible » : jamais plus tôt que ce que l'équipe peut tenir. Null si
 * l'accueil n'a aucun horaire (réglages vides) : on ne promet alors aucune date.
 */
export function helpDelay(calendar: HelpCalendar, now: Date): HelpDelay | null {
  if (calendar.todayUntil && new Date(calendar.todayUntil) > now) {
    return { kind: "today", until: clockLabel(calendar.todayUntil) };
  }
  if (!calendar.nextOpening) return null;
  return {
    kind: "next",
    from: clockLabel(calendar.nextOpening),
    tomorrow: helpDay(calendar.nextOpening, now) === "demain",
    morning: Number(clockFormat.format(new Date(calendar.nextOpening)).split(":")[0]) < 12,
    weekday: weekdayFormat.format(new Date(calendar.nextOpening)),
  };
}

export type HelpSlotDay = { day: string; label: string; slots: { at: string; label: string }[] };

/** Créneaux groupés par jour : « Aujourd'hui », « Mercredi », « Jeudi ». */
export function helpSlotDays(slots: readonly string[], now: Date): HelpSlotDay[] {
  const today = parisDate(now);
  const days: HelpSlotDay[] = [];
  for (const at of slots) {
    if (new Date(at) <= now) continue;
    const day = parisDate(new Date(at));
    let group = days.find((d) => d.day === day);
    if (!group) {
      const label = day === today ? "Aujourd'hui" : capital(weekdayFormat.format(new Date(at)));
      group = { day, label, slots: [] };
      days.push(group);
    }
    group.slots.push({ at, label: clockLabel(at) });
  }
  return days;
}

/** Heure convenue passée d'une heure, demande toujours ouverte : l'artisan en choisit une autre. */
export function helpExpired(request: HelpRequest | null, now: Date): boolean {
  if (!request?.at) return false;
  return now.getTime() - new Date(request.at).getTime() > 3_600_000;
}

/** La carte « Rejoindre la visio » : de 10 minutes avant l'heure à une heure après. */
export const VISIO_OPENS_MINUTES = 10;
export const VISIO_ENDS_MINUTES = 60;

/** Minutes avant la visio si elle commence bientôt ou est en cours ; sinon null. */
export function visioCountdown(request: HelpRequest | null, now: Date): number | null {
  if (!request || request.channel !== "visio" || !request.at || !request.meetUrl) return null;
  const minutes = Math.ceil((new Date(request.at).getTime() - now.getTime()) / 60_000);
  return minutes <= VISIO_OPENS_MINUTES && minutes > -VISIO_ENDS_MINUTES
    ? Math.max(0, minutes)
    : null;
}

/** Vidéo d'aide d'une étape du parcours, quand elle en a une. */
export const GUIDE_STEP_VIDEOS: Partial<Record<GuideStepKey, HelpVideoId>> = {
  entreprise: "v02-entreprise",
  metiers: "v03-metiers-zone",
  zone: "v03-metiers-zone",
  charte: "v04-charte",
  kbis: DOCUMENT_HELP_VIDEO.kbis,
  identite: DOCUMENT_HELP_VIDEO.identite,
  profil: "v10-profil",
  formule: "v12-formule",
  attestations: DOCUMENT_HELP_VIDEO.decennale,
  paiements: "v11-stripe",
};

// --- « À appeler » (équipe) ---------------------------------------------------------------------

/** Ce que la base dit de son inscription, pour la personne au bureau (app.help_card). */
export type HelpFacts = {
  steps: readonly { key: GuideStepKey; done: boolean }[];
  contract: string | null;
  attestations: readonly string[];
  stripeStarted: boolean;
  refused: readonly string[];
};

/** Étape à faire avec lui : celle où il a demandé de l'aide, sinon la première qui reste. */
export function helpStep(facts: HelpFacts, asked: GuideStepKey | null): GuideStepKey | null {
  if (asked && facts.steps.some((s) => s.key === asked)) return asked;
  return facts.steps.find((s) => !s.done)?.key ?? null;
}

/** « Étape 4 sur 6 », la même que celle que l'artisan voit sur son écran. */
export function helpPosition(facts: HelpFacts, step: GuideStepKey | null) {
  return step
    ? guidePosition(
        facts.steps.map((s) => ({ ...s, seconds: 0 })),
        step,
      )
    : null;
}

export type HelpStepState =
  | "faite"
  | "a_faire"
  | "refuse"
  | "contrat_ouvert"
  | "contrat_a_signer"
  | "contrat_signe"
  | "attestations"
  | "stripe_commence"
  | "pret";

/** Où il en est dans cette étape, en un mot clé (la phrase est dans les textes de l'interface). */
export function helpStepState(facts: HelpFacts, step: GuideStepKey | null): HelpStepState {
  if (!step) return "pret";
  if (facts.steps.find((s) => s.key === step)?.done) return "faite";
  if ((step === "kbis" || step === "identite") && facts.refused.includes(step)) return "refuse";
  if (step === "formule") {
    if (facts.contract === "brouillon") return "contrat_ouvert";
    if (facts.contract === "en_attente") return "contrat_a_signer";
    if (facts.contract === "signe") return "contrat_signe";
  }
  if (step === "attestations") return "attestations";
  if (step === "paiements" && facts.stripeStarted) return "stripe_commence";
  return "a_faire";
}

/** Une clé d'étape lue en base, ou null. */
export const helpStepKey = (value: unknown): GuideStepKey | null =>
  isGuideStepKey(value) ? value : null;

/** Une ligne attendue maintenant (à appeler), par opposition à une heure convenue à venir. */
export function helpIsDue(dueAt: string, now: Date): boolean {
  return new Date(dueAt).getTime() <= now.getTime() + 5 * 60_000;
}

export type HelpLater = { key: "une_heure" | "ce_soir" | "demain"; at: string };

/**
 * « Rappeler plus tard » : dans une heure, en fin de journée (une heure avant la fermeture), au
 * prochain jour d'accueil ; jamais une heure où le bureau est fermé.
 */
export function helpLaterChoices(calendar: HelpCalendar, now: Date): HelpLater[] {
  const choices: HelpLater[] = [];
  const until = calendar.todayUntil ? new Date(calendar.todayUntil).getTime() : 0;
  // À la dizaine de minutes : « 15 h 10 » plutôt que « 15 h 07 ».
  const hour = Math.ceil((now.getTime() + 3_600_000) / 600_000) * 600_000;
  if (hour < until) choices.push({ key: "une_heure", at: new Date(hour).toISOString() });
  const evening = until - 3_600_000;
  if (evening > hour + 1_800_000) {
    choices.push({ key: "ce_soir", at: new Date(evening).toISOString() });
  }
  if (calendar.nextOpening) choices.push({ key: "demain", at: calendar.nextOpening });
  return choices;
}

const CITY_LINKS = /^(à|au|aux|d|de|des|du|en|et|l|la|le|les|lès|sous|sur)$/;

/**
 * Commune du registre des entreprises, écrite en capitales (« CAGNES-SUR-MER ») : en casse
 * ordinaire, « Cagnes-sur-Mer ». Un nom déjà en minuscules est rendu tel quel.
 */
export function cityName(name: string): string {
  if (name !== name.toUpperCase()) return name;
  return name
    .toLowerCase()
    .split(/([\s'’-]+)/)
    .map((part, i) =>
      i > 0 && CITY_LINKS.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1),
    )
    .join("");
}
