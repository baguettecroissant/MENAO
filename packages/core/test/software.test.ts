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
  parseSoftwareOffer,
  softwareMonthlyCents,
} from "../src/software";
import {
  softwareCentsWithVat,
  softwareOptionChange,
  softwareSubscriptionFromStripe,
} from "../src/software-billing";

describe("logiciel seul (F-515)", () => {
  it("n'ouvre les demandes que dans les Alpes-Maritimes", () => {
    expect(jobsOpenIn("06088")).toBe(true);
    expect(jobsOpenIn("69123")).toBe(false);
    expect(jobsOpenIn("83061")).toBe(false);
    expect(jobsOpenIn("")).toBe(false);
  });

  const options = [
    { code: "manon", nom: "Manon", detail: "…", prix_centimes: 5900, choisie: true, jusqua: null },
    {
      code: "etudes",
      nom: "Plans",
      detail: "…",
      prix_centimes: 5900,
      choisie: false,
      jusqua: "2027-02-02T08:00:00Z",
    },
  ];

  it("lit la réponse de la base et additionne les options choisies", () => {
    const access = parseSoftware({
      actif: true,
      impaye: false,
      fin_periode: "2027-02-02T08:00:00Z",
      arret: true,
      prix_centimes: 7900,
      chantiers_demandes_le: null,
      code_insee: "06088",
      options,
    });
    expect(access).toMatchObject({
      active: true,
      unpaid: false,
      stopping: true,
      jobsRequested: false,
      jobsOpen: true,
    });
    expect(access && softwareMonthlyCents(access)).toBe(13_800);
    expect(access?.options[1]?.openUntil).toBe("2027-02-02T08:00:00Z");
    expect(parseSoftware(null)).toBeNull();
    expect(parseSoftwareOffer({ prix_centimes: 7900, options })?.options).toHaveLength(2);
    expect(parseSoftwareOffer(null)).toBeNull();
  });

  it("annonce le montant prélevé, TVA comprise", () => {
    expect(softwareCentsWithVat(7900)).toBe(9480);
    expect(softwareCentsWithVat(13_800)).toBe(16_560);
  });

  const end = Date.parse("2027-02-02T08:00:00Z") / 1000;
  const stripeSubscription = {
    object: "subscription",
    id: "sub_1",
    status: "active",
    cancel_at_period_end: false,
    metadata: { menao_kind: "logiciel", artisan_id: "a1" },
    items: {
      data: [
        { id: "si_1", current_period_end: end, price: { lookup_key: "menao_logiciel_mensuel" } },
        { id: "si_2", current_period_end: end, price: { lookup_key: "menao_logiciel_manon" } },
      ],
    },
  };

  it("ne reconnaît que les abonnements au logiciel", () => {
    expect(softwareSubscriptionFromStripe(stripeSubscription)).toMatchObject({
      artisanId: "a1",
      periodEnd: "2027-02-02T08:00:00.000Z",
      cancelAtPeriodEnd: false,
    });
    expect(softwareSubscriptionFromStripe({ ...stripeSubscription, metadata: {} })).toBeNull();
    expect(softwareSubscriptionFromStripe(null)).toBeNull();
  });

  it("fait payer une option ajoutée, jamais deux fois le même mois", () => {
    const subscription = softwareSubscriptionFromStripe(stripeSubscription);
    if (!subscription) throw new Error("abonnement illisible");
    const now = new Date("2027-01-10T08:00:00Z");
    const plans = { key: "menao_logiciel_etudes", paidUntil: null };
    const manon = { key: "menao_logiciel_manon", paidUntil: null };
    expect(softwareOptionChange(subscription, plans, true, now)).toEqual({
      kind: "add",
      charge: true,
    });
    expect(
      softwareOptionChange(
        subscription,
        { ...plans, paidUntil: "2027-02-02T08:00:00Z" },
        true,
        now,
      ),
    ).toEqual({ kind: "add", charge: false });
    expect(softwareOptionChange(subscription, manon, true, now)).toEqual({ kind: "none" });
    expect(softwareOptionChange(subscription, manon, false, now)).toEqual({
      kind: "remove",
      itemId: "si_2",
    });
    expect(softwareOptionChange(subscription, plans, false, now)).toEqual({ kind: "none" });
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
