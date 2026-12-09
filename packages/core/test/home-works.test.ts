import { describe, expect, it } from "vitest";
import { chantierAddressLine, homeWorks, type HomeWorkChantier } from "../src/home-works";

const chantier = (over: Partial<HomeWorkChantier> = {}): HomeWorkChantier => ({
  chantier_id: "c1",
  title: "Création d'une chambre par une cloison",
  status: "cloture",
  artisan_name: "Plâtrerie Exemple",
  adresse: "Rue de France",
  code_postal: "06000",
  ville_nom: "Nice",
  received_at: "2026-12-08T10:00:00Z",
  ...over,
});

describe("travaux réalisés dans « Mon logement » (F-269)", () => {
  it("chantiers réceptionnés seulement, les plus récents d'abord, garanties en cours", () => {
    const works = homeWorks(
      [
        chantier({ chantier_id: "ancien", received_at: "2016-03-01T10:00:00Z" }),
        chantier(),
        chantier({ chantier_id: "en-cours", status: "en_cours", received_at: null }),
        chantier({ chantier_id: "annule", status: "annule" }),
      ],
      "2027-06-01",
    );
    expect(works.map((w) => w.chantierId)).toEqual(["c1", "ancien"]);
    expect(works[0]).toEqual({
      chantierId: "c1",
      title: "Création d'une chambre par une cloison",
      artisanName: "Plâtrerie Exemple",
      address: "Rue de France, 06000 Nice",
      receivedOn: "2026-12-08",
      warranties: [
        { kind: "parfaitAchevement", until: "2027-12-08" },
        { kind: "bonFonctionnement", until: "2028-12-08" },
        { kind: "decennale", until: "2036-12-08" },
      ],
    });
    // Réception de 2016 : toutes les garanties sont échues en 2027.
    expect(works[1]?.warranties).toEqual([]);
  });

  it("réception le soir à Paris : date de Paris", () => {
    const [work] = homeWorks([chantier({ received_at: "2026-12-08T23:30:00Z" })], "2026-12-10");
    expect(work?.receivedOn).toBe("2026-12-09");
  });

  it("adresse : code postal et ville pas répétés", () => {
    expect(
      chantierAddressLine({
        adresse: "Rue de France 06000 Nice",
        code_postal: "06000",
        ville_nom: "Nice",
      }),
    ).toBe("Rue de France 06000 Nice");
    expect(chantierAddressLine({ adresse: null, code_postal: "06000", ville_nom: "Nice" })).toBe(
      "06000 Nice",
    );
    expect(chantierAddressLine({ adresse: " ", code_postal: null, ville_nom: null })).toBeNull();
  });
});
