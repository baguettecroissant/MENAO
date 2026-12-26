import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { type MemoLine, memoLots, memoMethod, memoPlanning } from "../../core/src/index";
import { type MemoData, memoScale, renderMemoDocx } from "../src/memo-docx";

// F-401 : le mémoire technique en Word, pour une entreprise et un dossier fictifs.

const line = (lot: string, designation: string, over: Partial<MemoLine> = {}): MemoLine => ({
  id: designation,
  kind: "poste",
  lot,
  code: null,
  designation,
  unitLabel: "m²",
  quantityMilli: 42_500,
  unitPriceHtCents: 7_777,
  work: null,
  hoursMilli: 800,
  ...over,
});

const lots = memoLots([
  line("LOT 05 CARRELAGE", "Carrelage collé 60 x 60 & plinthes", { work: "Grès cérame 60 x 60" }),
  line("LOT 08 PEINTURE", "Peinture <mate> sur murs"),
  line("LOT 09 DIVERS", "Travaux divers", { hoursMilli: null }),
]).map((lot) => ({ ...lot, ...memoMethod(lot), days: lot.hoursMilli ? 3 : null }));

export const memo = (over: Partial<MemoData> = {}): MemoData => ({
  project: {
    name: "Villa Les Agaves",
    client: "Atelier Exemple Architecture",
    dueOn: "20 janvier 2027",
    documents: ["DPGF.xlsx", "CCTP.pdf"],
  },
  company: {
    name: "Exemple Carrelage",
    facts: [
      ["Forme juridique", "SARL"],
      ["SIRET", "123 456 789 00012"],
    ],
    presentation: "Carreleurs depuis 2010 à Nice.",
    leader: "Camille Exemple",
    contact: ["04 93 00 00 00"],
    proofs: [["Assurance décennale", "Assureur Exemple, n° 123", "31 décembre 2027"]],
  },
  team: { workers: 2, text: "Camille, cheffe de chantier, 15 ans d'expérience\n\nAlex, carreleur" },
  equipment: ["Malaxeur", "Niveau laser"],
  references: ["Salle de bain à Nice, 2025"],
  lots,
  planning: memoPlanning(lots),
  dates: { from: "1 février 2027", to: "8 février 2027" },
  rooms: { count: 9, area: "94,20 m²" },
  requirements: [
    {
      article: "5.1 Carrelage",
      page: 12,
      posts: ["Carrelage collé"],
      asks: ["Carreaux de marque Exemple ou équivalent."],
    },
  ],
  moreRequirements: 0,
  standards: [
    { number: "NF DTU 52.2", title: "Pose collée", cited: true },
    { number: "NF DTU 59.1", title: "Peinture", cited: false },
  ],
  colors: { hex: "#0f766e", soft: "#eef5f5" },
  ...over,
});
const open = (bytes: Uint8Array) => {
  const files = unzipSync(bytes);
  const xml = strFromU8(files["word/document.xml"] ?? new Uint8Array());
  return { files, xml, text: xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "") };
};

describe("renderMemoDocx", () => {
  const rendered = renderMemoDocx(memo(), { logo: null, photos: [] });
  const { files, xml, text } = open(rendered.bytes);

  it("un fichier Word complet, toutes ses pièces présentes", () => {
    for (const part of [
      "[Content_Types].xml",
      "_rels/.rels",
      "docProps/core.xml",
      "word/_rels/document.xml.rels",
      "word/styles.xml",
      "word/numbering.xml",
      "word/settings.xml",
      "word/header1.xml",
      "word/footer1.xml",
    ]) {
      expect(files[part], part).toBeDefined();
    }
  });

  it("les parties, dans l'ordre, et le sommaire qui y mène", () => {
    const heads = [...text.matchAll(/^(\d+)\. (\S.+)$/gm)].map((m) => m[2]);
    expect(heads).toEqual([
      "Notre entreprise",
      "Votre projet",
      "Équipe et matériel",
      "Méthode d'exécution",
      "Réponse au cahier des charges",
      "Règles de l'art",
      "Planning",
      "Sécurité, propreté et déchets",
      "Réception et garanties",
      "Pièces jointes",
    ]);
    const anchors = [...xml.matchAll(/w:anchor="(\w+)"/g)].map((m) => m[1]);
    const marks = [...xml.matchAll(/w:name="(partie\d+)"/g)].map((m) => m[1]);
    expect(anchors).toEqual(marks);
  });

  it("aucun prix, ni unitaire ni total", () => {
    expect(text).not.toMatch(/77,77|€|prix/i);
  });

  it("caractères réservés échappés", () => {
    expect(xml).toContain("60 x 60 &amp; plinthes");
    expect(xml).toContain("Peinture &lt;mate&gt; sur murs");
  });

  it("ce qui manque est surligné, jamais inventé", () => {
    const todos = [
      ...xml.matchAll(/<w:highlight w:val="yellow"\/><\/w:rPr><w:t[^>]*>([^<]+)/g),
    ].map((m) => m[1]);
    expect(todos.length).toBeGreaterThan(3);
    expect(todos.every((t) => t?.startsWith("["))).toBe(true);
    expect(todos.some((t) => t?.includes("produit, marque et référence"))).toBe(true);
    expect(text).not.toContain("[[");
    // Le rappel de la couverture est en jaune, mais n'est pas à compléter.
    expect(rendered.todos).toBe(todos.length - 1);
  });

  it("chaque liste numérotée repart à 1", () => {
    const used = new Set([...xml.matchAll(/w:numId w:val="(\d+)"/g)].map((m) => m[1]));
    const defined = strFromU8(files["word/numbering.xml"] ?? new Uint8Array());
    for (const id of used) expect(defined).toContain(`<w:num w:numId="${id}">`);
    // Puces, plus une liste pour chacun des deux lots dont le métier est connu.
    expect([...used].sort()).toEqual(["1", "2", "3"]);
  });

  it("un dossier presque vide donne un mémoire à compléter, sans partie creuse", () => {
    const bare = open(
      renderMemoDocx(
        memo({
          company: {
            name: "Exemple",
            facts: [["SIRET", "123"]],
            presentation: null,
            leader: null,
            contact: [],
            proofs: [],
          },
          team: { workers: 1, text: " " },
          equipment: [],
          references: [],
          planning: { rows: [], days: 0 },
          dates: null,
          rooms: null,
          requirements: [],
          standards: [],
        }),
        { logo: null, photos: [] },
      ).bytes,
    );
    expect(bare.text).not.toContain("Réponse au cahier des charges");
    expect(bare.text).not.toContain("Règles de l'art");
    expect(bare.text).toContain("[À compléter : date de début possible]");
    expect(bare.text).toContain("[À compléter : marques et gammes proposées pour ce lot]");
    expect(bare.text).toContain("1\u00a0personne travaille sur ce chantier.");
  });

  it("logo et photos rangés une seule fois, proportions gardées", () => {
    const logo = { bytes: new Uint8Array([2]), type: "png" as const, width: 400, height: 100 };
    const photo = { bytes: new Uint8Array([1]), type: "jpeg" as const, width: 800, height: 600 };
    const { files: all, xml: body } = open(
      renderMemoDocx(memo(), { logo, photos: [photo, photo] }).bytes,
    );
    expect(Object.keys(all).filter((f) => f.startsWith("word/media/"))).toEqual([
      "word/media/image1.jpeg",
      "word/media/image2.png",
    ]);
    for (const [, cx, cy] of body.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)) {
      const ratio = Number(cx) / Number(cy);
      expect([4 / 3, 4].some((r) => Math.abs(ratio - r) < 0.01)).toBe(true);
    }
  });
});

describe("memoScale", () => {
  it("au jour, puis à la semaine, puis par groupes de semaines", () => {
    expect(memoScale(3)).toEqual({ columns: 3, span: 1 });
    expect(memoScale(15)).toEqual({ columns: 15, span: 1 });
    expect(memoScale(16)).toEqual({ columns: 4, span: 5 });
    expect(memoScale(80)).toEqual({ columns: 16, span: 5 });
    expect(memoScale(81)).toEqual({ columns: 9, span: 10 });
  });
});
