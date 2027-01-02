import { describe, expect, it } from "vitest";
import { parseCommercialCard } from "../src";

const ok = {
  code: "zoe-06",
  nom: "Zoé Le Modèle",
  first_name: "Zoé",
  last_name: "Le Modèle",
  phone: "+33639980001",
  email: "zoe@example.test",
};

describe("page profil d'un commercial (F-445)", () => {
  it("prénom et nom séparés, comme sur la carte", () => {
    expect(parseCommercialCard(ok)).toEqual({
      code: "zoe-06",
      nom: "Zoé Le Modèle",
      firstName: "Zoé",
      lastName: "Le Modèle",
      phone: "+33639980001",
      email: "zoe@example.test",
      employee: false,
      direction: false,
    });
  });

  it("membre de la direction (ADR 0675)", () => {
    expect(parseCommercialCard({ ...ok, emploi: "salarie", direction: true })?.direction).toBe(
      true,
    );
  });

  it("salarié de MENAO (ADR 0645)", () => {
    expect(parseCommercialCard({ ...ok, emploi: "salarie" })?.employee).toBe(true);
    expect(parseCommercialCard({ ...ok, emploi: "independant" })?.employee).toBe(false);
  });

  it("profil incomplet : nom de la fiche en entier, sans téléphone", () => {
    expect(parseCommercialCard({ ...ok, last_name: null, phone: null })).toMatchObject({
      firstName: "Zoé Le Modèle",
      lastName: "",
      phone: null,
    });
  });

  it("pas de commercial (null) ou réponse inattendue : null", () => {
    expect(parseCommercialCard(null)).toBeNull();
    expect(parseCommercialCard({ ...ok, nom: "" })).toBeNull();
  });
});
