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

describe("voix de la secrétaire (F-273, ADR 0469)", () => {
  it("quatre voix, deux de femme puis deux d'homme, Manon par défaut", () => {
    expect(SECRETARY_VOICES.map((v) => v.key)).toEqual(["claire", "lucie", "marcel", "alexandre"]);
    expect(SECRETARY_VOICES.map((v) => v.key)).toEqual([...SECRETARY_VOICE_KEYS]);
    expect(SECRETARY_VOICES.map((v) => `${v.name} ${v.tone} ${v.gender}`)).toEqual([
      "Manon posée f",
      "Marine souriante f",
      "Max chaleureux m",
      "Jules calme m",
    ]);
    expect(DEFAULT_SECRETARY_VOICE).toBe("claire");
  });

  it("ElevenLabs, un identifiant distinct et un extrait par voix", () => {
    for (const v of SECRETARY_VOICES) {
      expect(v.provider).toBe("11labs");
      expect(v.voiceId.length).toBeGreaterThan(0);
      expect(v.sample).toBe(`/audio/secretaire/${v.key}.m4a`);
    }
    expect(new Set(SECRETARY_VOICES.map((v) => v.voiceId)).size).toBe(4);
    // F-453 : Manon ne change pas ; les trois voix remplacées ont le moteur sur lequel elles ont été choisies.
    expect(SECRETARY_VOICES.map((v) => v.model)).toEqual([
      "eleven_flash_v2_5",
      "eleven_v4_turbo",
      "eleven_v4_turbo",
      "eleven_v4_turbo",
    ]);
  });

  it("clé validée ; inconnue ou absente : la voix par défaut", () => {
    expect(isSecretaryVoiceKey("marcel")).toBe(true);
    expect(isSecretaryVoiceKey("Marcel")).toBe(false);
    expect(isSecretaryVoiceKey(null)).toBe(false);
    expect(secretaryVoice("alexandre").name).toBe("Jules");
    expect(secretaryVoice("inconnue").key).toBe("claire");
    expect(secretaryVoice(undefined).key).toBe("claire");
  });

  it("surcharge Vapi de la voix choisie, nombres non reformatés", () => {
    const marcel = SECRETARY_VOICES.find((v) => v.key === "marcel");
    expect(secretaryVoiceOverride("marcel")).toEqual({
      provider: "11labs",
      voiceId: marcel?.voiceId,
      model: "eleven_v4_turbo",
      // F-423 : langue imposée, sinon la voix prend parfois l'accent anglais.
      language: "fr",
      chunkPlan: { formatPlan: { enabled: false } },
    });
    expect(secretaryVoiceOverride("???").voiceId).toBe(secretaryVoice("claire").voiceId);
  });

  it("surcharge relue par le navigateur : une voix du catalogue seulement", () => {
    expect(parseSecretaryVoiceOverride(secretaryVoiceOverride("lucie"))).toEqual(
      secretaryVoiceOverride("lucie"),
    );
    expect(parseSecretaryVoiceOverride({ provider: "11labs", voiceId: "autre" })).toBeUndefined();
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
    const jules = assistantOf("alexandre");
    expect(jules.name).toBe("Jules");
    expect(jules.Votre).toBe("Votre assistant");
    expect(jules.voice).toBe(secretaryVoice("alexandre"));
    expect(jules.il).toBe(secretaryWords("alexandre").il);
    expect(quoteCallGreeting(jules)).toMatch(/^Bonjour, c'est Jules, votre assistant\. /);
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
    const overrides = secretaryAssistantOverrides("claire", { entreprise: "Plomberie Paul" });
    expect(overrides.variableValues).toEqual({
      entreprise: "Plomberie Paul",
      assistant_e: "l'assistante",
      elle_il: "elle",
      genre: "féminin",
    });
    expect(overrides.voice).toEqual(secretaryVoiceOverride("claire"));
  });
});
