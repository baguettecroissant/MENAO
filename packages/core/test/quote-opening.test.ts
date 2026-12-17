import { describe, expect, it } from "vitest";
import { chantierAwaitsQuoteReply, quoteAwaitsReply, quoteOpeningState } from "../src";

const AT = "2026-12-29T09:30:00Z";

describe("quoteOpeningState", () => {
  it("rien sans suivi (brouillon, devis envoyé avant le suivi)", () => {
    expect(quoteOpeningState(null, true)).toBeNull();
  });

  it("ouvert : nombre et dernière ouverture, réponse attendue ou non", () => {
    const opened = { kind: "opened", count: 3, lastOpenedAt: AT };
    expect(quoteOpeningState({ open_count: 3, last_opened_at: AT }, true)).toEqual(opened);
    expect(quoteOpeningState({ open_count: 3, last_opened_at: AT }, false)).toEqual(opened);
  });

  it("« pas encore ouvert » seulement quand une réponse est attendue", () => {
    expect(quoteOpeningState({ open_count: 0, last_opened_at: null }, true)).toEqual({
      kind: "notOpened",
    });
    expect(quoteOpeningState({ open_count: 0, last_opened_at: null }, false)).toBeNull();
  });

  it("nombre nul ou sans date : pas encore ouvert", () => {
    expect(quoteOpeningState({ open_count: null, last_opened_at: null }, true)).toEqual({
      kind: "notOpened",
    });
    expect(quoteOpeningState({ open_count: 2, last_opened_at: null }, true)).toEqual({
      kind: "notOpened",
    });
  });
});

describe("réponse attendue", () => {
  it("selon l'étape du chantier", () => {
    expect(chantierAwaitsQuoteReply("devis_envoye")).toBe(true);
    expect(chantierAwaitsQuoteReply("devis_en_revision")).toBe(true);
    expect(chantierAwaitsQuoteReply("devis_signe")).toBe(false);
    expect(chantierAwaitsQuoteReply("rdv_planifie")).toBe(false);
  });

  it("selon l'état du devis", () => {
    expect(quoteAwaitsReply("envoye")).toBe(true);
    expect(quoteAwaitsReply("signe")).toBe(false);
    expect(quoteAwaitsReply("revision_demandee")).toBe(false);
  });
});
