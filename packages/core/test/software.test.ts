import { describe, expect, it } from "vitest";
import {
  emptySignupDraft,
  firstOpenSignupStep,
  parseSignupDraft,
  signupSteps,
  signupZoneInput,
} from "../src/artisan-signup";
import {
  jobsOpenIn,
  parseSoftware,
  softwareMonthlyCents,
  softwareTrialDaysLeft,
} from "../src/software";

describe("logiciel seul (F-515)", () => {
  it("n'ouvre les demandes que dans les Alpes-Maritimes", () => {
    expect(jobsOpenIn("06088")).toBe(true);
    expect(jobsOpenIn("69123")).toBe(false);
    expect(jobsOpenIn("83061")).toBe(false);
    expect(jobsOpenIn("")).toBe(false);
  });

  it("lit la réponse de la base et additionne les options choisies", () => {
    const access = parseSoftware({
      fin_essai: "2027-02-01T08:00:00Z",
      actif: true,
      prix_centimes: 7900,
      chantiers_demandes_le: null,
      code_insee: "06088",
      options: [
        {
          code: "manon",
          nom: "Manon",
          detail: "…",
          prix_centimes: 5900,
          choisie: true,
          minutes_essai: 30,
        },
        {
          code: "etudes",
          nom: "Plans",
          detail: "…",
          prix_centimes: 5900,
          choisie: false,
          minutes_essai: null,
        },
      ],
    });
    expect(access).toMatchObject({ active: true, jobsRequested: false, jobsOpen: true });
    expect(access && softwareMonthlyCents(access)).toBe(13_800);
    expect(access?.options[1]).toMatchObject({ trialMinutes: null });
    expect(parseSoftware(null)).toBeNull();
  });

  it("compte les jours d'essai restants", () => {
    const end = "2027-02-01T08:00:00Z";
    expect(softwareTrialDaysLeft(end, new Date("2027-01-02T08:00:00Z"))).toBe(30);
    expect(softwareTrialDaysLeft(end, new Date("2027-02-01T07:00:00Z"))).toBe(1);
    expect(softwareTrialDaysLeft(end, new Date("2027-02-03T07:00:00Z"))).toBe(0);
  });

  it("demande trois choses : l'entreprise, les métiers, le compte", () => {
    expect(signupSteps("logiciel")).toEqual(["entreprise", "metiers", "compte"]);
    expect(signupSteps(null)).toEqual(["metiers", "taille", "entreprise", "zone", "compte"]);
    const draft = { ...emptySignupDraft(), offer: "logiciel" as const };
    expect(firstOpenSignupStep(draft)).toBe("entreprise");
    expect(firstOpenSignupStep({ ...draft, offer: null })).toBe("metiers");
  });

  it("garde l'offre et la commune, et part de la commune sans siège localisé", () => {
    const place = { label: "Lyon", citycode: "69123", lon: 4.83, lat: 45.76 };
    const draft = parseSignupDraft({ offer: "logiciel", place });
    expect(draft).toMatchObject({ offer: "logiciel", place });
    expect(signupZoneInput(draft)).toMatchObject({ mode: "rayon", baseCitycode: "69123" });
    expect(signupZoneInput({ ...draft, offer: null })).toBeNull();
    expect(parseSignupDraft({ offer: "autre" }).offer).toBeNull();
  });
});
