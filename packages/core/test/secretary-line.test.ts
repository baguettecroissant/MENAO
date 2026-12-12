import { describe, expect, it } from "vitest";
import {
  SECRETARY_LINE_MESSAGES,
  callerPhonePairs,
  callerPhoneSpoken,
  calledNumberFromVapi,
  callerPhoneFromVapi,
  forwardedFromVapi,
  isInboundPhoneCall,
  phoneToE164,
  resolveSecretaryLine,
  secretaryLineMessage,
  vapiPhoneNumberId,
  type SecretaryLineEntry,
  type SecretaryNumberEntry,
} from "../src";

describe("numéro français au format E.164 (F-274, ADR 0470)", () => {
  it("numéro à dix chiffres, avec espaces, points ou tirets", () => {
    expect(phoneToE164("0612345678")).toBe("+33612345678");
    expect(phoneToE164("06 12 34 56 78")).toBe("+33612345678");
    expect(phoneToE164("06.12.34.56.78")).toBe("+33612345678");
    expect(phoneToE164("04-93-12-34-56")).toBe("+33493123456");
  });

  it("indicatif +33, 0033 ou 33, avec ou sans le zéro entre parenthèses", () => {
    expect(phoneToE164("+33612345678")).toBe("+33612345678");
    expect(phoneToE164("+33 6 12 34 56 78")).toBe("+33612345678");
    expect(phoneToE164("+33 (0)6 12 34 56 78")).toBe("+33612345678");
    expect(phoneToE164("0033 6 12 34 56 78")).toBe("+33612345678");
    expect(phoneToE164("33612345678")).toBe("+33612345678");
  });

  it("numéro étranger écrit avec « + » : gardé tel quel", () => {
    expect(phoneToE164("+41 21 123 45 67")).toBe("+41211234567");
    expect(phoneToE164("+44 20 7946 0958")).toBe("+442079460958");
  });

  it("refuse ce qui n'est pas un numéro", () => {
    expect(phoneToE164("")).toBeNull();
    expect(phoneToE164("anonymous")).toBeNull();
    expect(phoneToE164("061234567")).toBeNull();
    expect(phoneToE164("06123456789")).toBeNull();
    expect(phoneToE164("0012345678")).toBeNull();
    expect(phoneToE164("+0612345678")).toBeNull();
    expect(phoneToE164(612345678)).toBeNull();
    expect(phoneToE164(null)).toBeNull();
  });
});

describe("numéro de l'appelant lu à voix haute", () => {
  it("numéro français : paires en toutes lettres, comme on le dit en France", () => {
    expect(callerPhoneSpoken("+33612345678")).toBe(
      "zéro six, douze, trente-quatre, cinquante-six, soixante-dix-huit",
    );
    expect(callerPhoneSpoken("+33493710180")).toBe(
      "zéro quatre, quatre-vingt-treize, soixante et onze, zéro un, quatre-vingts",
    );
    expect(callerPhoneSpoken("+33700219190")).toBe(
      "zéro sept, zéro zéro, vingt et un, quatre-vingt-onze, quatre-vingt-dix",
    );
  });

  it("numéro étranger : chiffre par chiffre", () => {
    expect(callerPhoneSpoken("+41211234567")).toBe(
      "plus, quatre, un, deux, un, un, deux, trois, quatre, cinq, six, sept",
    );
  });

  it("numéro masqué ou illisible : vide", () => {
    expect(callerPhoneSpoken(null)).toBe("");
    expect(callerPhoneSpoken("")).toBe("");
    expect(callerPhoneSpoken("anonymous")).toBe("");
  });
});

describe("lecture des messages de Vapi", () => {
  it("numéro de l'appelant : call.customer.number, sinon customer.number", () => {
    expect(callerPhoneFromVapi({ call: { customer: { number: "+33612345678" } } })).toBe(
      "+33612345678",
    );
    expect(callerPhoneFromVapi({ customer: { number: "+33612345678" } })).toBe("+33612345678");
  });

  it("numéros masqués de Twilio : rien", () => {
    for (const masked of ["+266696687", "+7378742833", "+2562533", "+8656696", "anonymous"]) {
      expect(callerPhoneFromVapi({ call: { customer: { number: masked } } })).toBeNull();
    }
    expect(callerPhoneFromVapi({})).toBeNull();
    expect(callerPhoneFromVapi(null)).toBeNull();
  });

  it("numéro d'origine du renvoi : call.transport.forwardedFrom (Twilio)", () => {
    expect(
      forwardedFromVapi({
        call: { transport: { provider: "twilio", forwardedFrom: "+33493123456" } },
      }),
    ).toBe("+33493123456");
  });

  it("en-tête SIP Diversion ou anciens champs, sans planter", () => {
    expect(
      forwardedFromVapi({
        call: {
          phoneCallProviderDetails: {
            sip: { headers: { Diversion: "<sip:+33493123456@carrier.example>;reason=no-answer" } },
          },
        },
      }),
    ).toBe("+33493123456");
    expect(
      forwardedFromVapi({ call: { phoneCallProviderDetails: { ForwardedFrom: "0493123456" } } }),
    ).toBe("+33493123456");
    expect(forwardedFromVapi({ call: { transport: "bizarre" } })).toBeNull();
    expect(forwardedFromVapi({})).toBeNull();
    expect(forwardedFromVapi(undefined)).toBeNull();
  });
});

describe("numéro appelé et type d'appel", () => {
  it("numéro appelé : phoneNumber.number, sinon call.phoneNumber.number", () => {
    expect(calledNumberFromVapi({ phoneNumber: { number: "+33970000001" } })).toBe("+33970000001");
    expect(calledNumberFromVapi({ call: { phoneNumber: { number: "+33970000001" } } })).toBe(
      "+33970000001",
    );
    expect(calledNumberFromVapi({ call: {} })).toBeNull();
  });

  it("identifiant Vapi du numéro, borné", () => {
    expect(vapiPhoneNumberId({ call: { phoneNumberId: "pn_1" } })).toBe("pn_1");
    expect(vapiPhoneNumberId({ call: { phoneNumberId: "x".repeat(101) } })).toBeNull();
    expect(vapiPhoneNumberId({})).toBeNull();
  });

  it("vrai appel entrant ou appel d'essai depuis le site", () => {
    expect(isInboundPhoneCall({ call: { type: "inboundPhoneCall" } })).toBe(true);
    expect(isInboundPhoneCall({ call: { type: "webCall" } })).toBe(false);
    expect(isInboundPhoneCall(null)).toBe(false);
  });
});

describe("artisan d'un appel arrivé sur un numéro de la secrétaire", () => {
  const A = "a0000000-0000-4000-8000-000000000001";
  const B = "a0000000-0000-4000-8000-000000000002";
  const numbers: SecretaryNumberEntry[] = [
    { e164: "+33970000001", kind: "partage", artisanId: null, active: true },
    { e164: "+33970000002", kind: "dedie", artisanId: B, active: true },
    { e164: "+33970000003", kind: "partage", artisanId: null, active: false },
    { e164: "+33970000004", kind: "dedie", artisanId: null, active: true },
  ];
  const lines: SecretaryLineEntry[] = [
    { artisanId: A, forwardLine: "+33493000001", included: true, paused: false },
    { artisanId: B, forwardLine: "+33493000002", included: true, paused: false },
  ];
  const resolve = (called: string | null, forwarded: string | null, l = lines) =>
    resolveSecretaryLine({ called, forwarded, numbers, lines: l });

  it("numéro partagé : l'artisan de la ligne renvoyée", () => {
    expect(resolve("+33970000001", "+33493000001")).toEqual({
      ok: true,
      artisanId: A,
      via: "renvoi",
    });
    expect(resolve("+33970000001", "+33493000002")).toEqual({
      ok: true,
      artisanId: B,
      via: "renvoi",
    });
  });

  it("numéros écrits autrement : normalisés avant la comparaison", () => {
    expect(resolve("09 70 00 00 01", "04.93.00.00.01")).toMatchObject({ ok: true, artisanId: A });
  });

  it("le numéro d'origine passe avant le numéro dédié", () => {
    expect(resolve("+33970000002", "+33493000001")).toMatchObject({ artisanId: A, via: "renvoi" });
  });

  it("numéro dédié : son artisan quand l'origine est absente ou inconnue", () => {
    expect(resolve("+33970000002", null)).toEqual({ ok: true, artisanId: B, via: "dedie" });
    expect(resolve("+33970000002", "+33600000000")).toMatchObject({ artisanId: B, via: "dedie" });
  });

  it("numéro partagé sans origine reconnue : non attribué", () => {
    expect(resolve("+33970000001", null)).toEqual({ ok: false, reason: "non_attribue" });
    expect(resolve("+33970000001", "+33600000000")).toEqual({ ok: false, reason: "non_attribue" });
    expect(resolve("+33970000004", null)).toEqual({ ok: false, reason: "non_attribue" });
  });

  it("numéro appelé inconnu ou coupé : refusé, même avec une origine connue", () => {
    expect(resolve("+33970000009", "+33493000001")).toEqual({
      ok: false,
      reason: "numero_inconnu",
    });
    expect(resolve("+33970000003", "+33493000001")).toEqual({
      ok: false,
      reason: "numero_inconnu",
    });
    expect(resolve(null, "+33493000001")).toEqual({ ok: false, reason: "numero_inconnu" });
  });

  it("secrétaire hors formule ou en pause", () => {
    const off = lines.map((l) => (l.artisanId === A ? { ...l, included: false } : l));
    expect(resolve("+33970000001", "+33493000001", off)).toEqual({
      ok: false,
      reason: "non_inclus",
    });
    const paused = lines.map((l) => (l.artisanId === B ? { ...l, paused: true } : l));
    expect(resolve("+33970000002", null, paused)).toEqual({ ok: false, reason: "pause" });
    expect(resolve("+33970000002", null, [])).toEqual({ ok: false, reason: "non_inclus" });
  });
});

describe("messages lus quand la secrétaire ne prend pas l'appel", () => {
  it("rien sur l'entreprise ni sur MENAO", () => {
    expect(secretaryLineMessage("numero_inconnu")).toBe(SECRETARY_LINE_MESSAGES.nonAttribue);
    expect(secretaryLineMessage("non_attribue")).toBe(SECRETARY_LINE_MESSAGES.nonAttribue);
    expect(secretaryLineMessage("pause")).toBe(SECRETARY_LINE_MESSAGES.injoignable);
    expect(secretaryLineMessage("non_inclus")).toBe(SECRETARY_LINE_MESSAGES.injoignable);
    expect(secretaryLineMessage("indisponible")).toBe(SECRETARY_LINE_MESSAGES.indisponible);
    for (const text of Object.values(SECRETARY_LINE_MESSAGES)) {
      expect(text).not.toMatch(/menao|\d/i);
    }
  });
});

describe("numéro de l'appelant relu mot pour mot (F-279)", () => {
  it("numéro français : cinq paires de chiffres", () => {
    expect(callerPhonePairs("+33782997502")).toBe("07 82 99 75 02");
    expect(callerPhonePairs("07.82.99.75.02")).toBe("07 82 99 75 02");
  });

  it("numéro étranger : chiffre par chiffre en toutes lettres ; masqué : vide", () => {
    expect(callerPhonePairs("+41211234567")).toBe(callerPhoneSpoken("+41211234567"));
    expect(callerPhonePairs(null)).toBe("");
    expect(callerPhonePairs("+266696687")).toBe("");
  });
});
