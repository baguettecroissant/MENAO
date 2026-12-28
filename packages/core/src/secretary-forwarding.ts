/**
 * « Brancher ma ligne » (F-275, ADR 0471) : l'artisan renvoie sa ligne vers un numéro MENAO en
 * composant un code de renvoi d'appel (norme GSM, Orange, SFR, Bouygues et Free), puis MENAO
 * vérifie le branchement par un court appel sortant vers sa ligne : si le renvoi marche, l'appel
 * revient sur le numéro MENAO et la ligne est marquée vérifiée par le serveur.
 *
 * Ici : codes d'activation et d'annulation, lien `tel:` (« # » encodé), choix du numéro MENAO à
 * composer, lecture de `my_secretary_line()`, état de la ligne et issue de la vérification, corps
 * de l'appel de vérification (API Vapi `POST /call`).
 *
 * Fichier autonome (aucun import) : il est aussi lu par l'Edge Function secretary-line-check
 * (Deno).
 */

const E164 = /^\+[1-9]\d{7,14}$/;

/** Quand la secrétaire décroche : si l'artisan ne répond pas (conseillé), ou tout le temps. */
export const FORWARD_MODES = ["sans_reponse", "toujours"] as const;
export type ForwardMode = (typeof FORWARD_MODES)[number];

export function isForwardMode(value: unknown): value is ForwardMode {
  return value === "sans_reponse" || value === "toujours";
}

/** Numéro français au format national (« 0970… ») ; autre pays : gardé en « +… ». */
export function nationalNumber(e164: string): string {
  return e164.startsWith("+33") && e164.length === 12 ? `0${e164.slice(3)}` : e164;
}

/** Lien `tel:` d'un code : « # » doit être encodé `%23` (RFC 3966), « * » et « + » restent. */
export function telHref(code: string): string {
  return `tel:${code.replace(/#/g, "%23")}`;
}

export type ForwardingCodes = {
  /** Code à composer pour brancher la ligne. */
  activation: string;
  /** Code à composer pour la débrancher. */
  deactivation: string;
  activationHref: string;
  deactivationHref: string;
};

/**
 * Sonnerie avant le renvoi, « Quand je ne décroche pas » (F-450) : 15 s. À 20 s, la messagerie de
 * l'opérateur prenait l'appel avant Manon. Les réseaux n'acceptent que des paliers de 5 s, de 5 à 30.
 */
export const FORWARD_AFTER_SECONDS = 15;

/**
 * Codes de renvoi vers le numéro MENAO `target` (E.164) :
 * - `sans_reponse` : renvoi sur non-réponse (15 s), occupation et injoignabilité,
 *   `**004*numéro**15#`, annulé par `##004#` ;
 * - `toujours` : renvoi inconditionnel, `**21*numéro#`, annulé par `##21#`.
 * Null si le numéro ou le mode est invalide.
 */
export function forwardingCodes(target: string, mode: ForwardMode): ForwardingCodes | null {
  if (!E164.test(target) || !isForwardMode(mode)) return null;
  const number = nationalNumber(target);
  const activation =
    mode === "sans_reponse" ? `**004*${number}**${FORWARD_AFTER_SECONDS}#` : `**21*${number}#`;
  const deactivation = mode === "sans_reponse" ? "##004#" : "##21#";
  return {
    activation,
    deactivation,
    activationHref: telHref(activation),
    deactivationHref: telHref(deactivation),
  };
}

export type SecretaryTargetNumber = {
  e164: string;
  kind: "partage" | "dedie";
  artisanId: string | null;
  active: boolean;
};

/**
 * Numéro MENAO vers lequel l'artisan renvoie sa ligne : son numéro dédié actif s'il en a un,
 * sinon le premier numéro partagé actif (dans l'ordre donné, celui d'enregistrement). La base
 * applique la même règle (`app.secretary_target_number`).
 */
export function pickSecretaryTarget(
  numbers: readonly SecretaryTargetNumber[],
  artisanId: string,
): string | null {
  const own = numbers.find((n) => n.active && n.kind === "dedie" && n.artisanId === artisanId);
  if (own) return own.e164;
  return numbers.find((n) => n.active && n.kind === "partage")?.e164 ?? null;
}

/** Ligne de la secrétaire, telle que la rend `my_secretary_line()`. */
export type SecretaryLine = {
  /** Ligne renvoyée par l'artisan (E.164), null tant qu'elle n'est pas branchée. */
  line: string | null;
  mode: ForwardMode | null;
  /** Numéro MENAO à composer dans le code de renvoi. */
  target: string | null;
  /** Dernier appel arrivé par le renvoi depuis cette ligne (ISO). */
  verifiedAt: string | null;
  paused: boolean;
};

const str = (value: unknown, max = 100): string | null =>
  typeof value === "string" && value.length > 0 && value.length <= max ? value : null;

export function parseSecretaryLine(value: unknown): SecretaryLine {
  const v =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const line = str(v.ligne);
  const target = str(v.numero);
  return {
    line: line && E164.test(line) ? line : null,
    mode: isForwardMode(v.mode) ? v.mode : null,
    target: target && E164.test(target) ? target : null,
    verifiedAt: str(v.verifiee_le),
    paused: v.en_pause === true,
  };
}

export type SecretaryLineState = "non_branchee" | "attente" | "verifiee";

export function secretaryLineState(line: SecretaryLine): SecretaryLineState {
  if (!line.line || !line.mode) return "non_branchee";
  return line.verifiedAt ? "verifiee" : "attente";
}

/** Vérification : 3 par heure et par artisan, écran relu toutes les 2,5 s pendant 60 s. */
export const SECRETARY_CHECK = {
  perHour: 3,
  pollMs: 2_500,
  timeoutMs: 60_000,
  /** Durée maximale de l'appel sortant (le renvoi « sans réponse » attend 15 s). */
  maxCallSeconds: 45,
  /** Marge pour les horloges du téléphone et du serveur. */
  skewMs: 5_000,
} as const;

/**
 * Issue d'une vérification lancée à `startedAt` : « branchee » quand un appel est arrivé par le
 * renvoi depuis le lancement, « echec » après le délai (ou ligne débranchée entre-temps),
 * sinon « attente ».
 */
export function lineCheckOutcome(
  line: SecretaryLine,
  startedAt: Date,
  now: Date,
): "branchee" | "attente" | "echec" {
  if (!line.line) return "echec";
  const verified = line.verifiedAt ? Date.parse(line.verifiedAt) : Number.NaN;
  if (Number.isFinite(verified) && verified >= startedAt.getTime() - SECRETARY_CHECK.skewMs) {
    return "branchee";
  }
  return now.getTime() - startedAt.getTime() >= SECRETARY_CHECK.timeoutMs ? "echec" : "attente";
}

/** Phrase lue quand l'appel de vérification revient sur le numéro MENAO par le renvoi. */
export const SECRETARY_CHECK_INBOUND_MESSAGE = "Votre ligne est bien branchée. Au revoir.";

/**
 * Corps de l'appel de vérification (`POST https://api.vapi.ai/call`, schéma `CreateCallDTO`) :
 * depuis le numéro MENAO (`phoneNumberId`) vers la ligne de l'artisan, avec une assistante
 * transitoire qui dit une phrase et raccroche (`endCallPhrases`), sans aucun message envoyé au
 * serveur (`serverMessages` vide : pas de minutes comptées, pas de journal).
 */
export function secretaryCheckCallBody(input: { phoneNumberId: string; line: string }) {
  const firstMessage =
    "Bonjour, ici MENAO. Ceci est un appel de vérification de votre ligne. Au revoir.";
  return {
    phoneNumberId: input.phoneNumberId,
    customer: { number: input.line },
    assistant: {
      name: "Vérification de ligne",
      firstMessage,
      firstMessageMode: "assistant-speaks-first",
      model: {
        provider: "openai",
        model: "gpt-4o-mini",
        messages: [{ role: "system", content: "Dis seulement « Au revoir. » puis raccroche." }],
      },
      endCallPhrases: ["au revoir"],
      maxDurationSeconds: SECRETARY_CHECK.maxCallSeconds,
      voicemailDetection: "off",
      backgroundSound: "off",
      serverMessages: [] as string[],
    },
  };
}
