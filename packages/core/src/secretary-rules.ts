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
 * Première phrase quand c'est fermé et que l'artisan veut qu'on l'annonce (F-279) : la fermeture
 * est dite dès le décroché (« … Ici Claire. Nous sommes fermés jusqu'à lundi huit heures, mais je
 * peux quand même vous aider. Que puis-je faire pour vous ? »), avant la question finale s'il y en a une,
 * sinon à la fin. Vrais appels du 12/12/2026 : annoncée par le modèle dans sa première réponse, elle
 * le poussait à prendre un message au lieu de proposer des créneaux. `closedText` : « fermé jusqu'à
 * … » (`closedUntilSpoken`), vide si c'est ouvert.
 */
export function secretaryGreetingWhenClosed(greeting: string, closedText: string): string {
  const closed = clean(closedText);
  if (!closed) return greeting;
  return beforeQuestion(
    greeting,
    `Nous sommes ${closed.replace(/^fermé(?=\s|$)/, "fermés")}, mais je peux quand même vous aider.`,
  );
}

/** Une phrase de plus, avant la question finale de la première phrase s'il y en a une. */
function beforeQuestion(greeting: string, sentence: string): string {
  const question = /^(.*[.!])\s+([^.!?]+\?)$/.exec(clean(greeting));
  return question
    ? `${question[1]} ${sentence} ${question[2]}`
    : `${clean(greeting)} ${sentence}`.trim();
}

/** Dit à chaque appelant dès la première phrase : l'échange est gardé par écrit (contrat, 3.7). */
export const SECRETARY_NOTED_SENTENCE = "Notre échange est noté par écrit.";

/**
 * Première phrase avec l'information de l'appelant (F-423) : elle précède la question finale, et ne
 * se répète pas si l'artisan l'a déjà écrite dans sa phrase.
 */
export function secretaryGreetingNoted(greeting: string): string {
  return /noté par écrit/i.test(greeting)
    ? greeting
    : beforeQuestion(greeting, SECRETARY_NOTED_SENTENCE);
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

/** Longueur maximale du nom prononcé (`secretary_settings.spoken_name`, F-279). */
export const SECRETARY_SPOKEN_NAME_MAX = 80;

/**
 * Signes lus de travers par la voix (F-279) : « & » devient « et », « + » « plus », « @ »
 * « arobase », « n° » « numéro » ; « / » (hors « 24/24 »), « _ », « | », « * », « # » et « ~ »
 * deviennent une espace. Pour un texte dit au téléphone, jamais pour un texte écrit (SMS).
 */
export function spokenSymbols(text: string | null | undefined): string {
  return clean(
    (text ?? "")
      .replace(/\s*&\s*/g, " et ")
      .replace(/\s*\+\s*/g, " plus ")
      .replace(/\s*@\s*/g, " arobase ")
      .replace(/\bn°\s*/gi, "numéro ")
      .replace(/(?<!\d)\/|\/(?!\d)/g, " ")
      .replace(/[_|*#~\\]/g, " "),
  );
}

/**
 * Nom de l'entreprise dit par la secrétaire (variable `{{entreprise}}`, F-279) : le « nom
 * prononcé » de l'artisan s'il en a écrit un (« Marketti Plâtrerie et Clim »), sinon le nom affiché
 * sans les signes que la voix lit mal (« Marchetti Plâtrerie & Clim » → « … Plâtrerie et Clim »).
 */
export function spokenCompanyName(
  company: string | null | undefined,
  spokenName?: string | null,
): string {
  const spoken = spokenSymbols(spokenName).slice(0, SECRETARY_SPOKEN_NAME_MAX).trim();
  return spoken || spokenSymbols(company);
}

/**
 * Réponse des outils de rendez-vous quand la secrétaire n'en prend pas (réglage coupé ou plus de
 * minutes, F-279) : sans raison à répéter, car le modèle la disait au client (« je ne peux pas
 * prendre de rendez-vous directement »).
 */
export const SECRETARY_NO_BOOKING_RESULT =
  "Pas de créneau à proposer : prends un message. Ne dis pas pourquoi et ne dis pas que tu ne peux pas prendre de rendez-vous : dis seulement que tu transmets la demande et que l'artisan rappellera pour convenir d'un passage.";

/**
 * Conduite à tenir quand la personne veut qu'on passe chez elle (F-437), lue dans la consigne. Une
 * seule des deux règles : devant les deux, le modèle ouvrait l'agenda même quand il est fermé.
 */
export function secretaryVisitRule(booking: boolean): string {
  return booking
    ? "Tu réserves dans l'agenda de l'artisan à toute heure, même quand l'entreprise est fermée. Propose d'abord un rendez-vous, que ce soit pressé ou non pour la personne (hors vraie urgence) : ta réponse appelle secretaire_creneaux tout de suite, sans demander si elle veut un rendez-vous, avant de demander le nom ou le numéro. N'annonce jamais un rappel « pour convenir d'un passage » sans l'avoir appelé. Si elle a dit un jour ou un moment, passe ses mots exacts dans souhait, sans calculer de date. Propose les créneaux un par un, avec les mots exacts de l'outil. Si aucun ne va, demande quel jour l'arrange et rappelle secretaire_creneaux avec sa réponse dans souhait. Quand elle en choisit un, demande son nom s'il manque, puis l'adresse où passer (numéro, rue et commune) si elle ne l'a pas donnée, puis son numéro (voir LES NUMÉROS), et appelle secretaire_reserver avec le code exact du créneau. Si elle ne veut pas donner son adresse, n'insiste pas : réserve quand même. Si rien ne convient après deux recherches, ou si elle préfère d'abord parler à l'artisan, prends un message."
    : "Dis que tu transmets sa demande et que l'artisan la rappellera pour convenir d'un passage, et prends un message (point 5), même si elle demande un rendez-vous. Ne parle pas d'agenda, de disponibilités ni de créneaux, et n'appelle pas les outils de rendez-vous.";
}

/** Phrase de la réponse d'outil qui fait annoncer le SMS de confirmation au client. */
export const SECRETARY_CALLER_SMS_NOTE = "Dis-lui qu'il va recevoir un SMS de confirmation.";
const NO_SMS_NOTE = "Ne parle pas de SMS.";

/**
 * Réponse de secretaire_message et secretaire_reserver lue par le modèle (F-279). Le SMS de
 * confirmation n'est annoncé que s'il est vraiment parti (réservé en base, fournisseur configuré,
 * envoi accepté) ; sinon la réponse interdit d'en parler. L'artisan reçoit le message dans son
 * application (notification `secretaire_message`), jamais « par SMS ».
 */
export function secretarySavedResult(input: {
  kind: "message" | "rendez_vous";
  /** Créneau réservé, dit en toutes lettres (rendez-vous). */
  when?: string;
  callerSms: boolean;
  /** « En ce moment » (F-424), à rappeler au client qui attend d'être rappelé. */
  notice?: string | null;
}): string {
  const sms = input.callerSms ? SECRETARY_CALLER_SMS_NOTE : NO_SMS_NOTE;
  if (input.kind === "rendez_vous") {
    return `Rendez-vous réservé le ${input.when ?? ""}. L'artisan est prévenu dans son application. Résume-le au client. ${sms}`;
  }
  const notice = clean(input.notice);
  const now = notice
    ? ` L'artisan a laissé cette consigne pour les jours-ci : « ${notice} ». Si elle touche le rappel ou la demande, dis-la au client.`
    : "";
  return `Message transmis : l'artisan le reçoit tout de suite dans son application. Dis au client qu'il sera rappelé, sans promettre d'heure.${now} ${sms}`;
}

/**
 * Réponse de secretaire_urgence quand l'appel n'est pas passé à l'artisan (F-279) : « par SMS »
 * seulement si le SMS d'urgence est vraiment parti, SMS au client seulement s'il est parti.
 */
export function secretaryUrgentResult(input: { artisanSms: boolean; callerSms: boolean }): string {
  const how = input.artisanSms ? " dans son application et par SMS" : " dans son application";
  const sms = input.callerSms ? SECRETARY_CALLER_SMS_NOTE : NO_SMS_NOTE;
  return `Message urgent transmis : l'artisan le reçoit tout de suite${how}. Dis au client que l'artisan est prévenu, sans promettre d'heure de rappel. ${sms}`;
}

/**
 * Lieu d'une visite : l'adresse et la commune, sans répéter la commune si l'adresse la dit déjà ;
 * la commune seule sinon (même règle que `app.secretary_place`). Au plus 120 caractères.
 */
export function secretaryPlace(
  address: string | null | undefined,
  city: string | null | undefined,
): string | null {
  const a = clean(address);
  const c = clean(city);
  const parts = [a, a.toLowerCase().includes(c.toLowerCase()) ? "" : c].filter(Boolean);
  return parts.join(", ").slice(0, 120).trim() || null;
}

/** Portable français (06 ou 07), seul à recevoir un SMS. */
export function isFrenchMobile(phone: string | null | undefined): boolean {
  return typeof phone === "string" && /^\+33[67]\d{8}$/.test(phone);
}

/** La nuit, de 22 h à 7 h heure de Paris (même règle que `app.secretary_night`). */
export function secretaryNight(at: Date): boolean {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Paris",
      hourCycle: "h23",
      hour: "2-digit",
    }).format(at),
  );
  return hour >= 22 || hour < 7;
}

/**
 * Numéro où passer une urgence : le portable choisi, sinon la ligne renvoyée. Aucun si le réglage
 * est coupé, la nuit (F-423 : l'artisan est prévenu sans que son téléphone sonne, sauf s'il demande
 * les urgences la nuit), si c'est le numéro de l'appelant, ou si c'est la ligne renvoyée en permanence (l'appel
 * reviendrait aussitôt à la secrétaire).
 */
export function secretaryUrgentDestination(input: {
  enabled: boolean;
  urgentPhone: string | null;
  forwardLine: string | null;
  forwardMode: "sans_reponse" | "toujours" | null;
  caller: string | null;
  /** L'appel arrive la nuit (`secretaryNight`). */
  night?: boolean;
  /** Réglage « me passer les urgences la nuit ». */
  atNight?: boolean;
}): string | null {
  if (!input.enabled || (input.night && !input.atNight)) return null;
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

/** Lettres absentes de l'alphabet GSM et leur remplaçante. */
const SMS_LETTERS: Record<string, string> = {
  â: "a",
  ê: "e",
  ë: "e",
  î: "i",
  ï: "i",
  ô: "o",
  û: "u",
  ç: "c",
  œ: "oe",
  Â: "A",
  À: "A",
  È: "E",
  Ê: "E",
  Î: "I",
  Ô: "O",
  Û: "U",
  Œ: "Oe",
  "’": "'",
  "…": "...",
  "–": "-",
  "—": "-",
};

/**
 * Texte ramené à l'alphabet des SMS (F-423) : une seule lettre qui n'y est pas (ê, ç, û, « … ») et
 * le message passe de 160 à 70 caractères, donc à deux ou trois SMS. É, è, à, ù et é y sont.
 */
export function smsAlphabet(text: string): string {
  return text
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/«\s*/g, '"')
    .replace(/\s*»/g, '"')
    .replace(/[âêëîïôûçœÂÀÈÊÎÔÛŒ’…–—]/g, (c) => SMS_LETTERS[c] ?? c);
}

const companyName = (company: string) => clean(company).slice(0, 40).trim() || "Votre artisan";

/**
 * SMS de confirmation au client après un message ou un rendez-vous, au nom de l'entreprise. Le
 * rendez-vous dit aussi où et quel numéro appeler en cas de contretemps (F-423) ; l'adresse, puis
 * le numéro, sont retirés s'ils ne tiennent pas en un SMS. Jamais le motif de l'appel.
 * TODO(legal) : SMS de service sans mention STOP, envoyé tout de suite, même le soir.
 */
export function secretaryCallerSms(input: {
  company: string;
  /** « deplace » et « annule » : rendez-vous changé par le client au téléphone (F-425). */
  kind: "message" | "rendez_vous" | "deplace" | "annule";
  at?: Date | null;
  /** Lieu de la visite (« 12 rue de la Paix, Nice »). */
  place?: string | null;
  /** Ligne de l'artisan, celle que le client a appelée (E.164). */
  phone?: string | null;
}): string {
  const name = smsAlphabet(companyName(input.company));
  if (input.kind !== "message" && input.at) {
    const when = smsAlphabet(shortParisDate(input.at));
    if (input.kind === "annule") {
      return shortest(`${name} : votre RDV du ${when} est annulé`, {
        call: input.phone ? ` Pour en reprendre un : ${displayPhone(input.phone)}.` : "",
      });
    }
    return shortest(`${name} : RDV ${input.kind === "deplace" ? "déplacé au" : "noté"} ${when}`, {
      place: input.place,
      call: input.phone ? ` Un contretemps ? Appelez le ${displayPhone(input.phone)}.` : "",
    });
  }
  return `${name} : votre message est bien transmis, nous vous rappellerons.`;
}

/** Le SMS le plus complet qui tient en un seul : avec le lieu et le numéro, sinon sans. */
function shortest(head: string, extra: { place?: string | null; call: string }): string {
  const place = smsAlphabet(clean(extra.place));
  const options = [
    place ? `${head}, ${place}.${extra.call}` : "",
    `${head}.${extra.call}`,
    `${head}.`,
  ];
  return options.find((o) => o && o.length <= SECRETARY_SMS_MAX) ?? `${head}.`;
}

/**
 * Rappel envoyé la veille au client qui a pris rendez-vous par téléphone (F-425), au nom de
 * l'entreprise, avec le numéro où prévenir : la secrétaire déplace ou annule elle-même.
 */
export function secretaryReminderSms(input: {
  company: string;
  at: Date;
  place?: string | null;
  phone?: string | null;
}): string {
  return shortest(
    `${smsAlphabet(companyName(input.company))} : rappel, RDV demain ${smsAlphabet(shortParisDate(input.at))}`,
    {
      place: input.place,
      call: input.phone ? ` Un empêchement ? Appelez le ${displayPhone(input.phone)}.` : "",
    },
  );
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
  const who = [clean(input.name), clean(input.city)].filter(Boolean).join(", ");
  const head = smsAlphabet(`Urgence : ${who}, `);
  const tail = input.phone
    ? ` - rappelez au ${displayPhone(input.phone)}`
    : " - numéro masqué, voir l'appli";
  const room = SECRETARY_SMS_MAX - head.length - tail.length;
  let reason = smsAlphabet(clean(input.reason));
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

/**
 * Consignes lues pendant l'appel (F-424) : celles de tous les jours, puis « En ce moment » avec sa
 * date de fin. La base ne rend plus « En ce moment » une fois la date passée.
 */
export function secretaryInstructions(input: {
  instructions?: string | null;
  notice?: string | null;
  /** AAAA-MM-JJ, compris. */
  until?: string | null;
}): string {
  const always = clean(input.instructions);
  const notice = clean(input.notice);
  if (!notice) return always;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(input.until ?? "")
    ? new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" })
        .format(new Date(`${input.until}T00:00:00Z`))
        .replace(/^1 /, "1er ")
    : "";
  return [always, `En ce moment${day ? `, jusqu'au ${day} inclus` : ""} : ${notice}`]
    .filter(Boolean)
    .join(" ");
}
