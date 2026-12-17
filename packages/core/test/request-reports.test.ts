import { describe, expect, it } from "vitest";
import { unreachableStatus } from "../src/request-reports";

const now = new Date("2027-04-10T12:00:00Z");

// Lot 117 (ADR 0501) : même règle que la base.
describe("unreachableStatus", () => {
  it("sans essai : 3 essais et 48 heures à attendre", () => {
    expect(unreachableStatus(null, now)).toEqual({
      ready: false,
      attemptsLeft: 3,
      hoursLeft: 48,
      clientReplied: false,
    });
  });

  it("3 essais dont le premier il y a 50 heures, sans réponse : signalement possible", () => {
    expect(
      unreachableStatus(
        {
          messages: 2,
          calls: 1,
          first_at: "2027-04-08T10:00:00Z",
          last_at: "2027-04-10T08:00:00Z",
          client_replied: false,
        },
        now,
      ),
    ).toEqual({ ready: true, attemptsLeft: 0, hoursLeft: 0, clientReplied: false });
  });

  it("assez d'essais mais trop tôt : heures restantes arrondies au-dessus", () => {
    const s = unreachableStatus(
      {
        messages: 3,
        calls: 0,
        first_at: "2027-04-09T12:30:00Z",
        last_at: "2027-04-10T11:00:00Z",
        client_replied: false,
      },
      now,
    );
    expect(s.ready).toBe(false);
    expect(s.hoursLeft).toBe(25);
  });

  it("le client a répondu : pas injoignable", () => {
    const s = unreachableStatus(
      {
        messages: 1,
        calls: 2,
        first_at: "2027-04-01T10:00:00Z",
        last_at: "2027-04-02T10:00:00Z",
        client_replied: true,
      },
      now,
    );
    expect(s.ready).toBe(false);
    expect(s.clientReplied).toBe(true);
  });
});
