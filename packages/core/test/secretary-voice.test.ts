import { describe, expect, it } from "vitest";
import {
  DEFAULT_SECRETARY_VOICE,
  SECRETARY_VOICES,
  SECRETARY_VOICE_KEYS,
  isSecretaryVoiceKey,
  parseSecretaryVoiceOverride,
  secretaryAssistantOverrides,
  secretaryCallVariables,
  secretaryVoice,
  secretaryVoiceOverride,
  secretaryWords,
} from "../src";

describe("voix de la secrétaire (F-273, ADR 0469)", () => {
  it("quatre voix, deux de femme puis deux d'homme, Claire par défaut", () => {
    expect(SECRETARY_VOICES.map((v) => v.key)).toEqual(["claire", "sophie", "thomas", "julien"]);
    expect(SECRETARY_VOICES.map((v) => v.key)).toEqual([...SECRETARY_VOICE_KEYS]);
    expect(SECRETARY_VOICES.map((v) => `${v.name} ${v.tone} ${v.gender}`)).toEqual([
      "Claire posée f",
      "Sophie chaleureuse f",
      "Thomas calme m",
      "Julien dynamique m",
    ]);
    expect(DEFAULT_SECRETARY_VOICE).toBe("claire");
  });

  it("ElevenLabs Flash v2.5, un identifiant distinct et un extrait par voix", () => {
    for (const v of SECRETARY_VOICES) {
      expect(v.provider).toBe("11labs");
      expect(v.model).toBe("eleven_flash_v2_5");
      expect(v.voiceId.length).toBeGreaterThan(0);
      expect(v.sample).toBe(`/audio/secretaire/${v.key}.mp3`);
    }
    expect(new Set(SECRETARY_VOICES.map((v) => v.voiceId)).size).toBe(4);
  });

  it("clé validée ; inconnue ou absente : la voix par défaut", () => {
    expect(isSecretaryVoiceKey("thomas")).toBe(true);
    expect(isSecretaryVoiceKey("Thomas")).toBe(false);
    expect(isSecretaryVoiceKey(null)).toBe(false);
    expect(secretaryVoice("julien").name).toBe("Julien");
    expect(secretaryVoice("inconnue").key).toBe("claire");
    expect(secretaryVoice(undefined).key).toBe("claire");
  });

  it("surcharge Vapi de la voix choisie, nombres non reformatés", () => {
    const thomas = SECRETARY_VOICES.find((v) => v.key === "thomas");
    expect(secretaryVoiceOverride("thomas")).toEqual({
      provider: "11labs",
      voiceId: thomas?.voiceId,
      model: "eleven_flash_v2_5",
      chunkPlan: { formatPlan: { enabled: false } },
    });
    expect(secretaryVoiceOverride("???").voiceId).toBe(secretaryVoice("claire").voiceId);
  });

  it("surcharge relue par le navigateur : une voix du catalogue seulement", () => {
    expect(parseSecretaryVoiceOverride(secretaryVoiceOverride("sophie"))).toEqual(
      secretaryVoiceOverride("sophie"),
    );
    expect(parseSecretaryVoiceOverride({ provider: "11labs", voiceId: "autre" })).toBeUndefined();
    expect(parseSecretaryVoiceOverride(null)).toBeUndefined();
    expect(parseSecretaryVoiceOverride("claire")).toBeUndefined();
  });

  it("accords au genre de la voix", () => {
    expect(secretaryWords("sophie")).toEqual({
      assistant: "l'assistante",
      il: "elle",
      Il: "Elle",
      le: "la",
      genre: "féminin",
    });
    expect(secretaryWords("julien")).toEqual({
      assistant: "l'assistant",
      il: "il",
      Il: "Il",
      le: "le",
      genre: "masculin",
    });
    expect(secretaryWords(null).assistant).toBe("l'assistante");
  });

  it("variables d'accord de l'appel et surcharges complètes", () => {
    expect(secretaryCallVariables("thomas")).toEqual({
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
