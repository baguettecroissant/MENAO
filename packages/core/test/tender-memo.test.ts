import { describe, expect, it } from "vitest";
import {
  type CctpArticle,
  cctpAsks,
  MEMO_STANDARDS,
  MEMO_TRADES,
  memoEquipment,
  memoLastDay,
  type MemoLine,
  memoLotDays,
  memoLots,
  memoMethod,
  memoOwnEquipment,
  memoOwnLots,
  memoPlanning,
  memoRequirements,
  memoStandards,
  standardsIn,
} from "../src";

// F-401 : le mémoire technique, d'après un DPGF fictif de trois lots.

let id = 0;
const title = (lot: string, designation: string): MemoLine => ({
  id: String(++id),
  kind: "titre",
  lot,
  code: null,
  designation,
  unitLabel: null,
  quantityMilli: null,
  unitPriceHtCents: null,
  work: null,
  hoursMilli: null,
});
const post = (lot: string, designation: string, over: Partial<MemoLine> = {}): MemoLine => ({
  ...title(lot, designation),
  kind: "poste",
  unitLabel: "m²",
  quantityMilli: 10_000,
  unitPriceHtCents: 5_000,
  hoursMilli: 1_000,
  ...over,
});

const lines = [
  title("08", "LOT 08 PEINTURE"),
  post("08", "Peinture mate sur murs", { quantityMilli: 100_000, hoursMilli: 250 }),
  title("05", "LOT 05 CARRELAGE FAÏENCE"),
  post("05", "Carrelage collé 60 x 60", { work: "Carrelage grès cérame 60 x 60 cm, pose collée" }),
  post("05", "Faïence murale", { unitPriceHtCents: 9_000, work: "Faïence murale" }),
  post("05", "Seuils et barres", { unitPriceHtCents: null, hoursMilli: null }),
  title("02", "LOT 02 GROS ŒUVRE"),
  post("02", "Ouverture dans mur porteur", { hoursMilli: null, unitLabel: "u" }),
];

describe("memoLots : les lots dans l'ordre du chantier", () => {
  const lots = memoLots(lines);

  it("gros œuvre, puis carrelage, puis peinture", () => {
    expect(lots.map((l) => l.name)).toEqual([
      "LOT 02 GROS ŒUVRE",
      "LOT 05 CARRELAGE FAÏENCE",
      "LOT 08 PEINTURE",
    ]);
  });

  it("temps connus additionnés, les autres comptés à part", () => {
    expect(lots[1]).toMatchObject({ posts: 3, hoursMilli: 20_000, untimed: 1 });
    expect(lots[0]).toMatchObject({ hoursMilli: 0, untimed: 1 });
  });

  it("l'ouvrage le plus important d'abord ; l'ouvrage retenu seulement s'il précise le poste", () => {
    expect(lots[1]?.works[0]).toMatchObject({ designation: "Faïence murale", work: null });
    expect(lots[1]?.works[1]?.work).toMatch(/pose collée/);
  });

  it("le même ouvrage à chaque niveau : une ligne, quantités ajoutées, reste compté", () => {
    const levels = [1, 2, 3].map(() => post("05", "Carrelage collé", { quantityMilli: 12_500 }));
    const others = Array.from({ length: 9 }, (_, i) => post("05", `Ouvrage ${i}`));
    const [lot] = memoLots([...levels, ...others]);
    expect(lot?.works[0]).toMatchObject({ designation: "Carrelage collé", quantityMilli: 37_500 });
    expect(lot?.works).toHaveLength(8);
    expect(lot).toMatchObject({ posts: 12, more: 2 });
    const unknown = memoLots([...levels, post("05", "Carrelage collé", { quantityMilli: null })]);
    expect(unknown[0]?.works[0]?.quantityMilli).toBeNull();
  });

  it("aucun prix n'en sort", () => {
    expect(JSON.stringify(lots)).not.toMatch(/cents|weight/i);
  });

  it("lot sans métier dit : celui de l'entreprise, si elle n'en a qu'un", () => {
    const [lot] = memoLots([post("", "Travaux divers")], ["peintre"]);
    expect(lot?.trades).toEqual(["peintre"]);
    expect(memoLots([post("", "Travaux divers")], ["peintre", "plaquiste"])[0]?.trades).toEqual([]);
  });
});

describe("memoOwnLots : les lots de l'entreprise", () => {
  const lots = memoLots(lines);

  it("ceux de ses métiers, quand le dossier les compte tous", () => {
    expect(memoOwnLots(lots, ["carreleur", "peintre"])).toEqual(["05", "08"]);
  });

  it("tout le DPGF si aucun lot ne porte son métier", () => {
    expect(memoOwnLots(lots, ["electricien"])).toHaveLength(3);
  });
});

describe("planning indicatif", () => {
  it("jours d'un lot : heures partagées par l'équipe, au moins une journée", () => {
    expect(memoLotDays({ hoursMilli: 20_000 }, 1)).toBe(3);
    expect(memoLotDays({ hoursMilli: 20_000 }, 2)).toBe(2);
    expect(memoLotDays({ hoursMilli: 500 }, 4)).toBe(1);
    expect(memoLotDays({ hoursMilli: 0 }, 2)).toBeNull();
  });

  it("un lot après l'autre ; un lot sans durée attend la sienne", () => {
    const { rows, days } = memoPlanning([
      { name: "Gros œuvre", days: null },
      { name: "Carrelage", days: 3 },
      { name: "Peinture", days: 4 },
    ]);
    expect(rows.map((r) => r.start)).toEqual([null, 0, 3]);
    expect(days).toBe(7);
  });

  it("le dernier jour saute les fins de semaine", () => {
    // Lundi 11 janvier 2027.
    expect(memoLastDay("2027-01-11", 1)).toBe("2027-01-11");
    expect(memoLastDay("2027-01-11", 5)).toBe("2027-01-15");
    expect(memoLastDay("2027-01-11", 6)).toBe("2027-01-18");
    // Un début le samedi commence le lundi.
    expect(memoLastDay("2027-01-16", 1)).toBe("2027-01-18");
  });
});

describe("méthode et matériel", () => {
  it("les étapes des métiers du lot, deux au plus", () => {
    expect(memoMethod({ trades: ["carreleur"] }).steps).toEqual(MEMO_TRADES.carreleur?.steps);
    expect(memoMethod({ trades: ["inconnu"] })).toEqual({ steps: [], checks: [] });
    expect(memoMethod({ trades: ["peintre", "plaquiste", "macon"] }).steps).toHaveLength(10);
  });

  it("matériel sans doublon ; métiers de l'entreprise si le dossier n'en dit aucun", () => {
    const both = memoEquipment([{ trades: ["carreleur"] }, { trades: ["peintre"] }]);
    expect(new Set(both).size).toBe(both.length);
    expect(memoEquipment([{ trades: [] }], ["peintre"])).toEqual(MEMO_TRADES.peintre?.equipment);
  });

  it("le matériel propre à l'entreprise, sans celui proposé pour un métier", () => {
    const known = MEMO_TRADES.plaquiste?.equipment[0] ?? "";
    expect(memoOwnEquipment([known, "Scie cloche diamantée"])).toEqual(["Scie cloche diamantée"]);
  });

  it("chaque métier a ses étapes, ses contrôles et son matériel", () => {
    for (const trade of Object.values(MEMO_TRADES)) {
      expect(trade.steps).toHaveLength(5);
      expect(trade.checks).toHaveLength(3);
      expect(trade.equipment.length).toBeGreaterThanOrEqual(5);
    }
  });
});

describe("normes", () => {
  it("celles du texte, écrites de la même façon", () => {
    expect(
      standardsIn("Selon DTU 52.2 et NF DTU n° 26.2, NF C 15-100, NF EN 12004-1 ; DTU 52.2."),
    ).toEqual(["NF DTU 52.2", "NF DTU 26.2", "NF C 15-100", "NF EN 12004-1"]);
    expect(standardsIn("Article 52.2 du présent document")).toEqual([]);
  });

  it("les citées et les usuelles ensemble, dans l'ordre", () => {
    const standards = memoStandards(lines, "Pose selon le DTU 52.2 et le DTU 26.2.");
    expect(standards.map((s) => [s.number, s.cited])).toEqual([
      ["NF DTU 26.2", true],
      ["NF DTU 52.2", true],
      ["NF DTU 59.1", false],
    ]);
    expect(standards[1]?.title).toMatch(/^Pose collée/);
  });

  it("la norme d'un autre métier ne s'invite pas", () => {
    const numbers = (lot: string, designation: string) =>
      memoStandards([title("1", lot), post("1", designation)]).map((s) => s.number);
    expect(numbers("LOT PLOMBERIE", "Douche complète")).toEqual(["NF DTU 60.1"]);
    expect(numbers("LOT PEINTURE", "Peinture de sol époxy")).toEqual(["NF DTU 59.3"]);
    expect(numbers("LOT ÉLECTRICITÉ", "Prise de courant")).toEqual(["NF C 15-100"]);
    expect(numbers("LOT FAÇADE", "Enduit monocouche")).toEqual(["NF DTU 26.1"]);
  });

  it("chaque numéro n'a qu'une fiche", () => {
    expect(new Set(MEMO_STANDARDS.map((s) => s.number)).size).toBe(MEMO_STANDARDS.length);
  });
});

describe("exigences du CCTP", () => {
  const article = (code: string, text: string): CctpArticle => ({
    code,
    title: "Carrelage",
    page: 4,
    lot: null,
    text,
  });

  it("la marque demandée d'abord, puis ce qui se justifie", () => {
    const text =
      "Le support sera nettoyé. Classement UPEC U4P3 au minimum. Colle de marque Exemple ou équivalent, compris primaire. L'entrepreneur visitera les lieux.";
    expect(cctpAsks(text)).toEqual([
      "Colle de marque Exemple ou équivalent, compris primaire.",
      "Classement UPEC U4P3 au minimum.",
    ]);
  });

  it("une phrase coupée après deux-points reste entière ; un intitulé seul ne demande rien", () => {
    expect(cctpAsks("Teintes :\ntrois au plus, au choix de l'architecte.")).toEqual([
      "Teintes : trois au plus, au choix de l'architecte.",
    ]);
    expect(cctpAsks("Performances :\n- pose soignée")).toEqual([]);
  });

  it("une ligne par article, avec ses postes ; rien pour un article sans demande", () => {
    const posts = [
      post("1", "Carrelage séjour"),
      post("1", "Carrelage cuisine"),
      post("1", "Seuil"),
    ];
    const tiles = article("5.1", "Carreaux de marque Exemple ou équivalent.");
    const plain = article("5.2", "Pose soignée des seuils.");
    const { rows, more } = memoRequirements(posts, (lineId) =>
      lineId === posts[2]?.id ? { article: plain, page: 5 } : { article: tiles, page: 4 },
    );
    expect(rows).toEqual([
      {
        article: "5.1 Carrelage",
        page: 4,
        posts: ["Carrelage séjour", "Carrelage cuisine"],
        asks: ["Carreaux de marque Exemple ou équivalent."],
      },
    ]);
    expect(more).toBe(0);
  });
});
