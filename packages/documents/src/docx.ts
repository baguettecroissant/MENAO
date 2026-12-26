/**
 * Fichier Word (.docx) écrit à la main (F-401, ADR 0570) : un zip de XML, sans dépendance de plus
 * (`fflate` sert déjà à la lecture des DPGF). Ne couvre que ce dont le mémoire technique a besoin :
 * titres, paragraphes, listes, tableaux, images, en-tête et pied de page.
 */
import { strToU8, zipSync, type Zippable } from "fflate";

/** A4, marges de 2 cm, en vingtièmes de point. */
export const DOCX_PAGE = { width: 11906, height: 16838, margin: 1134 };
export const DOCX_CONTENT = DOCX_PAGE.width - DOCX_PAGE.margin * 2;
const EMU_PER_TWIP = 635;

export const escapeXml = (text: string) =>
  text
    // Caractères de contrôle interdits en XML : Word refuserait tout le fichier.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export type RunStyle = {
  bold?: boolean;
  italic?: boolean;
  color?: string;
  /** Taille en demi-points : 21 = 10,5 pt. */
  size?: number;
  /** Passage à compléter, surligné en jaune. */
  todo?: boolean;
};

export function run(text: string, style: RunStyle = {}): string {
  if (!text) return "";
  // L'ordre des éléments est imposé par le format.
  const properties = [
    style.bold ? "<w:b/>" : "",
    style.italic ? "<w:i/>" : "",
    style.color ? `<w:color w:val="${style.color}"/>` : "",
    style.size ? `<w:sz w:val="${style.size}"/><w:szCs w:val="${style.size}"/>` : "",
    style.todo ? '<w:highlight w:val="yellow"/>' : "",
  ].join("");
  const body = text
    .split("\n")
    .map((line) => `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
    .join("<w:br/>");
  return `<w:r>${properties ? `<w:rPr>${properties}</w:rPr>` : ""}${body}</w:r>`;
}

/** Texte où `[[…]]` marque ce que l'entreprise doit compléter. */
export function richRuns(text: string, style: RunStyle = {}): string {
  return text
    .split(/(\[\[.+?\]\])/s)
    .map((part) =>
      part.startsWith("[[") && part.endsWith("]]")
        ? run(`[${part.slice(2, -2)}]`, { ...style, todo: true })
        : run(part, style),
    )
    .join("");
}

export type ParagraphStyle = {
  style?: "Title" | "Subtitle" | "Heading1" | "Heading2" | "Small" | "Cell";
  bullet?: boolean;
  numbered?: number;
  align?: "center" | "right";
  before?: number;
  after?: number;
  keepNext?: boolean;
  pageBreakBefore?: boolean;
  /** Signet : cible d'un lien du sommaire. */
  bookmark?: { id: number; name: string };
};

/** Paragraphe ; `runs` est du XML déjà écrit par `run` ou `richRuns`. */
export function paragraph(runs: string, p: ParagraphStyle = {}): string {
  const spacing =
    p.before !== undefined || p.after !== undefined
      ? `<w:spacing${p.before === undefined ? "" : ` w:before="${p.before}"`}${p.after === undefined ? "" : ` w:after="${p.after}"`}/>`
      : "";
  const list = p.numbered ?? (p.bullet ? 1 : null);
  const properties = [
    p.style ? `<w:pStyle w:val="${p.style}"/>` : "",
    p.keepNext ? "<w:keepNext/>" : "",
    p.pageBreakBefore ? "<w:pageBreakBefore/>" : "",
    list === null ? "" : `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${list}"/></w:numPr>`,
    spacing,
    p.align ? `<w:jc w:val="${p.align}"/>` : "",
  ].join("");
  const [open, close] = p.bookmark
    ? [
        `<w:bookmarkStart w:id="${p.bookmark.id}" w:name="${p.bookmark.name}"/>`,
        `<w:bookmarkEnd w:id="${p.bookmark.id}"/>`,
      ]
    : ["", ""];
  return `<w:p>${properties ? `<w:pPr>${properties}</w:pPr>` : ""}${open}${runs}${close}</w:p>`;
}

/** Lien vers un signet du document. */
export const linkTo = (bookmark: string, runs: string) =>
  `<w:hyperlink w:anchor="${bookmark}" w:history="1">${runs}</w:hyperlink>`;

export type Cell = {
  /** Paragraphes de la case, en XML. */
  content: string;
  /** Fond, en hexadécimal sans dièse. */
  fill?: string;
  span?: number;
  middle?: boolean;
};

export type TableOptions = {
  /** Largeurs des colonnes, en vingtièmes de point. */
  widths: readonly number[];
  /** Couleur des filets ; sans elle, le tableau n'en a pas. */
  border?: string;
  /** Première ligne répétée en haut de chaque page. */
  header?: boolean;
  /** Marges des cases : haut et bas, puis côtés. */
  padding?: readonly [number, number];
  /** Hauteur minimale des lignes. */
  height?: number;
};

export function table(rows: readonly (readonly Cell[])[], options: TableOptions): string {
  const { widths, border, header, padding = [70, 100], height } = options;
  const line = (side: string) =>
    border
      ? `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="${border}"/>`
      : `<w:${side} w:val="nil"/>`;
  const total = widths.reduce((sum, w) => sum + w, 0);
  const body = rows
    .map((cells, at) => {
      let column = 0;
      const row = cells
        .map((cell) => {
          const span = cell.span ?? 1;
          const width = widths.slice(column, column + span).reduce((sum, w) => sum + w, 0);
          column += span;
          return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${
            span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""
          }${cell.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${cell.fill}"/>` : ""}${
            cell.middle ? '<w:vAlign w:val="center"/>' : ""
          }</w:tcPr>${cell.content || paragraph("")}</w:tc>`;
        })
        .join("");
      return `<w:tr><w:trPr><w:cantSplit/>${height ? `<w:trHeight w:val="${height}"/>` : ""}${
        header && at === 0 ? "<w:tblHeader/>" : ""
      }</w:trPr>${row}</w:tr>`;
    })
    .join("");
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${[
      "top",
      "left",
      "bottom",
      "right",
      "insideH",
      "insideV",
    ]
      .map(line)
      .join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar>` +
    `<w:top w:w="${padding[0]}" w:type="dxa"/><w:left w:w="${padding[1]}" w:type="dxa"/>` +
    `<w:bottom w:w="${padding[0]}" w:type="dxa"/><w:right w:w="${padding[1]}" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${body}</w:tbl>`
  );
}

export type DocxImage = { bytes: Uint8Array; type: "png" | "jpeg"; width: number; height: number };

const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NAMESPACES = [
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  `xmlns:r="${RELATIONS}"`,
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"',
].join(" ");
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Images du document : chacune n'est écrite qu'une fois dans le fichier. */
export class DocxMedia {
  readonly images: DocxImage[] = [];
  private drawn = 0;

  /** Image tenant dans un cadre (vingtièmes de point), proportions gardées. */
  image(image: DocxImage, box: { width: number; height: number }, label: string): string {
    let at = this.images.indexOf(image);
    if (at < 0) at = this.images.push(image) - 1;
    const scale = Math.min(box.width / image.width, box.height / image.height);
    const cx = Math.round(image.width * scale * EMU_PER_TWIP);
    const cy = Math.round(image.height * scale * EMU_PER_TWIP);
    const id = ++this.drawn;
    const name = escapeXml(label);
    return (
      `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>` +
      `<wp:docPr id="${id}" name="Image ${id}" descr="${name}"/>` +
      '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
      `<pic:nvPicPr><pic:cNvPr id="${id}" name="Image ${id}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="rImage${at + 1}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>' +
      "</wp:inline></w:drawing></w:r>"
    );
  }
}

const field = (code: string) =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r>` +
  '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';

const styles = (primary: string) => {
  const heading = (id: string, name: string, level: number, size: number, before: number) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/>` +
    `<w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/>` +
    `<w:spacing w:before="${before}" w:after="120"/><w:outlineLvl w:val="${level}"/></w:pPr>` +
    `<w:rPr><w:b/><w:color w:val="${level === 0 ? primary : "111728"}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  const plain = (id: string, name: string, paragraphs: string, runs: string) =>
    `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${id}"><w:name w:val="${name}"/>` +
    `<w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${paragraphs}</w:pPr><w:rPr>${runs}</w:rPr></w:style>`;
  return (
    `${XML}<w:styles ${NAMESPACES}><w:docDefaults><w:rPrDefault><w:rPr>` +
    '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:color w:val="111728"/>' +
    '<w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    heading("Heading1", "heading 1", 0, 32, 360) +
    heading("Heading2", "heading 2", 1, 24, 240) +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:before="0" w:after="60" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:b/><w:sz w:val="60"/><w:szCs w:val="60"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:rPr><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>' +
    plain(
      "Small",
      "Petit",
      '<w:spacing w:after="60"/>',
      '<w:color w:val="5B6472"/><w:sz w:val="18"/><w:szCs w:val="18"/>',
    ) +
    plain(
      "Cell",
      "Case de tableau",
      '<w:spacing w:before="0" w:after="0" w:line="252" w:lineRule="auto"/>',
      '<w:sz w:val="19"/><w:szCs w:val="19"/>',
    ) +
    "</w:styles>"
  );
};

/** Puces (1), puis une numérotation qui repart à 1 pour chacune des `lists` listes suivantes. */
const numbering = (lists: number, primary: string) => {
  const level = (format: string, text: string) =>
    `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/>` +
    '<w:pPr><w:spacing w:after="60"/><w:ind w:left="397" w:hanging="397"/></w:pPr>' +
    `<w:rPr><w:b/><w:color w:val="${primary}"/></w:rPr></w:lvl>`;
  const abstracts = [
    `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${level("bullet", "•")}</w:abstractNum>`,
    `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${level("decimal", "%1.")}</w:abstractNum>`,
  ].join("");
  const restart = '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>';
  const numbers = Array.from(
    { length: lists },
    (_, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/>${restart}</w:num>`,
  ).join("");
  return `${XML}<w:numbering ${NAMESPACES}>${abstracts}<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${numbers}</w:numbering>`;
};

export type DocxFile = {
  /** Corps du document, en XML. */
  body: string;
  media: DocxMedia;
  /** Couleur des titres, sans dièse. */
  primary: string;
  /** Nombre de listes numérotées (`numbered` de 2 à `lists` + 1). */
  lists: number;
  title: string;
  author: string;
  /** Rappel en haut des pages, sauf la première. */
  header: string;
  /** « Page » et « sur », autour des numéros. */
  page: readonly [string, string];
};

export function buildDocx(file: DocxFile): Uint8Array {
  const { media, primary } = file;
  const { width, height, margin } = DOCX_PAGE;
  const small = { size: 17, color: "5B6472" };
  const extension = (image: DocxImage) => (image.type === "png" ? "png" : "jpeg");
  const files: Zippable = {};
  const add = (path: string, xml: string) => {
    files[path] = strToU8(xml);
  };
  const type = (part: string, name: string) =>
    `<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${name}+xml"/>`;
  add(
    "[Content_Types].xml",
    `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
      '<Default Extension="jpeg" ContentType="image/jpeg"/>' +
      type("word/document.xml", "document.main") +
      type("word/styles.xml", "styles") +
      type("word/numbering.xml", "numbering") +
      type("word/settings.xml", "settings") +
      type("word/header1.xml", "header") +
      type("word/footer1.xml", "footer") +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
  );
  const relations = (entries: readonly (readonly [string, string, string])[]) =>
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries
      .map(([id, kind, target]) => `<Relationship Id="${id}" Type="${kind}" Target="${target}"/>`)
      .join("")}</Relationships>`;
  add(
    "_rels/.rels",
    relations([
      ["rId1", `${RELATIONS}/officeDocument`, "word/document.xml"],
      [
        "rId2",
        "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties",
        "docProps/core.xml",
      ],
    ]),
  );
  add(
    "docProps/core.xml",
    `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">` +
      `<dc:title>${escapeXml(file.title)}</dc:title><dc:creator>${escapeXml(file.author)}</dc:creator><dc:language>fr-FR</dc:language></cp:coreProperties>`,
  );
  add(
    "word/_rels/document.xml.rels",
    relations([
      ["rStyles", `${RELATIONS}/styles`, "styles.xml"],
      ["rNumbering", `${RELATIONS}/numbering`, "numbering.xml"],
      ["rSettings", `${RELATIONS}/settings`, "settings.xml"],
      ["rHeader", `${RELATIONS}/header`, "header1.xml"],
      ["rFooter", `${RELATIONS}/footer`, "footer1.xml"],
      ...media.images.map(
        (image, i) =>
          [
            `rImage${i + 1}`,
            `${RELATIONS}/image`,
            `media/image${i + 1}.${extension(image)}`,
          ] as const,
      ),
    ]),
  );
  add("word/styles.xml", styles(primary));
  add("word/numbering.xml", numbering(file.lists, primary));
  add(
    "word/settings.xml",
    `${XML}<w:settings ${NAMESPACES}><w:defaultTabStop w:val="708"/><w:compat>` +
      '<w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>' +
      '<w:themeFontLang w:val="fr-FR"/></w:settings>',
  );
  add(
    "word/header1.xml",
    `${XML}<w:hdr ${NAMESPACES}>${paragraph(run(file.header, small), { after: 120 })}</w:hdr>`,
  );
  const styled = (code: string) =>
    field(code).replace(
      /<w:r>/g,
      `<w:r><w:rPr><w:color w:val="${small.color}"/><w:sz w:val="${small.size}"/></w:rPr>`,
    );
  add(
    "word/footer1.xml",
    `${XML}<w:ftr ${NAMESPACES}>${paragraph(
      `${run(`${file.page[0]} `, small)}${styled("PAGE")}${run(` ${file.page[1]} `, small)}${styled("NUMPAGES")}`,
      { align: "right", after: 0 },
    )}</w:ftr>`,
  );
  add(
    "word/document.xml",
    `${XML}<w:document ${NAMESPACES}><w:body>${file.body}<w:sectPr>` +
      '<w:headerReference w:type="default" r:id="rHeader"/><w:footerReference w:type="default" r:id="rFooter"/>' +
      `<w:pgSz w:w="${width}" w:h="${height}"/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="567" w:footer="567" w:gutter="0"/>` +
      "<w:titlePg/></w:sectPr></w:body></w:document>",
  );
  media.images.forEach((image, i) => {
    // Déjà compressées : le zip ne ferait que perdre du temps.
    files[`word/media/image${i + 1}.${extension(image)}`] = [
      // Copie : fflate prend pour un dossier des octets venus d'un autre contexte (image du navigateur).
      Uint8Array.from(image.bytes),
      { level: 0 },
    ];
  });
  return zipSync(files);
}
