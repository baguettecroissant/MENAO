import {
  Arc,
  AttributeDefinition,
  type BlockRecord,
  type CadDocument,
  CadWipeoutBase,
  Circle,
  type Color,
  Dimension,
  DwgReader,
  DxfReader,
  Ellipse,
  type Entity,
  Face3D,
  Hatch,
  Insert,
  type Layer,
  Leader,
  Line,
  LwPolyline,
  MLine,
  MText,
  MultiLeader,
  Point,
  Polyline,
  PolyfaceMesh,
  PolygonMesh,
  ProxyCircle,
  ProxyCircularArc,
  ProxyModelTransform,
  ProxyPolyline,
  ProxyShell,
  Solid,
  Spline,
  TextEntity,
  UnderlayEntity,
  Vertex2D,
  Viewport,
} from "@node-projects/acad-ts";

import {
  apply,
  arcPoints,
  boxHeight,
  boxWidth,
  bulgeArc,
  distance,
  finitePt,
  IDENTITY,
  multiply,
  scaleOf,
} from "./geometry";
import { boxOf } from "./shapes";
import { symbolKind } from "./symbols";
import {
  type CadArc,
  type CadDrawing,
  CadError,
  type CadLayout,
  type CadLine,
  type CadShape,
  type CadSymbol,
  type CadViewport,
  type Matrix,
  type Pt,
  type Rgb,
} from "./types";

/** Au-delà, le dessin est coupé : un plan d'architecte en compte rarement plus de 100 000. */
const MAX_SHAPES = 400_000;
const MAX_DEPTH = 12;
/** Blocs posés suivis un par un. */
const MAX_SYMBOLS = 20_000;
const BLACK: Rgb = [0, 0, 0];

type Context = {
  m: Matrix;
  /** Calque et couleur de l'insertion, repris par les objets « calque 0 » et « couleur du bloc ». */
  layer: Layer | null;
  color: Rgb;
  chain: readonly string[];
  soft: boolean;
  block: string;
  /** Bloc posé qui contient l'objet, dans l'espace objet. */
  parent: CadSymbol | null;
  depth: number;
};

type Sink = { shapes: CadShape[]; arcs: CadArc[] | null };

/** Nom d'un calque ou d'un bloc sans le nom du fichier lié qui l'a apporté. */
export const localName = (name: string) => name.replace(/^.*(?:\||\$\d+\$)/, "");

const at = (p: { x: number; y: number }): Pt => ({ x: p.x, y: p.y });

/** Axe du dessin d'un objet : normale vers le bas = x inversé (objet en miroir). */
const flipped = (normal: { z: number } | null | undefined): Matrix =>
  normal && normal.z < 0 ? [-1, 0, 0, 1, 0, 0] : IDENTITY;

function rgbOf(color: Color): Rgb {
  const [r = 0, g = 0, b = 0] = color.getRgb();
  // Couleur 7 d'AutoCAD : blanche à l'écran, noire sur le papier.
  return !color.isTrueColor && color.index === 7 ? BLACK : [r, g, b];
}

const layerFrozen = (layer: Layer | null) => layer !== null && (Number(layer.layerFlags) & 1) === 1;

/** Codes des textes d'une ligne (« %%d » : degré) et caractères écrits en code. */
export function plainText(text: string): string {
  return text
    .replace(/%%d/gi, "°")
    .replace(/%%c/gi, "Ø")
    .replace(/%%p/gi, "±")
    .replace(/%%[uok]/gi, "")
    .replace(/%%(\d{3})/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/%%%/g, "%")
    .replace(/\\U\+([0-9a-f]{4})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/(?![\t\n])\p{Cc}/gu, "");
}

/** Lignes d'un texte à plusieurs lignes, mises en forme retirées. */
function mtextLines(entity: MText): string[] {
  // Exposant de « m² » écrit « m\S2^; » : rendu avant de retirer la mise en forme.
  const value = entity.value;
  let plain: string;
  if (/\\S/.test(value)) {
    const flat = value.replace(/\\S([^;^#/]*)[\^#/]([^;]*);/g, (_, up: string, down: string) =>
      up.trim() === "2" && !down.trim() ? "²" : [up.trim(), down.trim()].filter(Boolean).join("/"),
    );
    plain = stripMText(flat);
  } else {
    plain = entity.plainText || stripMText(value);
  }
  return plainText(plain)
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/\s+/g, " ").trim());
}

/** Mise en forme d'un texte à plusieurs lignes retirée : police, hauteur, couleur, accolades. */
export function stripMText(value: string): string {
  return value
    .replace(/\\P/g, "\n")
    .replace(/\\~/g, " ")
    .replace(/\\[ACcFfHhQTWp][^;\\]*;/g, "")
    .replace(/\\[LlOoKkNX]/g, "")
    .replace(/(^|[^\\])[{}]/g, "$1")
    .replace(/(^|[^\\])[{}]/g, "$1")
    .replace(/\\([\\{}])/g, "$1");
}

/** Unité annoncée par le fichier, en millimètres. */
function headerUnit(doc: CadDocument): number | null {
  const units: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 14: 100 };
  return units[Number(doc.header?.insUnits ?? 0)] ?? null;
}

/** Tracé provisoire d'un symbole, remplacé dès que son bloc est parcouru. */
const NO_SHAPE: CadShape = {
  kind: "line",
  points: [],
  closed: false,
  layer: "",
  chain: [],
  color: BLACK,
  soft: false,
  block: "",
};

class Walker {
  readonly missing = new Set<string>();
  readonly blocks = new Map<string, number>();
  readonly symbols: CadSymbol[] = [];
  notRead = 0;
  count = 0;

  /** Parcourt les objets d'un bloc ou du dessin et ajoute leurs tracés à `sink`. */
  walk(entities: Iterable<Entity>, ctx: Context, sink: Sink): void {
    for (const entity of entities) {
      if (this.count >= MAX_SHAPES) return;
      try {
        this.entity(entity, ctx, sink);
      } catch {
        // Un objet abîmé n'empêche pas de lire le reste du plan.
        this.notRead++;
      }
    }
  }

  private entity(entity: Entity, ctx: Context, sink: Sink): void {
    if (entity.isInvisible) return;
    const own = entity.layer ?? null;
    const layer = own && own.name !== "0" ? own : (ctx.layer ?? own);
    if (layerFrozen(own) || layerFrozen(layer)) return;
    const off = layer ? !layer.isOn : false;
    const style = {
      layer: localName(layer?.name ?? "0"),
      chain: ctx.chain,
      color: this.color(entity.color, layer, ctx),
      soft: ctx.soft,
      block: ctx.block,
    };

    if (entity instanceof Insert) {
      // Un calque éteint ne masque que les objets qui en dépendent, pas le contenu du bloc.
      this.insert(entity, ctx, layer, style.color, sink);
      return;
    }
    if (entity instanceof Dimension) {
      if (off) return;
      let block = entity.block;
      if (!block || [...block.entities].length === 0) {
        entity.updateBlock();
        block = entity.block;
      }
      if (block && ctx.depth < MAX_DEPTH) {
        this.walk(
          block.entities,
          { ...ctx, layer, color: style.color, soft: true, depth: ctx.depth + 1 },
          sink,
        );
      }
      return;
    }
    if (off) return;
    const push = (shape: CadShape) => {
      sink.shapes.push(shape);
      this.count++;
    };
    const line = (points: Pt[], closed = false, m = ctx.m): CadLine | null => {
      const placed = points.map((p) => apply(m, p)).filter(finitePt);
      if (placed.length < 2) return null;
      const shape: CadLine = { kind: "line", points: placed, closed, ...style };
      push(shape);
      return shape;
    };

    if (entity instanceof Line) {
      line([at(entity.startPoint), at(entity.endPoint)]);
    } else if (entity instanceof Arc) {
      const m = multiply(ctx.m, flipped(entity.normal));
      let sweep = entity.endAngle - entity.startAngle;
      while (sweep <= 0) sweep += 2 * Math.PI;
      while (sweep > 2 * Math.PI) sweep -= 2 * Math.PI;
      const center = at(entity.center);
      const points = arcPoints(center, entity.radius, entity.startAngle, sweep);
      this.arc(sink, line(points, false, m), apply(m, center), sweep);
    } else if (entity instanceof Circle) {
      const points = arcPoints(at(entity.center), entity.radius, 0, 2 * Math.PI);
      line(points.slice(0, -1), true, multiply(ctx.m, flipped(entity.normal)));
    } else if (entity instanceof LwPolyline) {
      const vertices = entity.vertices.map((v) => ({ ...at(v.location), bulge: v.bulge }));
      this.polyline(vertices, entity.isClosed, multiply(ctx.m, flipped(entity.normal)), line, sink);
    } else if (entity instanceof PolyfaceMesh || entity instanceof PolygonMesh) {
      this.notRead++;
    } else if (entity instanceof Polyline) {
      const vertices = [...entity.vertices].flatMap((v) =>
        v instanceof Vertex2D
          ? [{ ...at(v.location), bulge: v.bulge }]
          : "location" in v
            ? [{ ...at(v.location as Pt), bulge: 0 }]
            : [],
      );
      this.polyline(vertices, entity.isClosed, multiply(ctx.m, flipped(entity.normal)), line, sink);
    } else if (entity instanceof Ellipse) {
      const points = entity.polygonalVertexes(48).map(at);
      const shape = line(points, entity.isFullEllipse);
      if (!entity.isFullEllipse && entity.radiusRatio > 0.9) {
        const sweep = Math.abs(entity.endParameter - entity.startParameter);
        this.arc(sink, shape, apply(ctx.m, at(entity.center)), sweep);
      }
    } else if (entity instanceof Spline) {
      const result = entity.tryPolygonalVertexes(
        Math.min(200, 8 * Math.max(2, entity.controlPoints.length || entity.fitPoints.length)),
      );
      const points = result.success ? result.points : entity.fitPoints;
      line(points.map(at), entity.isClosed);
    } else if (entity instanceof AttributeDefinition) {
      // Modèle d'attribut : seul l'attribut rempli de l'insertion s'affiche.
    } else if (entity instanceof TextEntity) {
      this.text(entity, ctx, style, push);
    } else if (entity instanceof MText) {
      this.mtext(entity, ctx, style, push);
    } else if (entity instanceof Hatch) {
      const m = multiply(ctx.m, flipped(entity.normal));
      const loops = entity.paths
        .map((path) =>
          path.edges.length || path.entities.length
            ? path.getPoints(24).map((p) => apply(m, at(p)))
            : [],
        )
        .map((loop) => loop.filter(finitePt))
        .filter((loop) => loop.length >= 3);
      if (loops.length) push({ kind: "fill", loops, solid: entity.isSolid, ...style });
    } else if (entity instanceof Solid) {
      // Les deux derniers coins d'un « solide » sont croisés.
      const m = multiply(ctx.m, flipped(entity.normal));
      const loop = [
        entity.firstCorner,
        entity.secondCorner,
        entity.fourthCorner,
        entity.thirdCorner,
      ];
      push({ kind: "fill", loops: [loop.map((p) => apply(m, at(p)))], solid: true, ...style });
    } else if (entity instanceof Face3D) {
      line(
        [entity.firstCorner, entity.secondCorner, entity.thirdCorner, entity.fourthCorner].map(at),
        true,
      );
    } else if (entity instanceof MLine) {
      this.mline(entity, line);
    } else if (entity instanceof Leader) {
      style.soft = true;
      line(entity.vertices.map(at));
    } else if (entity instanceof MultiLeader) {
      this.multiLeader(entity, ctx, style, line, push);
    } else if (entity instanceof UnderlayEntity) {
      this.missing.add("PDF en fond de plan");
    } else if (entity instanceof CadWipeoutBase) {
      if (entity.definition?.fileName) this.missing.add(fileName(entity.definition.fileName));
    } else if (entity instanceof Viewport || entity instanceof Point) {
      // Fenêtre d'une présentation : lue à part. Point : invisible à l'impression.
    } else if (entity.hasProxyGeometries) {
      this.proxy(entity, ctx, line, push, style);
    } else {
      this.notRead++;
    }
  }

  private color(color: Color, layer: Layer | null, ctx: Context): Rgb {
    if (color.isByBlock) return ctx.color;
    if (color.isByLayer) return layer ? rgbOf(layer.color) : BLACK;
    return rgbOf(color);
  }

  private arc(sink: Sink, shape: CadLine | null, center: Pt, sweep: number): void {
    const start = shape?.points[0];
    const end = shape?.points[shape.points.length - 1];
    if (!sink.arcs || !shape || !start || !end || shape.soft) return;
    // Débattement d'une porte : un quart de cercle, à quelques degrés près.
    if (sweep < Math.PI / 4 || sweep > (Math.PI * 5) / 8) return;
    const radius = distance(center, start);
    if (!(radius > 0) || Math.abs(distance(center, end) - radius) > radius * 0.05) return;
    const { layer, chain } = shape;
    sink.arcs.push({ center, start, end, radius, sweep, layer, chain, shape });
  }

  private polyline(
    vertices: readonly (Pt & { bulge: number })[],
    closed: boolean,
    m: Matrix,
    line: (points: Pt[], closed?: boolean, m?: Matrix) => CadLine | null,
    sink: Sink,
  ): void {
    const curved: { center: Pt; start: number; sweep: number; radius: number }[] = [];
    const points: Pt[] = [];
    vertices.forEach((v, i) => {
      points.push({ x: v.x, y: v.y });
      const next = vertices[i + 1] ?? (closed ? vertices[0] : undefined);
      if (!next || !v.bulge) return;
      const arc = bulgeArc(v, next, v.bulge);
      if (!arc) return;
      curved.push(arc);
      points.push(...arcPoints(arc.center, arc.radius, arc.start, arc.sweep).slice(1, -1));
    });
    // Porte dessinée d'un seul trait, vantail et débattement : les deux sont séparés.
    const only = curved[0];
    if (curved.length === 1 && only && !closed && vertices.length <= 6) {
      const i = vertices.findIndex((v) => v.bulge);
      const before = vertices.slice(0, i + 1);
      const after = vertices.slice(i + 1);
      if (before.length > 1) line(before, false, m);
      if (after.length > 1) line(after, false, m);
      const shape = line(arcPoints(only.center, only.radius, only.start, only.sweep), false, m);
      this.arc(sink, shape, apply(m, only.center), Math.abs(only.sweep));
      return;
    }
    line(points, closed, m);
  }

  private insert(entity: Insert, ctx: Context, layer: Layer | null, color: Rgb, sink: Sink): void {
    // Attributs : écrits dans le repère du dessin, pas dans celui du bloc.
    this.walk(entity.attributes, { ...ctx, layer, color }, sink);
    const block = entity.block;
    if (!block || ctx.depth >= MAX_DEPTH) return;
    const flags = Number(block.combinedFlags);
    const empty = [...block.entities].length === 0;
    if ((flags & (4 | 8)) !== 0 && empty) {
      this.missing.add(fileName(block.blockEntity?.xRefPath || block.name));
      return;
    }
    const name = blockName(block);
    if (name && !empty) this.blocks.set(name, (this.blocks.get(name) ?? 0) + 1);
    const base = block.blockEntity?.basePoint ?? { x: 0, y: 0 };
    const cos = Math.cos(entity.rotation);
    const sin = Math.sin(entity.rotation);
    const { xScale: sx, yScale: sy } = entity;
    const columns = Math.min(200, Math.max(1, entity.columnCount || 1));
    const rows = Math.min(200, Math.max(1, entity.rowCount || 1));
    const chain = layer ? [...ctx.chain, localName(layer.name)] : ctx.chain;
    const kind = symbolKind(name, layer ? localName(layer.name) : "");
    for (let column = 0; column < columns; column++) {
      for (let row = 0; row < rows; row++) {
        const dx = column * entity.columnSpacing;
        const dy = row * entity.rowSpacing;
        const place: Matrix = [
          cos * sx,
          sin * sx,
          -sin * sy,
          cos * sy,
          entity.insertPoint.x + cos * dx - sin * dy,
          entity.insertPoint.y + sin * dx + cos * dy,
        ];
        const m = multiply(
          multiply(ctx.m, flipped(entity.normal)),
          multiply(place, [1, 0, 0, 1, -base.x, -base.y]),
        );
        const from = sink.shapes.length;
        // Symboles de l'espace objet seulement : une présentation ne porte que des légendes.
        const symbol: CadSymbol | null =
          sink.arcs && name && !empty
            ? { kind, block: name, at: { x: 0, y: 0 }, size: 0, mark: NO_SHAPE, parent: ctx.parent }
            : null;
        this.walk(
          block.entities,
          {
            m,
            layer,
            color,
            chain,
            soft: ctx.soft,
            block: name || ctx.block,
            parent: symbol ?? ctx.parent,
            depth: ctx.depth + 1,
          },
          sink,
        );
        if (symbol) this.symbol(symbol, sink.shapes.slice(from));
      }
    }
  }

  /** Place d'un symbole, d'après ses tracés ; un bloc sans tracé (étiquette) n'en est pas un. */
  private symbol(symbol: CadSymbol, drawn: readonly CadShape[]): void {
    const lines = drawn.filter((s) => s.kind !== "text");
    const [mark] = lines;
    if (!mark || this.symbols.length >= MAX_SYMBOLS) return;
    const box = boxOf(lines);
    symbol.at = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
    symbol.size = Math.max(boxWidth(box), boxHeight(box));
    symbol.mark = mark;
    this.symbols.push(symbol);
  }

  private text(
    entity: TextEntity,
    ctx: Context,
    style: Omit<CadLine, "kind" | "points" | "closed">,
    push: (shape: CadShape) => void,
  ): void {
    const value = plainText(entity.value ?? "").trim();
    if (!value || !(entity.height > 0)) return;
    if ("flags" in entity && (Number(entity.flags) & 1) === 1) return; // Attribut masqué.
    const m = multiply(ctx.m, flipped(entity.normal));
    const h = Number(entity.horizontalAlignment);
    const v = Number(entity.verticalAlignment);
    const aligned = h === 1 || h === 2 || h === 4 || (v > 0 && h !== 3 && h !== 5);
    push({
      kind: "text",
      lines: [value],
      at: apply(m, at(aligned ? entity.alignmentPoint : entity.insertPoint)),
      alignX: h === 1 || h === 4 ? 0.5 : h === 2 ? 1 : 0,
      alignY: h === 4 || v === 2 ? 0.5 : v === 3 ? 0 : v === 1 ? 1 : "base",
      height: entity.height * scaleOf(m),
      angle: textAngle(m, entity.rotation),
      stretch: entity.widthFactor > 0 ? entity.widthFactor : 1,
      ...style,
    });
  }

  private mtext(
    entity: MText,
    ctx: Context,
    style: Omit<CadLine, "kind" | "points" | "closed">,
    push: (shape: CadShape) => void,
  ): void {
    const lines = mtextLines(entity);
    if (!lines.some(Boolean) || !(entity.height > 0)) return;
    const attach = Math.min(9, Math.max(1, Number(entity.attachmentPoint) || 1)) - 1;
    const direction = entity.alignmentPoint;
    const along = direction && (direction.x || direction.y);
    push({
      kind: "text",
      lines: wrap(lines, entity.rectangleWidth / entity.height),
      at: apply(ctx.m, at(entity.insertPoint)),
      alignX: ((attach % 3) / 2) as 0 | 0.5 | 1,
      alignY: (Math.floor(attach / 3) / 2) as 0 | 0.5 | 1,
      height: entity.height * scaleOf(ctx.m),
      angle: textAngle(ctx.m, along ? Math.atan2(direction.y, direction.x) : entity.rotation),
      stretch: 1,
      ...style,
    });
  }

  private mline(entity: MLine, line: (points: Pt[], closed?: boolean) => CadLine | null): void {
    const closed = (Number(entity.flags) & 2) === 2;
    const elements = Math.max(0, ...entity.vertices.map((v) => v.segments.length));
    for (let i = 0; i < elements; i++) {
      line(
        entity.vertices.map((v) => {
          const offset = v.segments[i]?.parameters[0] ?? 0;
          return { x: v.position.x + v.miter.x * offset, y: v.position.y + v.miter.y * offset };
        }),
        closed,
      );
    }
    if (closed) return;
    // Bouts d'un mur dessiné en lignes multiples.
    for (const v of [entity.vertices[0], entity.vertices[entity.vertices.length - 1]]) {
      const offsets = v?.segments.map((s) => s.parameters[0] ?? 0) ?? [];
      if (!v || offsets.length < 2) continue;
      line(
        [Math.min(...offsets), Math.max(...offsets)].map((o) => ({
          x: v.position.x + v.miter.x * o,
          y: v.position.y + v.miter.y * o,
        })),
      );
    }
  }

  private multiLeader(
    entity: MultiLeader,
    ctx: Context,
    style: Omit<CadLine, "kind" | "points" | "closed">,
    line: (points: Pt[]) => CadLine | null,
    push: (shape: CadShape) => void,
  ): void {
    style.soft = true;
    const data = entity.contextData;
    for (const root of data?.leaderRoots ?? []) {
      for (const leader of root.lines ?? []) {
        line([...(leader.points ?? []).map(at), at(root.connectionPoint)]);
      }
    }
    const lines = plainText(stripMText(data?.textLabel ?? ""))
      .split("\n")
      .map((l) => l.trim());
    if (!lines.some(Boolean) || !(data.textHeight > 0)) return;
    push({
      kind: "text",
      lines,
      at: apply(ctx.m, at(data.textLocation)),
      alignX: 0,
      alignY: 0,
      height: data.textHeight * scaleOf(ctx.m),
      angle: textAngle(ctx.m, 0),
      stretch: 1,
      ...style,
    });
  }

  /** Objet d'un logiciel métier (mur d'AutoCAD Architecture…) : son dessin de remplacement. */
  private proxy(
    entity: Entity,
    ctx: Context,
    line: (points: Pt[], closed?: boolean, m?: Matrix) => CadLine | null,
    push: (shape: CadShape) => void,
    style: Omit<CadLine, "kind" | "points" | "closed">,
  ): void {
    const stack: Matrix[] = [ctx.m];
    for (const g of entity.proxyGeometries) {
      const m = stack[stack.length - 1] ?? ctx.m;
      if (g instanceof ProxyModelTransform) {
        const { m00, m10, m01, m11, m03, m13 } = g.matrix;
        stack.push(multiply(m, [m00, m10, m01, m11, m03, m13]));
      } else if (Number(g.graphicsType) === 31) {
        if (stack.length > 1) stack.pop();
      } else if (g instanceof ProxyPolyline) {
        line(g.points.map(at), Number(g.graphicsType) === 7, m);
      } else if (g instanceof ProxyCircle) {
        line(arcPoints(at(g.center), g.radius, 0, 2 * Math.PI).slice(0, -1), true, m);
      } else if (g instanceof ProxyCircularArc) {
        const start = Math.atan2(g.startVectorDirection.y, g.startVectorDirection.x);
        line(arcPoints(at(g.center), g.radius, start, g.sweepAngle), false, m);
      } else if (g instanceof ProxyShell) {
        const loops = g.faces
          .map((face) => face.flatMap((i) => (g.vertices[i] ? [apply(m, at(g.vertices[i]))] : [])))
          .filter((loop) => loop.length >= 3);
        if (loops.length) push({ kind: "fill", loops, solid: false, ...style });
      }
    }
  }
}

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** Nom d'un bloc posé dans le dessin ; un bloc dynamique porte un nom de secours (« *U12 »). */
function blockName(block: BlockRecord): string {
  let name = block.name;
  if (name.startsWith("*")) {
    try {
      name = block.source?.name ?? "";
    } catch {
      name = "";
    }
  }
  return name.startsWith("*") ? "" : localName(name).trim();
}

/** Angle d'un texte dans le dessin, transformation comprise ; un texte en miroir reste lisible. */
function textAngle(m: Matrix, rotation: number): number {
  const x = m[0] * Math.cos(rotation) + m[2] * Math.sin(rotation);
  const y = m[1] * Math.cos(rotation) + m[3] * Math.sin(rotation);
  const angle = Math.atan2(y, x);
  // Seulement en miroir : retourné, le texte serait à l'envers sur la page.
  return m[0] * m[3] - m[1] * m[2] < 0 && Math.abs(angle) > Math.PI / 2 + 0.01
    ? angle + Math.PI
    : angle;
}

/** Retour à la ligne d'un texte à largeur fixe (`width` en hauteurs de texte, 0 : libre). */
function wrap(lines: readonly string[], width: number): string[] {
  if (!(width > 3)) return [...lines];
  // Largeur moyenne d'un caractère : 0,75 fois la hauteur des majuscules.
  const max = Math.max(4, Math.floor(width / 0.75));
  return lines.flatMap((line) => {
    if (line.length <= max * 1.1) return [line];
    const out: string[] = [];
    let current = "";
    for (const word of line.split(" ")) {
      if (current && current.length + 1 + word.length > max) {
        out.push(current);
        current = word;
      } else current = current ? `${current} ${word}` : word;
    }
    return [...out, current];
  });
}

function parse(bytes: Uint8Array): { doc: CadDocument; format: "dwg" | "dxf" } {
  const head = String.fromCharCode(...bytes.subarray(0, 6));
  if (/^AC\d{4}$/.test(head)) {
    // Avant AutoCAD R13 (1994), le format est différent.
    if (head < "AC1012") throw new CadError("version", head);
    const copy = bytes.slice();
    return { doc: DwgReader.readFromStream(copy.buffer as ArrayBuffer), format: "dwg" };
  }
  return { doc: DxfReader.readFromStream(bytes), format: "dxf" };
}

function readLayouts(doc: CadDocument, walker: Walker, root: Context): CadLayout[] {
  const out: CadLayout[] = [];
  // Le dictionnaire des présentations peut manquer : chaque présentation est aussi liée à son bloc.
  const linked = [...(doc.blockRecords ?? [])].flatMap((b) => (b.layout ? [b.layout] : []));
  const layouts = [...new Set([...(doc.layouts ?? []), ...linked])]
    .filter((l) => l.isPaperSpace && l.associatedBlock)
    .sort((a, b) => a.tabOrder - b.tabOrder);
  for (const layout of layouts.slice(0, 40)) {
    try {
      const block = layout.associatedBlock;
      if (!block) continue;
      const shapes: CadShape[] = [];
      walker.walk(block.entities, root, { shapes, arcs: null });
      const viewports = [...block.entities].flatMap((e) => {
        const v = e instanceof Viewport ? viewportOf(e) : null;
        return v ? [v] : [];
      });
      out.push({ name: layout.name, shapes, viewports });
    } catch {
      walker.notRead++;
    }
  }
  return out;
}

function viewportOf(v: Viewport): CadViewport | null {
  // Fenêtre de la feuille elle-même (elle se regarde à sa propre place), fenêtre éteinte ou vue qui
  // n'est pas de dessus : ignorées.
  const itself =
    Math.hypot(v.viewCenter.x - v.center.x, v.viewCenter.y - v.center.y) < v.height / 2 &&
    v.viewHeight < 2 * v.height &&
    v.height < 2 * v.viewHeight;
  if ((v.representsPaper && itself) || (Number(v.status) & 131072) !== 0) return null;
  if (!(v.viewHeight > 0 && v.height > 0 && v.width > 0)) return null;
  const d = v.viewDirection;
  if (d && Math.abs(d.x) + Math.abs(d.y) > 0.01 * Math.abs(d.z)) return null;
  const scale = v.height / v.viewHeight;
  const cos = Math.cos(v.twistAngle) * scale;
  const sin = Math.sin(v.twistAngle) * scale;
  const target = v.viewTarget ?? { x: 0, y: 0 };
  // Le centre de la vue est donné dans le repère de la vue, déjà tourné.
  const turned: Matrix = [cos, sin, -sin, cos, 0, 0];
  const origin = apply(turned, at(target));
  return {
    box: {
      minX: v.center.x - v.width / 2,
      minY: v.center.y - v.height / 2,
      maxX: v.center.x + v.width / 2,
      maxY: v.center.y + v.height / 2,
    },
    matrix: [
      cos,
      sin,
      -sin,
      cos,
      v.center.x - v.viewCenter.x * scale - origin.x,
      v.center.y - v.viewCenter.y * scale - origin.y,
    ],
    scale,
    frozen: new Set(v.frozenLayers.map((l) => localName(l.name))),
  };
}

/** Lit un DWG ou un DXF : tracés, textes, présentations, blocs. Lève `CadError` s'il est illisible. */
export function readCad(bytes: Uint8Array): CadDrawing {
  let parsed;
  try {
    parsed = parse(bytes);
  } catch (error) {
    if (error instanceof CadError) throw error;
    throw new CadError("unreadable", error instanceof Error ? error.message : undefined);
  }
  const { doc, format } = parsed;
  const walker = new Walker();
  const root: Context = {
    m: IDENTITY,
    layer: null,
    color: BLACK,
    chain: [],
    soft: false,
    block: "",
    parent: null,
    depth: 0,
  };
  const shapes: CadShape[] = [];
  const arcs: CadArc[] = [];
  walker.walk(doc.modelSpace?.entities ?? [], root, { shapes, arcs });
  const blocks = new Map(walker.blocks);
  const layouts = readLayouts(doc, walker, root);
  if (shapes.length === 0 && layouts.every((l) => l.shapes.length === 0)) {
    throw new CadError("empty");
  }
  return {
    format,
    shapes,
    arcs,
    layouts,
    blocks,
    symbols: walker.symbols,
    headerUnitMm: headerUnit(doc),
    missing: [...walker.missing].slice(0, 20),
    notRead: walker.notRead,
  };
}
