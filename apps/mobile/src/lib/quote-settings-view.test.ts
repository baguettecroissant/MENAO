import { describe, expect, it } from "vitest";
import {
  conditionsSummary,
  documentSummary,
  formatHourPrice,
  percentInput,
  previewSchedule,
  pricesSummary,
  reminderChoices,
  retentionColumns,
  retentionPercentInput,
  retentionSummary,
  scheduleLabel,
  schedulePreset,
  scheduleProblem,
  validityLabel,
  vatLabel,
} from "./quote-settings-view";

// Espaces insécables du format français ramenés à des espaces simples.
const plain = (text: string) => text.replace(/[  ]/g, " ");

describe("résumés des blocs de « Mes réglages de devis »", () => {
  it("résume Mes prix comme la maquette", () => {
    expect(
      plain(
        pricesSummary({
          hourPriceCents: 5500,
          coefBp: 13_000,
          autoDraft: true,
          autoDraftAllowed: true,
        }),
      ),
    ).toBe("55 € de l'heure · fournitures × 1,30 · brouillon automatique");
  });

  it("signale le prix de l'heure manquant et tait le brouillon hors formule", () => {
    expect(
      pricesSummary({
        hourPriceCents: null,
        coefBp: 10_000,
        autoDraft: true,
        autoDraftAllowed: false,
      }),
    ).toBe("Prix de l'heure à régler · fournitures × 1,00");
    expect(
      pricesSummary({
        hourPriceCents: 4800,
        coefBp: 12_500,
        autoDraft: false,
        autoDraftAllowed: true,
      }),
    ).toContain("sans brouillon automatique");
  });

  it("garde les centimes du prix de l'heure s'il en a", () => {
    expect(plain(formatHourPrice(5550))).toBe("55,50 €");
    expect(plain(formatHourPrice(5500))).toBe("55 €");
  });

  it("résume Mes conditions comme la maquette", () => {
    const summary = conditionsSummary({
      vatExempt: false,
      defaultVatBp: 1000,
      validityDays: 30,
      deposit: 30,
      start: 40,
      reminderDays: 3,
    });
    expect(plain(summary)).toBe("TVA 10 % · 30 jours · 30 / 40 / 30 · relance après 3 jours");
  });

  it("dit « Sans TVA » en franchise et « sans relance » à 0 jour", () => {
    expect(
      conditionsSummary({
        vatExempt: true,
        defaultVatBp: 2000,
        validityDays: 60,
        deposit: 0,
        start: 0,
        reminderDays: 0,
      }),
    ).toBe("Sans TVA · 2 mois · Sans acompte · sans relance");
  });

  it("écrit le taux proposé", () => {
    expect(plain(vatLabel(false, 550))).toBe("TVA 5,5 %");
    expect(vatLabel(false, null)).toBe("TVA selon la ligne");
    expect(validityLabel(90)).toBe("3 mois");
    expect(validityLabel(45)).toBe("45 jours");
  });

  it("résume Mon document comme la maquette", () => {
    expect(documentSummary({ template: "classique", color: "bleu" }, true)).toBe(
      "Classique · Bleu MENAO · logo",
    );
    expect(documentSummary({ template: "compact", color: "sapin" }, false)).toBe(
      "Compact · Vert sapin · sans logo",
    );
  });
});

describe("échéancier", () => {
  it("reconnaît les échéanciers tout faits", () => {
    expect(schedulePreset(30, 0)).toBe("30-70");
    expect(schedulePreset(30, 40)).toBe("30-40-30");
    expect(schedulePreset(50, 0)).toBe("50-50");
    expect(schedulePreset(0, 0)).toBe("sans");
    expect(schedulePreset(20, 30)).toBe("custom");
  });

  it("écrit un échéancier sur mesure en parts, solde calculé", () => {
    expect(scheduleLabel(20, 30)).toBe("20 / 30 / 50");
    expect(scheduleLabel(40, 0)).toBe("40 / 60");
    expect(scheduleLabel(0, 30)).toBe("0 / 30 / 70");
  });

  it("lit une part saisie (vide = 0)", () => {
    expect(percentInput("")).toBe(0);
    expect(percentInput(" 30 ")).toBe(30);
    expect(percentInput("100")).toBeNull();
    expect(percentInput("3,5")).toBeNull();
  });

  it("dit la règle enfreinte, sinon rien", () => {
    expect(scheduleProblem("30", "40")).toBeNull();
    expect(scheduleProblem("", "")).toBeNull();
    expect(scheduleProblem("60", "40")).toEqual({
      field: "start",
      message: "Gardez au moins 1 % à payer à la réception des travaux.",
    });
    expect(scheduleProblem("x", "0")).toEqual({
      field: "deposit",
      message: "Indiquez un acompte entier entre 0 et 99 %.",
    });
  });

  it("montre sur l'exemple le dernier échéancier valable tant que la saisie ne l'est pas", () => {
    const saved = { deposit: 30, start: 0 };
    expect(previewSchedule("50", "", saved)).toEqual({ deposit: 50, start: 0 });
    expect(previewSchedule("60", "40", saved)).toEqual(saved);
  });
});

describe("relances", () => {
  it("propose 2, 3 et 7 jours, plus le délai actuel s'il est autre", () => {
    expect(reminderChoices(3)).toEqual([2, 3, 7]);
    expect(reminderChoices(0)).toEqual([2, 3, 7]);
    expect(reminderChoices(5)).toEqual([2, 3, 5, 7]);
    expect(reminderChoices(14)).toEqual([2, 3, 7, 14]);
  });
});

describe("retenue de garantie par défaut (F-308)", () => {
  const conditions = {
    vatExempt: false,
    defaultVatBp: 1000,
    validityDays: 30,
    deposit: 30,
    start: 40,
    reminderDays: 3,
  };

  it("s'ajoute au résumé de Mes conditions quand il y en a une", () => {
    expect(plain(conditionsSummary({ ...conditions, retention: null }))).toBe(
      "TVA 10 % · 30 jours · 30 / 40 / 30 · relance après 3 jours",
    );
    expect(
      plain(conditionsSummary({ ...conditions, retention: { mode: "retenue", percent: 5 } })),
    ).toBe("TVA 10 % · 30 jours · 30 / 40 / 30 · relance après 3 jours · retenue 5 %");
    expect(plain(conditionsSummary({ ...conditions, retention: { mode: "caution" } }))).toBe(
      "TVA 10 % · 30 jours · 30 / 40 / 30 · relance après 3 jours · caution bancaire",
    );
    expect(retentionSummary(null)).toBeNull();
  });

  it("taux saisi : entier de 1 à 5", () => {
    expect(["1", " 3 ", "5"].map(retentionPercentInput)).toEqual([1, 3, 5]);
    expect(["", "0", "6", "2,5", "a", "-1"].map(retentionPercentInput)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("mode et taux écrits ensemble, taux seulement pour une retenue", () => {
    expect(retentionColumns(null)).toEqual({
      default_retention_mode: null,
      default_retention_percent: null,
    });
    expect(retentionColumns({ mode: "retenue", percent: 3 })).toEqual({
      default_retention_mode: "retenue",
      default_retention_percent: 3,
    });
    expect(retentionColumns({ mode: "caution" })).toEqual({
      default_retention_mode: "caution",
      default_retention_percent: null,
    });
  });
});
