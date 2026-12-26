import { describe, expect, it } from "vitest";
import type { DpgfRow } from "../src/dpgf";
import { compareDpgf, dpgfVersionShare, type PricedDpgfLine } from "../src/dpgf-version";

const LOT = "LOT 03 CARRELAGE";
let next = 0;
const post = (
  code: string | null,
  designation: string,
  quantity: number | null,
  price: number | null,
  more: Partial<PricedDpgfLine> = {},
): PricedDpgfLine => ({
  id: `l${++next}`,
  kind: "poste",
  lot: LOT,
  code,
  designation,
  unit: "m2",
  unitLabel: "m²",
  architectQuantityMilli: quantity === null ? null : quantity * 1000,
  quantityMilli: quantity === null ? null : quantity * 1000,
  unitPriceHtCents: price === null ? null : Math.round(price * 100),
  priceSource: price === null ? null : "manuel",
  priceReference: null,
  ...more,
});
const title = (designation: string, lot = LOT): PricedDpgfLine =>
  post(null, designation, null, null, { kind: "titre", unit: null, unitLabel: null, lot });
const row = (
  code: string | null,
  designation: string,
  quantity: number | null,
  more: Partial<DpgfRow> = {},
): DpgfRow => ({
  kind: "poste",
  sheetRow: ++next,
  code,
  designation,
  unitLabel: "m²",
  unit: "m2",
  quantityMilli: quantity === null ? null : quantity * 1000,
  lot: LOT,
  ...more,
});
const heading = (designation: string, lot = LOT) =>
  row(null, designation, null, { kind: "titre", unit: null, unitLabel: null, lot });

describe("compareDpgf", () => {
  it("garde les prix et les quantités quand rien ne change", () => {
    const before = [
      title("Sols"),
      post("3.1", "Carrelage 60 x 60", 62, 81.9),
      post("3.2", "Chape", 10, null),
    ];
    const version = compareDpgf(before, [
      heading("Sols"),
      row("3.1", "CARRELAGE 60x60", 62),
      row("3.2", "Chape", 10),
    ]);
    expect(version.counts).toEqual({ same: 2, changed: 0, new: 0 });
    expect(version.removed).toEqual([]);
    expect(version.lines[1]).toMatchObject({
      previousId: before[1]?.id,
      unitPriceHtCents: 8190,
      quantityMilli: 62000,
      revision: null,
    });
  });

  it("dit la quantité d'avant et celle que l'entreprise avait mise", () => {
    const before = [post("3.1", "Carrelage", 61, 80, { quantityMilli: 77000 })];
    const [line] = compareDpgf(before, [row("3.1", "Carrelage", 70)]).lines;
    expect(line).toMatchObject({
      quantityMilli: 70000,
      unitPriceHtCents: 8000,
      revision: { quantityMilli: 61000, ownQuantityMilli: 77000 },
    });
    // L'architecte est arrivé au même nombre : rien à rappeler.
    expect(compareDpgf(before, [row("3.1", "Carrelage", 77)]).lines[0]?.revision).toEqual({
      quantityMilli: 61000,
    });
  });

  it("garde la quantité de l'entreprise tant que l'architecte ne change pas la sienne", () => {
    const before = [
      post("3.1", "Carrelage", 61, 80, { quantityMilli: 77000 }),
      post("3.2", "Plinthes", null, 12, { quantityMilli: 54000 }),
      post("3.3", "Seuil", 4, 30),
    ];
    const { lines, counts } = compareDpgf(before, [
      row("3.1", "Carrelage", 61),
      row("3.2", "Plinthes", null),
      row("3.3", "Seuil", null),
    ]);
    expect(lines.map((l) => l.quantityMilli)).toEqual([77000, 54000, 4000]);
    expect(lines[2]?.revision).toEqual({ quantityMilli: 4000 });
    expect(counts).toEqual({ same: 2, changed: 1, new: 0 });
  });

  it("retrouve un poste renuméroté ou déplacé, et marque les nouveaux et les retirés", () => {
    const before = [
      post("3.1", "Dépose du carrelage", 60, 23),
      post("3.2", "Carrelage grès cérame", 61, 80),
      post("3.3", "Faïence murale", 28, 72),
    ];
    const version = compareDpgf(before, [
      row("3.1", "Dépose du carrelage", 60),
      row("3.2", "Chape de ravoirage", 60),
      row("3.3", "Carrelage grès cérame", 61),
    ]);
    expect(version.lines.map((l) => l.unitPriceHtCents)).toEqual([2300, null, 8000]);
    expect(version.lines[1]?.revision).toEqual({ new: true });
    expect(version.lines[2]?.revision).toBeNull();
    expect(version.removed.map((l) => l.designation)).toEqual(["Faïence murale"]);
    expect(version.counts).toEqual({ same: 2, changed: 0, new: 1 });
  });

  it("ne mélange pas les pièces : même poste sous des titres différents", () => {
    const before = [
      title("Chambre 1"),
      post("1", "Peinture des murs", 30, 20),
      title("Chambre 2"),
      post("2", "Peinture des murs", 40, 25),
    ];
    const version = compareDpgf(before, [heading("Chambre 2"), row("1", "Peinture des murs", 40)]);
    expect(version.lines[1]).toMatchObject({
      previousId: before[3]?.id,
      unitPriceHtCents: 2500,
      revision: null,
    });
    expect(version.removed.map((l) => l.id)).toEqual([before[1]?.id]);
  });

  it("garde le prix d'un texte réécrit et montre l'ancien", () => {
    const before = [post("3.2", "Fourniture et pose de carrelage grès cérame 60x60", 61, 80)];
    const [line] = compareDpgf(before, [
      row("3.2", "Fourniture et pose de carrelage grès cérame 80x80", 61),
    ]).lines;
    expect(line).toMatchObject({
      unitPriceHtCents: 8000,
      revision: { designation: "Fourniture et pose de carrelage grès cérame 60x60" },
    });
    // Même n°, autre ouvrage : c'est un nouveau poste.
    const other = compareDpgf(before, [row("3.2", "Chape de ravoirage", 61)]);
    expect(other.lines[0]?.revision).toEqual({ new: true });
    expect(other.removed).toHaveLength(1);
  });

  it("ne reprend pas un prix quand l'unité change", () => {
    const before = [post("3.4", "Plinthes assorties", 42, 15)];
    const [line] = compareDpgf(before, [
      row("3.4", "Plinthes assorties", 1, { unit: "forfait", unitLabel: "ens" }),
    ]).lines;
    expect(line).toMatchObject({
      previousId: before[0]?.id,
      unitPriceHtCents: null,
      priceSource: null,
      quantityMilli: 1000,
      revision: { unitLabel: "m²", quantityMilli: 42000 },
    });
    // « m » devenu « ml » : la même mesure.
    const linear = [post("1", "Plinthes", 42, 15, { unit: "m", unitLabel: "m" })];
    const same = compareDpgf(linear, [row("1", "Plinthes", 42, { unit: "ml", unitLabel: "ml" })]);
    expect(same.lines[0]).toMatchObject({ unitPriceHtCents: 1500, revision: null });
  });

  it("garde les postes ajoutés par l'entreprise à la fin de leur lot", () => {
    const own = { added: true, architectQuantityMilli: null };
    const before = [
      title(LOT),
      post("3.1", "Carrelage", 61, 80),
      post(null, "Protection des sols", 60, 3.5, own),
      title("LOT 07 PEINTURE", "LOT 07 PEINTURE"),
      post("7.1", "Peinture", 100, 20, { lot: "LOT 07 PEINTURE" }),
      post(null, "Nettoyage", 1, 300, { ...own, lot: "LOT 09 DIVERS" }),
    ];
    const version = compareDpgf(before, [
      heading(LOT),
      row("3.1", "Carrelage", 61),
      heading("LOT 07 PEINTURE", "LOT 07 PEINTURE"),
      row("7.1", "Peinture", 100, { lot: "LOT 07 PEINTURE" }),
    ]);
    expect(version.lines.map((l) => [l.designation, l.added, l.lot])).toEqual([
      [LOT, false, LOT],
      ["Carrelage", false, LOT],
      ["Protection des sols", true, LOT],
      ["LOT 07 PEINTURE", false, "LOT 07 PEINTURE"],
      ["Peinture", false, "LOT 07 PEINTURE"],
      ["Nettoyage", true, null],
    ]);
    expect(version.lines[2]).toMatchObject({ unitPriceHtCents: 350, quantityMilli: 60000 });
    expect(version.removed).toEqual([]);
    expect(version.counts).toEqual({ same: 2, changed: 0, new: 0 });
    // L'architecte l'a repris dans son DPGF : le poste devient le sien, avec le prix.
    const taken = compareDpgf(before, [row("3.2", "Protection des sols", 55)]);
    expect(taken.lines[0]).toMatchObject({
      added: false,
      unitPriceHtCents: 350,
      quantityMilli: 55000,
      revision: { ownQuantityMilli: 60000 },
    });
  });

  it("reconnaît un fichier d'un autre projet", () => {
    const before = [post("1", "Carrelage", 61, 80), post("2", "Faïence", 28, 72)];
    const other = compareDpgf(before, [row("1", "Charpente en sapin", 12)]);
    expect(dpgfVersionShare(before, other)).toBe(0);
    expect(dpgfVersionShare(before, compareDpgf(before, [row("1", "Carrelage", 61)]))).toBe(0.5);
    expect(dpgfVersionShare([], compareDpgf([], []))).toBe(1);
  });

  it("compare mille postes sans attendre", () => {
    const names = ["Peinture", "Carrelage", "Faïence", "Enduit", "Cloison"];
    const many = Array.from(
      { length: 1000 },
      (_, i) => `${names[i % 5]} de la zone ${i} niveau ${i % 7}`,
    );
    const before = many.map((name, i) => post(`${i}`, name, i + 1, 10));
    const start = Date.now();
    const version = compareDpgf(
      before,
      many.map((name, i) => row(`${i + 3}`, `${name} modifiée`, i + 1)),
    );
    expect(version.lines).toHaveLength(1000);
    expect(Date.now() - start).toBeLessThan(5000);
  });
});
