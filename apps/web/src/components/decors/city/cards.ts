import {
  CanvasTexture,
  ExtrudeGeometry,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  ShapeGeometry,
  SRGBColorSpace,
  type Material,
} from "three";
import { roundedRect, withSurface } from "./shapes";

/** Carte de notification en relief, qui surgit devant le téléphone. */
export type CardSpec = {
  icon: "request" | "signed" | "paid" | "verified" | "photo";
  title: string;
  /** Ligne forte (montant, travaux) puis ligne discrète. */
  strong: string;
  soft: string;
};
const TINTS = {
  request: "#4869f6",
  signed: "#4869f6",
  paid: "#12a37a",
  verified: "#4869f6",
  photo: "#4869f6",
};

export class Card {
  group = new Group();
  static W = 3.5;
  static H = 1.12;
  private face: MeshBasicMaterial;
  constructor(spec: CardSpec, mat: Material, font: string, w = Card.W) {
    const h = Card.H;
    const body = new ExtrudeGeometry(roundedRect(w - 0.06, h - 0.06, 0.25), {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 10,
    });
    const back = new Mesh(withSurface(body, "#ffffff", 0.5), mat);
    back.castShadow = true;
    const g = new ShapeGeometry(roundedRect(w - 0.02, h - 0.02, 0.27), 12);
    const p = g.attributes.position!;
    const uv = g.attributes.uv!;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    const tex = new CanvasTexture(paint(spec, font, w / h));
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    tex.minFilter = LinearFilter;
    tex.generateMipmaps = false;
    this.face = new MeshBasicMaterial({ map: tex, toneMapped: false });
    const face = new Mesh(g, this.face);
    face.position.z = 0.102;
    // Ombre douce portée sur l'écran.
    const shade = new Mesh(
      new PlaneGeometry(w + 0.9, h + 0.9),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader:
          "varying vec2 vP; uniform vec2 uS; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "varying vec2 vP; uniform vec2 uS; void main(){ vec2 q = abs(vP) - uS; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); gl_FragColor = vec4(0.05, 0.09, 0.28, 0.34 * smoothstep(0.42, -0.25, d)); }",
        uniforms: { uS: { value: { x: w / 2 - 0.12, y: h / 2 - 0.12 } } },
      }),
    );
    shade.position.set(0.02, -0.12, -0.12);
    this.group.add(shade, back, face);
    this.group.scale.setScalar(0.0001);
  }
  /** k : 0 cachée, 1 en place (avec un léger dépassement au passage) ; light : clarté de la carte. */
  show(k: number, light: number) {
    this.group.visible = k > 0.002;
    this.group.scale.setScalar(Math.max(0.0001, k));
    this.face.color.setScalar(light);
  }
}

function paint(s: CardSpec, font: string, ratio: number) {
  const c = document.createElement("canvas");
  const H = 300;
  c.height = H;
  c.width = Math.round(H * ratio);
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, c.width, H);
  // Pastille.
  const tint = TINTS[s.icon];
  g.fillStyle = tint;
  g.beginPath();
  g.roundRect(44, 66, 168, 168, 50);
  g.fill();
  g.strokeStyle = "#ffffff";
  g.lineWidth = 15;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  const x = 128;
  const y = 150;
  if (s.icon === "request") {
    g.moveTo(x, y + 48);
    g.bezierCurveTo(x - 58, y + 2, x - 46, y - 50, x, y - 50);
    g.bezierCurveTo(x + 46, y - 50, x + 58, y + 2, x, y + 48);
    g.moveTo(x + 15, y - 9);
    g.arc(x, y - 9, 15, 0, Math.PI * 2);
  }
  if (s.icon === "signed") {
    g.moveTo(x - 50, y + 24);
    g.bezierCurveTo(x - 30, y - 62, x - 6, y - 58, x - 18, y + 2);
    g.bezierCurveTo(x - 26, y + 42, x + 4, y + 12, x + 12, y - 6);
    g.bezierCurveTo(x + 14, y + 30, x + 28, y + 24, x + 50, y + 6);
  }
  if (s.icon === "paid") {
    g.moveTo(x - 38, y + 4);
    g.lineTo(x - 10, y + 32);
    g.lineTo(x + 40, y - 28);
  }
  if (s.icon === "verified") {
    // Bouclier et coche.
    g.moveTo(x, y - 54);
    g.bezierCurveTo(x + 18, y - 42, x + 32, y - 38, x + 44, y - 36);
    g.bezierCurveTo(x + 46, y + 14, x + 32, y + 40, x, y + 54);
    g.bezierCurveTo(x - 32, y + 40, x - 46, y + 14, x - 44, y - 36);
    g.bezierCurveTo(x - 32, y - 38, x - 18, y - 42, x, y - 54);
    g.moveTo(x - 19, y + 1);
    g.lineTo(x - 5, y + 15);
    g.lineTo(x + 20, y - 14);
  }
  if (s.icon === "photo") {
    g.roundRect(x - 52, y - 30, 104, 74, 16);
    g.moveTo(x - 24, y - 30);
    g.lineTo(x - 14, y - 46);
    g.lineTo(x + 14, y - 46);
    g.lineTo(x + 24, y - 30);
    g.moveTo(x + 19, y + 6);
    g.arc(x, y + 6, 19, 0, Math.PI * 2);
  }
  g.stroke();
  const text = (
    t: string,
    px: number,
    py: number,
    size: number,
    weight: number,
    color: string,
    max: number,
  ) => {
    g.fillStyle = color;
    let k = size;
    do g.font = `${weight} ${k}px ${font}`;
    while (g.measureText(t).width > max && --k > 20);
    g.fillText(t, px, py);
  };
  const max = c.width - 250 - 44;
  g.textBaseline = "alphabetic";
  text(s.title, 250, 106, 42, 600, tint, max);
  text(s.strong, 250, 176, 60, 700, "#101728", max);
  text(s.soft, 250, 233, 40, 500, "#5a6480", max);
  return c;
}
