/**
 * Voix de la secrétaire de l'artisan (F-273, ADR 0469). Quatre voix ElevenLabs au choix, deux de
 * femme et deux d'homme ; « Manon » par défaut (clé `claire`, son prénom jusqu'à la F-432 : la
 * clé reste, elle est enregistrée en base et nomme l'extrait). Les trois autres ont été remplacées
 * le 28/12/2026 (F-453, ADR 0615), jugées trop robotiques : Marine, Max et Jules reprennent les clés
 * `lucie`, `marcel` et `alexandre`, sur un moteur plus naturel. Un seul modèle d'assistante dans
 * Vapi (ADR 0232) : la voix choisie passe en surcharge de l'appel (`assistantOverrides.voice`), et les mots qui
 * s'accordent au genre de la voix (« l'assistante » ou « l'assistant »…) par les variables de
 * l'appel. Les mêmes accords servent à l'interface (« Elle peut… », « Appelez-le… »).
 *
 * Fichier autonome (aucun import) : il est aussi lu par les Edge Functions (Deno), et plus tard par
 * le webhook « assistant-request » des vrais numéros, qui renverra la même surcharge.
 */

export const SECRETARY_VOICE_KEYS = ["claire", "lucie", "marcel", "alexandre"] as const;
export type SecretaryVoiceKey = (typeof SECRETARY_VOICE_KEYS)[number];
export type SecretaryVoiceGender = "f" | "m";

/** Moteurs d'ElevenLabs : Flash v2.5 (Manon, inchangée) et v4 Turbo (les trois autres, F-453). */
export type SecretaryVoiceModel = "eleven_flash_v2_5" | "eleven_v4_turbo";

export type SecretaryVoice = {
  /** Clé stable, enregistrée en base (`secretary_settings.voice`). */
  key: SecretaryVoiceKey;
  /** Prénom affiché. */
  name: string;
  /** Qualificatif affiché après « Voix de femme » ou « Voix d'homme ». */
  tone: string;
  gender: SecretaryVoiceGender;
  provider: "11labs";
  /** Identifiant de la voix chez ElevenLabs. */
  voiceId: string;
  model: SecretaryVoiceModel;
  /** Extrait à écouter, servi par le site (`apps/web/public`). */
  sample: string;
};

export const DEFAULT_SECRETARY_VOICE: SecretaryVoiceKey = "claire";

const sample = (key: SecretaryVoiceKey) => `/audio/secretaire/${key}.m4a`;

// Identifiants ElevenLabs des voix (seul endroit où ils figurent) : Manon choisie le 10/12/2026, les
// trois autres le 28/12/2026. Chaque voix garde le moteur avec lequel elle a été écoutée.
const ELEVEN: Record<SecretaryVoiceKey, { voiceId: string; model: SecretaryVoiceModel }> = {
  claire: { voiceId: "NEjemlRxgWmL5ZGJetsB", model: "eleven_flash_v2_5" },
  lucie: { voiceId: "6FXyooAOTqUK8m2HWm32", model: "eleven_v4_turbo" },
  marcel: { voiceId: "Xy5q4w05TJGcKXPWeWoz", model: "eleven_v4_turbo" },
  alexandre: { voiceId: "8qnuneLiGjGrT4A62CCe", model: "eleven_v4_turbo" },
};

const voice = (
  key: SecretaryVoiceKey,
  name: string,
  tone: string,
  gender: SecretaryVoiceGender,
): SecretaryVoice => ({
  key,
  name,
  tone,
  gender,
  provider: "11labs",
  ...ELEVEN[key],
  sample: sample(key),
});

/** Les voix, dans l'ordre d'affichage. */
export const SECRETARY_VOICES: readonly SecretaryVoice[] = [
  voice("claire", "Manon", "posée", "f"),
  voice("lucie", "Marine", "souriante", "f"),
  voice("marcel", "Max", "chaleureux", "m"),
  voice("alexandre", "Jules", "calme", "m"),
];

export function isSecretaryVoiceKey(value: unknown): value is SecretaryVoiceKey {
  return typeof value === "string" && (SECRETARY_VOICE_KEYS as readonly string[]).includes(value);
}

/** La voix d'une clé ; clé absente ou inconnue : la voix par défaut. */
export function secretaryVoice(key: unknown): SecretaryVoice {
  const wanted = isSecretaryVoiceKey(key) ? key : DEFAULT_SECRETARY_VOICE;
  return SECRETARY_VOICES.find((v) => v.key === wanted) ?? (SECRETARY_VOICES[0] as SecretaryVoice);
}

/**
 * Surcharge `voice` de Vapi pour la voix choisie. La mise en forme automatique des nombres de Vapi
 * reste coupée, comme dans le modèle d'assistante (elle est pensée pour l'anglais).
 */
export function secretaryVoiceOverride(key: unknown) {
  const v = secretaryVoice(key);
  return {
    provider: v.provider,
    voiceId: v.voiceId,
    model: v.model,
    // Langue imposée (F-423) : sans elle, la voix glisse parfois vers un accent anglais.
    language: "fr",
    chunkPlan: { formatPlan: { enabled: false } },
  };
}

export type SecretaryVoiceOverride = ReturnType<typeof secretaryVoiceOverride>;

/**
 * Surcharge reçue du serveur (voice-session), relue par le navigateur avant l'appel : seulement une
 * voix du catalogue ; sinon rien (l'appel garde la voix du modèle d'assistante).
 */
export function parseSecretaryVoiceOverride(value: unknown): SecretaryVoiceOverride | undefined {
  if (!value || typeof value !== "object") return undefined;
  const voiceId = (value as { voiceId?: unknown }).voiceId;
  const found = SECRETARY_VOICES.find((v) => v.voiceId === voiceId);
  return found ? secretaryVoiceOverride(found.key) : undefined;
}

export type SecretaryWords = {
  /** « l'assistante » ou « l'assistant ». */
  assistant: string;
  /** « votre assistante » ou « votre assistant ». */
  votre: string;
  /** « Votre assistante » ou « Votre assistant », sous son prénom. */
  Votre: string;
  /** « elle » ou « il ». */
  il: string;
  /** « Elle » ou « Il ». */
  Il: string;
  /** Pronom complément : « la » ou « le » (« Appelez-la »). */
  le: string;
  /** « féminin » ou « masculin », pour la consigne de l'assistante. */
  genre: string;
};

const WORDS: Record<SecretaryVoiceGender, SecretaryWords> = {
  f: {
    assistant: "l'assistante",
    votre: "votre assistante",
    Votre: "Votre assistante",
    il: "elle",
    Il: "Elle",
    le: "la",
    genre: "féminin",
  },
  m: {
    assistant: "l'assistant",
    votre: "votre assistant",
    Votre: "Votre assistant",
    il: "il",
    Il: "Il",
    le: "le",
    genre: "masculin",
  },
};

/** Les mots accordés au genre de la voix choisie (clé inconnue : voix par défaut). */
export function secretaryWords(key: unknown): SecretaryWords {
  return WORDS[secretaryVoice(key).gender];
}

/**
 * L'assistant de l'artisan (F-459, ADR 0623) : une seule personne, choisie une fois, avec le même
 * prénom, le même visage et la même voix à l'écrit comme au téléphone.
 */
export type Assistant = SecretaryWords & { name: string; voice: SecretaryVoice };

const ASSISTANTS = Object.fromEntries(
  SECRETARY_VOICES.map((v) => [v.key, { ...WORDS[v.gender], name: v.name, voice: v }]),
) as Record<SecretaryVoiceKey, Assistant>;

/** La personne choisie ; aucun choix, ou choix inconnu : Manon. */
export function assistantOf(key: unknown): Assistant {
  return ASSISTANTS[secretaryVoice(key).key];
}

/** La personne d'une surcharge de voix reçue de `voice-session` ; sans voix : Manon. */
export function assistantOfVoice(override: { voiceId: string } | undefined): Assistant {
  return assistantOf(SECRETARY_VOICES.find((v) => v.voiceId === override?.voiceId)?.key);
}

/** Premiers mots de l'appel « devis » : la personne choisie se présente. */
export function quoteCallGreeting(who: Assistant): string {
  return `Bonjour, c'est ${who.name}, ${who.votre}. On prépare votre devis ensemble : dites-moi ce que vous avez prévu.`;
}

/**
 * Variables d'accord de l'appel : `{{assistant_e}}` dans le premier message (« Ici l'assistante de
 * l'entreprise »), `{{elle_il}}` et `{{genre}}` dans la consigne.
 */
export function secretaryCallVariables(key: unknown): {
  assistant_e: string;
  elle_il: string;
  genre: string;
} {
  const w = secretaryWords(key);
  return { assistant_e: w.assistant, elle_il: w.il, genre: w.genre };
}

/**
 * Surcharges d'un appel de la secrétaire : la voix choisie, et les variables de l'appel complétées
 * des accords. Servira telle quelle au webhook « assistant-request » des vrais numéros.
 */
export function secretaryAssistantOverrides(key: unknown, variables: Record<string, string>) {
  return {
    voice: secretaryVoiceOverride(key),
    variableValues: { ...variables, ...secretaryCallVariables(key) },
  };
}
