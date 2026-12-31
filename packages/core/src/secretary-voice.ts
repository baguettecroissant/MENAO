/**
 * Voix de l'assistant de l'artisan (F-273, ADR 0469) : une seule personne au téléphone et dans son
 * espace. Quatre voix de Mistral au choix (F-494, ADR 0655), deux de femme et deux d'homme, écoutées
 * et retenues par la direction le 31/12/2026 ; Manon par défaut. Les clés datent des premières voix :
 * elles restent, parce qu'elles sont enregistrées en base et nomment les extraits.
 *
 * Au téléphone, Vapi demande le son à notre fonction `voice-speech`, qui le fait dire par Mistral ;
 * si elle ne répond pas, l'appel continue avec une voix de secours d'ElevenLabs. Un seul modèle
 * d'assistante dans Vapi (ADR 0232) : la voix choisie passe en surcharge de l'appel
 * (`assistantOverrides.voice`), et les mots qui s'accordent à son genre par les variables de l'appel.
 *
 * Fichier autonome (aucun import) : il est aussi lu par les Edge Functions (Deno).
 */

export const SECRETARY_VOICE_KEYS = ["claire", "lucie", "marcel", "alexandre"] as const;
export type SecretaryVoiceKey = (typeof SECRETARY_VOICE_KEYS)[number];
export type SecretaryVoiceGender = "f" | "m";

/** Voix de secours d'ElevenLabs, pour un appel que Mistral laisserait muet. */
type BackupVoice = { voiceId: string; model: "eleven_flash_v2_5" | "eleven_v4_turbo" };

export type SecretaryVoice = {
  /** Clé stable, enregistrée en base (`secretary_settings.voice`). */
  key: SecretaryVoiceKey;
  /** Prénom affiché. */
  name: string;
  /** Qualificatif affiché après « Voix de femme » ou « Voix d'homme ». */
  tone: string;
  gender: SecretaryVoiceGender;
  /** Identifiant de la voix chez Mistral. */
  voiceId: string;
  backup: BackupVoice;
  /** Extrait à écouter, servi par le site (`apps/web/public`). */
  sample: string;
};

export const DEFAULT_SECRETARY_VOICE: SecretaryVoiceKey = "claire";

const sample = (key: SecretaryVoiceKey) => `/audio/secretaire/${key}.m4a`;

/** Les voix, dans l'ordre d'affichage (hauteur mesurée : 195, 250, 125 et 110 Hz). */
export const SECRETARY_VOICES: readonly SecretaryVoice[] = [
  {
    key: "lucie",
    name: "Marie",
    tone: "plus grave",
    gender: "f",
    voiceId: "voice_592",
    backup: { voiceId: "6FXyooAOTqUK8m2HWm32", model: "eleven_v4_turbo" },
    sample: sample("lucie"),
  },
  {
    key: "claire",
    name: "Manon",
    tone: "plus claire",
    gender: "f",
    voiceId: "voice_3137",
    backup: { voiceId: "NEjemlRxgWmL5ZGJetsB", model: "eleven_flash_v2_5" },
    sample: sample("claire"),
  },
  {
    key: "marcel",
    name: "Julien",
    tone: "plus claire",
    gender: "m",
    voiceId: "voice_3159",
    backup: { voiceId: "Xy5q4w05TJGcKXPWeWoz", model: "eleven_v4_turbo" },
    sample: sample("marcel"),
  },
  {
    key: "alexandre",
    name: "Baptiste",
    tone: "plus grave",
    gender: "m",
    voiceId: "voice_3161",
    backup: { voiceId: "8qnuneLiGjGrT4A62CCe", model: "eleven_v4_turbo" },
    sample: sample("alexandre"),
  },
];

export function isSecretaryVoiceKey(value: unknown): value is SecretaryVoiceKey {
  return typeof value === "string" && (SECRETARY_VOICE_KEYS as readonly string[]).includes(value);
}

/** La voix d'une clé ; clé absente ou inconnue : la voix par défaut. */
export function secretaryVoice(key: unknown): SecretaryVoice {
  const wanted = isSecretaryVoiceKey(key) ? key : DEFAULT_SECRETARY_VOICE;
  return SECRETARY_VOICES.find((v) => v.key === wanted) as SecretaryVoice;
}

/** Adresse de notre fonction de voix, telle que Vapi l'appelle. */
export const SPEECH_PATH = "/functions/v1/voice-speech";

/**
 * Surcharge `voice` de Vapi pour la voix choisie. `url` : adresse signée de `voice-speech`
 * (`signSpeechUrl`), préparée par le serveur. La mise en forme automatique des nombres de Vapi reste
 * coupée, comme dans le modèle d'assistante (elle est pensée pour l'anglais).
 */
export function secretaryVoiceOverride(key: unknown, url: string) {
  const v = secretaryVoice(key);
  const chunkPlan = { formatPlan: { enabled: false } };
  const voice = {
    provider: "custom-voice" as const,
    voiceId: v.voiceId,
    server: { url, timeoutSeconds: 8 },
    chunkPlan,
  };
  return {
    ...voice,
    // Une demande perdue en route se rejoue avec la même voix ; l'autre ne vient qu'en vraie panne.
    fallbackPlan: {
      voices: [voice, { provider: "11labs" as const, ...v.backup, language: "fr", chunkPlan }],
    },
  };
}

export type SecretaryVoiceOverride = ReturnType<typeof secretaryVoiceOverride>;

/**
 * Surcharge reçue du serveur (voice-session), relue par le navigateur avant l'appel : seulement une
 * voix du catalogue, dite par notre fonction ; sinon rien (l'appel garde la voix du modèle
 * d'assistante).
 */
export function parseSecretaryVoiceOverride(value: unknown): SecretaryVoiceOverride | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { voiceId, server } = value as { voiceId?: unknown; server?: { url?: unknown } | null };
  const found = SECRETARY_VOICES.find((v) => v.voiceId === voiceId);
  const url = server?.url;
  if (!found || typeof url !== "string" || !URL.canParse(url)) return undefined;
  if (new URL(url).pathname !== SPEECH_PATH) return undefined;
  return secretaryVoiceOverride(found.key, url);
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
export function secretaryAssistantOverrides(
  key: unknown,
  variables: Record<string, string>,
  speechUrl: string,
) {
  return {
    voice: secretaryVoiceOverride(key, speechUrl),
    variableValues: { ...variables, ...secretaryCallVariables(key) },
  };
}
