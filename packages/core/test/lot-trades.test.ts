import { describe, expect, it } from "vitest";
import { DEMOLITION_LOT, lotTrades, titlesAbove, tradesOfRows } from "../src";

// Lot F-394 (ADR 0563) : le métier d'un lot, d'après son nom. Les lots sont inventés.

describe("lotTrades : le métier dit par le nom d'un lot", () => {
  it.each([
    ["LOT 05 - CARRELAGE FAÏENCE", ["carreleur"]],
    ["LOT 03 : VRD ET AMÉNAGEMENTS EXTÉRIEURS", ["terrassier", "paysagiste"]],
    ["Lot n° 2 Gros œuvre", ["macon"]],
    ["DÉMOLITION - GROS OEUVRE", [DEMOLITION_LOT, "macon"]],
    ["CLOISONS DOUBLAGES FAUX PLAFONDS", ["plaquiste"]],
    ["PLÂTRERIE - PEINTURE", ["plaquiste", "peintre"]],
    ["CHARPENTE COUVERTURE ZINGUERIE", ["couvreur"]],
    ["ÉTANCHÉITÉ", ["etancheur"]],
    ["RAVALEMENT DE FAÇADES - ITE", ["facadier"]],
    ["ISOLATION THERMIQUE PAR L'EXTÉRIEUR", ["facadier"]],
    ["MENUISERIES EXTÉRIEURES ALUMINIUM", ["menuisier"]],
    ["SERRURERIE MÉTALLERIE", ["serrurier"]],
    ["ÉLECTRICITÉ COURANTS FORTS ET FAIBLES", ["electricien"]],
    ["PLOMBERIE SANITAIRES", ["plombier"]],
    ["CVC", ["plombier", "climaticien"]],
    ["CHAUFFAGE - VENTILATION", ["plombier", "climaticien"]],
    ["PEINTURE ET SOLS SOUPLES", ["carreleur", "peintre"]],
    ["ESPACES VERTS - CLÔTURES", ["paysagiste"]],
    ["LOT 02 PLOMBIER / CHAUFFAGISTE", ["plombier"]],
  ])("%s", (title, trades) => {
    expect(lotTrades(title)).toEqual(trades);
  });

  it("ne prend pas ce que la peinture recouvre pour un autre métier", () => {
    expect(lotTrades("Peinture sur menuiseries et serrurerie")).toEqual(["peintre"]);
  });

  it("ne devine rien d'un nom qui ne dit pas de métier", () => {
    expect(lotTrades("LOT 14 - ASCENSEUR")).toEqual([]);
    expect(lotTrades("Installation de chantier")).toEqual([]);
    expect(lotTrades(null)).toEqual([]);
  });
});

describe("tradesOfRows : le métier de chaque ligne d'un DPGF", () => {
  const row = (
    kind: "titre" | "poste",
    code: string | null,
    designation: string,
    lot: string | null = null,
  ) => ({ kind, code, designation, lot });

  it("suit le lot", () => {
    const lot = "LOT 06 PEINTURE";
    expect(
      tradesOfRows([
        row("titre", null, lot, lot),
        row("titre", "6.1", "Sols", lot),
        row("poste", "6.1.1", "Peinture de sol", lot),
      ]),
    ).toEqual([["peintre"], ["peintre"], ["peintre"]]);
  });

  it("sans lot, suit le titre le plus large au-dessus de la ligne", () => {
    const rows = [
      row("poste", null, "Constat d'huissier"),
      row("titre", "5", "CARRELAGE - FAÏENCE"),
      row("titre", "5.1", "Préparation des supports"),
      row("poste", "5.1.1", "Ragréage"),
      row("titre", null, "Peinture des joints"),
      row("poste", null, "Joints"),
      row("titre", "6", "PEINTURE"),
      row("titre", "6.1", "Sols et plafonds"),
      row("poste", "6.1.1", "Lessivage"),
      row("titre", "7", "Divers"),
      row("poste", "7.1", "Nettoyage"),
    ];
    const trades = tradesOfRows(rows);
    expect(rows.flatMap((r, i) => (r.kind === "poste" ? [trades[i]] : []))).toEqual([
      [],
      ["carreleur"],
      ["carreleur"],
      ["peintre"],
      [],
    ]);
  });

  it("sans numéro, un titre de métier remplace le précédent, un autre non", () => {
    const rows = [
      row("titre", null, "CARRELAGE"),
      row("titre", null, "Préparation"),
      row("poste", null, "Ragréage"),
      row("titre", null, "PEINTURE"),
      row("poste", null, "Murs"),
    ];
    const trades = tradesOfRows(rows);
    expect([trades[2], trades[4]]).toEqual([["carreleur"], ["peintre"]]);
  });
});

describe("titlesAbove : les titres d'une liste filtrée", () => {
  const line = (code: string | null, designation: string, lot: string | null = null) => ({
    kind: code === null && designation.startsWith("*") ? ("poste" as const) : ("titre" as const),
    lot,
    code,
    designation,
  });
  const kept = (rows: ReturnType<typeof line>[], ...shown: string[]) =>
    [...titlesAbove(rows, (at) => shown.includes(rows[at]?.designation ?? ""))].map(
      (at) => rows[at]?.designation,
    );

  it("garde la chaîne au-dessus du poste, du lot au plus petit titre", () => {
    const rows = [
      line("LOT 05", "CARRELAGE", "LOT 05"),
      line("5.1", "Sols", "LOT 05"),
      line(null, "*a", "LOT 05"),
      line("5.2", "Murs", "LOT 05"),
      line("5.2.1", "Salle de bains", "LOT 05"),
      line(null, "*b", "LOT 05"),
      line("LOT 06", "PEINTURE", "LOT 06"),
      line(null, "*c", "LOT 06"),
    ];
    expect(kept(rows, "*b")).toEqual(["CARRELAGE", "Murs", "Salle de bains"]);
    expect(kept(rows, "*a", "*c")).toEqual(["CARRELAGE", "Sols", "PEINTURE"]);
    expect(kept(rows)).toEqual([]);
  });

  it("sans numéro : deux titres qui se suivent s'emboîtent, un métier recommence", () => {
    const rows = [
      line(null, "CARRELAGE"),
      line(null, "Préparation"),
      line(null, "*a"),
      line(null, "Pose"),
      line(null, "*b"),
      line(null, "PEINTURE"),
      line(null, "*c"),
    ];
    expect(kept(rows, "*a")).toEqual(["CARRELAGE", "Préparation"]);
    expect(kept(rows, "*b")).toEqual(["CARRELAGE", "Pose"]);
    expect(kept(rows, "*c")).toEqual(["PEINTURE"]);
  });
});
