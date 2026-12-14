import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  onsitePaymentWaitUntil,
  onsiteSignatureConsents,
  verifyDocusealSignature,
} from "../src/signature";

const secret = "whsec_test_menao";
const body = JSON.stringify({ event_type: "form.completed", data: { id: 7 } });
const sign = (timestamp: number, payload = body, key = secret) =>
  `${timestamp}.${createHmac("sha256", key).update(`${timestamp}.${payload}`).digest("hex")}`;

describe("webhook du prestataire de signature (F-13)", () => {
  it("signature HMAC valide et récente acceptée", async () => {
    const now = 1_791_000_000;
    expect(await verifyDocusealSignature(body, sign(now - 10), secret, now)).toBe(true);
  });

  it("refusée si le corps, le secret ou l'horodatage ne correspondent pas", async () => {
    const now = 1_791_000_000;
    expect(await verifyDocusealSignature(`${body} `, sign(now), secret, now)).toBe(false);
    expect(await verifyDocusealSignature(body, sign(now, body, "whsec_autre"), secret, now)).toBe(
      false,
    );
    expect(await verifyDocusealSignature(body, sign(now - 301), secret, now)).toBe(false);
    expect(await verifyDocusealSignature(body, sign(now + 301), secret, now)).toBe(false);
  });

  it("en-tête absent ou mal formé, secret manquant : refusée", async () => {
    const now = 1_791_000_000;
    for (const header of [null, "", "abc", `${now}.`, `${now}.zz`, `.${"a".repeat(64)}`]) {
      expect(await verifyDocusealSignature(body, header, secret, now)).toBe(false);
    }
    expect(await verifyDocusealSignature(body, sign(now), "", now)).toBe(false);
  });
});

describe("cases de la signature sur place (lot 111 D)", () => {
  it("rétractation pour un particulier, conditions MENAO pour un client MENAO", () => {
    expect(onsiteSignatureConsents({ menao: false, retractation: true })).toEqual([
      "document",
      "retractation",
      "echeancier",
      "cgu_prestataire",
    ]);
    expect(onsiteSignatureConsents({ menao: true, retractation: true })).toContain("cgu_menao");
    expect(onsiteSignatureConsents({ menao: false, retractation: false })).not.toContain(
      "retractation",
    );
  });
});

describe("délai sans paiement après une signature sur place (L221-10)", () => {
  it("court 7 jours après la signature, puis s'arrête", () => {
    expect(onsitePaymentWaitUntil("2026-12-14", "2026-12-14")).toBe("2026-12-21");
    expect(onsitePaymentWaitUntil("2026-12-28T10:00:00+01:00", "2027-01-04")).toBe("2027-01-04");
    expect(onsitePaymentWaitUntil("2026-12-14", "2026-12-22")).toBeNull();
    expect(onsitePaymentWaitUntil("", "2026-12-22")).toBeNull();
  });
});

it("prend le jour de Paris d'une signature juste avant minuit (UTC)", () => {
  expect(onsitePaymentWaitUntil("2026-12-14T23:30:00Z", "2026-12-22")).toBe("2026-12-22");
});
