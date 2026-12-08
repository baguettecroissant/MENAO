import { describe, expect, it } from "vitest";
import { commercialMoneyTodo } from "../src/commercial-money";

const statement = (
  over: Partial<Parameters<typeof commercialMoneyTodo>[0]["statements"][number]> = {},
) => ({
  id: "s1",
  period_end: "2026-11-25",
  total_cents: 11_000,
  invoice_mode: null,
  paid_at: null,
  ...over,
});

describe("commercialMoneyTodo", () => {
  it("rien à faire sans relevé à facturer", () => {
    expect(commercialMoneyTodo({ ribDone: false, billingDone: false, statements: [] })).toBeNull();
    expect(
      commercialMoneyTodo({
        ribDone: true,
        billingDone: true,
        statements: [statement({ invoice_mode: "preparee" })],
      }),
    ).toBeNull();
    expect(
      commercialMoneyTodo({
        ribDone: true,
        billingDone: true,
        statements: [statement({ total_cents: 0 })],
      }),
    ).toBeNull();
  });

  it("RIB ou facturation manquants d'abord : la facture ne peut pas encore être préparée", () => {
    expect(
      commercialMoneyTodo({ ribDone: false, billingDone: true, statements: [statement()] }),
    ).toEqual({ kind: "infos", amountCents: 11_000, statementId: "s1", missing: ["rib"] });
    expect(
      commercialMoneyTodo({ ribDone: false, billingDone: false, statements: [statement()] }),
    ).toEqual({
      kind: "infos",
      amountCents: 11_000,
      statementId: "s1",
      missing: ["rib", "facturation"],
    });
  });

  it("tout est prêt : la facture du plus ancien relevé, montants additionnés", () => {
    expect(
      commercialMoneyTodo({
        ribDone: true,
        billingDone: true,
        statements: [
          statement({ id: "dec", period_end: "2026-12-25", total_cents: 14_000 }),
          statement({ id: "nov" }),
          statement({ id: "oct", period_end: "2026-10-25", paid_at: "2026-10-31" }),
        ],
      }),
    ).toEqual({ kind: "facture", amountCents: 25_000, statementId: "nov", missing: [] });
  });
});
