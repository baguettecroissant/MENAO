import { describe, expect, it } from "vitest";
import { canCallAgain, visitCallResult } from "../src/visit-call-texts";
import {
  parseVisitCall,
  parseVisitCallAnswer,
  visitCallBody,
  visitCallEnd,
  visitCallGreeting,
  visitCallRefusal,
  visitCallVoicemail,
  visitWhenSpoken,
  type VisitCall,
} from "../src/visit-call";

const now = new Date("2027-01-04T15:00:00Z"); // lundi, 16 h à Paris
const at = new Date("2027-01-05T13:00:00Z"); // mardi, 14 h à Paris
const base = { voice: "claire", company: "Plomberie Paul", startsAt: at, now };

describe("visitWhenSpoken", () => {
  it("dit demain, aujourd'hui ou le jour complet", () => {
    expect(visitWhenSpoken(at, now)).toBe("demain à quatorze heures");
    expect(visitWhenSpoken(new Date("2027-01-04T16:30:00Z"), now)).toBe(
      "aujourd'hui à dix-sept heures trente",
    );
    expect(visitWhenSpoken(new Date("2027-01-07T08:00:00Z"), now)).toBe(
      "le jeudi sept janvier à neuf heures",
    );
  });
  it("suit le jour de Paris, pas celui de Londres", () => {
    // 23 h 30 UTC = 0 h 30 le 5 à Paris : le 5 est « aujourd'hui ».
    expect(visitWhenSpoken(at, new Date("2027-01-04T23:30:00Z"))).toBe(
      "aujourd'hui à quatorze heures",
    );
  });
});

describe("phrases", () => {
  it("se présente comme assistante vocale de l'entreprise", () => {
    expect(visitCallGreeting(base)).toBe(
      "Bonjour, ici Manon, l'assistante vocale de Plomberie Paul. Je vous appelle au sujet de votre rendez-vous de demain à quatorze heures. Est-ce que cet horaire vous convient toujours ?",
    );
  });
  it("accorde au masculin et élide « aujourd'hui »", () => {
    const text = visitCallGreeting({
      ...base,
      voice: "marcel",
      now: new Date("2027-01-05T08:00:00Z"),
    });
    expect(text).toContain("l'assistant vocal de");
    expect(text).toContain("rendez-vous d'aujourd'hui à quatorze heures");
  });
  it("laisse le jour complet sur le répondeur, jamais « demain »", () => {
    const text = visitCallVoicemail(base);
    expect(text).toContain("du mardi cinq janvier à quatorze heures");
    expect(text).not.toContain("demain");
  });
});

describe("visitCallBody", () => {
  const body = visitCallBody({
    ...base,
    phoneNumberId: "num",
    phone: "+33600000000",
    serverUrl: "https://exemple.test/f?appel=1",
    serverSecret: "s",
    speechUrl: "https://exemple.test/voix",
  });
  it("ne garde ni audio ni conversation", () => {
    expect(body.assistant.artifactPlan).toEqual({
      recordingEnabled: false,
      transcriptPlan: { enabled: false },
    });
  });
  it("ne prévient que de la réponse et de la fin", () => {
    expect(body.assistant.serverMessages).toEqual(["tool-calls", "end-of-call-report"]);
    expect(body.assistant.server.headers["x-vapi-secret"]).toBe("s");
  });
  it("la première phrase ne raccroche pas l'appel", () => {
    for (const phrase of body.assistant.endCallPhrases)
      expect(body.assistant.firstMessage.toLowerCase()).not.toContain(phrase);
  });
});

describe("réponse et fin d'appel", () => {
  it("lit la réponse et borne la note", () => {
    expect(parseVisitCallAnswer({ reponse: "confirme", note: "" })).toEqual({
      answer: "confirme",
      note: null,
    });
    expect(
      parseVisitCallAnswer({ reponse: "a_decaler", note: "x".repeat(900) })?.note?.length,
    ).toBeLessThanOrEqual(200);
    expect(parseVisitCallAnswer({ reponse: "oui" })).toBeNull();
  });
  it("classe la raison de fin", () => {
    expect(visitCallEnd("voicemail")).toBe("repondeur");
    expect(visitCallEnd("customer-did-not-answer")).toBe("sans_reponse");
    expect(visitCallEnd("customer-busy")).toBe("sans_reponse");
    expect(visitCallEnd("call.in-progress.error-vapifault-openai-llm-failed")).toBe("echec");
    expect(visitCallEnd("assistant-said-end-call-phrase")).toBe("repondu");
    expect(visitCallEnd(undefined)).toBe("echec");
  });
  it("un appel sans nouvelles n'est plus en cours", () => {
    const row = { status: "lance", created_at: "2027-01-04T14:50:00Z" };
    expect(parseVisitCall(row, now)?.status).toBe("echec");
    expect(parseVisitCall({ ...row, created_at: "2027-01-04T14:59:00Z" }, now)?.status).toBe(
      "lance",
    );
    expect(parseVisitCall({ status: "?" }, now)).toBeNull();
  });
  it("un refus inconnu devient « indisponible »", () => {
    expect(visitCallRefusal("quota")).toBe("quota");
    expect(visitCallRefusal("xyz")).toBe("indisponible");
  });
});

describe("textes de l'appel", () => {
  const call = (over: Partial<VisitCall>): VisitCall => ({
    status: "repondu",
    answer: null,
    note: null,
    at: "2027-01-04T15:04:00Z",
    ...over,
  });
  it("dit ce qu'a donné l'appel", () => {
    const say = (over: Partial<VisitCall>) => visitCallResult(call(over), "Manon", "16h04");
    expect(say({ answer: "confirme" })).toBe("Visite confirmée au téléphone à 16h04.");
    expect(say({ answer: "a_decaler" })).toContain("demande à décaler");
    expect(say({ answer: "autre" })).toContain("sans dire s'il sera là");
    expect(say({ status: "repondeur" })).toBe("Répondeur à 16h04 : Manon a laissé un message.");
    expect(say({ status: "sans_reponse" })).toBe("Pas de réponse à 16h04.");
    expect(say({ status: "echec" })).toContain("n'a pas abouti");
  });
  it("propose un nouvel appel seulement quand le client n'a pas tranché", () => {
    expect(canCallAgain(call({ status: "sans_reponse" }))).toBe(true);
    expect(canCallAgain(call({ answer: "autre" }))).toBe(true);
    expect(canCallAgain(call({ status: "lance" }))).toBe(false);
    expect(canCallAgain(call({ answer: "confirme" }))).toBe(false);
    expect(canCallAgain(call({ answer: "a_decaler" }))).toBe(false);
  });
});
