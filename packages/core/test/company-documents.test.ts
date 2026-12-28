import { describe, expect, it } from "vitest";
import {
  companyCompliance,
  companyDocumentLines,
  isDocumentInOrder,
  nextDocumentExpiry,
} from "../src/company-documents";

const today = new Date("2026-12-07T10:00:00Z");
const base = { decennaleExempt: false, registryVerified: false, today };

describe("documents de « Mon entreprise » (lot 104)", () => {
  it("un document par type exigé, sans la décennale pour un artisan non soumis", () => {
    expect(companyDocumentLines([], base).map((l) => l.type)).toEqual([
      "kbis",
      "decennale",
      "rc_pro",
      "identite",
      "urssaf",
    ]);
    expect(
      companyDocumentLines([], { ...base, decennaleExempt: true }).map((l) => l.type),
    ).not.toContain("decennale");
  });

  it("à jour avec sa date de fin, à renouveler sous 30 jours, expiré au-delà", () => {
    const lines = companyDocumentLines(
      [
        { type: "decennale", status: "valide", date_fin: "2027-12-31" },
        { type: "rc_pro", status: "valide", date_fin: "2026-12-19" },
        { type: "urssaf", status: "valide", date_fin: "2026-12-01" },
      ],
      base,
    );
    expect(lines.find((l) => l.type === "decennale")).toMatchObject({
      state: "ok",
      dateFin: "2027-12-31",
    });
    expect(lines.find((l) => l.type === "rc_pro")).toMatchObject({ state: "renew", daysLeft: 12 });
    expect(lines.find((l) => l.type === "urssaf")).toMatchObject({
      state: "expired",
      daysLeft: -6,
    });
  });

  it("un renouvellement déposé passe en vérification ; refusé et manquant", () => {
    const lines = companyDocumentLines(
      [
        { type: "rc_pro", status: "valide", date_fin: "2026-12-19" },
        { type: "rc_pro", status: "en_attente", date_fin: "2027-12-19" },
        { type: "identite", status: "refuse", date_fin: null },
        { type: "decennale", status: "remplace", date_fin: "2025-01-01" },
      ],
      base,
    );
    expect(lines.find((l) => l.type === "rc_pro")?.state).toBe("inReview");
    expect(lines.find((l) => l.type === "identite")?.state).toBe("refused");
    expect(lines.find((l) => l.type === "decennale")?.state).toBe("missing");
  });

  it("le Kbis vérifié au registre compte comme vérifié, même sans document (ADR 0217)", () => {
    expect(
      companyDocumentLines([], { ...base, registryVerified: true }).find((l) => l.type === "kbis")
        ?.state,
    ).toBe("registry");
    expect(
      companyDocumentLines([{ type: "kbis", status: "valide", date_fin: null }], base)[0]?.state,
    ).toBe("ok");
  });

  it("décennale et RC Pro à jour : le badge de l'en-tête", async () => {
    const { insuranceUpToDate } = await import("../src/company-documents");
    const ok = companyDocumentLines(
      [
        { type: "decennale", status: "valide", date_fin: "2027-12-31" },
        { type: "rc_pro", status: "valide", date_fin: "2027-06-30" },
      ],
      base,
    );
    expect(insuranceUpToDate(ok)).toBe(true);
    const soon = companyDocumentLines(
      [
        { type: "decennale", status: "valide", date_fin: "2027-12-31" },
        { type: "rc_pro", status: "valide", date_fin: "2026-12-19" },
      ],
      base,
    );
    expect(insuranceUpToDate(soon)).toBe(false);
    // Non soumis à la décennale : la RC Pro seule ne suffit pas à dire « Décennale et RC Pro ».
    const exempt = companyDocumentLines(
      [{ type: "rc_pro", status: "valide", date_fin: "2027-06-30" }],
      { ...base, decennaleExempt: true },
    );
    expect(insuranceUpToDate(exempt)).toBe(false);
  });
});

describe("conformité de « Mon entreprise » dans l'appli (lot 105)", () => {
  it("lignes, badge des assurances et une seule alerte : le premier document à renouveler", () => {
    const view = companyCompliance(
      [
        { type: "decennale", status: "valide", date_fin: "2027-12-31" },
        { type: "rc_pro", status: "valide", date_fin: "2027-06-30" },
        { type: "urssaf", status: "valide", date_fin: "2026-12-19" },
      ],
      base,
    );
    expect(view.lines).toHaveLength(5);
    expect(view.insured).toBe(true);
    expect(view.renewal).toEqual({ type: "urssaf", dateFin: "2026-12-19", daysLeft: 12 });
  });

  it("pas d'alerte quand le renouvellement est déjà déposé, pas de badge sans RC Pro", () => {
    const view = companyCompliance(
      [
        { type: "decennale", status: "valide", date_fin: "2027-12-31" },
        { type: "urssaf", status: "valide", date_fin: "2026-12-19" },
        { type: "urssaf", status: "en_attente", date_fin: "2027-06-19" },
      ],
      base,
    );
    expect(view.renewal).toBeNull();
    expect(view.insured).toBe(false);
  });

  it("prochaine échéance : la plus proche parmi les pièces en règle (F-454)", () => {
    const lines = companyDocumentLines(
      [
        { type: "decennale", status: "valide", date_fin: "2027-12-31" },
        { type: "rc_pro", status: "valide", date_fin: "2026-12-19" },
        { type: "urssaf", status: "valide", date_fin: "2027-05-17" },
        { type: "identite", status: "valide", date_fin: null },
      ],
      base,
    );
    expect(nextDocumentExpiry(lines)).toMatchObject({ type: "urssaf", dateFin: "2027-05-17" });
    expect(nextDocumentExpiry(companyDocumentLines([], base))).toBeNull();
  });

  it("dit qu'un remplacement attend ou a été refusé, même si la pièce est encore valable", () => {
    const line = (status: string) =>
      companyDocumentLines(
        [
          { type: "decennale", status: "valide", date_fin: "2027-06-30" },
          { type: "decennale", status, date_fin: null },
        ],
        base,
      ).find((l) => l.type === "decennale");
    expect(line("en_attente")).toMatchObject({ state: "ok", replacement: "en_attente" });
    expect(line("refuse")).toMatchObject({ state: "ok", replacement: "refuse" });
    const [waiting, refused] = [line("en_attente"), line("refuse")];
    expect(waiting && isDocumentInOrder(waiting)).toBe(true);
    expect(refused && isDocumentInOrder(refused)).toBe(false);
  });
});
