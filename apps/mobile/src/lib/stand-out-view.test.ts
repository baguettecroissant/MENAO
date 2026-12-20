import { describe, expect, it } from "vitest";
import { standOutView } from "./stand-out-view";

const base = {
  avatarPath: null,
  photoPaths: [],
  diploma: null,
  experienceYears: null,
  dateCreation: null,
  workTypeCount: 0,
  certificationTypes: [],
  rge: false,
  jobMinCents: 0,
  jobMaxCents: null,
  name: "Paysages des Oliviers",
  tradeLabels: ["Paysagiste"],
  city: "Grasse",
  presentation: "  ",
};
const urlOf = (bucket: string, path: string) => `https://exemple.test/${bucket}/${path}`;

describe("standOutView (lot 81)", () => {
  it("fiche vide : 23 points à gagner, aperçu en pointillés", () => {
    const view = standOutView(base, urlOf, "2026-11-25");
    expect(view.summary.remaining).toBe(23);
    expect(view.preview).toMatchObject({
      subtitle: "Paysagiste · Grasse",
      imageUrl: null,
      diplomaLabel: null,
      certificationLabel: null,
      photoUrls: [],
      presentation: null,
    });
    expect(view.budgetLabel).toBeNull();
  });

  it("fiche remplie : libellés, trois photos au plus, taille de chantiers", () => {
    const view = standOutView(
      {
        ...base,
        avatarPath: "a/logo.png",
        photoPaths: ["p1.jpg", "p2.jpg", "p3.jpg", "p4.jpg"],
        diploma: "cap",
        workTypeCount: 2,
        certificationTypes: ["qualibat"],
        jobMinCents: 500_000,
        jobMaxCents: null,
        presentation: "Jardins du pays grassois",
      },
      urlOf,
      "2026-11-25",
    );
    expect(view.preview.imageUrl).toBe("https://exemple.test/avatars/a/logo.png");
    expect(view.preview.photoUrls).toHaveLength(3);
    expect(view.preview.diplomaLabel).toBe("CAP");
    expect(view.preview.certificationLabel).toBe("Qualibat");
    expect(view.budgetLabel).toBe("De 5\u00a0000\u00a0€ à sans limite");
    expect(view.summary.doneCount).toBe(3);
  });

  it("RGE détecté sans certification ajoutée : affiché comme RGE", () => {
    const view = standOutView({ ...base, rge: true }, urlOf, "2026-11-25");
    expect(view.preview.certificationLabel).toBe("RGE");
  });
});
