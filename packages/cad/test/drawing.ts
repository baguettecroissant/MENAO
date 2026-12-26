import {
  ACadVersion,
  Arc,
  AttributeEntity,
  BlockRecord,
  CadDocument,
  Circle,
  Color,
  DwgWriter,
  DxfWriter,
  Insert,
  Layer,
  Line,
  LwPolyline,
  MText,
  Seqend,
  TextEntity,
  Viewport,
  XY,
  XYZ,
} from "@node-projects/acad-ts";

/** Dessin d'essai : un plan construit objet par objet, puis écrit en DWG. */
export class Drawing {
  readonly doc: CadDocument;
  private handle = 0x100000;
  private readonly layers = new Map<string, Layer>();
  private readonly blocks = new Map<string, BlockRecord>();

  constructor(
    readonly version: ACadVersion = ACadVersion.AC1032,
    /** Unités du dessin pour un millimètre : 1 (mm), 0,1 (cm), 0,001 (m). */
    readonly k = 1,
    readonly move: { x: number; y: number; angle: number } = { x: 0, y: 0, angle: 0 },
  ) {
    this.doc = new CadDocument(version);
    if (this.doc.header) this.doc.header.version = version;
  }

  layer(name: string, color = 7): Layer {
    let layer = this.layers.get(name);
    if (!layer) {
      layer = new Layer(name);
      layer.color = new Color(color);
      this.doc.layers?.add(layer);
      this.layers.set(name, layer);
    }
    return layer;
  }

  private at(x: number, y: number): [number, number] {
    const { angle } = this.move;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [(x * c - y * s + this.move.x) * this.k, (x * s + y * c + this.move.y) * this.k];
  }

  private add<T extends Parameters<BlockRecord["entities"]["add"]>[0]>(
    entity: T,
    layer: string,
  ): T {
    entity.layer = this.layer(layer);
    this.doc.modelSpace?.entities.add(entity);
    return entity;
  }

  line(x1: number, y1: number, x2: number, y2: number, layer: string): void {
    const e = new Line();
    e.startPoint = new XYZ(...this.at(x1, y1), 0);
    e.endPoint = new XYZ(...this.at(x2, y2), 0);
    this.add(e, layer);
  }

  poly(points: [number, number][], layer: string, closed = true): void {
    const e = new LwPolyline(points.map(([x, y]) => new XY(...this.at(x, y))));
    e.isClosed = closed;
    this.add(e, layer);
  }

  /** Mur plein entre deux coins opposés. */
  wall(x1: number, y1: number, x2: number, y2: number, layer = "MURS"): void {
    this.poly(
      [
        [x1, y1],
        [x2, y1],
        [x2, y2],
        [x1, y2],
      ],
      layer,
    );
  }

  text(x: number, y: number, value: string, height = 200, layer = "TEXTES"): void {
    const e = new MText();
    e.insertPoint = new XYZ(...this.at(x, y), 0);
    e.height = height * this.k;
    e.value = value;
    this.add(e, layer);
  }

  line1(x: number, y: number, value: string, height = 200, layer = "TEXTES"): void {
    const e = new TextEntity(value);
    e.insertPoint = new XYZ(...this.at(x, y), 0);
    e.height = height * this.k;
    e.rotation = this.move.angle;
    this.add(e, layer);
  }

  block(name: string, fill: (block: BlockRecord, k: number) => void): BlockRecord {
    let block = this.blocks.get(name);
    if (!block) {
      block = new BlockRecord(name);
      this.doc.blockRecords?.add(block);
      fill(block, this.k);
      this.blocks.set(name, block);
    }
    return block;
  }

  insert(
    block: BlockRecord,
    x: number,
    y: number,
    rotation: number,
    layer: string,
    sx = 1,
    attributes: AttributeEntity[] = [],
  ): Insert {
    const e = new Insert(block);
    e.attributes.push(...attributes);
    if (attributes.length) {
      const end = new Seqend();
      end.handle = this.handle++;
      e.attributes.seqend = end;
    }
    e.insertPoint = new XYZ(...this.at(x, y), 0);
    e.rotation = rotation + this.move.angle;
    e.xScale = sx;
    return this.add(e, layer);
  }

  /** Porte de `width` mm : gond au point donné, seuil le long de x, ouverture vers y. */
  door(x: number, y: number, rotation: number, width = 800, sx = 1, layer = "MENUISERIES"): void {
    const block = this.block(`PORTE_${width / 10}`, (b, k) => {
      const w = width * k;
      const leaf = new LwPolyline([
        new XY(0, 0),
        new XY(40 * k, 0),
        new XY(40 * k, w),
        new XY(0, w),
      ]);
      leaf.isClosed = true;
      b.entities.add(leaf);
      b.entities.add(new Arc(new XYZ(0, 0, 0), w, 0, Math.PI / 2));
    });
    this.insert(block, x, y, rotation, layer, sx);
  }

  circleBlock(name: string, places: [number, number][], layer: string): void {
    const block = this.block(name, (b, k) => b.entities.add(new Circle(new XYZ(0, 0, 0), 60 * k)));
    for (const [x, y] of places) this.insert(block, x, y, 0, layer);
  }

  /** Étiquette de pièce en bloc à attributs, comme dans les gabarits d'architecte. */
  tag(x: number, y: number, values: Record<string, string>, layer = "PIECES"): void {
    const block = this.block("ETIQUETTE", (b, k) => {
      const e = new Line();
      e.startPoint = new XYZ(-400 * k, -330 * k, 0);
      e.endPoint = new XYZ(400 * k, -330 * k, 0);
      b.entities.add(e);
    });
    const attributes = Object.entries(values).map(([tag, value], i) => {
      const a = new AttributeEntity();
      a.tag = tag;
      a.value = value;
      a.height = 150 * this.k;
      a.insertPoint = new XYZ(...this.at(x, y - i * 260), 0);
      a.layer = this.layer(layer);
      // Attributs et fin de liste : la bibliothèque ne leur donne pas d'identifiant elle-même.
      a.handle = this.handle++;
      return a;
    });
    this.insert(block, x, y, 0, layer, 1, attributes);
  }

  /** Porte éclatée : un trait pour le vantail, un arc pour le débattement. */
  looseDoor(x: number, y: number, width: number, layer: string): void {
    this.line(x, y, x, y + width, layer);
    const arc = new Arc(new XYZ(...this.at(x, y), 0), width * this.k, 0, Math.PI / 2);
    this.add(arc, layer);
  }

  /** Présentation au format A3 : cadre, titre et fenêtres sur l'espace objet. */
  sheet(
    views: {
      at: [number, number];
      size: [number, number];
      look: [number, number];
      scale: number;
    }[],
  ): void {
    this.doc.updateCollections(true, true);
    const paper = this.doc.paperSpace;
    const layouts = this.doc.layouts;
    if (!paper?.layout || !layouts || !this.doc.modelSpace?.layout) throw new Error("présentation");
    layouts.add(this.doc.modelSpace.layout);
    layouts.add(paper.layout);
    const frame = new LwPolyline([new XY(0, 0), new XY(420, 0), new XY(420, 297), new XY(0, 297)]);
    frame.isClosed = true;
    paper.entities.add(frame);
    const window = (
      at: [number, number],
      size: [number, number],
      look: [number, number],
      scale: number,
    ) => {
      const v = new Viewport();
      v.center = new XYZ(at[0], at[1], 0);
      v.width = size[0];
      v.height = size[1];
      v.viewCenter = new XY(look[0], look[1]);
      v.viewHeight = size[1] * scale;
      v.viewDirection = new XYZ(0, 0, 1);
      paper.entities.add(v);
    };
    // Première fenêtre d'une présentation AutoCAD : la feuille elle-même.
    window([210, 148], [420, 297], [210, 148], 1);
    for (const v of views) window(v.at, v.size, v.look, v.scale);
  }

  dwg(): Uint8Array {
    return DwgWriter.writeToBuffer(this.doc);
  }

  dxf(): Uint8Array {
    const parts: string[] = [];
    DxfWriter.writeToStream({ write: (text: string) => void parts.push(text) }, this.doc);
    return new TextEncoder().encode(parts.join(""));
  }
}

/**
 * Appartement de 10 × 8 m intérieurs : séjour, cuisine, deux chambres. Murs de 20 cm, cloisons de
 * 10 cm, trois portes de 80 cm, une fenêtre de 1,20 m dans le séjour.
 */
export function flat(
  options: {
    version?: ACadVersion;
    k?: number;
    move?: { x: number; y: number; angle: number };
    areas?: boolean;
  } = {},
): Drawing {
  const d = new Drawing(options.version, options.k, options.move);
  // Murs extérieurs, coupés par la fenêtre du séjour (x de 2 000 à 3 200).
  d.poly(
    [
      [2000, -200],
      [-200, -200],
      [-200, 8200],
      [10200, 8200],
      [10200, -200],
      [3200, -200],
      [3200, 0],
      [10000, 0],
      [10000, 8000],
      [0, 8000],
      [0, 0],
      [2000, 0],
    ],
    "MURS",
  );
  d.line(2000, -120, 3200, -120, "MENUISERIES");
  d.line(2000, -80, 3200, -80, "MENUISERIES");
  // Cloison du milieu et cloisons de séparation, coupées par les portes.
  d.wall(6000, 0, 6100, 1000, "CLOISONS");
  d.wall(6000, 1800, 6100, 5000, "CLOISONS");
  d.wall(6000, 5800, 6100, 8000, "CLOISONS");
  d.wall(6100, 3500, 10000, 3600, "CLOISONS");
  d.wall(0, 4900, 4000, 5000, "CLOISONS");
  d.wall(4800, 4900, 6000, 5000, "CLOISONS");
  // Cuisine et chambre 1 : portes qui ouvrent vers la droite ; chambre 2 : vers le haut.
  d.door(6100, 1000, -Math.PI / 2, 800, -1);
  d.door(6100, 5000, -Math.PI / 2, 800, -1);
  d.door(4000, 5000, 0);
  const name = (text: string, area: string) =>
    options.areas === false ? text : `${text}\\P${area} m²`;
  d.text(2200, 2600, name("SÉJOUR", "29,40"));
  d.text(7600, 1900, name("CUISINE", "13,65"));
  d.text(7600, 6000, name("CHAMBRE 1", "17,16"));
  d.text(2200, 6600, name("CHAMBRE 2", "18,00"));
  d.circleBlock(
    "PC_16A",
    [
      [300, 60],
      [2500, 200],
      [5900, 2500],
      [60, 3000],
      [9900, 1000],
    ],
    "ELEC",
  );
  return d;
}

export { ACadVersion };
