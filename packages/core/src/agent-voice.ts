/**
 * Parler avec l'assistante (F-485, ADR 0646) : elle écoute, comprend toute seule que la phrase est
 * finie, répond avec la voix de l'appareil, puis réécoute. Règles pures, les mêmes sur le site et dans
 * l'application : chaque plateforme fournit son micro et sa voix.
 */
import { SILENCE_RMS } from "./audio";

// ---------------------------------------------------------------------------
// Écouter : quand la phrase est-elle finie ?
// ---------------------------------------------------------------------------

/** Silence après des mots : la phrase est finie. Assez long pour chercher un mot, sans faire attendre. */
export const TALK_END_MS = 1400;
/** En dessous, ce n'est pas un mot : un choc, une porte, une toux. */
export const TALK_MIN_SPEECH_MS = 250;
/** Personne ne parle : elle arrête d'écouter, le micro ne reste pas ouvert dans la poche. */
export const TALK_IDLE_MS = 15_000;
/** Une phrase dans le bruit du chantier dépasse nettement le bruit de fond. */
const VOICE_OVER_NOISE = 2.5;
/** Le bruit de fond suit un silence tout de suite, une machine qui démarre en quelques secondes. */
const NOISE_RISE_PER_MS = 0.0004;

export type TalkEar = {
  /** Bruit de fond estimé. */
  noise: number;
  spokenMs: number;
  /** Silence depuis le dernier mot. */
  quietMs: number;
  waitedMs: number;
};
export const NEW_EAR: TalkEar = {
  noise: SILENCE_RMS / VOICE_OVER_NOISE,
  spokenMs: 0,
  quietMs: 0,
  waitedMs: 0,
};

/** « attend » : rien encore ; « parle » : il est en train ; « fini » : à elle ; « personne » : pause. */
export type TalkHeard = "attend" | "parle" | "fini" | "personne";

/** Une mesure du micro, `ms` après la précédente. */
export function hearTalk(
  ear: TalkEar,
  level: number,
  ms: number,
): { ear: TalkEar; heard: TalkHeard } {
  const voice = level >= Math.max(SILENCE_RMS, ear.noise * VOICE_OVER_NOISE);
  const next: TalkEar = {
    noise:
      level < ear.noise
        ? (ear.noise + level) / 2
        : ear.noise + (level - ear.noise) * Math.min(1, NOISE_RISE_PER_MS * ms),
    spokenMs: ear.spokenMs + (voice ? ms : 0),
    quietMs: voice ? 0 : ear.quietMs + ms,
    waitedMs: ear.waitedMs + ms,
  };
  const spoke = next.spokenMs >= TALK_MIN_SPEECH_MS;
  // Un choc sans suite ne compte pas comme un début de phrase.
  if (!spoke && next.quietMs >= TALK_END_MS) next.spokenMs = 0;
  if (spoke) return { ear: next, heard: next.quietMs >= TALK_END_MS ? "fini" : "parle" };
  return { ear: next, heard: next.waitedMs >= TALK_IDLE_MS ? "personne" : "attend" };
}

// ---------------------------------------------------------------------------
// Répondre : du texte écrit au texte dit
// ---------------------------------------------------------------------------

const UNITS: readonly (readonly [RegExp, string])[] = [
  [/(\d)\s*m²/g, "$1 mètres carrés"],
  [/(\d)\s*m³/g, "$1 mètres cubes"],
  [/(\d)\s*ml(?![\p{L}\d²³'’])/gu, "$1 mètres linéaires"],
  [/(\d)\s*cm(?![\p{L}\d²³'’])/gu, "$1 centimètres"],
  [/(\d)\s*mm(?![\p{L}\d²³'’])/gu, "$1 millimètres"],
  [/(\d)\s*km(?![\p{L}\d²³'’])/gu, "$1 kilomètres"],
  [/(\d)\s*m(?![\p{L}\d²³'’])/gu, "$1 mètres"],
  [/(\d)\s*kg(?![\p{L}\d²³'’])/gu, "$1 kilos"],
  [/(\d)\s*%/g, "$1 pour cent"],
  [/\bn°\s*/gi, "numéro "],
  [/\bRDV\b/gi, "rendez-vous"],
  [/\bSMS\b/g, "texto"],
  [/\bHT\b/g, "hors taxes"],
  [/\bTTC\b/g, "toutes taxes comprises"],
  [/\bM\.\s+(?=\p{Lu})/gu, "Monsieur "],
  [/\bMme\s+(?=\p{Lu})/gu, "Madame "],
  [/\bMENAO\b/g, "Ménao"],
];

/** Ce que la voix lit bien : montants, heures, unités et abréviations en toutes lettres. */
export function spokenText(text: string): string {
  let said = text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, "")
    .replace(/[*_#`]+/g, "")
    // Numéro de téléphone : deux chiffres à la fois.
    .replace(/\b0\d(?:[ .]?\d{2}){4}\b/g, (n) =>
      (n.replace(/\D/g, "").match(/\d{2}/g) ?? []).join(", "),
    )
    // « 1 250,50 € » : la voix dirait « un, deux cent cinquante ».
    .replace(/(\d{1,3}(?: \d{3})+)(?=\D|$)/g, (n) => n.replace(/ /g, ""))
    .replace(/(\d+),(\d{2})\s*(?:€|euros?)/g, (_, euros: string, cents: string) =>
      Number(cents) === 0 ? `${euros} euros` : `${euros} euros ${Number(cents)}`,
    )
    .replace(/(\d)\s*€/g, "$1 euros")
    .replace(/\b(\d{1,2})\s?h\s?(\d{2})\b/g, (_, h: string, m: string) =>
      Number(m) === 0 ? `${Number(h)} heures` : `${Number(h)} heures ${Number(m)}`,
    )
    .replace(/\b(\d{1,2})\s?h\b/g, "$1 heures")
    .replace(/\b1 heures/g, "1 heure")
    .replace(/\b1er\b/g, "premier");
  for (const [found, words] of UNITS) said = said.replace(found, words);
  return (
    said
      // Une liste se dit comme des phrases.
      .replace(/^\s*(?:[-–•]|\d+[.)])\s+/gm, "")
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => (/[.!?:;,…]$/.test(line) ? line : `${line}.`))
      .join(" ")
      .replace(/\s+([.,])/g, "$1")
      .replace(/ {2,}/g, " ")
      .trim()
  );
}

/** Un point suivi d'une espace : « 12.5 » reste entier. */
const sentences = (text: string): string[] => text.split(/(?<=[.!?…])\s+/).filter(Boolean);

/** Au-delà, on lit plus vite qu'on n'écoute : le reste se regarde. */
export const SPOKEN_MAX = 340;

/**
 * Phrases à dire l'une après l'autre (certains navigateurs coupent une longue lecture). Réponse
 * longue : le début, puis `rest`, qui renvoie à l'écran.
 */
export function spokenAnswer(text: string, rest: string): string[] {
  const all = sentences(spokenText(text));
  const said: string[] = [];
  let length = 0;
  for (const sentence of all) {
    if (said.length > 0 && length + sentence.length > SPOKEN_MAX) return [...said, rest];
    said.push(sentence);
    length += sentence.length;
  }
  return said;
}

// ---------------------------------------------------------------------------
// La voix de l'appareil
// ---------------------------------------------------------------------------

export type DeviceVoice = { name: string; lang: string; local?: boolean; better?: boolean };

/** Voix françaises des appareils, par genre : l'appareil ne le dit pas. */
const NAMES = {
  f: /audrey|aur[ée]lie|marie|am[ée]lie|virginie|denise|eloise|éloïse|vivienne|hortense|julie|c[ée]line|l[ée]a|brigitte|jacqueline|yvette|coralie|flo\b|sandy|shelley|google français|fr-fr-x-(?:fra|frc|vlf)/i,
  m: /thomas|nicolas|henri|paul|claude|jerome|jérôme|alain|maurice|yves|jacques|eddy|reed|rocko|daniel|fr-fr-x-(?:frb|frd)/i,
} as const;
/** Voix de fantaisie d'Apple : drôles, jamais celles d'une assistante. */
const TOYS = /grandma|grandpa|eddy|flo\b|reed|rocko|sandy|shelley/i;
const GOOD = /premium|enhanced|am[ée]lior[ée]e|natural|neural|siri|online|google/i;

/**
 * La meilleure voix française installée : améliorée si l'artisan l'a téléchargée, du genre de son
 * assistante, de France plutôt que d'ailleurs. `null` : l'appareil choisira.
 */
export function pickDeviceVoice<V extends DeviceVoice>(
  voices: readonly V[],
  genre: "f" | "m",
): V | null {
  const score = (v: V) =>
    (/^fr[-_]fr/i.test(v.lang) ? 8 : 0) +
    (v.better || GOOD.test(v.name) ? 4 : 0) +
    (NAMES[genre].test(v.name) ? 6 : NAMES[genre === "f" ? "m" : "f"].test(v.name) ? -3 : 0) +
    (TOYS.test(v.name) ? -12 : 0) +
    (v.local ? 1 : 0);
  return voices
    .filter((v) => /^fr/i.test(v.lang))
    .reduce<V | null>((best, v) => (best === null || score(v) > score(best) ? v : best), null);
}

// ---------------------------------------------------------------------------
// Raconter une visite
// ---------------------------------------------------------------------------

/** Durée d'un récit, et longueur de ce qu'il devient : au-delà, la demande ne tiendrait plus. */
export const VISIT_MAX_SECONDS = 5 * 60;
export const VISIT_TOLD_MAX = 4500;
/** Un récit part par morceaux, coupés dans un silence : les sujets se cochent
 *  pendant qu'il parle, et le texte est prêt quand il a fini. */
export const VISIT_PART_SECONDS = 14;
export const VISIT_PART_MAX_SECONDS = 45;
export const VISIT_CUT_MS = 500;

/** Sujets d'une visite, cochés au fil du récit : rien ne s'oublie avant de quitter le client. */
export const VISIT_TOPICS = ["travaux", "mesures", "etat", "acces", "budget", "date"] as const;
export type VisitTopic = (typeof VISIT_TOPICS)[number];

const TOPIC_WORDS: Record<VisitTopic, RegExp> = {
  travaux:
    /(?<!\p{L})(?:pos(?:er?|e)|dépos|refai|remplac|install|chang|peind|peinture|carrel|démol|cass|cré(?:er|e)|isol|rénov|répar|construi|mont(?:er|e)|raccord|enduit|faïence|parquet|cloison)/iu,
  mesures:
    /\d[\d\s,.]*(?:m²|m2|mètres?|m(?!\p{L})|cm|centimètres?|ml|m³|mètres? carrés?)|(?<!\p{L})(?:centi)?mètres?(?!\p{L})|\b\d+\s?(?:par|sur|x)\s?\d+|(?<!\p{L})(?:dix|vingts?|trente|quarante|cinquante|soixante|cents?|quinze) par (?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|trente|quarante|cinquante|soixante|cent)(?!\p{L})/iu,
  etat: /(?<!\p{L})(?:abîm|humid|fissur|vétust|vieux|vieille|ancien|bon état|mauvais état|moisi|décoll|sain|pourri|fuit|fuite|d'origine|année)/iu,
  acces:
    /(?<!\p{L})(?:étage|ascenseur|escalier|accès|accéd|parking|gar(?:er|e)(?!\p{L})|portail|code|clé|clef|stationn|camion|rez-de-chaussée|plain-pied)/iu,
  budget: /(?<!\p{L})(?:budget|euros?|€|prix|moins cher|cher(?!\p{L})|enveloppe|dépass)/iu,
  date: /(?<!\p{L})(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|semaine|mois|urgent|vite|date|rentrée|vacances|pressé|délai|noël|(?:cet |l.)été|printemps)(?!\p{L})/iu,
};

/** Sujets déjà abordés dans le récit. */
export const visitTopics = (told: string): VisitTopic[] =>
  VISIT_TOPICS.filter((topic) => TOPIC_WORDS[topic].test(told));

/** Ce que l'assistante prépare d'un récit. */
export const VISIT_WANTS = ["devis", "notes", "message"] as const;
export type VisitWant = (typeof VISIT_WANTS)[number];

const WANTED: Record<VisitWant, string> = {
  devis: "écris le devis complet",
  notes: "garde l'essentiel dans les notes de la visite",
  message:
    "prépare un court message au client pour le remercier et lui dire quand il aura son devis",
};

/** Le récit devenu une demande, lisible telle quelle dans la discussion. */
export function visitRequest(told: string, wants: readonly VisitWant[]): string {
  const list = VISIT_WANTS.filter((w) => wants.includes(w)).map((w) => WANTED[w]);
  const asked =
    list.length > 1
      ? `${list.slice(0, -1).join(", ")} et ${list.at(-1)}`
      : (list[0] ?? "dis-moi ce que tu en retiens");
  return `Je sors d'une visite : ${asked}.\n\n${told.trim().slice(0, VISIT_TOLD_MAX)}`;
}
