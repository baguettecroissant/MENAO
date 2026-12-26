import { describe, expect, it } from "vitest";
import { isPassingReadFailure } from "../src/read-failure";

const failed = (status: number, code: string | null = "") => ({ status, error: { code } });

describe("panne passagère d'une lecture", () => {
  it("ne dit rien d'une lecture réussie, même vide", () => {
    expect(isPassingReadFailure({ status: 200, error: null })).toBe(false);
    expect(isPassingReadFailure({ status: 204, error: null })).toBe(false);
  });

  it.each([
    ["réseau coupé", failed(0)],
    ["délai dépassé", failed(408)],
    ["trop de demandes", failed(429)],
    ["requête annulée par la base", failed(500, "57014")],
    ["base injoignable", failed(503, "PGRST001")],
    ["plus de connexion libre", failed(504, "PGRST003")],
    ["panne du réseau de distribution", failed(522, null)],
    ["session arrivée à échéance", failed(401, "PGRST303")],
  ])("reconnaît : %s", (_, outcome) => {
    expect(isPassingReadFailure(outcome)).toBe(true);
  });

  it.each([
    ["droits refusés", failed(403, "42501")],
    ["règle métier", failed(400, "P0001")],
    ["ligne absente", failed(406, "PGRST116")],
    ["colonne pas encore en base", failed(400, "42703")],
    ["fonction pas encore en base", failed(404, "PGRST202")],
  ])("laisse passer : %s", (_, outcome) => {
    expect(isPassingReadFailure(outcome)).toBe(false);
  });
});
