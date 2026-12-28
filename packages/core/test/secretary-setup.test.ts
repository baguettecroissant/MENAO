import { describe, expect, it } from "vitest";
import {
  callQuoteTitle,
  forwardingSteps,
  hoursPhrase,
  secretarySetup,
  secretaryStatus,
  toggleInstruction,
  type SecretaryLine,
} from "../src";

const line = (over: Partial<SecretaryLine> = {}): SecretaryLine => ({
  line: "+33612345678",
  mode: "sans_reponse",
  target: "+33970000000",
  verifiedAt: "2026-12-20T09:00:00Z",
  paused: false,
  ...over,
});

describe("mise en route de la secrétaire (F-424)", () => {
  it("trois étapes dans l'ordre : horaires, ligne, appel de vérification", () => {
    const off = line({ line: null, mode: null, verifiedAt: null });
    expect(secretarySetup({ hours: false, line: off })).toEqual({
      steps: [
        { key: "horaires", done: false },
        { key: "ligne", done: false },
        { key: "verifier", done: false },
      ],
      next: "horaires",
    });
    expect(secretarySetup({ hours: true, line: off }).next).toBe("ligne");
    expect(secretarySetup({ hours: true, line: line({ verifiedAt: null }) }).next).toBe("verifier");
    expect(secretarySetup({ hours: true, line: line() }).next).toBeNull();
  });

  it("horaires oubliés sur une ligne qui marche : il reste une étape", () => {
    expect(secretarySetup({ hours: false, line: line() }).next).toBe("horaires");
  });

  it("l'état ne dit « en service » que si la ligne est vérifiée", () => {
    expect(secretaryStatus(line())).toBe("en_service");
    expect(secretaryStatus(line({ verifiedAt: null }))).toBe("attente");
    expect(secretaryStatus(line({ line: null }))).toBe("non_branchee");
    expect(secretaryStatus(line({ paused: true }))).toBe("pause");
    // Une secrétaire en pause sans ligne n'est pas « en pause » : elle n'a jamais répondu.
    expect(secretaryStatus(line({ line: null, paused: true }))).toBe("non_branchee");
  });
});

describe("codes à composer en changeant de ligne ou de mode (F-424)", () => {
  it("première fois : seulement le nouveau code", () => {
    expect(
      forwardingSteps(null, { line: "+33612345678", mode: "sans_reponse" }, "+33970000000"),
    ).toEqual({
      cancel: null,
      sameLine: true,
      activation: "**004*0970000000**15#",
    });
  });
  it("autre mode, même ligne : l'ancien renvoi s'annule d'abord", () => {
    expect(
      forwardingSteps(
        { line: "+33612345678", mode: "toujours" },
        { line: "+33612345678", mode: "sans_reponse" },
        "+33970000000",
      ),
    ).toEqual({ cancel: "##21#", sameLine: true, activation: "**004*0970000000**15#" });
  });
  it("autre ligne : l'ancien renvoi s'annule depuis l'ancien téléphone", () => {
    expect(
      forwardingSteps(
        { line: "+33612345678", mode: "sans_reponse" },
        { line: "+33698765432", mode: "sans_reponse" },
        "+33970000000",
      ),
    ).toEqual({ cancel: "##004#", sameLine: false, activation: "**004*0970000000**15#" });
  });
  it("rien n'a changé : rien à annuler", () => {
    const same = { line: "+33612345678", mode: "toujours" } as const;
    expect(forwardingSteps(same, same, "+33970000000")?.cancel).toBeNull();
    expect(forwardingSteps(null, same, "faux")).toBeNull();
  });
});

describe("horaires en une phrase (F-424)", () => {
  const day = (weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7, start: string, end: string) => ({
    weekday,
    start,
    end,
  });
  it("les jours qui se suivent avec les mêmes heures sont regroupés", () => {
    const week = ([1, 2, 3, 4, 5] as const).flatMap((d) => [
      day(d, "13:30", "17:30"),
      day(d, "08:00", "12:00"),
    ]);
    expect(hoursPhrase(week)).toBe("lundi à vendredi, 8 h à 12 h et 13 h 30 à 17 h 30");
    expect(hoursPhrase([...week, day(6, "09:00", "12:00")])).toBe(
      "lundi à vendredi, 8 h à 12 h et 13 h 30 à 17 h 30 ; samedi, 9 h à 12 h",
    );
  });
  it("deux jours de suite, jours séparés, rien", () => {
    expect(hoursPhrase([day(1, "08:00", "12:00"), day(2, "08:00", "12:00")])).toBe(
      "lundi et mardi, 8 h à 12 h",
    );
    expect(hoursPhrase([day(1, "08:00", "12:00"), day(3, "08:00", "12:00")])).toBe(
      "lundi, 8 h à 12 h ; mercredi, 8 h à 12 h",
    );
    expect(hoursPhrase([])).toBe("");
  });
});

describe("consignes à cocher (F-424)", () => {
  const a = "Pas de rendez-vous le week-end.";
  const b = "Demandez l'étage et le code d'entrée.";
  it("s'ajoute, se retire, sans toucher au texte écrit à la main", () => {
    expect(toggleInstruction("", a)).toBe(a);
    expect(toggleInstruction(a, b)).toBe(`${a}\n${b}`);
    expect(toggleInstruction(`Je suis à Nice.\n${a}\n${b}`, a)).toBe(`Je suis à Nice.\n${b}`);
    expect(toggleInstruction(`${a} ${b}`, a)).toBe(b);
  });
  it("jamais au-delà de la longueur permise", () => {
    expect(toggleInstruction("x".repeat(590), a, 600)).toBe("x".repeat(590));
  });
});

describe("titre du chantier repris de l'appel (F-424)", () => {
  it("le motif du message, sinon la nature des travaux", () => {
    expect(callQuoteTitle({ reason: "fuite sous l'évier.", summary: "Long résumé" })).toBe(
      "Fuite sous l'évier",
    );
    expect(
      callQuoteTitle({ reason: null, summary: null, details: { metier: "Plomberie · fuite" } }),
    ).toBe("Plomberie · fuite");
  });
  it("un motif trop long s'arrête à un mot, le résumé n'est jamais repris", () => {
    const title = callQuoteTitle({
      reason:
        "Correction : veut refaire toute la salle de bains avec une douche à l'italienne, un meuble double vasque et un sèche-serviettes",
      summary: null,
    });
    expect(title.length).toBeLessThanOrEqual(80);
    expect(title.startsWith("Veut refaire toute la salle de bains")).toBe(true);
    expect(title.endsWith(" ")).toBe(false);
    expect(callQuoteTitle({ reason: null, summary: "Mme Martin va être hospitalisée" })).toBe("");
  });
});
