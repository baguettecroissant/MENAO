/**
 * Secrétaire sur la ligne de l'artisan (F-274, ADR 0470). L'artisan renvoie sa ligne vers un
 * numéro MENAO (renvoi conditionnel « **004*numéro** »). L'appel arrive chez Vapi, qui demande à
 * notre serveur quelle assistante répond (« assistant-request ») : on retrouve l'artisan par le
 * numéro d'origine du renvoi (sa ligne), sinon par le numéro appelé s'il lui est dédié.
 *
 * Ici : numéros au format E.164, numéro de l'appelant lu à voix haute, lecture défensive des
 * messages de Vapi (appelant, numéro d'origine), règle de résolution de l'artisan (la base
 * applique la même dans `voice_secretary_resolve`), et phrases lues quand la secrétaire ne prend
 * pas l'appel.
 *
 * Fichier autonome (aucun import) : il est aussi lu par l'Edge Function voice-assistant (Deno).
 */

const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Numéro au format E.164 : numéro français à dix chiffres (06…, 04…), avec indicatif (+33, 0033,
 * 33, « +33 (0)6… »), espaces, points ou tirets ; autre numéro international écrit avec « + ».
 * Null sinon.
 */
export function phoneToE164(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim().replace(/\(0\)/g, "");
  const plus = raw.startsWith("+");
  const digits = raw.replace(/\D/g, "");
  let e164: string;
  if (!plus && /^0[1-9]\d{8}$/.test(digits)) e164 = `+33${digits.slice(1)}`;
  else if (!plus && /^0033[1-9]\d{8}$/.test(digits)) e164 = `+${digits.slice(2)}`;
  else if (!plus && /^33[1-9]\d{8}$/.test(digits)) e164 = `+${digits}`;
  else if (plus) e164 = `+${digits}`;
  else return null;
  if (e164.startsWith("+33") && e164.length !== 12) return null;
  return E164.test(e164) ? e164 : null;
}

// Numéros que Twilio donne quand l'appelant est masqué, restreint ou inconnu.
const MASKED = new Set(["+266696687", "+7378742833", "+2562533", "+8656696"]);

const UNITS = [
  "zéro",
  "un",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
  "onze",
  "douze",
  "treize",
  "quatorze",
  "quinze",
  "seize",
];
const TENS: Record<number, string> = {
  20: "vingt",
  30: "trente",
  40: "quarante",
  50: "cinquante",
  60: "soixante",
};

function pairWords(n: number): string {
  if (n <= 16) return UNITS[n] as string;
  if (n < 20) return `dix-${UNITS[n - 10]}`;
  if (n < 70) {
    const tens = Math.floor(n / 10) * 10;
    const unit = n % 10;
    if (unit === 0) return TENS[tens] as string;
    return unit === 1 ? `${TENS[tens]} et un` : `${TENS[tens]}-${UNITS[unit]}`;
  }
  if (n < 80) return n === 71 ? "soixante et onze" : `soixante-${pairWords(n - 60)}`;
  return n === 80 ? "quatre-vingts" : `quatre-vingt-${pairWords(n - 80)}`;
}

/**
 * Numéro de l'appelant tel que la secrétaire le relit (« Je vous rappelle bien au … ? ») : numéro
 * français en cinq paires en toutes lettres (« zéro six, douze, … ») ; autre numéro chiffre par
 * chiffre. Vide si le numéro est masqué ou illisible.
 */
export function callerPhoneSpoken(value: unknown): string {
  const e164 = phoneToE164(value);
  if (!e164 || MASKED.has(e164)) return "";
  if (e164.startsWith("+33")) {
    const national = `0${e164.slice(3)}`;
    return (national.match(/\d{2}/g) ?? [])
      .map((pair) =>
        pair.startsWith("0") ? `zéro ${UNITS[Number(pair[1])]}` : pairWords(Number(pair)),
      )
      .join(", ");
  }
  return [
    "plus",
    ...e164
      .slice(1)
      .split("")
      .map((d) => UNITS[Number(d)] as string),
  ].join(", ");
}

/**
 * Numéro de l'appelant tel que la secrétaire le relit mot pour mot (F-279) : numéro français en
 * cinq paires de chiffres (« 07 82 99 75 02 »), que le modèle recopie sans le recomposer (en toutes
 * lettres, il le reconvertissait parfois de travers : « 07 422 42 19 75 02 ») ; autre numéro
 * chiffre par chiffre en toutes lettres, comme `callerPhoneSpoken`. Vide si masqué ou illisible.
 */
export function callerPhonePairs(value: unknown): string {
  const e164 = phoneToE164(value);
  if (!e164 || MASKED.has(e164)) return "";
  if (!e164.startsWith("+33")) return callerPhoneSpoken(e164);
  return (`0${e164.slice(3)}`.match(/\d{2}/g) ?? []).join(" ");
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/**
 * Numéro de l'appelant d'un message de Vapi (`call.customer.number`, sinon `customer.number`), au
 * format E.164 ; null s'il est masqué ou absent. Le message vient de Vapi, authentifié par le
 * secret du serveur : ce numéro est fiable (contrairement aux variables de l'appel).
 */
export function callerPhoneFromVapi(message: unknown): string | null {
  const m = record(message);
  const number = record(record(m.call).customer).number ?? record(m.customer).number;
  const e164 = phoneToE164(number);
  return e164 && !MASKED.has(e164) ? e164 : null;
}

/** Numéro dans un en-tête SIP (« <sip:+33493…@hote>;reason=… », « tel:+33… »), sinon la valeur. */
function headerPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const uri = /(?:sip|tel):([^@;>\s]+)/i.exec(value);
  return phoneToE164(uri ? uri[1] : value);
}

/**
 * Numéro d'origine d'un appel renvoyé (la ligne de l'artisan). Vapi l'expose pour un numéro Twilio
 * dans `call.transport.forwardedFrom` (schéma `TwilioTransport` de l'API Vapi). Repli, sans
 * planter : `ForwardedFrom` ou en-tête SIP `Diversion` s'ils apparaissent dans
 * `call.phoneCallProviderDetails` (champ non documenté, lu au cas où). Null sinon.
 */
export function forwardedFromVapi(message: unknown): string | null {
  const call = record(record(message).call);
  const transport = record(call.transport);
  const fromTransport = phoneToE164(transport.forwardedFrom);
  if (fromTransport) return fromTransport;
  const details = record(call.phoneCallProviderDetails);
  const direct = phoneToE164(details.ForwardedFrom ?? details.forwardedFrom);
  if (direct) return direct;
  const headers = record(record(details.sip).headers ?? details.headers);
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === "diversion" || name.toLowerCase() === "history-info") {
      const phone = headerPhone(Array.isArray(value) ? value[0] : value);
      if (phone) return phone;
    }
  }
  return null;
}

/**
 * Numéro MENAO appelé : `phoneNumber.number` du message (numéro importé dans Vapi), sinon
 * `call.phoneNumber.number`. Null s'il manque (repli sur `call.phoneNumberId`, voir
 * `vapiPhoneNumberId`).
 */
export function calledNumberFromVapi(message: unknown): string | null {
  const m = record(message);
  return (
    phoneToE164(record(m.phoneNumber).number) ??
    phoneToE164(record(record(m.call).phoneNumber).number)
  );
}

/** Identifiant Vapi du numéro appelé (`call.phoneNumberId`), borné ; null sinon. */
export function vapiPhoneNumberId(message: unknown): string | null {
  const id = record(record(message).call).phoneNumberId;
  return typeof id === "string" && id.length > 0 && id.length <= 100 ? id : null;
}

/** Vrai appel téléphonique entrant (et non l'appel d'essai depuis le site). */
export function isInboundPhoneCall(message: unknown): boolean {
  return record(record(message).call).type === "inboundPhoneCall";
}

export type SecretaryNumberEntry = {
  e164: string;
  kind: "partage" | "dedie";
  artisanId: string | null;
  active: boolean;
};

export type SecretaryLineEntry = {
  artisanId: string;
  /** Ligne renvoyée par l'artisan (`secretary_settings.forward_line`). */
  forwardLine: string | null;
  /** Artisan validé dont la formule comprend la secrétaire et au moins une ligne. */
  included: boolean;
  /** Secrétaire mise en pause par l'artisan. */
  paused: boolean;
};

export type SecretaryLineFailure = "numero_inconnu" | "non_attribue" | "non_inclus" | "pause";

export type SecretaryLineResolution =
  | { ok: true; artisanId: string; via: "renvoi" | "dedie" }
  | { ok: false; reason: SecretaryLineFailure };

/**
 * Artisan d'un appel : le numéro appelé doit être un numéro MENAO actif ; puis la ligne d'origine
 * du renvoi (un numéro partagé sert à tous les artisans), sinon l'artisan du numéro dédié. Enfin
 * la formule et la pause.
 */
export function resolveSecretaryLine(input: {
  called: unknown;
  forwarded: unknown;
  numbers: readonly SecretaryNumberEntry[];
  lines: readonly SecretaryLineEntry[];
}): SecretaryLineResolution {
  const called = phoneToE164(input.called);
  const number = called ? input.numbers.find((n) => n.active && n.e164 === called) : undefined;
  if (!number) return { ok: false, reason: "numero_inconnu" };
  const forwarded = phoneToE164(input.forwarded);
  const byLine = forwarded ? input.lines.find((l) => l.forwardLine === forwarded) : undefined;
  const artisanId =
    byLine?.artisanId ?? (number.kind === "dedie" ? number.artisanId : null) ?? null;
  if (!artisanId) return { ok: false, reason: "non_attribue" };
  const line = byLine ?? input.lines.find((l) => l.artisanId === artisanId);
  if (!line?.included) return { ok: false, reason: "non_inclus" };
  if (line.paused) return { ok: false, reason: "pause" };
  return { ok: true, artisanId, via: byLine ? "renvoi" : "dedie" };
}

/**
 * Phrases lues à l'appelant quand la secrétaire ne prend pas l'appel (réponse `error` de Vapi,
 * qui raccroche ensuite). Jamais le nom de l'entreprise, ni MENAO, ni la raison.
 */
export const SECRETARY_LINE_MESSAGES = {
  nonAttribue:
    "Bonjour. Ce numéro n'est pas attribué pour le moment. Merci de vérifier le numéro composé. Au revoir.",
  injoignable:
    "Bonjour. L'entreprise que vous appelez n'est pas joignable pour le moment. Merci de rappeler un peu plus tard. Au revoir.",
  indisponible:
    "Bonjour. Le service est momentanément indisponible. Merci de rappeler un peu plus tard. Au revoir.",
} as const;

export function secretaryLineMessage(reason: SecretaryLineFailure | "indisponible"): string {
  if (reason === "numero_inconnu" || reason === "non_attribue") {
    return SECRETARY_LINE_MESSAGES.nonAttribue;
  }
  if (reason === "indisponible") return SECRETARY_LINE_MESSAGES.indisponible;
  return SECRETARY_LINE_MESSAGES.injoignable;
}

/** Durée du jeton d'un vrai appel : assez pour l'appel le plus long, avec de la marge. */
export const SECRETARY_PHONE_SESSION_MINUTES = 60;
