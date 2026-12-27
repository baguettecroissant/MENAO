/**
 * Voix de la secrétaire de l'artisan (F-273, ADR 0469). Quatre voix ElevenLabs au choix, deux de
 * femme et deux d'homme ; « Manon » par défaut (clé `claire`, son prénom jusqu'à la F-432 : la
 * clé reste, elle est enregistrée en base et nomme l'extrait). Un seul modèle d'assistante dans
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
  model: "eleven_flash_v2_5";
  /** Extrait à écouter, servi par le site (`apps/web/public`). */
  sample: string;
};

export const DEFAULT_SECRETARY_VOICE: SecretaryVoiceKey = "claire";

const MODEL = "eleven_flash_v2_5";
const sample = (key: SecretaryVoiceKey) => `/audio/secretaire/${key}.m4a`;

// Identifiants ElevenLabs des voix (seul endroit où ils figurent), choisis le 10/12/2026.
const VOICE_IDS: Record<SecretaryVoiceKey, string> = {
  claire: "NEjemlRxgWmL5ZGJetsB",
  lucie: "YxrwjAKoUKULGd0g8K9Y",
  marcel: "kENkNtk0xyzG09WW40xE",
  alexandre: "gP52hjM48hyNoVCbizxO",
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
  voiceId: VOICE_IDS[key],
  model: MODEL,
  sample: sample(key),
});

/** Les voix, dans l'ordre d'affichage. */
export const SECRETARY_VOICES: readonly SecretaryVoice[] = [
  voice("claire", "Manon", "posée", "f"),
  voice("lucie", "Lucie", "souriante", "f"),
  voice("marcel", "Marcel", "chaleureux", "m"),
  voice("alexandre", "Alexandre", "calme", "m"),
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
  f: { assistant: "l'assistante", il: "elle", Il: "Elle", le: "la", genre: "féminin" },
  m: { assistant: "l'assistant", il: "il", Il: "Il", le: "le", genre: "masculin" },
};

/** Les mots accordés au genre de la voix choisie (clé inconnue : voix par défaut). */
export function secretaryWords(key: unknown): SecretaryWords {
  return WORDS[secretaryVoice(key).gender];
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
