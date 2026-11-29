import { describe, expect, it } from "vitest";
import {
  callbackMessage,
  challengeProgress,
  coverageLevel,
  funnelRates,
  hotContactState,
  parseCallbackMessage,
  pilotPeriod,
  zoneCovers,
} from "../src/commercial-team";

describe("contacts chauds", () => {
  const offeredAt = "2027-01-10T08:00:00Z";
  it("réservé 48 h au conseiller du secteur, puis libre", () => {
    expect(
      hotContactState({
        me: "b",
        claimedBy: null,
        sectorCommercials: ["a"],
        offeredAt,
        now: new Date("2027-01-11T08:00:00Z"),
      }),
    ).toEqual({ state: "reserve_secteur", freeAt: "2027-01-12T08:00:00.000Z" });
    expect(
      hotContactState({
        me: "b",
        claimedBy: null,
        sectorCommercials: ["a"],
        offeredAt,
        now: new Date("2027-01-12T09:00:00Z"),
      }).state,
    ).toBe("libre");
    expect(
      hotContactState({ me: "a", claimedBy: null, sectorCommercials: ["a"], offeredAt }).state,
    ).toBe("libre");
  });
  it("à moi ou pris par un autre", () => {
    expect(
      hotContactState({ me: "a", claimedBy: "a", sectorCommercials: [], offeredAt }).state,
    ).toBe("a_moi");
    expect(
      hotContactState({ me: "b", claimedBy: "a", sectorCommercials: [], offeredAt }).state,
    ).toBe("pris");
  });
  it("secteur par préfixe de code postal", () => {
    expect(zoneCovers(["06000", "061"], "06100")).toBe(true);
    expect(zoneCovers(["06000"], "06200")).toBe(false);
    expect(zoneCovers(["06"], null)).toBe(false);
  });
  it("lit une demande de rappel", () => {
    expect(parseCallbackMessage("Prénom : Karim\nMétier : Plombier\nCommune : Nice")).toEqual({
      firstName: "Karim",
      trade: "Plombier",
      city: "Nice",
    });
    expect(parseCallbackMessage(null).firstName).toBeNull();
    expect(callbackMessage({ firstName: null, advisor: "Sarah" })).toMatch(
      /^Bonjour, c'est Sarah de MENAO/,
    );
  });
});

describe("défi d'équipe", () => {
  it("avancement collectif", () => {
    expect(
      challengeProgress({ done: 31, target: 50, endsOn: "2027-02-28", today: "2027-02-17" }),
    ).toEqual({
      percent: 62,
      remaining: 19,
      daysLeft: 12,
      reached: false,
    });
    expect(
      challengeProgress({ done: 60, target: 50, endsOn: "2027-02-28", today: "2027-03-02" })
        .reached,
    ).toBe(true);
  });
});

describe("pilotage", () => {
  it("taux de l'entonnoir", () => {
    expect(funnelRates({ visits: 38, signups: 14, validated: 11, subscribed: 6 })).toEqual({
      visitToValidated: 29,
      signupToValidated: 79,
      validatedToSubscribed: 55,
    });
    expect(
      funnelRates({ visits: 0, signups: 0, validated: 0, subscribed: 0 }).visitToValidated,
    ).toBeNull();
  });
  it("couverture des communes", () => {
    expect(coverageLevel(0, 612)).toBe("faible");
    expect(coverageLevel(30, 200)).toBe("moyenne");
    expect(coverageLevel(60, 100)).toBe("bonne");
  });
  it("périodes", () => {
    expect(pilotPeriod("mois", "2027-02-17")).toEqual({ from: "2027-02-01", to: "2027-03-01" });
    expect(pilotPeriod("trimestre", "2027-11-05")).toEqual({
      from: "2027-10-01",
      to: "2028-01-01",
    });
  });
});
