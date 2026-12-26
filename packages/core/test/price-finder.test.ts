import { describe, expect, it } from "vitest";
import { composedPriceCents, indexWorks, worksNearPost } from "../src";

// F-400 : un poste sans prix, et les ouvrages qui s'en approchent.

const work = (designation: string, unit: string, keywords: string[] = [], trade = "plombier") => ({
  designation,
  unit,
  keywords,
  family: "Divers",
  trade,
});
const index = indexWorks([
  work("Paroi de douche fixe en verre", "m2", ["paroi", "douche"]),
  work("Receveur de douche extra-plat 90 x 90", "u", ["bac", "douche"]),
  work("Mitigeur thermostatique de douche", "u", ["robinet", "douche"]),
  work("Radiateur à eau en acier, 1 500 W", "u", ["radiateur"]),
  work("Chauffe-eau électrique de 200 L", "u", ["ballon", "cumulus"]),
  work("Peinture mate de deux couches sur murs", "m2", ["peinture"], "peintre"),
  work("Réseau de gaines et six bouches motorisées", "u", ["bouche"], "climaticien"),
  work("Dépose d'une douche", "u", ["douche"], "macon"),
]);
const near = (designation: string, unit: string | null, max = 10, trades: string[] = []) =>
  worksNearPost(index, { designation, unit, trades }, max).map((w) => w.designation);

describe("worksNearPost : ouvrages proches d'un poste", () => {
  it("ceux de l'unité du poste d'abord, à l'unité comme au forfait", () => {
    for (const unit of ["u", "forfait"]) {
      const names = near("Douches", unit);
      // Ni « bouches », à une lettre près : l'architecte ne fait pas de faute de frappe.
      expect(names).toHaveLength(4);
      expect(names[2]).toBe("Paroi de douche fixe en verre");
    }
    expect(near("Douches", "m2")[0]).toBe("Paroi de douche fixe en verre");
  });

  it("le métier du lot passe devant", () => {
    expect(near("Douches", "u", 10, ["macon"])[0]).toBe("Dépose d'une douche");
    expect(near("Douches", "u", 10, ["plombier"])[3]).toBe("Dépose d'une douche");
  });

  it("le neuf avant la dépose, sauf si le poste en parle", () => {
    expect(near("Douches", "u")[3]).toBe("Dépose d'une douche");
    expect(near("Dépose des douches", "u")[0]).toBe("Dépose d'une douche");
  });

  it("un intitulé général mène à l'ouvrage du chantier", () => {
    expect(near("Production d'eau chaude", "u")[0]).toBe("Chauffe-eau électrique de 200 L");
    expect(near("Production ECS", "u")[0]).toBe("Chauffe-eau électrique de 200 L");
  });

  it("l'ouvrage même avant ses accessoires", () => {
    const boilers = indexWorks([
      work("Trépied de soutien pour chauffe-eau mural", "u", ["chauffe-eau"]),
      work("Console murale pour chauffe-eau", "u", ["chauffe-eau"]),
      work("Fourniture et pose d'un chauffe-eau électrique de 200 L vertical", "u", ["ballon"]),
    ]);
    const post = { designation: "Production d'eau chaude", unit: "u" };
    expect(worksNearPost(boilers, post, 3)[0]?.designation).toMatch(/^Fourniture et pose/);
  });

  it("strict : rien qui ne nomme l'essentiel du poste", () => {
    const post = { designation: "Paroi vitrée coulissante sur mesure de douche", unit: "m2" };
    expect(worksNearPost(index, post, 10, { strict: true }).length).toBeLessThan(
      worksNearPost(index, post, 10).length,
    );
  });

  it("compté à l'unité : l'appareil avant la pièce entière au forfait", () => {
    const bathrooms = indexWorks([
      { ...work("Salle de bains complète avec douche", "forfait", ["douche"]), essential: true },
      { ...work("Receveur de douche extra-plat", "u", ["douche"]), essential: true },
    ]);
    const first = (unit: string) =>
      worksNearPost(bathrooms, { designation: "Douches", unit }, 2)[0]?.unit;
    expect(first("u")).toBe("u");
    expect(first("forfait")).toBe("forfait");
  });

  it("un intitulé long d'architecte trouve encore l'ouvrage", () => {
    expect(
      near("Fourniture et pose d'émetteurs de chauffage, y compris raccordement", "u"),
    ).toEqual(["Radiateur à eau en acier, 1 500 W"]);
  });

  it("rien d'approchant : rien", () => {
    expect(near("Installation de chantier", "forfait")).toEqual([]);
  });

  it("sans unité, l'ordre de ressemblance seul ; jamais plus que demandé", () => {
    expect(near("Douche", null, 2)).toHaveLength(2);
  });
});

describe("composedPriceCents : un poste fait de plusieurs ouvrages", () => {
  it("additionne chaque ouvrage pour une unité du poste", () => {
    expect(
      composedPriceCents([
        { quantityMilli: 1000, unitPriceHtCents: 48_600 },
        { quantityMilli: 1200, unitPriceHtCents: 32_050 },
        { quantityMilli: 1000, unitPriceHtCents: 21_900 },
      ]),
    ).toBe(48_600 + 38_460 + 21_900);
    expect(composedPriceCents([])).toBe(0);
  });
});
