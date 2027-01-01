import { cityName } from "../src/french";
import { describe, expect, it } from "vitest";
import {
  clockLabel,
  helpDay,
  helpDelay,
  helpExpired,
  helpIsDue,
  helpLaterChoices,
  helpPosition,
  helpSlotDays,
  helpStep,
  helpStepState,
  visioCountdown,
  type HelpCalendar,
  type HelpFacts,
  type HelpRequest,
} from "../src/signup-help";

// Mardi 5 janvier 2027, 14 h 04 à Paris.
const now = new Date("2027-01-05T13:04:00Z");
const calendar: HelpCalendar = {
  todayUntil: "2027-01-05T17:00:00Z",
  nextOpening: "2027-01-06T08:00:00Z",
  slots: [
    "2027-01-05T14:00:00Z",
    "2027-01-05T15:00:00Z",
    "2027-01-06T08:30:00Z",
    "2027-01-07T13:00:00Z",
  ],
  visioSlots: [],
};
const plain = (text: string) => text.replace(/\u00a0/g, " ");

describe("Besoin d'aide ? : ce qu'on annonce", () => {
  it("heures à la française, à l'heure de Paris", () => {
    expect(plain(clockLabel("2027-01-05T17:00:00Z"))).toBe("18 h");
    expect(plain(clockLabel("2027-01-06T09:30:00Z"))).toBe("10 h 30");
    expect(plain(clockLabel("2027-07-06T09:05:00Z"))).toBe("11 h 05");
  });

  it("jour vu d'aujourd'hui", () => {
    expect(helpDay("2027-01-05T17:00:00Z", now)).toBe("aujourd'hui");
    expect(helpDay("2027-01-06T08:00:00Z", now)).toBe("demain");
    expect(helpDay("2027-01-07T08:00:00Z", now)).toBe("jeudi");
  });

  it("dans la journée, avant la fermeture", () => {
    const delay = helpDelay(calendar, now);
    expect(delay?.kind === "today" && plain(delay.until)).toBe("18 h");
  });

  it("bureau fermé : demain, ou le prochain jour d'accueil", () => {
    const soir = { ...calendar, todayUntil: null };
    expect(helpDelay(soir, now)).toMatchObject({
      kind: "next",
      tomorrow: true,
      morning: true,
      weekday: "mercredi",
    });
    expect(helpDelay({ ...soir, nextOpening: "2027-01-11T08:00:00Z" }, now)).toMatchObject({
      kind: "next",
      tomorrow: false,
      weekday: "lundi",
    });
    expect(helpDelay({ ...soir, nextOpening: null }, now)).toBeNull();
  });

  it("créneaux groupés par jour, sans ceux qui sont passés", () => {
    const days = helpSlotDays(calendar.slots, new Date("2027-01-05T14:30:00Z"));
    expect(days.map((d) => d.label)).toEqual(["Aujourd'hui", "Mercredi", "Jeudi"]);
    expect(days[0]?.slots.map((s) => plain(s.label))).toEqual(["16 h"]);
  });

  it("« Rejoindre la visio » : 10 minutes avant, jusqu'à une heure après", () => {
    const visio: HelpRequest = {
      channel: "visio",
      step: "formule",
      phone: null,
      at: "2027-01-06T09:30:00Z",
      dueAt: "2027-01-06T09:30:00Z",
      missed: false,
      meetUrl: "https://meet.google.com/abc-defg-hij",
    };
    expect(visioCountdown(visio, new Date("2027-01-06T09:15:00Z"))).toBeNull();
    expect(visioCountdown(visio, new Date("2027-01-06T09:25:00Z"))).toBe(5);
    expect(visioCountdown(visio, new Date("2027-01-06T09:45:00Z"))).toBe(0);
    expect(visioCountdown(visio, new Date("2027-01-06T10:31:00Z"))).toBeNull();
    expect(visioCountdown({ ...visio, channel: "telephone" }, now)).toBeNull();
    expect(visioCountdown(null, now)).toBeNull();
    expect(helpExpired(visio, new Date("2027-01-06T10:00:00Z"))).toBe(false);
    expect(helpExpired(visio, new Date("2027-01-06T10:31:00Z"))).toBe(true);
    expect(helpExpired({ ...visio, at: null }, now)).toBe(false);
    expect(helpExpired(null, now)).toBe(false);
  });
});

describe("À appeler : ce que voit la personne au bureau", () => {
  const facts: HelpFacts = {
    steps: [
      { key: "charte", done: true },
      { key: "identite", done: true },
      { key: "profil", done: true },
      { key: "formule", done: false },
      { key: "attestations", done: false },
      { key: "paiements", done: false },
    ],
    contract: "brouillon",
    attestations: ["decennale"],
    stripeStarted: false,
    refused: [],
  };

  it("l'étape demandée, sinon la première qui reste", () => {
    expect(helpStep(facts, "attestations")).toBe("attestations");
    expect(helpStep(facts, null)).toBe("formule");
    expect(helpStep(facts, "kbis")).toBe("formule");
    expect(helpStep({ ...facts, steps: [{ key: "charte", done: true }] }, null)).toBeNull();
  });

  it("le même numéro d'étape que sur l'écran de l'artisan", () => {
    expect(helpPosition(facts, "formule")).toEqual({ index: 5, total: 7 });
    expect(helpPosition(facts, null)).toBeNull();
  });

  it("où il en est dans l'étape", () => {
    expect(helpStepState(facts, "formule")).toBe("contrat_ouvert");
    expect(helpStepState({ ...facts, contract: "en_attente" }, "formule")).toBe("contrat_a_signer");
    expect(helpStepState({ ...facts, contract: "signe" }, "formule")).toBe("contrat_signe");
    expect(helpStepState({ ...facts, contract: null }, "formule")).toBe("a_faire");
    expect(helpStepState(facts, "attestations")).toBe("attestations");
    expect(helpStepState({ ...facts, stripeStarted: true }, "paiements")).toBe("stripe_commence");
    expect(helpStepState(facts, "charte")).toBe("faite");
    expect(helpStepState(facts, null)).toBe("pret");
    expect(
      helpStepState(
        { ...facts, refused: ["identite"], steps: [{ key: "identite", done: false }] },
        "identite",
      ),
    ).toBe("refuse");
  });

  it("à appeler maintenant, ou à une heure convenue", () => {
    expect(helpIsDue("2027-01-05T13:00:00Z", now)).toBe(true);
    expect(helpIsDue("2027-01-05T13:30:00Z", now)).toBe(false);
  });

  it("rappeler plus tard : jamais quand le bureau est fermé", () => {
    expect(helpLaterChoices(calendar, now).map((c) => [c.key, plain(clockLabel(c.at))])).toEqual([
      ["une_heure", "15 h 10"],
      ["ce_soir", "17 h"],
      ["demain", "9 h"],
    ]);
    expect(helpLaterChoices(calendar, new Date("2027-01-05T16:30:00Z")).map((c) => c.key)).toEqual([
      "demain",
    ]);
    expect(helpLaterChoices({ ...calendar, todayUntil: null, nextOpening: null }, now)).toEqual([]);
  });
});

describe("cityName", () => {
  it("remet les communes du registre en casse ordinaire", () => {
    expect(cityName("CAGNES-SUR-MER")).toBe("Cagnes-sur-Mer");
    expect(cityName("LE CANNET")).toBe("Le Cannet");
    expect(cityName("VILLENEUVE-D'ASCQ")).toBe("Villeneuve-d'Ascq");
    expect(cityName("Saint-Laurent-du-Var")).toBe("Saint-Laurent-du-Var");
  });
});
