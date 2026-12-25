import { PRESTATIONS } from "@menao/core";
import { describe, expect, it } from "vitest";
import { withFrenchSpacing } from "@/i18n/spacing";
import {
  JOB_STEPS,
  UNLIMITED_INDEX,
  excludedTenths,
  formatJobEuros,
  isOpenRange,
  jobRangeEffect,
  jobRangeLabel,
  parseJobRangePreview,
  rangeOf,
  refusalRangeReminder,
  requestSizeView,
  snapRange,
  stepCents,
  stepIndex,
  tickLabel,
} from "./job-range";

const nb = "\u00a0";

describe("crans du curseur", () => {
  it("reprend les paliers du cœur, puis « sans limite »", () => {
    expect(JOB_STEPS[0]).toBe(0);
    expect(JOB_STEPS).toContain(100_000);
    expect(UNLIMITED_INDEX).toBe(JOB_STEPS.length);
    expect(stepCents(UNLIMITED_INDEX)).toBeNull();
    expect(stepIndex(null)).toBe(UNLIMITED_INDEX);
    expect(stepCents(stepIndex(100_000))).toBe(100_000);
  });

  it("range un montant hors palier sur le plus proche", () => {
    expect(stepCents(stepIndex(90_000))).toBe(100_000);
    expect(stepCents(stepIndex(-5))).toBe(0);
  });

  it("garde le minimum strictement sous le maximum", () => {
    expect(snapRange({ minCents: 0, maxCents: null })).toEqual({
      minIndex: 0,
      maxIndex: UNLIMITED_INDEX,
    });
    const same = snapRange({ minCents: 500_000, maxCents: 500_000 });
    expect(same.minIndex).toBeLessThan(same.maxIndex);
    const zero = snapRange({ minCents: 0, maxCents: 0 });
    expect(zero).toEqual({ minIndex: 0, maxIndex: 1 });
    expect(rangeOf(2, UNLIMITED_INDEX)).toEqual({ minCents: 100_000, maxCents: null });
  });
});

describe("textes de la fourchette", () => {
  it("écrit les montants avec des espaces insécables", () => {
    expect(formatJobEuros(100_000)).toBe(`1${nb}000${nb}€`);
    expect(formatJobEuros(0)).toBe(`0${nb}€`);
    expect(formatJobEuros(null)).toBe("sans limite");
    expect(jobRangeLabel({ minCents: 100_000, maxCents: null })).toBe(
      `De 1${nb}000${nb}€ à sans limite`,
    );
    expect(jobRangeLabel({ minCents: 0, maxCents: 1_000_000 })).toBe(
      `De 0${nb}€ à 10${nb}000${nb}€`,
    );
  });

  it("donne les repères courts sous le curseur", () => {
    expect(tickLabel(0)).toBe("0");
    expect(tickLabel(30_000)).toBe("300");
    expect(tickLabel(100_000)).toBe(`1${nb}000`);
    expect(tickLabel(1_000_000)).toBe(`10${nb}k`);
    expect(tickLabel(10_000_000)).toBe(`100${nb}k`);
    expect(tickLabel(null)).toBe("∞");
  });

  it("reconnaît la fourchette ouverte", () => {
    expect(isOpenRange({ minCents: 0, maxCents: null })).toBe(true);
    expect(isOpenRange({ minCents: 30_000, maxCents: null })).toBe(false);
    expect(isOpenRange({ minCents: 0, maxCents: 10_000_000 })).toBe(false);
  });
});

describe("phrase d'effet", () => {
  it("ne dit rien quand tout est ouvert", () => {
    expect(jobRangeEffect({ minCents: 0, maxCents: null })).toEqual({ small: null, big: null });
  });

  it("écarte les petits dépannages à partir de 1 000 €", () => {
    const { small, big } = jobRangeEffect({ minCents: 100_000, maxCents: null });
    expect(small?.join("")).toBe(
      "Vous ne recevrez plus les petits dépannages (robinet, serrure, prise…).",
    );
    expect(small?.[1]).toBe("petits dépannages");
    expect(big).toBeNull();
  });

  it("monte d'un cran avec le minimum", () => {
    expect(jobRangeEffect({ minCents: 500_000, maxCents: null }).small?.[1]).toBe(
      "dépannages ni les petits travaux",
    );
    expect(jobRangeEffect({ minCents: 2_000_000, maxCents: null }).small?.[1]).toBe(
      "rénovations et gros chantiers",
    );
    expect(jobRangeEffect({ minCents: 5_000_000, maxCents: null }).small?.[1]).toBe(
      "gros chantiers",
    );
  });

  it("écarte les gros chantiers au-delà du maximum (artisan seul)", () => {
    expect(jobRangeEffect({ minCents: 0, maxCents: 1_000_000 }).big).toBe(
      `Pas de chantiers au-delà de 10${nb}000${nb}€${nb}: rénovations complètes et gros œuvre écartés.`,
    );
    expect(jobRangeEffect({ minCents: 0, maxCents: 100_000 }).big).toContain(
      "dépannages et petits travaux seulement",
    );
    expect(jobRangeEffect({ minCents: 0, maxCents: 5_000_000 }).big).toContain(
      "très gros chantiers",
    );
  });
});

describe("part des demandes écartées", () => {
  it("lit l'aperçu, en objet ou en ligne unique", () => {
    const row = { total: 40, excluded_small: 14, excluded_big: 2 };
    expect(parseJobRangePreview(row)).toEqual(row);
    expect(parseJobRangePreview([row])).toEqual(row);
    expect(parseJobRangePreview(null)).toBeNull();
    expect(parseJobRangePreview({ total: "40" })).toBeNull();
  });

  it("n'affiche rien sous 20 demandes", () => {
    expect(excludedTenths(null)).toBeNull();
    expect(excludedTenths({ total: 19, excluded_small: 10, excluded_big: 0 })).toBeNull();
  });

  it("arrondit au dixième", () => {
    expect(excludedTenths({ total: 40, excluded_small: 14, excluded_big: 2 })).toBe(4);
    expect(excludedTenths({ total: 20, excluded_small: 0, excluded_big: 0 })).toBe(0);
    expect(excludedTenths({ total: 20, excluded_small: 20, excluded_big: 5 })).toBe(10);
  });
});

describe("rappel au refus", () => {
  it("rappelle le début ou la fin de la fourchette", () => {
    const range = { minCents: 100_000, maxCents: null };
    expect(refusalRangeReminder("trop_petit", range)).toBe(
      `Votre fourchette commence à 1${nb}000${nb}€.`,
    );
    expect(refusalRangeReminder("trop_gros", range)).toBe("Votre fourchette est sans limite.");
    expect(refusalRangeReminder("trop_gros", { minCents: 0, maxCents: 1_000_000 })).toBe(
      `Votre fourchette s'arrête à 10${nb}000${nb}€.`,
    );
  });
});

describe("taille estimée d'une demande", () => {
  // Une prestation au mètre carré du barème, quelle qu'elle soit.
  const surface = PRESTATIONS.find((p) => p.unit === "m2");
  const surfaceLabel = surface
    ? surface.label.charAt(0).toLowerCase() + surface.label.slice(1)
    : "";
  const estimate = {
    budget: null,
    size_min_cents: 800_000,
    size_max_cents: 2_000_000,
    size_class: "renovation",
    size_confidence: "haute",
    size_basis: "bareme",
    size_prestations: [{ code: surface?.code ?? "", qty: 6 }],
  };
  const mine = { minCents: 100_000, maxCents: null };

  it("montre la classe, la fourchette et les prestations reconnues", () => {
    expect(surface).toBeDefined();
    const view = requestSizeView(estimate, mine);
    expect(view).toEqual(
      withFrenchSpacing({
        kind: "estimate",
        headline: `Rénovation · 8${nb}000 à 20${nb}000${nb}€`,
        basedOn: `D'après : ${surfaceLabel} (6${nb}m²).`,
        confidence: "Confiance : bonne",
        inRange: true,
      }),
    );
  });

  it("dit si la demande sort de la fourchette de l'artisan", () => {
    const view = requestSizeView(estimate, { minCents: 0, maxCents: 500_000 });
    expect(view?.kind === "estimate" && view.inRange).toBe(false);
  });

  it("cite la source quand aucune prestation n'est reconnue, et le plancher sans plafond", () => {
    const view = requestSizeView(
      {
        ...estimate,
        size_max_cents: null,
        size_class: "gros_chantier",
        size_confidence: "faible",
        size_basis: "ia",
        size_prestations: [],
      },
      mine,
    );
    expect(view).toEqual(
      withFrenchSpacing({
        kind: "estimate",
        headline: `Gros chantier · À partir de 8${nb}000${nb}€`,
        basedOn: "D'après : la description du client.",
        confidence: "Confiance : faible",
        inRange: true,
      }),
    );
  });

  it("met le budget du client avant l'estimation", () => {
    expect(requestSizeView({ ...estimate, budget: "5000_15000" }, mine)).toEqual({
      kind: "budget",
      text: `Budget indiqué${nb}: 5${nb}000 à 15${nb}000${nb}€`,
    });
  });

  it("ne montre rien pour une ancienne demande", () => {
    expect(requestSizeView({ budget: null, description: "…" }, mine)).toBeNull();
    expect(requestSizeView(null, mine)).toBeNull();
  });
});
