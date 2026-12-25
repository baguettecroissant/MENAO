import { describe, expect, it } from "vitest";
import { formatQuantity, guessLineType, lineTotalHtCents, parseQuickLine } from "../src";

// Lot F-377 : une ligne tapée d'un trait. Un montant faux coûte plus cher qu'une ligne pas comprise :
// tout nombre qui se lit de deux façons laisse la quantité à confirmer, ou ne donne rien.

/** « 3 u · Prises · 22,50 » ; « ? » devant : à confirmer ; « ? u » : quantité à donner. */
const read = (text: string): string | null => {
  const l = parseQuickLine(text);
  if (!l) return null;
  const quantity = l.quantityMilli === null ? "?" : formatQuantity(l.quantityMilli);
  const price = l.unitPriceHtCents === null ? "" : (l.unitPriceHtCents / 100).toFixed(2);
  return `${l.complete ? "" : "(à confirmer) "}${quantity} ${l.unit} · ${l.designation} · ${price}`
    .replace(/\s/g, " ")
    .replace(/(\d)\.(\d\d)$/, "$1,$2")
    .trim();
};
const check = (rows: readonly (readonly [text: string, expected: string | null])[]) => {
  for (const [text, expected] of rows) expect(read(text), text).toBe(expected);
};

describe("parseQuickLine : la ligne entre au devis d'un trait", () => {
  it("quantité devant, prix derrière", () =>
    check([
      ["3 prises Legrand Céliane à 22,50 €", "3 u · Prises Legrand Céliane · 22,50"],
      ["3 prises Legrand Céliane 22,50€", "3 u · Prises Legrand Céliane · 22,50"],
      ["3 prises Legrand : 22,50 €", "3 u · Prises Legrand · 22,50"],
      ["3 prises Legrand - 22,50 €", "3 u · Prises Legrand · 22,50"],
      ["3 prises Legrand @22,50", "3 u · Prises Legrand · 22,50"],
      ["1 forfait déplacement 45 euros", "1 forfait · Déplacement · 45,00"],
      ["10m2 faïence 35€", "10 m2 · Faïence · 35,00"],
      ["12 mètres linéaires de plinthe à 9 euros", "12 ml · Plinthe · 9,00"],
      ["12 m de plinthe à 9 €", "12 m · Plinthe · 9,00"],
      ["25 m² de carrelage 60x60 à 32,90 € le m²", "25 m2 · Carrelage 60x60 · 32,90"],
      ["3 heures de main d'œuvre à 55 euros de l'heure", "3 h · Main d'œuvre · 55,00"],
      ["2 jours de pose à 380 € par jour", "2 jour · Pose · 380,00"],
      ["1/2 journée de pose à 220 €", "0,5 jour · Pose · 220,00"],
    ]));

  it("quantité et unité derrière la désignation", () =>
    check([
      ["Pose carrelage 25 m² à 45 €", "25 m2 · Pose carrelage · 45,00"],
      ["Pose carrelage 25m2 45 € HT", "25 m2 · Pose carrelage · 45,00"],
      ["Plinthe chêne 12,5 ml à 9,90", "12,5 ml · Plinthe chêne · 9,90"],
      ["Prise Legrand x3 à 22,50 €", "3 u · Prise Legrand · 22,50"],
      ["Location nacelle 2 jours à 180 €", "2 jour · Location nacelle · 180,00"],
      ["Peinture mate 32 m² à 28 €/m²", "32 m2 · Peinture mate · 28,00"],
      ["Peinture 1er étage 40 m² à 28 €", "40 m2 · Peinture 1er étage · 28,00"],
      ["Peinture chambre 1 12 m² à 28 €", "12 m2 · Peinture chambre 1 · 28,00"],
    ]));

  it("« quantité x prix » : le nombre collé au « x » est la quantité", () =>
    check([
      ["Pose carrelage 25 m² x 45 €", "25 m2 · Pose carrelage · 45,00"],
      ["Main d'œuvre 2,5 h x 45 €", "2,5 h · Main d'œuvre · 45,00"],
      ["Prises 3 x 22,50 €", "3 u · Prises · 22,50"],
      ["Déplacement 2 x 50 €", "2 u · Déplacement · 50,00"],
      // Une dimension, plutôt que 1 200 volets.
      ["Volet 1200 x 480 €", "(à confirmer) ? u · Volet 1200 · 480,00"],
    ]));

  it("prix seul : une unité ; quantité seule : prix à donner", () =>
    check([
      ["Mitigeur Grohe 129,90 €", "1 u · Mitigeur Grohe · 129,90"],
      ["Dépose baignoire à 1 200 €", "1 forfait · Dépose baignoire · 1200,00"],
      ["25 m² de carrelage", "(à confirmer) 25 m2 · Carrelage ·"],
      ["Forfait déplacement 45 €", "1 forfait · Forfait déplacement · 45,00"],
    ]));

  it("texte dicté au clavier : « 22 euros 50 », « trois prises », « 1 h 30 »", () =>
    check([
      ["Trois prises Legrand à 22 euros 50", "3 u · Prises Legrand · 22,50"],
      ["une heure de dépose à 55€", "1 h · Dépose · 55,00"],
      ["Mitigeur Grohe 129€90", "1 u · Mitigeur Grohe · 129,90"],
      ["1 h 30 de main d'œuvre à 45 €", "1,5 h · Main d'œuvre · 45,00"],
      ["Main d'œuvre 2h30 à 45 €", "2,5 h · Main d'œuvre · 45,00"],
      ["2 heures et demie de pose à 50 €", "2,5 h · Pose · 50,00"],
      ["3 m 50 de plinthe à 9 €", "3,5 m · Plinthe · 9,00"],
      ["2 couches de peinture sur 45 m² à 18 €", "45 m2 · 2 couches de peinture · 18,00"],
    ]));
});

describe("parseQuickLine : jamais un montant faux", () => {
  it("une dimension n'est pas une quantité", () =>
    check([
      ["Volet roulant 1200 x 1400 à 480 €", "1 u · Volet roulant 1200 x 1400 · 480,00"],
      ["3 fenêtres 120 x 100 à 450 €", "3 u · Fenêtres 120 x 100 · 450,00"],
      ["Carrelage 30 × 60 à 25 €", "1 u · Carrelage 30 × 60 · 25,00"],
      ["Porte 204x83 à 250 €", "1 u · Porte 204x83 · 250,00"],
      ["Fenêtre 120 cm x 100 cm à 450 €", "1 u · Fenêtre 120 cm x 100 cm · 450,00"],
      ["Tube cuivre 14 mm 12,50 €", "1 u · Tube cuivre 14 mm · 12,50"],
      ["Ballon 200 l à 450 €", "1 u · Ballon 200 l · 450,00"],
      ["Câble 3 x 1,5 mm² à 1,20 €", "1 u · Câble 3 x 1,5 mm² · 1,20"],
      ["5 raccords 15/21 à 4,50 €", "5 u · Raccords 15/21 · 4,50"],
      ["Double vitrage 4/16/4 à 180 €", "1 u · Double vitrage 4/16/4 · 180,00"],
      ["Laine de verre 200 mm 30 m² à 12 €", "30 m2 · Laine de verre 200 mm · 12,00"],
      // 5 × 4 = 20 m², ou une dalle de 5 m par 4 m ?
      ["Dalle 5 m x 4 m à 60 €", "(à confirmer) ? u · Dalle 5 m x 4 m · 60,00"],
      ["14 mm tube cuivre", null],
      ["Câble 3G2,5", null],
      ["2 x 1,5 mm²", null],
      ["Radiateur 1500 W", null],
    ]));

  it("un numéro reste dans la désignation, jamais dans le prix", () =>
    check([
      ["Peinture RAL 9010 à 28 €", "1 u · Peinture RAL 9010 · 28,00"],
      ["Tube Ø 16 à 120 €", "1 u · Tube Ø 16 · 120,00"],
      ["Plaque BA13 180 €", "1 u · Plaque BA13 · 180,00"],
      ["Câble 3G2,5 120 €", "1 u · Câble 3G2,5 · 120,00"],
      ["Disjoncteur 20 A 25 €", "1 u · Disjoncteur 20 A · 25,00"],
      // 120 € ou 16 120 € ?
      ["Tube Ø 16 120 €", null],
      ["Plaque BA 13 180 €", null],
      ["Sèche-serviettes 500 350 €", null],
      ["Porte 83 120 €", null],
      // 1 200 €, plus probable que « 1 » à 200 €, reste à confirmer.
      ["Dépose baignoire 1 200 €", "(à confirmer) 1 forfait · Dépose baignoire · 1200,00"],
    ]));

  it("milliers avec une espace", () =>
    check([
      ["1 200 briques à 0,80 €", "1 200 u · Briques · 0,80"],
      ["1 200 m² de terrassement à 5 €", "1 200 m2 · Terrassement · 5,00"],
      ["Terrassement 1\u202f200 m² à 5 €", "1 200 m2 · Terrassement · 5,00"],
      ["Terrassement 1200 m² à 5 €", "1 200 m2 · Terrassement · 5,00"],
      ["Terrassement 1 200 m² à 5 €", "(à confirmer) 1 200 m2 · Terrassement · 5,00"],
    ]));

  it("deux nombres qui peuvent être la quantité : l'artisan tranche", () =>
    check([
      ["Prises 3 à 22,50 €", "(à confirmer) 3 u · Prises · 22,50"],
      ["Placard 3 portes à 450 €", "(à confirmer) ? u · Placard 3 portes · 450,00"],
      ["Cloison 12 m² BA13 à 45 €", "(à confirmer) 12 m2 · Cloison BA13 · 45,00"],
      ["3 tubes PVC 4 m à 12 €", "(à confirmer) 3 u · Tubes PVC 4 m · 12,00"],
      [
        "3 prises et 2 interrupteurs à 45 €",
        "(à confirmer) ? u · 3 prises et 2 interrupteurs · 45,00",
      ],
      ["2 couches de peinture à 18 €", "(à confirmer) ? u · 2 couches de peinture · 18,00"],
      [
        "Tranchée 20 m profondeur 0,80 m à 35 €",
        "(à confirmer) ? m · Tranchée 20 m profondeur 0,80 m · 35,00",
      ],
      // Une longueur à poser, ou une couronne de 100 m ?
      ["Câble 100 m à 95 €", "(à confirmer) 100 m · Câble · 95,00"],
      ["Silicone 300 ml à 8 €", "(à confirmer) 300 ml · Silicone · 8,00"],
      // Un tiers d'heure ne tombe pas juste au millième.
      ["Main d'œuvre 1h20 à 45 €", "(à confirmer) 1,333 h · Main d'œuvre · 45,00"],
    ]));

  it("vendu entier : la contenance n'est pas la quantité", () =>
    check([
      ["Location benne 8 m³ à 280 €", "(à confirmer) ? forfait · Location benne 8 m³ · 280,00"],
      ["Rouleau de câble 100 m à 95 €", "(à confirmer) ? u · Rouleau de câble 100 m · 95,00"],
      ["Forfait pose 25 m² à 1 200 €", "(à confirmer) ? forfait · Forfait pose 25 m² · 1200,00"],
      ["1 forfait pose 25 m² à 1 200 €", "1 forfait · Pose 25 m² · 1200,00"],
      ["2 palettes de carrelage 50 m² à 900 €", "2 u · Palettes de carrelage 50 m² · 900,00"],
      ["2 sacs de ciment 25 kg à 8 €", "2 u · Sacs de ciment 25 kg · 8,00"],
    ]));

  it("prix à l'unité sans quantité : elle est à donner", () =>
    check([
      ["Peinture à 28 €/m²", "(à confirmer) ? m2 · Peinture · 28,00"],
      ["Peinture RAL 9010 à 28 €/l", "(à confirmer) ? l · Peinture RAL 9010 · 28,00"],
      ["Main d'œuvre 45 €/h", "(à confirmer) ? h · Main d'œuvre · 45,00"],
      // Un prix à l'heure pour des mètres carrés.
      ["Pose 25 m² à 45 €/h", "(à confirmer) ? h · Pose 25 m² · 45,00"],
    ]));

  it("ni remise, ni total, ni prix au milieu du texte, ni TTC", () =>
    check([
      ["Remise -50 €", null],
      ["Remise commerciale - 100 €", null],
      ["Remise en service chaudière 80 €", "1 u · Remise en service chaudière · 80,00"],
      ["3 prises pour 67,50 €", null],
      ["Peinture 32 m² pour 896 €", null],
      ["Peinture 28 € 32 m²", null],
      ["Pose 55 € 12 h", null],
      ["1 200 € dépose baignoire", null],
      ["Prise à 22,50 € TTC", null],
    ]));

  it("ni une ligne sans désignation, ni un simple mot", () =>
    check(
      ["", "3", "3 u", "22,50 €", "Prise", "à 22,50 €", "deux", "2,5 h x 45"].map((t) => [t, null]),
    ));

  it("une ligne lue sans doute vaut toujours quantité × prix", () => {
    const quantities = ["3", "12,5", "1 200", "0,5"];
    const prices = ["9 €", "22,50 €", "22.50€", "45 euros", "1 250 €"];
    for (const q of quantities)
      for (const p of prices)
        for (const text of [
          `${q} m² de faïence à ${p}`,
          `${q} m² faïence : ${p}`,
          `${q} h de pose à ${p}`,
        ]) {
          const l = parseQuickLine(text);
          const quantity = Number(q.replace(" ", "").replace(",", "."));
          const price = Number(p.replace(/[^\d,.]/g, "").replace(",", "."));
          expect(l?.complete, text).toBe(true);
          expect(lineTotalHtCents(l?.quantityMilli ?? 0, l?.unitPriceHtCents ?? 0), text).toBe(
            Math.round(quantity * price * 100),
          );
        }
  });
});

describe("parseQuickLine : type et unité", () => {
  it("type deviné, heures et jours toujours en main d'œuvre", () => {
    const type = (text: string) => parseQuickLine(text)?.type;
    expect(type("3 prises Legrand à 22,50 €")).toBe("materiel");
    expect(type("Pose carrelage 25 m² à 45 €")).toBe("main_oeuvre");
    expect(type("3 h de peinture à 55 €")).toBe("main_oeuvre");
    expect(type("Déplacement 45 €")).toBe("autre");
  });

  it("dit si l'unité vient du texte, pour ne pas remplacer celle choisie à la main", () => {
    expect(parseQuickLine("25 m² de carrelage à 32 €")?.unitSaid).toBe(true);
    expect(parseQuickLine("3 prises à 22,50 €")?.unitSaid).toBe(true);
    expect(parseQuickLine("Mitigeur Grohe 129,90 €")?.unitSaid).toBe(false);
  });
});

describe("guessLineType : type proposé d'après la désignation", () => {
  it("travail, fourniture ou autre", () => {
    expect(guessLineType("Pose du carrelage")).toBe("main_oeuvre");
    expect(guessLineType("Dépose de l'ancien carrelage")).toBe("main_oeuvre");
    expect(guessLineType("main d'œuvre")).toBe("main_oeuvre");
    expect(guessLineType("Raccordement du chauffe-eau")).toBe("main_oeuvre");
    expect(guessLineType("Déplacement")).toBe("autre");
    expect(guessLineType("Évacuation des gravats")).toBe("autre");
    expect(guessLineType("Fourniture et pose d'un WC")).toBe("materiel");
    expect(guessLineType("Chauffe-eau 200 l")).toBe("materiel");
    expect(guessLineType("Poseidon mitigeur")).toBe("materiel");
    expect(guessLineType("")).toBeNull();
  });
});
