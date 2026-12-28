import { describe, expect, it } from "vitest";
import {
  INSTALLMENT_COUNTS,
  connectAccountFromStripe,
  installmentFeeCents,
  installmentsAmountOk,
  parseInstallments,
  parseLinkPaymentView,
} from "../src";

describe("paiement en plusieurs fois (F-447)", () => {
  it("de 50 à 5 000 € par paiement, bornes comprises", () => {
    expect([4_999, 5_000, 150_000, 500_000, 500_001].map(installmentsAmountOk)).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
    expect(installmentsAmountOk(5_000.5)).toBe(false);
    expect(installmentsAmountOk(Number.NaN)).toBe(false);
  });

  it("frais de l'artisan : le pourcentage plus 30 centimes", () => {
    expect(INSTALLMENT_COUNTS.map((n) => installmentFeeCents(150_000, n))).toEqual([
      5_880, 6_780, 8_805,
    ]);
    expect(INSTALLMENT_COUNTS.map((n) => installmentFeeCents(500_000, n))).toEqual([
      19_530, 22_530, 29_280,
    ]);
    // Arrondi au centime : 4,5 % de 66,67 € = 3,00015 €.
    expect(installmentFeeCents(6_667, 3)).toBe(330);
  });

  it("où en est l'artisan", () => {
    const base = { formule: true, individuel: false, compte: true, alma: "active", actif: true };
    expect(parseInstallments(base)).toEqual({ step: "pret", enabled: true });
    expect(parseInstallments({ ...base, actif: false })).toEqual({ step: "pret", enabled: false });
    expect(parseInstallments({ ...base, formule: false })).toEqual({
      step: "formule",
      enabled: false,
    });
    expect(parseInstallments({ ...base, individuel: true })?.step).toBe("entreprise");
    expect(parseInstallments({ ...base, compte: false })?.step).toBe("compte");
    expect(parseInstallments({ ...base, alma: null })).toEqual({
      step: "verification",
      enabled: false,
    });
    expect(parseInstallments({ ...base, alma: "pending" })?.step).toBe("verification");
  });

  it("base pas encore à jour ou réponse inattendue : rien", () => {
    expect(parseInstallments(null)).toBeNull();
    expect(parseInstallments([])).toBeNull();
    expect(parseInstallments({})).toBeNull();
  });

  it("vue de paiement du client : proposé seulement si la base le dit", () => {
    const view = { company: "JF Plomberie", card: true };
    expect(parseLinkPaymentView({ ...view, installments: true })?.installments).toBe(true);
    expect(parseLinkPaymentView(view)?.installments).toBe(false);
    expect(parseLinkPaymentView({ ...view, installments: "oui" })?.installments).toBe(false);
  });

  it("compte Stripe : l'accord d'Alma est lu dans ses capacités", () => {
    const account = { object: "account", id: "acct_1", charges_enabled: true };
    expect(
      connectAccountFromStripe({ ...account, capabilities: { alma_payments: "active" } })
        ?.almaStatus,
    ).toBe("active");
    expect(connectAccountFromStripe(account)?.almaStatus).toBeNull();
    expect(
      connectAccountFromStripe({ ...account, capabilities: { alma_payments: "autre" } })
        ?.almaStatus,
    ).toBeNull();
  });
});
