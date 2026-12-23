import { describe, expect, it } from "vitest";
import {
  DEFAULT_MESSAGE_TEMPLATES,
  MESSAGE_MAX_LENGTH,
  MESSAGE_RATE_LIMIT,
  NO_CONVERSATION_BLOCK,
  VOICE_MAX_SECONDS,
  conversationBlock,
  conversationClosed,
  conversationLock,
  detectVoiceContainer,
  fillMessageTemplate,
  formatVoiceDuration,
  messageAttachmentKind,
  messageTemplates,
  voiceDuration,
} from "../src/messaging";

describe("messagerie par chantier (F-40)", () => {
  it("conversation fermée (lecture seule) si le chantier est annulé ou le devis refusé", () => {
    expect(conversationClosed("annule")).toBe(true);
    expect(conversationClosed("devis_refuse")).toBe(true);
    for (const status of [
      "rdv_planifie",
      "en_cours",
      "reserves_a_lever",
      "cloture",
      "en_litige",
    ] as const) {
      expect(conversationClosed(status)).toBe(false);
    }
  });

  it("pièces jointes : photos (JPEG, PNG) et documents PDF", () => {
    expect(messageAttachmentKind("jpeg")).toBe("photo");
    expect(messageAttachmentKind("png")).toBe("photo");
    expect(messageAttachmentKind("pdf")).toBe("fichier");
  });

  it("limites : 2 000 caractères, 30 messages par minute", () => {
    expect(MESSAGE_MAX_LENGTH).toBe(2000);
    expect(MESSAGE_RATE_LIMIT).toEqual({ max: 30, windowSeconds: 60 });
  });
});

describe("blocage d'une personne (F-344)", () => {
  const mine = { blocked: true, byMe: true, canBlock: true };
  const theirs = { blocked: true, byMe: false, canBlock: true };

  it("état lu dans la base ; sans réponse, rien n'est annoncé bloqué", () => {
    expect(conversationBlock({ blocked: true, blocked_by_me: false, can_block: true })).toEqual(
      theirs,
    );
    expect(conversationBlock(null)).toEqual(NO_CONVERSATION_BLOCK);
    expect(conversationBlock(undefined)).toEqual(NO_CONVERSATION_BLOCK);
  });

  it("écriture ouverte sans blocage, tant que le chantier n'est pas fermé", () => {
    expect(conversationLock("en_cours", NO_CONVERSATION_BLOCK)).toBeNull();
    expect(conversationLock("annule", NO_CONVERSATION_BLOCK)).toBe("chantier");
  });

  it("celui qui a bloqué peut toujours débloquer, même chantier fermé", () => {
    expect(conversationLock("en_cours", mine)).toBe("bloque_par_moi");
    expect(conversationLock("annule", mine)).toBe("bloque_par_moi");
  });

  it("la personne bloquée ne lit que la fermeture", () => {
    expect(conversationLock("en_cours", theirs)).toBe("bloque");
    expect(conversationLock("devis_refuse", theirs)).toBe("chantier");
  });
});

describe("messagerie riche (F-331)", () => {
  it("vocal : AAC ou WebM reconnus à leurs premiers octets", () => {
    const mp4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0]);
    expect(detectVoiceContainer(mp4)).toBe("mp4");
    expect(detectVoiceContainer(webm)).toBe("webm");
    expect(detectVoiceContainer(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBeNull();
  });

  it("vocal : 2 minutes au plus, durée affichée en minutes", () => {
    expect(voiceDuration(0.4)).toBe(1);
    expect(voiceDuration(24.6)).toBe(25);
    expect(voiceDuration(120.2)).toBe(120);
    expect(voiceDuration(121)).toBeNull();
    expect(voiceDuration(0)).toBeNull();
    expect(voiceDuration(Number.NaN)).toBeNull();
    expect(VOICE_MAX_SECONDS).toBe(120);
    expect(formatVoiceDuration(24)).toBe("0:24");
    expect(formatVoiceDuration(65)).toBe("1:05");
  });

  it("réponses toutes faites : celles de départ tant que rien n'est enregistré", () => {
    expect(messageTemplates(null)).toHaveLength(6);
    expect(messageTemplates([])).toEqual([]);
    expect(
      messageTemplates([
        { title: " Merci ", body: "Merci !" },
        { title: "", body: "x" },
      ]),
    ).toEqual([{ title: "Merci", body: "Merci !" }]);
    expect(messageTemplates("abîmé")).toHaveLength(DEFAULT_MESSAGE_TEMPLATES.length);
  });

  it("réponses toutes faites : prénom et date de visite remplis", () => {
    const body = DEFAULT_MESSAGE_TEMPLATES[0]?.body ?? "";
    expect(fillMessageTemplate(body, { firstName: "Sophie", visit: "jeudi 24 déc. à 17 h" })).toBe(
      "C'est noté Sophie, je passe jeudi 24 déc. à 17 h. À bientôt !",
    );
    expect(fillMessageTemplate(body, {})).toBe(
      "C'est noté, je passe à la date convenue. À bientôt !",
    );
    expect(fillMessageTemplate("Merci {Prénom} !", { firstName: null })).toBe("Merci !");
  });
});
