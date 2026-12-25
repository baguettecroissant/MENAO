import {
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  ShapeGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type IUniform,
  type Shape,
  type Texture,
} from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { PHONE, roundedRect } from "./shapes";
import { FINISH_FRAGMENT, FINISH_VERTEX } from "./shaders";

type Uniforms = Record<string, IUniform>;
/** Lumière commune aux objets en vraie 3D : ciel, horizon, sol, soleil. */
export type Light = {
  uHigh: IUniform<Vector3>;
  uLow: IUniform<Vector3>;
  uFloor: IUniform<Vector3>;
  uSunDir: IUniform<Vector3>;
  uSunTint: IUniform<Vector3>;
  uLight: IUniform<number>;
};

/** Une matière : teinte, rugosité (0 miroir, 1 mat), métal ou non. */
export function finish(light: Light, tint: string, rough: number, metal: number) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255);
  return new ShaderMaterial({
    uniforms: {
      ...light,
      uTint: { value: new Vector3(r, g, b) },
      uRough: { value: rough },
      uMetal: { value: metal },
    },
    vertexShader: FINISH_VERTEX,
    fragmentShader: FINISH_FRAGMENT,
    side: DoubleSide,
  });
}

const slab = (shape: Shape, depth: number, bevel: number) =>
  toCreasedNormals(
    new ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 5,
      curveSegments: 16,
    }),
    0.7,
  );

/**
 * Grand téléphone de la ville : châssis en aluminium clair, face en verre noir, trois objectifs et
 * logo MENAO au dos. L'écran montre les vraies vues de l'application. Hauteur `PHONE.H`.
 */
export class CityPhone {
  group = new Group();
  uniforms: Uniforms;
  private screens: Texture[] = [];

  constructor(light: Light, logo: { roof: string; smile: string }) {
    const { H, ratio, depth } = PHONE;
    const W = H * ratio;
    this.uniforms = {
      uA: { value: null },
      uB: { value: null },
      uMix: { value: 0 },
      uGlow: { value: 1 },
      uLow: light.uLow,
      uHigh: light.uHigh,
    };
    const metal = finish(light, "#e4e7ed", 0.3, 1);
    const back = finish(light, "#d9dde6", 0.62, 1);
    const glass = finish(light, "#05070d", 0.04, 0);
    const lens = finish(light, "#0a0f20", 0.02, 0);

    const b = 0.055;
    const body = slab(roundedRect(W - b * 2, H - b * 2, 0.44), depth - b * 2, b);
    body.translate(0, 0, -depth / 2 + b);
    const front = new Mesh(new ShapeGeometry(roundedRect(W - 0.075, H - 0.075, 0.47), 22), glass);
    front.position.z = depth / 2 + 0.003;
    this.group.add(new Mesh(body, metal), front);

    const sw = W - 0.2;
    const sh = H - 0.2;
    const g = new ShapeGeometry(roundedRect(sw, sh, 0.41), 22);
    const p = g.attributes.position!;
    const uv = g.attributes.uv!;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / sw + 0.5, 0.5 - p.getY(i) / sh);
    const screen = new Mesh(
      g,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader:
          "varying vec2 vUv; varying vec3 vW, vN; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vW, vN; uniform sampler2D uA, uB; uniform float uMix, uGlow; uniform vec3 uLow, uHigh;
          void main(){
            // Le nouvel écran glisse par-dessus l'ancien, comme dans l'application.
            float x = 1.0 - uMix; vec3 a = texture2D(uA, vec2(vUv.x + uMix * 0.28, vUv.y)).rgb * (1.0 - 0.35 * uMix);
            vec3 b = texture2D(uB, vec2(vUv.x - x, vUv.y)).rgb; float edge = smoothstep(x - 0.06, x, vUv.x);
            vec3 c = vUv.x >= x ? b : a * (1.0 - 0.25 * edge * step(0.001, uMix));
            // Reflet du ciel sur le verre, plus net quand le téléphone se présente de biais.
            vec3 v = normalize(cameraPosition - vW), n = normalize(vN), r = reflect(-v, n);
            float f = 0.015 + 0.45 * pow(1.0 - max(dot(n, v), 0.0), 3.2);
            vec3 sky = mix(uLow, uHigh, smoothstep(0.0, 0.55, abs(r.y) + 0.08)); float t = vUv.x * 0.62 - vUv.y - 0.02 + r.x * 0.5;
            gl_FragColor = vec4(mix(c * uGlow, sky, f) + sky * smoothstep(0.0, 0.02, t) * smoothstep(0.34, 0.32, t) * 0.03, 1.0);
          }`,
      }),
    );
    screen.position.z = depth / 2 + 0.008;
    const island = new Mesh(new ShapeGeometry(roundedRect(0.78, 0.225, 0.11), 12), glass);
    island.position.set(0, sh / 2 - 0.26, depth / 2 + 0.012);
    this.group.add(screen, island);

    // Dos : plateau des objectifs sur toute la largeur, puis le logo.
    const rear = new Group();
    rear.rotation.y = Math.PI;
    rear.position.z = -depth / 2;
    const plate = new Mesh(new ShapeGeometry(roundedRect(W - 0.5, H - 2.15, 0.3), 16), back);
    plate.position.set(0, -0.86, 0.004);
    const bar = new Mesh(slab(roundedRect(W - 0.24, 1.46, 0.42), 0.05, 0.035), metal);
    bar.position.set(0, H / 2 - 0.92, 0);
    rear.add(plate, bar);
    for (const [x, y] of [
      [-W / 2 + 0.58, 0.34],
      [-W / 2 + 0.58, -0.34],
      [-W / 2 + 1.16, 0],
    ] as const) {
      const at = new Group();
      at.position.set(x, H / 2 - 0.92 + y, 0.085);
      const ring = new Mesh(new CylinderGeometry(0.31, 0.32, 0.09, 40), metal);
      ring.rotation.x = Math.PI / 2;
      const rim = new Mesh(new TorusGeometry(0.285, 0.022, 10, 44), metal);
      rim.position.z = 0.045;
      const eye = new Mesh(new CircleGeometry(0.27, 36), lens);
      eye.position.z = 0.048;
      const pupil = new Mesh(new CircleGeometry(0.1, 28), glass);
      pupil.position.z = 0.05;
      at.add(ring, rim, eye, pupil);
      rear.add(at);
    }
    const flash = new Mesh(new CircleGeometry(0.11, 24), finish(light, "#fff6e2", 0.5, 0));
    flash.position.set(W / 2 - 0.62, H / 2 - 0.6, 0.09);
    const mark = new Mesh(
      new PlaneGeometry(1.35, 1.35),
      new MeshBasicMaterial({ map: symbol(logo), transparent: true, toneMapped: false }),
    );
    mark.position.set(0, -0.7, 0.012);
    rear.add(flash, mark);
    this.group.add(rear);

    for (const [s, y, h] of [
      [-1, 1.72, 0.24],
      [-1, 1.15, 0.42],
      [-1, 0.6, 0.42],
      [1, 0.95, 0.68],
    ] as const) {
      const key = new Mesh(slab(roundedRect(0.05, h, 0.024), 0.11, 0.01), metal);
      key.position.set(s * (W / 2 + 0.006), y, -0.055);
      this.group.add(key);
    }
  }

  /** Écrans dans l'ordre du récit, rangés depuis le haut. */
  setScreens(textures: Texture[]) {
    this.screens = textures;
    this.uniforms.uA!.value = this.uniforms.uB!.value = textures[0];
  }
  /** Écran courant, en valeur continue : 1,3 = l'écran 2 recouvre l'écran 1 à 30 %. */
  show(v: number) {
    if (!this.screens.length) return;
    const last = this.screens.length - 1;
    const i = Math.min(last, Math.max(0, Math.floor(v)));
    const j = Math.min(last, i + 1);
    this.uniforms.uA!.value = this.screens[i];
    this.uniforms.uB!.value = this.screens[j];
    this.uniforms.uMix!.value = i === j ? 0 : Math.min(1, v - i);
  }
}

/** Symbole MENAO en bleu, posé au dos. */
function symbol(logo: { roof: string; smile: string }) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.translate(16, 48);
  g.scale(15, 15);
  g.fillStyle = "#3451d1";
  g.fill(new Path2D(logo.roof));
  g.fill(new Path2D(logo.smile));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
