import { describe, expect, it } from "vitest";
import {
  ALL_TEAM_RIGHTS,
  DEFAULT_TEAM_RIGHTS,
  TEAM_GESTURES,
  TEAM_JOBS,
  TEAM_RIGHT_KEYS,
  isTeamGesture,
  isTeamRightKey,
  nextTeamLevel,
  teamAllows,
  teamRightsFrom,
} from "../src/team-rights";

const rowsOf = (role: keyof typeof DEFAULT_TEAM_RIGHTS) =>
  TEAM_RIGHT_KEYS.map((key) => ({ key, level: DEFAULT_TEAM_RIGHTS[role][key] }));

describe("droits de l'équipe (ADR 0640)", () => {
  it("la direction peut tout, même sans ligne en base", () => {
    expect(teamRightsFrom("admin", [])).toEqual(ALL_TEAM_RIGHTS);
  });

  it("la relation clients tient les clients et les artisans, sans l'argent ni les gestes graves de compte", () => {
    const r = DEFAULT_TEAM_RIGHTS.support;
    expect([r.artisans, r.clients, r.dossiers, r.litiges]).toEqual([2, 2, 2, 2]);
    expect([r.argent, r.banque, r.retrait, r.comptes, r.reglages, r.croissance]).toEqual([
      0, 0, 0, 0, 0, 0,
    ]);
  });

  it("seules la direction et la comptabilité voient les coordonnées bancaires", () => {
    expect(TEAM_JOBS.filter((job) => DEFAULT_TEAM_RIGHTS[job].banque > 0)).toEqual([
      "admin",
      "comptabilite",
    ]);
  });

  it("personne d'autre que la direction ne touche aux réglages au départ", () => {
    expect(TEAM_JOBS.filter((job) => DEFAULT_TEAM_RIGHTS[job].reglages > 0)).toEqual(["admin"]);
  });

  it("lit les lignes de la base et ignore ce qu'elle ne connaît pas", () => {
    expect(teamRightsFrom("support", rowsOf("support"))).toEqual(DEFAULT_TEAM_RIGHTS.support);
    const r = teamRightsFrom("marketing", [
      { key: "croissance", level: 1 },
      { key: "inconnu", level: 2 },
      { key: "argent", level: 7 },
    ]);
    expect(r.croissance).toBe(1);
    expect(r.argent).toBe(0);
    expect(r).not.toHaveProperty("inconnu");
  });

  it("un écran s'ouvre dès qu'un des droits donnés suffit", () => {
    const compta = { role: "comptabilite" as const, rights: DEFAULT_TEAM_RIGHTS.comptabilite };
    expect(teamAllows(compta, true)).toBe(true);
    expect(teamAllows(compta, ["commerciaux"])).toBe(true);
    expect(teamAllows(compta, ["commerciaux"], 2)).toBe(false);
    expect(teamAllows(compta, ["commerciaux", "argent"], 2)).toBe(true);
    expect(teamAllows(compta, ["artisans"])).toBe(false);
  });

  it("« direction » n'est jamais donné par un droit", () => {
    const access = { role: "support" as const, rights: ALL_TEAM_RIGHTS };
    expect(teamAllows(access, "direction")).toBe(false);
    expect(teamAllows({ ...access, role: "admin" }, "direction")).toBe(true);
  });

  it("un clic fait tourner le droit : rien, voir, agir ; un geste : non, oui", () => {
    expect(nextTeamLevel("clients", 0)).toBe(1);
    expect(nextTeamLevel("clients", 1)).toBe(2);
    expect(nextTeamLevel("clients", 2)).toBe(0);
    expect(nextTeamLevel("banque", 0)).toBe(2);
    expect(nextTeamLevel("banque", 2)).toBe(0);
    expect(TEAM_GESTURES.every(isTeamGesture)).toBe(true);
    expect(isTeamGesture("argent")).toBe(false);
    expect(isTeamRightKey("argent")).toBe(true);
    expect(isTeamRightKey("toString")).toBe(false);
  });
});
