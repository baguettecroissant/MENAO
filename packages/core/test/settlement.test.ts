import { describe, expect, it } from "vitest";
import {
  CASH_ADVICE_MAX_CENTS,
  cashAboveAdvice,
  isRecordedSettlement,
  PAYMENT_METHODS,
  SETTLEMENT_METHODS,
  settleableKinds,
  settlementDateError,
} from "../src/settlement";

describe("règlements notés par l'entreprise (lot 111 C1)", () => {
  it("quatre moyens notés, Stripe à part", () => {
    expect(SETTLEMENT_METHODS).toEqual(["virement", "cheque", "especes", "carte_hors_menao"]);
    expect(PAYMENT_METHODS[0]).toBe("stripe");
    expect(isRecordedSettlement("cheque")).toBe(true);
    expect(isRecordedSettlement("stripe")).toBe(false);
    expect(isRecordedSettlement(null)).toBe(false);
  });

  it("date reçue : pas dans le futur, moins d'un an (comme en base)", () => {
    expect(settlementDateError("2026-12-15", "2026-12-15")).toBeNull();
    expect(settlementDateError("2025-12-14", "2026-12-15")).toBeNull();
    expect(settlementDateError("2026-12-16", "2026-12-15")).toBe("futur");
    expect(settlementDateError("2025-12-13", "2026-12-15")).toBe("trop_ancien");
    expect(settlementDateError("2026-02-31", "2026-12-15")).toBe("invalide");
    expect(settlementDateError("", "2026-12-15")).toBe("invalide");
  });

  it("espèces au-delà de 1 000 € : prévenir sans bloquer", () => {
    expect(cashAboveAdvice("especes", CASH_ADVICE_MAX_CENTS)).toBe(false);
    expect(cashAboveAdvice("especes", CASH_ADVICE_MAX_CENTS + 1)).toBe(true);
    expect(cashAboveAdvice("cheque", 10_000_000)).toBe(false);
  });

  it("étapes qui se notent selon l'état du chantier (mêmes règles qu'en base)", () => {
    expect(settleableKinds("devis_signe")).toEqual(["acompte"]);
    expect(settleableKinds("en_cours")).toEqual(["demarrage"]);
    expect(settleableKinds("reserves_a_lever")).toEqual(["demarrage"]);
    expect(settleableKinds("receptionne")).toEqual(["solde"]);
    expect(settleableKinds("planifie")).toEqual([]);
    expect(settleableKinds("cloture")).toEqual([]);
  });
});
