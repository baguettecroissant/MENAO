/**
 * Réglages de la secrétaire sur la ligne de l'artisan, lot 4 (F-277, ADR 0473) : phrase d'accueil,
 * urgences passées à l'artisan, SMS de confirmation au client et SMS d'urgence à l'artisan.
 *
 * Ici : la phrase d'accueil (choisie par l'artisan, sinon celle par défaut), le numéro où passer
 * une urgence (la base applique la même règle dans `voice_secretary_transfer_prepare`), les textes
 * des SMS et la phrase dite à l'artisan avant de lui passer l'appel. L'ouverture (ouvert ou fermé)
 * est dans voice-assistant.ts, avec les autres calculs d'heure de Paris.
 *
 * Fichier autonome (aucun import) : il est aussi lu par l'Edge Function voice-assistant (Deno).
 */

/** Longueur maximale de la phrase d'accueil (`secretary_settings.greeting`). */
export const SECRETARY_GREETING_MAX = 200;

/** Un SMS (alphabet GSM) : 160 caractères. */
export const SECRETARY_SMS_MAX = 160;

/**
 * Fenêtre de l'anti-boucle : un appel revenu par le renvoi de la ligne de l'artisan dans les 90 s
 * qui suivent un transfert d'urgence vient de ce transfert (même règle en base).
 */
export const SECRETARY_TRANSFER_LOOP_SECONDS = 90;

const clean = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").trim();

/** « Plomberie Ludovic, bonjour ! Ici Claire. Que puis-je faire pour vous ? » */
export function defaultSecretaryGreeting(company: string, voiceName: string): string {
  const name = clean(company);
  const hello = name ? `${name}, bonjour !` : "Bonjour !";
  return `${hello} Ici ${clean(voiceName)}. Que puis-je faire pour vous ?`;
}

/** Première phrase dite au téléphone : celle de l'artisan, sinon la phrase par défaut. */
export function secretaryGreeting(
  custom: string | null | undefined,
  company: string,
  voiceName: string,
): string {
  const text = clean(custom).slice(0, SECRETARY_GREETING_MAX).trim();
  return text || defaultSecretaryGreeting(company, voiceName);
}

/**
 * Phrase à enregistrer : null si elle est vide ou identique à la phrase par défaut (elle suit alors
 * le nom de l'entreprise et la voix choisie).
 */
export function secretaryGreetingToSave(
  text: string | null | undefined,
  company: string,
  voiceName: string,
): string | null {
  const value = clean(text).slice(0, SECRETARY_GREETING_MAX).trim();
  if (!value || value === defaultSecretaryGreeting(company, voiceName)) return null;
  return value;
}

/** Portable français (06 ou 07), seul à recevoir un SMS. */
export function isFrenchMobile(phone: string | null | undefined): boolean {
  return typeof phone === "string" && /^\+33[67]\d{8}$/.test(phone);
}

/**
 * Numéro où passer une urgence : le portable choisi, sinon la ligne renvoyée. Aucun si le réglage
 * est coupé, si c'est le numéro de l'appelant, ou si c'est la ligne renvoyée en permanence (l'appel
 * reviendrait aussitôt à la secrétaire).
 */
export function secretaryUrgentDestination(input: {
  enabled: boolean;
  urgentPhone: string | null;
  forwardLine: string | null;
  forwardMode: "sans_reponse" | "toujours" | null;
  caller: string | null;
}): string | null {
  if (!input.enabled) return null;
  const destination = input.urgentPhone ?? input.forwardLine;
  if (!destination || destination === input.caller) return null;
  if (destination === input.forwardLine && input.forwardMode === "toujours") return null;
  return destination;
}

const MONTHS_SHORT = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** « jeudi 17 déc. à 14 h », « mardi 1er déc. à 9 h 30 » (heure de Paris). */
function shortParisDate(at: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Paris",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? "";
  const minutes = parts.minute === "00" ? "" : ` ${parts.minute}`;
  return `${weekday} ${day === 1 ? "1er" : day} ${MONTHS_SHORT[month - 1]} à ${Number(parts.hour)} h${minutes}`;
}

const companyName = (company: string) => clean(company).slice(0, 40).trim() || "Votre artisan";

/**
 * SMS de confirmation au client après un message ou un rendez-vous, au nom de l'entreprise.
 * TODO(legal) : SMS de service sans mention STOP, envoyé tout de suite, même le soir.
 */
export function secretaryCallerSms(input: {
  company: string;
  kind: "message" | "rendez_vous";
  at?: Date | null;
}): string {
  const name = companyName(input.company);
  if (input.kind === "rendez_vous" && input.at) {
    return `${name} : RDV confirmé ${shortParisDate(input.at)}.`;
  }
  return `${name} : c'est noté, nous vous rappelons rapidement.`;
}

const displayPhone = (e164: string) =>
  e164.replace(/^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, "0$1 $2 $3 $4 $5");

/**
 * SMS d'urgence à l'artisan quand l'appel ne lui a pas été passé : qui, où, quoi et le numéro à
 * rappeler ; le motif est raccourci pour tenir en un SMS.
 */
export function secretaryUrgentSms(input: {
  name: string;
  city: string | null;
  reason: string;
  phone: string | null;
}): string {
  const head = ["Urgence :", [clean(input.name), clean(input.city)].filter(Boolean).join(", ")]
    .join(" ")
    .concat(", ");
  const tail = input.phone
    ? ` - rappelez au ${displayPhone(input.phone)}`
    : " - numéro masqué, voir l'appli";
  const room = SECRETARY_SMS_MAX - head.length - tail.length;
  let reason = clean(input.reason);
  // « ... » plutôt que « … », absent de l'alphabet GSM (le SMS passerait à 70 caractères).
  if (reason.length > room) reason = `${reason.slice(0, Math.max(room - 3, 0)).trimEnd()}...`;
  return `${head}${reason}${tail}`.slice(0, SECRETARY_SMS_MAX);
}

/** Phrase dite à l'artisan quand il décroche, avant de lui passer le client (transfert d'urgence). */
export function secretaryTransferBrief(input: {
  name: string;
  city: string | null;
  reason: string;
}): string {
  const city = clean(input.city);
  const who = `${clean(input.name)}${city ? `, à ${city}` : ""}`;
  return `Bonjour, ici votre secrétaire. Urgence de ${who} : ${clean(input.reason).slice(0, 160)}. Je vous passe l'appel.`;
}

/**
 * Phrase dite au client quand l'artisan n'a pas décroché (plan de repli du transfert) : la
 * secrétaire reprend l'appel ; le message urgent est déjà enregistré, elle prévient l'artisan par
 * SMS (outil secretaire_prevenir).
 */
export const SECRETARY_TRANSFER_FALLBACK =
  "Il n'a pas pu décrocher. J'ai bien noté votre message et je le préviens tout de suite.";

/**
 * Réponse à l'appel revenu par le renvoi de l'artisan pendant un transfert d'urgence (anti-boucle) :
 * une phrase de messagerie, pour que l'assistant du transfert l'annule et que la secrétaire reprenne
 * le client.
 */
export const SECRETARY_TRANSFER_LOOP_MESSAGE =
  "Messagerie. Votre correspondant n'est pas disponible. Au revoir.";

/** Transfert d'urgence vu de la fiche d'un appel (F-276) : passé, manqué ou en cours. */
export type SecretaryRelayTransfer = "abouti" | "echec" | "en_cours";
/** SMS de la secrétaire vu de la fiche d'un appel. */
export type SecretaryRelaySms = "envoye" | "echec" | "en_cours";

/**
 * Lignes « Transfert vers vous » et « SMS au client » de la fiche d'un appel, lues dans la réponse
 * de `secretary_call_relay` ; null quand il n'y a rien à montrer.
 */
export function parseSecretaryRelay(raw: unknown): {
  transfer: SecretaryRelayTransfer | null;
  callerSms: SecretaryRelaySms | null;
  urgentSms: SecretaryRelaySms | null;
} {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const sms = (v: unknown): SecretaryRelaySms | null =>
    v === "envoye" || v === "echec" || v === "en_cours" ? v : null;
  const t = r.transfert;
  return {
    transfer:
      t === "abouti" || t === "echec" ? t : t === "prevu" || t === "lance" ? "en_cours" : null,
    callerSms: sms(r.sms_appelant),
    urgentSms: sms(r.sms_artisan),
  };
}
