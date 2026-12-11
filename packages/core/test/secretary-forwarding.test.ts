import { describe, expect, it } from "vitest";
import {
  SECRETARY_CHECK,
  SECRETARY_CHECK_INBOUND_MESSAGE,
  forwardingCodes,
  isForwardMode,
  lineCheckOutcome,
  nationalNumber,
  parseSecretaryLine,
  pickSecretaryTarget,
  secretaryCheckCallBody,
  secretaryLineState,
  telHref,
  type SecretaryLine,
} from "../src";

describe("codes de renvoi à composer (F-275, ADR 0471)", () => {
  it("sans réponse, occupé ou injoignable : **004*numéro national**20#", () => {
    const codes = forwardingCodes("+33970021901", "sans_reponse");
    expect(codes).toEqual({
      activation: "**004*0970021901**20#",
      deactivation: "##004#",
      activationHref: "tel:**004*0970021901**20%23",
      deactivationHref: "tel:%23%23004%23",
    });
  });

  it("tout le temps : **21*numéro national#", () => {
    const codes = forwardingCodes("+33970021901", "toujours");
    expect(codes?.activation).toBe("**21*0970021901#");
    expect(codes?.deactivation).toBe("##21#");
    expect(codes?.activationHref).toBe("tel:**21*0970021901%23");
    expect(codes?.deactivationHref).toBe("tel:%23%2321%23");
  });

  it("numéro étranger : gardé au format international", () => {
    expect(forwardingCodes("+3225551234", "toujours")?.activation).toBe("**21*+3225551234#");
  });

  it("numéro cible invalide ou mode inconnu : rien", () => {
    expect(forwardingCodes("0970021901", "toujours")).toBeNull();
    expect(forwardingCodes("", "sans_reponse")).toBeNull();
    expect(forwardingCodes("+33970021901", "jamais" as never)).toBeNull();
  });

  it("lien tel: : « # » encodé, « * » et « + » gardés", () => {
    expect(telHref("*#06#")).toBe("tel:*%2306%23");
    expect(telHref("+33612345678")).toBe("tel:+33612345678");
  });

  it("numéro national et modes", () => {
    expect(nationalNumber("+33612345678")).toBe("0612345678");
    expect(nationalNumber("+41215551234")).toBe("+41215551234");
    expect(isForwardMode("sans_reponse")).toBe(true);
    expect(isForwardMode("toujours")).toBe(true);
    expect(isForwardMode("autre")).toBe(false);
    expect(isForwardMode(null)).toBe(false);
  });
});

describe("numéro MENAO à composer", () => {
  const A = "a0000000-0000-4000-8000-000000000001";
  const numbers = [
    { e164: "+33970000009", kind: "partage" as const, artisanId: null, active: false },
    { e164: "+33970000001", kind: "partage" as const, artisanId: null, active: true },
    { e164: "+33970000002", kind: "partage" as const, artisanId: null, active: true },
    { e164: "+33970000003", kind: "dedie" as const, artisanId: "autre", active: true },
  ];

  it("le premier numéro partagé actif", () => {
    expect(pickSecretaryTarget(numbers, A)).toBe("+33970000001");
  });

  it("le numéro dédié de l'artisan passe avant", () => {
    const withOwn = [
      ...numbers,
      { e164: "+33970000004", kind: "dedie" as const, artisanId: A, active: true },
    ];
    expect(pickSecretaryTarget(withOwn, A)).toBe("+33970000004");
    const inactive = withOwn.map((n) => (n.e164 === "+33970000004" ? { ...n, active: false } : n));
    expect(pickSecretaryTarget(inactive, A)).toBe("+33970000001");
  });

  it("aucun numéro actif : rien", () => {
    const none = numbers.filter((n) => !n.active || n.kind === "dedie");
    expect(pickSecretaryTarget(none, A)).toBeNull();
  });
});

describe("état de la ligne", () => {
  it("lecture défensive de my_secretary_line()", () => {
    expect(
      parseSecretaryLine({
        ligne: "+33612345678",
        mode: "sans_reponse",
        numero: "+33970000001",
        verifiee_le: "2026-12-11T10:00:00Z",
        en_pause: true,
      }),
    ).toEqual({
      line: "+33612345678",
      mode: "sans_reponse",
      target: "+33970000001",
      verifiedAt: "2026-12-11T10:00:00Z",
      paused: true,
    });
    expect(parseSecretaryLine(null)).toEqual({
      line: null,
      mode: null,
      target: null,
      verifiedAt: null,
      paused: false,
    });
    expect(parseSecretaryLine({ ligne: 12, mode: "autre", en_pause: "oui" })).toEqual({
      line: null,
      mode: null,
      target: null,
      verifiedAt: null,
      paused: false,
    });
  });

  const base: SecretaryLine = {
    line: "+33612345678",
    mode: "toujours",
    target: "+33970000001",
    verifiedAt: null,
    paused: false,
  };

  it("pas branchée, en attente, vérifiée", () => {
    expect(secretaryLineState({ ...base, line: null, mode: null })).toBe("non_branchee");
    expect(secretaryLineState(base)).toBe("attente");
    expect(secretaryLineState({ ...base, verifiedAt: "2026-12-11T10:00:00Z" })).toBe("verifiee");
  });

  it("vérification : branchée dès qu'un appel est arrivé depuis le lancement", () => {
    const start = new Date("2026-12-11T10:00:00Z");
    const later = new Date(start.getTime() + 10_000);
    expect(lineCheckOutcome(base, start, later)).toBe("attente");
    expect(lineCheckOutcome({ ...base, verifiedAt: "2026-12-11T10:00:05Z" }, start, later)).toBe(
      "branchee",
    );
    // Ancienne vérification : il faut un nouvel appel.
    expect(lineCheckOutcome({ ...base, verifiedAt: "2026-12-10T10:00:00Z" }, start, later)).toBe(
      "attente",
    );
    // Horloges un peu décalées : quelques secondes de marge.
    expect(lineCheckOutcome({ ...base, verifiedAt: "2026-12-11T09:59:58Z" }, start, later)).toBe(
      "branchee",
    );
    const timeout = new Date(start.getTime() + SECRETARY_CHECK.timeoutMs);
    expect(lineCheckOutcome(base, start, timeout)).toBe("echec");
    expect(lineCheckOutcome({ ...base, line: null }, start, later)).toBe("echec");
  });
});

describe("appel de vérification (Vapi, POST /call)", () => {
  it("numéro MENAO, ligne de l'artisan, assistante très courte sans serveur", () => {
    const body = secretaryCheckCallBody({ phoneNumberId: "pn_1", line: "+33612345678" });
    expect(body.phoneNumberId).toBe("pn_1");
    expect(body.customer).toEqual({ number: "+33612345678" });
    expect(body.assistant.maxDurationSeconds).toBe(SECRETARY_CHECK.maxCallSeconds);
    expect(body.assistant.maxDurationSeconds).toBeGreaterThanOrEqual(10);
    expect(body.assistant.serverMessages).toEqual([]);
    expect(body.assistant.voicemailDetection).toBe("off");
    expect(body.assistant.firstMessage).toMatch(/au revoir\.$/i);
    expect(body.assistant.endCallPhrases).toContain("au revoir");
  });

  it("phrase lue quand l'appel revient par le renvoi", () => {
    expect(SECRETARY_CHECK_INBOUND_MESSAGE).toMatch(/branchée/);
    expect(SECRETARY_CHECK.perHour).toBe(3);
  });
});
