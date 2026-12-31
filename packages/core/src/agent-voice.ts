/**
 * Parler avec l'assistante (F-485, ADR 0646) : elle écoute, comprend toute seule que la phrase est
 * finie, répond à voix haute, puis réécoute. Règles pures, les mêmes sur le site et dans
 * l'application : chaque plateforme fournit son micro et sa voix.
 */

// ---------------------------------------------------------------------------
// Écouter : quand la phrase est-elle finie ?
// ---------------------------------------------------------------------------

/** Silence après des mots : le morceau est fini (la conversation, elle, lit la phrase : `phrase-ear.ts`). */
export const TALK_END_MS = 1100;
/** En dessous, ce n'est pas un mot : un choc, une porte, une toux. */
export const TALK_MIN_SPEECH_MS = 250;
/** Un claquement de touche ou un souffle dans un silence ne le recommence pas. */
const BLIP_MS = 120;
/** Personne ne parle : elle arrête d'écouter, le micro ne reste pas ouvert dans la poche. */
export const TALK_IDLE_MS = 15_000;
/** Une phrase dans le bruit du chantier dépasse nettement le bruit de fond. */
const VOICE_OVER_NOISE = 2.5;
/** Une fois sa voix connue, ce qui est cinq fois plus bas n'est plus elle. */
const UNDER_VOICE = 0.2;
/** Plus bas que cela, rien ne s'entend : l'iPhone rend une voix très faible. */
const FAINT = 0.002;
/** Sa voix peut baisser au fil de la phrase : le repère s'efface en une dizaine de secondes. */
const VOICE_FADE_PER_MS = 0.0001;
/** Le bruit de fond suit un silence tout de suite, une machine qui démarre en quelques secondes. */
const NOISE_RISE_PER_MS = 0.0004;

export type TalkEar = {
  /** Bruit de fond estimé. */
  noise: number;
  /** Force de sa voix ; 0 : pas encore entendue. */
  voice: number;
  /** Durée du son en cours, après un silence. */
  runMs: number;
  spokenMs: number;
  /** Silence depuis le dernier mot. */
  quietMs: number;
  waitedMs: number;
};
export const NEW_EAR: TalkEar = {
  noise: 0.004,
  voice: 0,
  runMs: 0,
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
  /** En dessous, un son tout seul ne compte pas. */
  wordMs = TALK_MIN_SPEECH_MS,
): { ear: TalkEar; heard: TalkHeard } {
  const loud = level >= Math.max(FAINT, ear.noise * VOICE_OVER_NOISE, ear.voice * UNDER_VOICE);
  const runMs = loud ? ear.runMs + ms : 0;
  // Dans un silence, un bruit bref ne compte pas ; en pleine phrase, tout compte.
  const voice = loud && (ear.quietMs === 0 || runMs >= BLIP_MS);
  const next: TalkEar = {
    noise:
      level < ear.noise
        ? (ear.noise + level) / 2
        : // Une longue phrase dite d'un trait n'est pas un bruit de fond.
          ear.noise + (level - ear.noise) * Math.min(1, NOISE_RISE_PER_MS * ms * (loud ? 0.25 : 1)),
    voice: voice ? Math.max(level, ear.voice * (1 - VOICE_FADE_PER_MS * ms)) : ear.voice,
    runMs,
    spokenMs: ear.spokenMs + (loud ? ms : 0),
    quietMs: voice ? 0 : ear.quietMs + ms,
    waitedMs: ear.waitedMs + ms,
  };
  const spoke = next.spokenMs >= wordMs;
  // Un choc sans suite ne compte pas comme un début de phrase.
  if (!spoke && next.quietMs >= TALK_END_MS) {
    next.spokenMs = 0;
    next.voice = 0;
  }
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
 * Phrases à dire l'une après l'autre. Réponse
 * longue : le début, puis `rest`, qui renvoie à l'écran.
 */
export function spokenAnswer(text: string, rest: string): string[] {
  return spokenLines(rest)(text);
}

/** La même chose pour une réponse qui arrive par morceaux : chaque appel rend les phrases à ajouter. */
export function spokenLines(rest: string): (text: string) => string[] {
  let length = 0;
  let full = false;
  return (text) => {
    const said: string[] = [];
    for (const sentence of sentences(spokenText(text))) {
      if (full) break;
      full = length > 0 && length + sentence.length > SPOKEN_MAX;
      said.push(full ? rest : sentence);
      length += sentence.length;
    }
    return said;
  };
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
