import { describe, expect, it } from "vitest";
import { cctpArticles } from "../src/cctp";
import { docxPages } from "../src/docx-text";

const p = (text: string, props = "") =>
  `<w:p w:rsidR="00A1">${props ? `<w:pPr>${props}</w:pPr>` : ""}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const style = (id: string) => `<w:pStyle w:val="${id}"/>`;
const doc = (...body: string[]) =>
  `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${body.join("")}</w:body></w:document>`;

const STYLES = `<w:styles>
  <w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/><w:pPr><w:numPr><w:numId w:val="3"/></w:numPr><w:outlineLvl w:val="0"/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="Titre2"><w:name w:val="heading 2"/><w:basedOn w:val="Titre1"/><w:pPr><w:numPr><w:ilvl w:val="1"/></w:numPr><w:outlineLvl w:val="1"/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="TM1"><w:name w:val="toc 1"/></w:style>
  <w:style w:type="character" w:styleId="Gras"><w:name w:val="strong"/></w:style>
</w:styles>`;
const NUMBERING = `<w:numbering>
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0"><w:start w:val="5"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1"/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1.%2."/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="·"/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="3"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="4"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`;

describe("texte d'un document Word", () => {
  it("rend une ligne par paragraphe, une page par saut de page", () => {
    const xml = doc(
      p("Carrelage &amp; faïence"),
      `<w:p><w:r><w:t>Pose</w:t><w:tab/><w:t>collée</w:t></w:r><w:r><w:br w:type="page"/></w:r></w:p>`,
      p("Suite"),
    );
    expect(docxPages({ document: xml })).toEqual(["Carrelage & faïence\nPose collée", "Suite"]);
  });

  it("calcule la numérotation automatique des titres", () => {
    const xml = doc(
      p("Carrelage", style("Titre1")),
      p("Grès cérame", style("Titre2")),
      p("Pose collée."),
      p("Faïence", style("Titre2")),
      p("Peinture", style("Titre1")),
      p("Murs", style("Titre2")),
      p("Deux couches", `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="4"/></w:numPr>`),
    );
    const [page] = docxPages({ document: xml, styles: STYLES, numbering: NUMBERING });
    expect(page?.split("\n")).toEqual([
      "# 5 Carrelage",
      "## 5.1. Grès cérame",
      "Pose collée.",
      "## 5.2. Faïence",
      "# 6 Peinture",
      "## 6.1. Murs",
      "- Deux couches",
    ]);
    expect(cctpArticles([page ?? ""]).map((a) => `${a.code} ${a.title}`)).toEqual([
      "5 Carrelage",
      "5.1 Grès cérame",
      "5.2 Faïence",
      "6 Peinture",
      "6.1 Murs",
    ]);
  });

  it("ne numérote qu'une fois un paragraphe coupé par un saut de page", () => {
    const xml = doc(
      `<w:p><w:pPr>${style("Titre1")}</w:pPr><w:r><w:t>Sols</w:t><w:lastRenderedPageBreak/><w:t>et murs</w:t></w:r></w:p>`,
      p("Peinture", style("Titre1")),
    );
    expect(docxPages({ document: xml, styles: STYLES, numbering: NUMBERING })).toEqual([
      "# 5 Sols",
      "et murs\n# 6 Peinture",
    ]);
  });

  it("laisse de côté le sommaire, le texte supprimé et les copies de compatibilité", () => {
    const xml = doc(
      p("Carrelage 12", style("TM1")),
      `<w:p><w:del><w:r><w:delText>ancien</w:delText></w:r></w:del><w:r><w:t>nouveau</w:t></w:r></w:p>`,
      `<mc:AlternateContent><mc:Choice>${p("cadre")}</mc:Choice><mc:Fallback>${p("cadre")}</mc:Fallback></mc:AlternateContent>`,
    );
    expect(docxPages({ document: xml, styles: STYLES })).toEqual(["nouveau\ncadre"]);
  });

  it("garde les titres écrits à la main", () => {
    const xml = doc(p("5.2 Carrelage", style("Titre1").replace("Titre1", "Sans")), p("Pose."));
    expect(docxPages({ document: xml })).toEqual(["5.2 Carrelage\nPose."]);
  });
});
