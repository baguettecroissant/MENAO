import { describe, expect, it } from "vitest";
import {
  DEFAULT_SECRETARY_VOICE,
  SECRETARY_VOICES,
  SECRETARY_VOICE_KEYS,
  assistantOf,
  isSecretaryVoiceKey,
  parseSecretaryVoiceOverride,
  quoteCallGreeting,
  secretaryAssistantOverrides,
  secretaryCallVariables,
  secretaryVoice,
  secretaryVoiceOverride,
  secretaryWords,
} from "../src";

const URL_SIGNED = "https://base.test/functions/v1/voice-speech?voix=claire.1&cle=a";

describe("voix de la secrétaire (F-273, ADR 0469)", () => {
  it("quatre voix, deux de femme puis deux d'homme, Manon par défaut (F-494, ADR 0655)", () => {
    expect(SECRETARY_VOICES.map((v) => `${v.key} ${v.name} ${v.tone} ${v.gender}`)).toEqual([
      "lucie Marie plus grave f",
      "claire Manon plus claire f",
      "marcel Julien plus claire m",
      "alexandre Baptiste plus grave m",
    ]);
    expect(SECRETARY_VOICES.map((v) => v.key).sort()).toEqual([...SECRETARY_VOICE_KEYS].sort());
    expect(DEFAULT_SECRETARY_VOICE).toBe("claire");
  });

  it("une voix, un secours et un extrait distincts pour chacune", () => {
    expect(SECRETARY_VOICES.map((v) => v.voiceId)).toEqual([
      "voice_592",
      "voice_3137",
      "voice_3159",
      "voice_3161",
    ]);
    expect(new Set(SECRETARY_VOICES.map((v) => v.backup.voiceId)).size).toBe(4);
    for (const v of SECRETARY_VOICES) expect(v.sample).toBe(`/audio/secretaire/${v.key}.m4a`);
  });

  it("clé validée ; inconnue ou absente : la voix par défaut", () => {
    expect(isSecretaryVoiceKey("marcel")).toBe(true);
    expect(isSecretaryVoiceKey("Marcel")).toBe(false);
    expect(isSecretaryVoiceKey(null)).toBe(false);
    expect(secretaryVoice("alexandre").name).toBe("Baptiste");
    expect(secretaryVoice("inconnue").key).toBe("claire");
    expect(secretaryVoice(undefined).key).toBe("claire");
  });

  it("surcharge Vapi : notre fonction dit la voix choisie, la même en premier secours, puis ElevenLabs", () => {
    const marcel = secretaryVoice("marcel");
    const chunkPlan = { formatPlan: { enabled: false } };
    expect(secretaryVoiceOverride("marcel", URL_SIGNED)).toEqual({
      provider: "custom-voice",
      voiceId: marcel.voiceId,
      server: { url: URL_SIGNED, timeoutSeconds: 8 },
      chunkPlan,
      fallbackPlan: {
        voices: [
          {
            provider: "custom-voice",
            voiceId: marcel.voiceId,
            server: { url: URL_SIGNED, timeoutSeconds: 8 },
            chunkPlan,
          },
          // F-423 : langue imposée, sinon la voix prend parfois l'accent anglais.
          { provider: "11labs", ...marcel.backup, language: "fr", chunkPlan },
        ],
      },
    });
    expect(secretaryVoiceOverride("???", URL_SIGNED).voiceId).toBe("voice_3137");
  });

  it("surcharge relue par le navigateur : une voix du catalogue, dite par notre fonction", () => {
    const sent = secretaryVoiceOverride("lucie", URL_SIGNED);
    expect(parseSecretaryVoiceOverride(JSON.parse(JSON.stringify(sent)))).toEqual(sent);
    expect(parseSecretaryVoiceOverride({ ...sent, voiceId: "autre" })).toBeUndefined();
    expect(
      parseSecretaryVoiceOverride({ ...sent, server: { url: "https://x.test/ailleurs" } }),
    ).toBeUndefined();
    expect(parseSecretaryVoiceOverride({ ...sent, server: null })).toBeUndefined();
    expect(parseSecretaryVoiceOverride(null)).toBeUndefined();
    expect(parseSecretaryVoiceOverride("claire")).toBeUndefined();
  });

  it("accords au genre de la voix", () => {
    expect(secretaryWords("lucie")).toEqual({
      assistant: "l'assistante",
      votre: "votre assistante",
      Votre: "Votre assistante",
      il: "elle",
      Il: "Elle",
      le: "la",
      genre: "féminin",
    });
    expect(secretaryWords("alexandre")).toEqual({
      assistant: "l'assistant",
      votre: "votre assistant",
      Votre: "Votre assistant",
      il: "il",
      Il: "Il",
      le: "le",
      genre: "masculin",
    });
    expect(secretaryWords(null).assistant).toBe("l'assistante");
  });

  it("une seule personne, à l'écrit comme au téléphone (F-459, ADR 0623)", () => {
    const baptiste = assistantOf("alexandre");
    expect(baptiste.name).toBe("Baptiste");
    expect(baptiste.Votre).toBe("Votre assistant");
    expect(baptiste.voice).toBe(secretaryVoice("alexandre"));
    expect(baptiste.il).toBe(secretaryWords("alexandre").il);
    expect(quoteCallGreeting(baptiste)).toMatch(/^Bonjour, c'est Baptiste, votre assistant\. /);
    // Aucun choix, ou un choix inconnu : Manon ; toujours le même objet.
    expect(assistantOf(null).name).toBe("Manon");
    expect(assistantOf("inconnue")).toBe(assistantOf("claire"));
  });

  it("variables d'accord de l'appel et surcharges complètes", () => {
    expect(secretaryCallVariables("marcel")).toEqual({
      assistant_e: "l'assistant",
      elle_il: "il",
      genre: "masculin",
    });
    const overrides = secretaryAssistantOverrides(
      "claire",
      { entreprise: "Plomberie Paul" },
      URL_SIGNED,
    );
    expect(overrides.variableValues).toEqual({
      entreprise: "Plomberie Paul",
      assistant_e: "l'assistante",
      elle_il: "elle",
      genre: "féminin",
    });
    expect(overrides.voice).toEqual(secretaryVoiceOverride("claire", URL_SIGNED));
  });
});
