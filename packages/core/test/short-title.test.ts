import { describe, expect, it } from "vitest";
import { SHORT_TITLE_MAX, shortTitle } from "../src/short-title";

describe("titre court d'une demande (F-266)", () => {
  it("un résumé court reste tel quel, sans point final", () => {
    expect(shortTitle("Rénovation de la salle de bains.")).toBe("Rénovation de la salle de bains");
  });

  it("la première phrase seulement", () => {
    expect(shortTitle("Fuite sous l'évier. Le client est disponible le matin.")).toBe(
      "Fuite sous l'évier",
    );
  });

  it("trop long : coupé à une articulation naturelle", () => {
    expect(
      shortTitle(
        "Création d'une chambre de 12 m² dans un appartement à Antibes avec pose de cloisons en plaques de plâtre sur 4 m et installation d'une climatisation réversible",
      ),
    ).toBe("Création d'une chambre de 12 m² dans un appartement");
    expect(
      shortTitle(
        "Installation d'une climatisation réversible dans la chambre, pas urgent, plutôt en janvier",
      ),
    ).toBe("Installation d'une climatisation réversible dans la chambre");
  });

  it("sans articulation : coupé au dernier mot, avec des points de suspension", () => {
    const title = shortTitle(
      "Remplacement complet de l'ensemble des menuiseries extérieures existantes vétustes",
    );
    expect(title.endsWith("…")).toBe(true);
    expect(title.length).toBeLessThanOrEqual(SHORT_TITLE_MAX);
    expect(title).toBe("Remplacement complet de l'ensemble des menuiseries…");
  });

  it("jamais plus long que la limite", () => {
    const long = "a".repeat(200);
    expect(shortTitle(long).length).toBeLessThanOrEqual(SHORT_TITLE_MAX);
  });
});
