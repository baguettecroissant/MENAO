import { describe, expect, it } from "vitest";
import {
  einvoiceConnectionActive,
  einvoiceConnectionStatus,
  einvoiceDirectoryEntry,
  einvoiceCompanyMatches,
  einvoiceStatusEvent,
  einvoiceSyncDue,
  sirenOfSiret,
  superPdpAuthorizeUrl,
  superPdpErrorCode,
  superPdpInvoiceId,
} from "../src/einvoice-connection";

describe("einvoiceConnectionStatus", () => {
  it("refusée si l'identité ou l'entreprise est refusée", () => {
    expect(einvoiceConnectionStatus({ company: "failed", user: "verified", entries: [] })).toBe(
      "refusee",
    );
    expect(einvoiceConnectionStatus({ company: "verified", user: "failed", entries: [] })).toBe(
      "refusee",
    );
  });
  it("en cours tant que l'entreprise n'est pas vérifiée", () => {
    expect(
      einvoiceConnectionStatus({ company: "needs_review", user: "verified", entries: [] }),
    ).toBe("en_cours");
    expect(
      einvoiceConnectionStatus({ company: null, user: null, entries: [{ status: "created" }] }),
    ).toBe("en_cours");
  });
  it("reliée dès qu'une adresse de réception est active", () => {
    expect(
      einvoiceConnectionStatus({
        company: "verified",
        user: "verified",
        entries: [{ status: "error" }, { status: "created" }],
      }),
    ).toBe("reliee");
  });
  it("transfert quand l'adresse attend ou est en erreur", () => {
    expect(
      einvoiceConnectionStatus({
        company: "verified",
        user: "verified",
        entries: [{ status: "pending" }],
      }),
    ).toBe("transfert");
    expect(
      einvoiceConnectionStatus({
        company: "verified",
        user: "verified",
        entries: [{ status: "error" }],
      }),
    ).toBe("transfert");
  });
  it("ailleurs sans adresse de réception ; les reply-to ne comptent pas", () => {
    expect(einvoiceConnectionStatus({ company: "verified", user: "verified", entries: [] })).toBe(
      "ailleurs",
    );
    expect(
      einvoiceConnectionStatus({
        company: "verified",
        user: "verified",
        entries: [{ status: "created", is_replyto: true }],
      }),
    ).toBe("ailleurs");
  });
  it("relève seulement quand l'accès est valable", () => {
    expect(einvoiceConnectionActive("reliee")).toBe(true);
    expect(einvoiceConnectionActive("transfert")).toBe(true);
    expect(einvoiceConnectionActive("a_reconnecter")).toBe(false);
    expect(einvoiceConnectionActive("deliee")).toBe(false);
    expect(einvoiceConnectionActive("refusee")).toBe(false);
  });
});

describe("einvoiceSyncDue", () => {
  const now = new Date("2026-12-18T10:00:00Z");
  it("toujours due la première fois", () => {
    expect(einvoiceSyncDue(null, now)).toBe(true);
    expect(einvoiceSyncDue("n'importe quoi", now)).toBe(true);
  });
  it("toutes les 15 minutes, avec une minute de marge", () => {
    expect(einvoiceSyncDue("2026-12-18T09:46:00Z", now)).toBe(true);
    expect(einvoiceSyncDue("2026-12-18T09:47:00Z", now)).toBe(false);
  });
  it("demandée : 2 minutes au moins", () => {
    expect(einvoiceSyncDue("2026-12-18T09:58:00Z", now, true)).toBe(true);
    expect(einvoiceSyncDue("2026-12-18T09:59:00Z", now, true)).toBe(false);
  });
});

describe("superPdpAuthorizeUrl", () => {
  const base = {
    clientId: "client",
    redirectUri: "https://exemple.supabase.co/functions/v1/superpdp-oauth",
    state: "etat",
    codeChallenge: "defi",
  };
  it("production : e-mail et SIREN pré-remplis, réception imposée, PKCE", () => {
    const url = new URL(
      superPdpAuthorizeUrl({
        ...base,
        env: "production",
        email: "artisan@exemple.fr",
        siren: "123456789",
      }),
    );
    expect(url.origin + url.pathname).toBe("https://api.superpdp.tech/oauth2/authorize");
    const p = url.searchParams;
    expect(p.get("response_type")).toBe("code");
    expect(p.get("code_challenge_method")).toBe("S256");
    expect(p.get("superpdp_send_and_receive")).toBe("receive");
    expect(p.get("login_hint")).toBe("artisan@exemple.fr");
    expect(p.get("superpdp_company_number")).toBe("123456789");
    expect(p.get("superpdp_company_number_scheme")).toBe("fr_siren");
  });
  it("bac à sable : aucune entreprise pré-remplie ; e-mail invalide ignoré", () => {
    const p = new URL(
      superPdpAuthorizeUrl({ ...base, env: "sandbox", email: "pas un mail", siren: "123456789" }),
    ).searchParams;
    expect(p.get("superpdp_company_number")).toBeNull();
    expect(p.get("login_hint")).toBeNull();
  });
});

describe("einvoiceCompanyMatches", () => {
  it("production : le SIREN relié doit être celui du SIRET de la fiche", () => {
    expect(einvoiceCompanyMatches("production", "861340206", "86134020600007")).toBe(true);
    expect(einvoiceCompanyMatches("production", "000000001", "86134020600007")).toBe(false);
    expect(einvoiceCompanyMatches("production", null, "86134020600007")).toBe(false);
    expect(einvoiceCompanyMatches("production", "861340206", null)).toBe(false);
    expect(einvoiceCompanyMatches("production", "861340206", "86134")).toBe(false);
  });
  it("bac à sable : entreprises fictives, toujours accepté", () => {
    expect(einvoiceCompanyMatches("sandbox", "000000001", "86134020600007")).toBe(true);
  });
});

describe("einvoiceDirectoryEntry et sirenOfSiret", () => {
  it("SIREN seul en production ; rien à créer au bac à sable", () => {
    expect(einvoiceDirectoryEntry("production", "123456789")).toEqual({
      directory: "ppf",
      identifier: "123456789",
    });
    expect(einvoiceDirectoryEntry("sandbox", "000000002")).toBeNull();
    expect(einvoiceDirectoryEntry("production", "12")).toBeNull();
  });
  it("SIREN d'un SIRET", () => {
    expect(sirenOfSiret("12345678900012")).toBe("123456789");
    expect(sirenOfSiret("123 456 789")).toBe("123456789");
    expect(sirenOfSiret("abc")).toBeNull();
    expect(sirenOfSiret(null)).toBeNull();
  });
});

describe("einvoiceStatusEvent", () => {
  it("prise en charge à l'arrivée", () => {
    expect(einvoiceStatusEvent({ platformInvoiceId: "42", status: "recue" })).toEqual({
      invoice_id: 42,
      status_code: "fr:204",
    });
  });
  it("refus avec code motif et note", () => {
    const event = einvoiceStatusEvent({
      platformInvoiceId: "42",
      status: "refusee",
      reason: "doublon",
      note: "  déjà   reçue  ",
    });
    expect(event?.status_code).toBe("fr:210");
    expect(event?.details?.[0]?.reason).toBe("DOUBLON");
    expect(event?.details?.[0]?.notes?.[0]?.contents[0]?.content).toBe(
      "Facture en double : déjà reçue",
    );
  });
  it("motif inconnu → autre ; repli « AUTRE » si la plateforme refuse le code", () => {
    expect(
      einvoiceStatusEvent({ platformInvoiceId: "1", status: "refusee", reason: "??" })?.details?.[0]
        ?.reason,
    ).toBe("AUTRE");
    expect(
      einvoiceStatusEvent({
        platformInvoiceId: "1",
        status: "refusee",
        reason: "prix",
        fallback: true,
      })?.details?.[0]?.reason,
    ).toBe("AUTRE");
  });
  it("identifiant non numérique (import d'essai) : rien à renvoyer", () => {
    expect(einvoiceStatusEvent({ platformInvoiceId: "test-1", status: "recue" })).toBeNull();
  });
});

describe("divers", () => {
  it("identifiant de facture", () => {
    expect(superPdpInvoiceId(12)).toBe(12);
    expect(superPdpInvoiceId(0)).toBeNull();
    expect(superPdpInvoiceId("12")).toBeNull();
  });
  it("codes d'erreur courts", () => {
    expect(superPdpErrorCode(null)).toBe("reseau");
    expect(superPdpErrorCode(401)).toBe("jeton");
    expect(superPdpErrorCode(400)).toBe("requete");
    expect(superPdpErrorCode(429)).toBe("limite");
    expect(superPdpErrorCode(503)).toBe("plateforme");
    expect(superPdpErrorCode(404)).toBe("http_404");
  });
});
