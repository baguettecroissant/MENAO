import { createPace, LIGHT, RATIOS } from "../../pro-landing/pace";
import { createProgram, linked, sendPixels } from "../gl";
import { FADE, type Moving } from "../life";
import { openReader, type Pixels } from "../pixels";
import type { Beat, PhotoView } from "./views";

/**
 * Photo qui vit (F-348) : la photo est posée sur une grille mise en relief par une carte de
 * profondeur, puis éclairée du matin à la nuit en mêlant trois prises de la même vue. L'eau bouge,
 * l'ombre des palmes glisse sur le mur, et les vrais écrans de l'application sont plaqués dans le
 * téléphone de la photo. WebGL 2 seul, sans bibliothèque. Comme la ville, elle se prépare sans
 * bloquer la page et n'en garde que ce que la carte graphique dessine (F-375, ADR 0545).
 */

/** Taille d'une maille du relief, en pixels de la photo. */
const CELL = 3.4;
/** En dessous de cette hauteur à l'écran, le téléphone est trop petit : les cartes gardent leur taille. */
const CARD_MIN = 430;

/** Contour du téléphone de la photo, posé sur son propre plan. */
const BODY = /* glsl */ `
uniform mat3 uH; uniform vec4 uGlass, uBody; uniform float uRound;
// Distance au bord du téléphone, en pixels de la photo ; négative à l'intérieur.
float body(vec2 px){ vec3 h = uH * vec3(px, 1.0); vec2 a = -uBody.xy, b = vec2(1.0, uGlass.x) + uBody.zw, q = abs(h.xy / h.z * vec2(1.0, uGlass.x) - (a + b) * 0.5) - ((b - a) * 0.5 - uRound); return (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRound) * uGlass.w; }
vec2 away(vec2 px){ vec2 e = vec2(0.75, 0.0); return normalize(vec2(body(px + e.xy) - body(px - e.xy), body(px + e.yx) - body(px - e.yx)) + 1e-6); }`;

/** Largeur, autour du téléphone, où le relief de la carte est encore le sien, en pixels de la photo. */
const HALO = 16;

const VERTEX = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aUv; layout(location = 1) in vec2 aOut;
uniform sampler2D uMap; uniform vec2 uSize, uPivot, uShift, uCentre, uView; uniform float uScale, uDolly; uniform vec4 uBox; uniform bool uPhone;
out vec2 vUv, vPx;${BODY}
void main(){
  vec2 uv = uPhone ? uBox.xy + aUv * uBox.zw : aUv, p = uv * uSize, at = uv; vUv = uv; vPx = p;
  if (!uPhone) { float r = body(p); if (r < ${HALO}.0) at = (p + away(p) * (${HALO}.0 - r)) / uSize; }
  float d = uPhone ? 1.0 : textureLod(uMap, at, 0.0).r * 2.0;
  float k = (1.0 - uDolly) / (1.0 - uDolly * min(d, 1.7));
  vec2 q = uPivot + (p - uPivot) * k + uShift * (d - 1.0) + (uPhone ? vec2(0.0) : aOut * uSize * 0.4);
  vec2 s = (q - uCentre) * uScale / uView * 2.0;
  gl_Position = vec4(s.x, -s.y, 0.9 - d * 0.5, 1.0);
}`;

const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv, vPx; out vec4 o;
uniform sampler2D uDay, uDusk, uNight, uMap, uLeaves, uA, uB;
uniform vec3 uHour; uniform vec2 uSize, uSun; uniform vec4 uSea, uSteam; uniform float uTime, uLive, uMixing, uFade, uGlow, uGlint, uFit; uniform bool uPhone;${BODY}
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.28 + noise(p * 4.3 + 1.7) * 0.17; }
vec3 photo(vec2 uv){
  vec3 c = vec3(0.0);
  if (uHour.x > 0.001) c += uHour.x * texture(uDay, uv).rgb;
  if (uHour.y > 0.001) c += uHour.y * texture(uDusk, uv).rgb;
  if (uHour.z > 0.001) c += uHour.z * texture(uNight, uv).rgb;
  return c;
}
void main(){
  vec2 at = vUv; float cover = 1.0;
  if (uPhone) { float r = body(vPx) - 1.4, w = max(fwidth(r), 0.7); cover = clamp(0.5 - r / w, 0.0, 1.0); if (cover <= 0.0) discard; }
  // Derrière le téléphone, la pièce continue : elle se reflète de part et d'autre de son contour.
  else { float r = body(vPx); if (r < 4.0) at = (vPx + away(vPx) * 2.0 * (4.0 - r)) / uSize; }
  vec4 m = texture(uMap, at); vec3 c = photo(at);
  // L'eau : la photo coule doucement vers le rivage, en deux phases fondues, et ondule.
  if (uSea.z > 0.0 && !uPhone) {
    float under = max(vUv.y - uSea.x, 0.0025); vec2 w = vec2((vUv.x - 0.5) / under, 1.0 / under) * uSea.y; float a = uTime * uSea.w;
    vec2 n = vec2(noise(w * vec2(1.0, 0.9) + vec2(a, a * 0.8)), noise(w * vec2(1.4, 1.1) + vec2(-a * 0.6, a * 1.1) + 17.0)) - 0.5;
    vec2 off = n * under * uSea.z * vec2(1.0, 0.4) * uLive; off *= texture(uMap, at + off).g;
    float p1 = fract(uTime * 0.055), p2 = fract(p1 + 0.5), k = abs(1.0 - 2.0 * p1); vec2 flow = vec2(0.0, under * 0.085) * uLive; flow *= texture(uMap, at - flow).g;
    vec3 e = mix(photo(at + off - flow * p1), photo(at + off - flow * p2), k);
    float l = dot(e, vec3(0.3, 0.5, 0.2)), g = noise(w * vec2(5.0, 3.4) + vec2(a * 1.7, -a * 2.3)) * noise(w * vec2(7.0, 4.1) - vec2(a * 2.1, a * 1.3));
    e *= 1.0 + uLive * uGlint * smoothstep(0.34, 0.62, g) * smoothstep(0.06, 0.55, l); c = mix(c, e, smoothstep(0.02, 0.6, m.g));
  }
  // Le soleil à travers les palmes, sur le mur.
  if (uSun.x + uSun.y > 0.001) {
    vec2 q = vPx / uSize.y; float t = uTime; vec2 s1 = vec2(sin(t * 0.55 + q.y * 2.6) * 0.016 + sin(t * 1.13) * 0.006, sin(t * 0.43 + q.x * 3.0) * 0.010), s2 = vec2(sin(t * 0.71 + 2.0 + q.y * 3.1) * 0.020, cos(t * 0.37) * 0.012);
    vec2 r = mat2(0.94, 0.34, -0.34, 0.94) * q; float palm = texture(uLeaves, r * vec2(0.62, 0.62) + s1).r * texture(uLeaves, r.yx * vec2(0.5, -0.55) + s2 + 0.37).r;
    float band = smoothstep(-0.52, 0.10, q.x * 0.55 - q.y + 0.18) * smoothstep(0.62, 0.02, q.x * 0.55 - q.y + 0.18);
    c += c * m.b * uLive * band * palm * (uSun.x * vec3(1.0, 0.86, 0.66) + uSun.y * vec3(1.0, 0.55, 0.26));
  }
  // La vapeur du café.
  if (uSteam.w > 0.0 && uHour.x > 0.01) {
    vec2 s = (vPx - uSteam.xy) / uSteam.zw; if (abs(s.x) < 1.0 && s.y > -1.0 && s.y < 0.02) {
      float h = -s.y, t = uTime * 0.23; float x = s.x + (noise(vec2(h * 2.4 - t * 2.0, 3.0)) - 0.5) * 1.1 * h; float v = fbm(vec2(x * 1.7 + 5.0, h * 2.1 - t * 3.1)); v = smoothstep(0.42, 0.86, v);
      c += vec3(0.95, 0.97, 1.0) * v * exp(-x * x / (0.05 + h * 0.16)) * smoothstep(0.0, 0.10, h) * smoothstep(1.0, 0.25, h) * 0.34 * uHour.x * uLive;
    }
  }
  // L'écran de l'application, plaqué dans le cadre du téléphone.
  vec3 h = uH * vec3(vPx, 1.0); vec2 s = h.xy / h.z, z = vec2(1.0, uGlass.x), q = abs(s * z - z * 0.5) - (z * 0.5 - uGlass.y); float r = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uGlass.y, w = max(fwidth(r), 1e-5), a = clamp(0.5 - r / w, 0.0, 1.0);
  if (a > 0.0 && uPhone) {
    vec3 e; float x = 1.0 - uMixing; s.x = 0.5 + (s.x - 0.5) * uFit;
    if (uFade > 0.5) e = uMixing < 0.5 ? texture(uA, s).rgb * (1.0 - uMixing * 2.0) : texture(uB, s).rgb * (uMixing * 2.0 - 1.0);
    else { vec3 l = texture(uA, vec2(s.x + uMixing * 0.3, s.y)).rgb * (1.0 - 0.4 * uMixing), n = texture(uB, vec2(s.x - x, s.y)).rgb; float seam = smoothstep(-0.5, 0.5, (s.x - x) / max(fwidth(s.x), 1e-5)); e = mix(l * (1.0 - 0.3 * smoothstep(x - 0.08, x, s.x) * step(0.001, uMixing)), n, uMixing > 0.0 ? seam : 0.0); }
    float sheen = smoothstep(0.36, 0.30, abs(s.x * 0.9 + s.y * 0.55 - 0.42)) * (1.0 - s.y); c = mix(c, e * uGlow + uGlass.z * sheen, a);
  }
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.013 * uLive;
  o = vec4(c, 1.0) * cover;
}`;

const DUST_VERTEX = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aSeed; uniform vec2 uCentre, uView, uPivot, uShift, uSize; uniform vec4 uBeam; uniform float uScale, uDolly, uTime, uDust; out float vA;
void main(){
  float t = uTime * (0.012 + aSeed.w * 0.02); vec2 f = fract(aSeed.xy + vec2(t * (aSeed.z - 0.35), -t * 0.55)); float d = 0.55 + aSeed.z * 0.95;
  vec2 p = f * uSize + vec2(sin(uTime * 0.31 + aSeed.w * 40.0), cos(uTime * 0.23 + aSeed.x * 40.0)) * 9.0;
  vec2 b = (p - uBeam.xy) / uBeam.zw; float lit = exp(-dot(b, b) * 1.6); float k = (1.0 - uDolly) / (1.0 - uDolly * d); vec2 q = uPivot + (p - uPivot) * k + uShift * (d - 1.0), s = (q - uCentre) * uScale / uView * 2.0;
  gl_Position = vec4(s.x, -s.y, 0.0, 1.0); float size = mix(1.1, 4.6, pow(aSeed.w, 3.0)) * d; gl_PointSize = max(1.0, size * uScale);
  vA = uDust * lit * (0.35 + 0.65 * sin(uTime * (0.5 + aSeed.x) + aSeed.y * 30.0) * 0.5 + 0.3) * mix(0.85, 0.2, pow(aSeed.w, 2.0));
}`;
const DUST_FRAGMENT = /* glsl */ `#version 300 es
precision highp float; in float vA; out vec4 o; uniform vec3 uTint;
void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.25, r) * max(vA, 0.0); o = vec4(uTint * a, a * 0.6); }`;

type Options = {
  host: HTMLElement;
  anchor: HTMLElement;
  /** Image fixe : son cadrage (`--px`, `--py`, `--zoom` dans photo.css) est aussi celui de la photo animée. */
  still: HTMLElement;
  view: PhotoView;
  /** Écrans de l'application, dans l'ordre du récit. */
  screens: readonly string[];
  leaves: string;
  /** Écran verrouillé du soir, ajouté après les autres. */
  clock: string;
  /** Moins de mouvement demandé : rien ne bouge, seuls la lumière et l'écran changent. */
  calm: boolean;
  /** Deuxième essai, après un arrêt par l'appareil : une image plus légère. */
  light: boolean;
  /** Place dans le récit (0 à 4), même hors de vue. */
  at: () => number;
  /** La même, ou `null` si la photo n'est plus visible. */
  progress: () => number | null;
  onReady: () => void;
  /**
   * Trop lent : la dernière image reste à l'écran jusqu'à la fin de la promesse ; `lost` : l'appareil
   * a repris la carte graphique, il n'y a plus d'image.
   */
  onFail: (lost: boolean) => void | Promise<void>;
  /** Carte à montrer près du téléphone ; -1 : aucune. */
  onCard: (card: number) => void;
};

/** Matrice qui passe d'un point de la photo à un point de l'écran (0 à 1), rangée par colonnes. */
function homography(quad: PhotoView["quad"]): Float32Array {
  const target = [0, 0, 1, 0, 1, 1, 0, 1];
  const rows: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const x = quad[i * 2]!;
    const y = quad[i * 2 + 1]!;
    const u = target[i * 2]!;
    const v = target[i * 2 + 1]!;
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let best = c;
    for (let r = c + 1; r < 8; r++)
      if (Math.abs(rows[r]![c]!) > Math.abs(rows[best]![c]!)) best = r;
    [rows[c], rows[best]] = [rows[best]!, rows[c]!];
    const pivot = rows[c]!;
    const p = pivot[c]!;
    for (let k = c; k < 9; k++) pivot[k]! /= p;
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = rows[r]![c]!;
      for (let k = c; k < 9; k++) rows[r]![k]! -= f * pivot[k]!;
    }
  }
  const h = rows.map((row) => row[8]!);
  return new Float32Array([h[0]!, h[3]!, h[6]!, h[1]!, h[4]!, h[7]!, h[2]!, h[5]!, 1]);
}

/** Un dessin et ses réglages. */
function drawing(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const p = createProgram(gl, vertex, fragment);
  const at = new Map<string, WebGLUniformLocation | null>();
  return {
    p,
    u: (name: string) => {
      if (!at.has(name)) at.set(name, gl.getUniformLocation(p, name));
      return at.get(name)!;
    },
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Centre d'une fenêtre de demi-largeur `half` tenue entre deux bords. */
const within = (centre: number, half: number, low: number, high: number) =>
  high - low <= half * 2 ? (low + high) / 2 : Math.min(high - half, Math.max(low + half, centre));
const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** Lever du soir ou de la nuit, quand leurs images arrivent en retard (secondes). */
const RISE = 0.6;
/** Taille des écrans de l'application, et part d'avance sur leur taille à l'écran : le texte reste net. */
const SCREEN = [804, 1748] as const;
const SHARP = 1.3;

/** Écran verrouillé du soir : l'heure, rien d'autre. */
function clockScreen(clock: string, height: number): Pixels {
  const [w, h] = SCREEN;
  const c = document.createElement("canvas");
  c.width = Math.round((w * height) / h);
  c.height = height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.scale(c.width / w, height / h);
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#070c26");
  sky.addColorStop(0.55, "#132057");
  sky.addColorStop(1, "#3450b4");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#000";
  g.beginPath();
  g.roundRect(w / 2 - 126, 44, 252, 74, 37);
  g.fill();
  g.textAlign = "center";
  g.fillStyle = "rgba(232, 238, 255, 0.95)";
  g.font = `600 246px ${getComputedStyle(document.body).fontFamily}`;
  g.fillText(clock, w / 2, 545);
  g.fillStyle = "rgba(232, 238, 255, 0.55)";
  g.beginPath();
  g.roundRect(w / 2 - 135, h - 34, 270, 10, 5);
  g.fill();
  const { width, data } = g.getImageData(0, 0, c.width, height);
  return { width, height, data: new Uint8Array(data.buffer) };
}

export function startPhoto(options: Options): Moving | null {
  const { host, anchor, still, view, progress, calm, at } = options;
  const [W, H] = view.size;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;
  let stopped = false;
  let paused = false;
  let ready = false;
  let frame = 0;

  const main = drawing(gl, VERTEX, FRAGMENT);
  const dust = drawing(gl, DUST_VERTEX, DUST_FRAGMENT);

  // Grille : une rangée de plus de chaque côté prolonge les bords de la photo.
  const cols = Math.round(W / CELL);
  const rows = Math.round(H / CELL);
  const nx = cols + 3;
  const ny = rows + 3;
  const uv = new Float32Array(nx * ny * 2);
  const out = new Float32Array(nx * ny * 2);
  const index = new Uint32Array((nx - 1) * (ny - 1) * 6);
  const count = index.length;
  const cell = [0, 1, nx, 1, nx + 1, nx];
  let filled = 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * nx + i;
      uv[a * 2] = Math.min(1, Math.max(0, (i - 1) / cols));
      uv[a * 2 + 1] = Math.min(1, Math.max(0, (j - 1) / rows));
      out[a * 2] = i === 0 ? -1 : i === nx - 1 ? 1 : 0;
      out[a * 2 + 1] = j === 0 ? -1 : j === ny - 1 ? 1 : 0;
      if (i < nx - 1 && j < ny - 1) for (const step of cell) index[filled++] = a + step;
    }
  const buffer = (data: Float32Array | Uint32Array, target: number) => {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  };
  /** Points lus par un dessin, à la place écrite dans celui-ci. */
  const points = (place: number, data: Float32Array, size: number) => {
    buffer(data, gl.ARRAY_BUFFER);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, 0, 0);
  };
  const mesh = gl.createVertexArray();
  gl.bindVertexArray(mesh);
  points(0, uv, 2);
  points(1, out, 2);
  buffer(index, gl.ELEMENT_ARRAY_BUFFER);
  const seeds = new Float32Array(view.dust * 4);
  let seed = 7;
  for (let i = 0; i < seeds.length; i++) {
    seed = (seed * 16807) % 2147483647;
    seeds[i] = seed / 2147483647;
  }
  const motes = gl.createVertexArray();
  gl.bindVertexArray(motes);
  points(0, seeds, 4);

  const q = view.quad;
  const pivot = [(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4] as const;
  const glassW = Math.hypot(q[2] - q[0], q[3] - q[1]);
  const glassH = Math.hypot(q[6] - q[0], q[7] - q[1]);
  const matrix = homography(q);
  // Cadre du téléphone et de son halo dans la photo, puis débord de sa coque, en largeurs d'écran.
  const left = Math.min(q[0], q[6]) - HALO * 2;
  const top = Math.min(q[1], q[3]) - HALO * 2;
  const right = Math.max(q[2], q[4]) + HALO * 2;
  const bottom = Math.max(q[5], q[7]) + HALO * 2;
  const box = new Float32Array([left / W, top / H, (right - left) / W, (bottom - top) / H]);
  const bezel = new Float32Array(view.body.slice(0, 4).map((d) => d / glassW));
  // Téléphone un peu plus étroit que l'application : moitié rogné, moitié resserré.
  const fit = Math.sqrt(Math.min(1, glassW / glassH / 0.46));

  /** Place du téléphone à l'écran pour un temps du récit : centre et hauteur, en pixels. */
  const place = (b: Beat, vw: number, vh: number) => {
    if (!b.ph || calm) {
      const s = Math.max(vw / W, vh / H) * frameOf.zoom;
      const ox = (vw - W * s) * frameOf.px;
      const oy = (vh - H * s) * frameOf.py;
      return { x: ox + pivot[0] * s, y: oy + pivot[1] * s, h: glassH * s };
    }
    // Un téléphone étroit ne déborde jamais de la largeur prévue.
    const h = Math.min(b.ph * vh, ((b.pw ?? 0.9) * vw * glassH) / glassW);
    return { x: b.px * vw, y: b.py * vh, h };
  };

  const reader = openReader();
  const textures: {
    day?: WebGLTexture;
    dusk?: WebGLTexture;
    night?: WebGLTexture;
    map?: WebGLTexture;
    leaves?: WebGLTexture;
    screens: WebGLTexture[];
  } = { screens: [] };
  /** L'écran verrouillé vient après ceux de l'application. */
  const evening = options.screens.length;
  const black = { width: 1, height: 1, data: new Uint8Array([0, 0, 0, 255]) };
  const blank = sendPixels(gl, black, { mips: false });

  /** Le décor part du cadrage de la photo fixe, et n'en bouge pas le temps du fondu. */
  let smoothed = 0;
  let held = FADE;
  /** Part déjà permise du soir et de la nuit : ils se lèvent une fois leurs images arrivées. */
  const risen = { dusk: 0, night: 0 };
  let clock = 0;
  let live = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let from = 0;
  let to = 0;
  let since = 1;
  let said = -1;
  let idle = 0;
  const touch = matchMedia("(pointer: coarse)").matches;
  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / innerHeight) * 2 - 1;
  };
  if (!touch) addEventListener("pointermove", move, { passive: true });

  let vw = 1;
  let vh = 1;
  let level = options.light ? LIGHT : 0;
  const frameOf = { px: 0.5, py: 0.5, zoom: 1 };
  const resize = () => {
    vw = host.clientWidth || 1;
    vh = host.clientHeight || 1;
    const style = getComputedStyle(still);
    frameOf.px = parseFloat(style.getPropertyValue("--px")) || 0;
    frameOf.py = parseFloat(style.getPropertyValue("--py")) || 0;
    frameOf.zoom = parseFloat(style.getPropertyValue("--zoom")) || 1;
    const budget = Math.sqrt((touch ? 2.4e6 : 4.6e6) / (vw * vh));
    const ratio = Math.min(devicePixelRatio, RATIOS[level]!, budget);
    canvas.width = Math.round(vw * ratio);
    canvas.height = Math.round(vh * ratio);
  };
  const sizes = new ResizeObserver(() => {
    if (host.clientWidth === vw && host.clientHeight === vh) return;
    // Changer de taille vide l'image : elle est redessinée aussitôt, sinon la page clignote.
    resize();
    draw(0);
  });

  /** Une image, `dt` secondes après la précédente. */
  const draw = (dt: number) => {
    const p = held > 0 ? smoothed : (progress() ?? smoothed);
    held -= dt;
    clock += dt;
    if (!calm) live = Math.min(1, live + dt / 1.6);
    smoothed += (p - smoothed) * (1 - Math.exp(-dt * 9));
    if (Math.abs(p - smoothed) < 1e-4) smoothed = p;

    const beats = view.beats;
    const i = Math.min(beats.length - 2, Math.max(0, Math.floor(smoothed)));
    const t = smooth(smoothed - i);
    const a = beats[i]!;
    const b = beats[i + 1]!;
    const pa = place(a, vw, vh);
    const pb = place(b, vw, vh);
    // La photo couvre toujours la fenêtre, même très large.
    const cover = Math.max(vw / W, vh / H);
    const scale = Math.max(cover, (pa.h * Math.pow(pb.h / pa.h, t)) / glassH);
    const height = scale * glassH;
    const total = scale / cover;
    // Une partie du rapprochement est un vrai pas en avant : le fond grandit moins que le téléphone.
    const dolly = 1 - 1 / Math.max(1, Math.pow(total / frameOf.zoom, view.step));
    const cx = pivot[0] - (lerp(pa.x, pb.x, t) - vw / 2) / scale;
    const cy = pivot[1] - (lerp(pa.y, pb.y, t) - vh / 2) / scale;
    const halfW = vw / 2 / scale;
    const halfH = vh / 2 / scale;
    const x = within(cx, halfW, pivot[0] * dolly, W - (W - pivot[0]) * dolly);
    const y = within(cy, halfH, pivot[1] * dolly, H - (H - pivot[1]) * dolly);

    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt * 3.2));
    pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt * 3.2));
    const sway = view.relief * smooth(live);
    const shift = [
      (pointer.x * 0.8 + Math.sin(clock * 0.21) * (touch ? 0.75 : 0.3)) * sway,
      (pointer.y * 0.35 + Math.sin(clock * 0.17 + 1) * 0.16) * sway,
    ] as const;

    const hour = lerp(a.hour, b.hour, t);
    for (const k of ["dusk", "night"] as const)
      if (textures[k]) risen[k] = Math.min(1, risen[k] + dt / RISE);
    const night = hour <= 1 ? 0 : smooth(hour - 1) * risen.night;
    const dusk = (smooth(Math.min(1, hour)) - night) * risen.dusk;
    const day = Math.max(0, 1 - dusk - night);

    // Écrans et cartes : au repos, le téléphone raconte l'histoire tout seul ; ensuite, il suit le récit.
    const nearest = Math.round(smoothed);
    let want = beats[nearest]!.screen;
    let card = beats[nearest]!.card;
    if (nearest === 0 && !calm) {
      idle += dt;
      const steps = view.demo;
      let left = idle % steps.reduce((sum, s) => sum + s.time, 0);
      for (const s of steps) {
        if (left < s.time) {
          want = s.screen;
          card = left > s.time - 0.45 ? -1 : left > (s.after ?? 0.6) ? s.card : -1;
          break;
        }
        left -= s.time;
      }
    } else idle = 0;
    if (since >= 1 && want !== to && textures.screens[want]) {
      from = to;
      to = want;
      since = 0;
    }
    since = Math.min(1, since + dt / 0.62);
    if (card !== said) {
      said = card;
      options.onCard(card);
    }

    // Le repère des cartes suit le téléphone.
    const ax = vw / 2 + (pivot[0] - x) * scale;
    const ay = vh / 2 + (pivot[1] - y) * scale;
    const unit = Math.max(height, CARD_MIN) / 1000;
    anchor.style.transform = `translate(${ax.toFixed(2)}px, ${ay.toFixed(2)}px) scale(${unit.toFixed(5)})`;
    // Place libre de chaque côté du téléphone : aucune carte ne sort de l'écran.
    anchor.style.setProperty("--left", `${(-ax / unit).toFixed(0)}px`);
    anchor.style.setProperty("--right", `${((vw - ax) / unit).toFixed(0)}px`);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(main.p);
    const bind = (unit: number, name: string, tex: WebGLTexture | undefined) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex ?? blank);
      gl.uniform1i(main.u(name), unit);
    };
    bind(0, "uMap", textures.map);
    bind(1, "uDay", textures.day);
    bind(2, "uDusk", textures.dusk ?? textures.day);
    bind(3, "uNight", textures.night ?? textures.dusk ?? textures.day);
    bind(4, "uLeaves", textures.leaves);
    bind(5, "uA", textures.screens[from] ?? textures.screens[0]);
    bind(6, "uB", textures.screens[to] ?? textures.screens[0]);
    const common = (g: typeof main) => {
      gl.uniform2f(g.u("uSize"), W, H);
      gl.uniform2f(g.u("uPivot"), pivot[0], pivot[1]);
      gl.uniform2f(g.u("uShift"), shift[0], shift[1]);
      gl.uniform2f(g.u("uCentre"), x, y);
      gl.uniform2f(g.u("uView"), vw, vh);
      gl.uniform1f(g.u("uDolly"), dolly);
      gl.uniform1f(g.u("uTime"), clock);
    };
    common(main);
    gl.uniform1f(main.u("uScale"), scale);
    gl.uniform3f(main.u("uHour"), day, dusk, night);
    gl.uniform2f(main.u("uSun"), view.sun[0] * day, view.sun[1] * dusk);
    gl.uniform4fv(main.u("uSea"), view.sea);
    gl.uniform1f(
      main.u("uGlint"),
      day * view.glint[0] + dusk * view.glint[1] + night * view.glint[2],
    );
    gl.uniform4fv(main.u("uSteam"), view.steam);
    gl.uniform4f(
      main.u("uGlass"),
      glassH / glassW,
      view.radius / glassW,
      0.03 * day + 0.012,
      glassW,
    );
    gl.uniform1f(main.u("uFit"), fit);
    gl.uniformMatrix3fv(main.u("uH"), false, matrix);
    gl.uniform1f(main.u("uLive"), smooth(live));
    gl.uniform1f(main.u("uMixing"), from === to ? 0 : smooth(since));
    gl.uniform1f(main.u("uFade"), calm || to === evening || from === evening ? 1 : 0);
    gl.uniform1f(main.u("uGlow"), day * view.glow[0] + dusk * view.glow[1] + night * view.glow[2]);
    gl.uniform4fv(main.u("uBox"), box);
    gl.uniform4fv(main.u("uBody"), bezel);
    gl.uniform1f(main.u("uRound"), view.body[4] / glassW);
    // La pièce, puis le téléphone par-dessus.
    gl.bindVertexArray(mesh);
    gl.uniform1i(main.u("uPhone"), 0);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    gl.uniform1i(main.u("uPhone"), 1);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);

    const amount = (day + dusk * 1.25) * smooth(live);
    if (amount > 0.01) {
      gl.useProgram(dust.p);
      common(dust);
      gl.uniform1f(dust.u("uScale"), scale);
      gl.uniform4fv(dust.u("uBeam"), view.beam);
      gl.uniform1f(dust.u("uDust"), amount);
      gl.uniform3f(dust.u("uTint"), 1, lerp(0.95, 0.74, dusk), lerp(0.86, 0.45, dusk));
      gl.bindVertexArray(motes);
      gl.drawArrays(gl.POINTS, 0, view.dust);
    }
  };

  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    removeEventListener("pointermove", move);
    sizes.disconnect();
    reader.close();
    canvas.remove();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  const fail = (lost = false) => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    if (lost) canvas.remove();
    void Promise.resolve(options.onFail(lost)).finally(stop);
  };

  let last = 0;
  let finer = 0;
  const pace = createPace();
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (progress() === null) {
      last = 0;
      return;
    }
    const dt = last ? (now - last) / 1000 : 1 / 60;
    // Écrans à 120 Hz : 60 images par seconde suffisent.
    if (dt < 1 / 75) return;
    last = now;
    draw(Math.min(dt, 1 / 20));
    // Images trop lentes de façon durable : un cran de finesse en moins, puis photo fixe.
    const change = pace(dt);
    if (!change) return;
    if (change < -2) return fail();
    if (change > 0) level = finer;
    else {
      const next = RATIOS.findIndex((ratio) => ratio < canvas.width / vw - 0.05);
      if (next < 0) {
        if (change < -1) fail();
        return;
      }
      finer = level;
      level = next;
    }
    resize();
    draw(0);
  };

  const load = async () => {
    resize();
    // Hauteur utile d'un écran : celle du téléphone quand il est au plus près.
    const closest = Math.max(...view.beats.map((beat) => beat.ph)) * canvas.height;
    const height = Math.min(SCREEN[1], Math.ceil(closest * SHARP));
    const photo = async (url: string) => {
      const pixels = await reader.read(url);
      if (stopped) throw new Error("arrêt");
      return sendPixels(gl, pixels, { srgb: true });
    };
    const screen = async (pixels: Pixels | Promise<Pixels>, k: number) => {
      const image = await pixels;
      if (!stopped) textures.screens[k] = sendPixels(gl, image, { srgb: true });
    };
    const [day, map, leaves] = await Promise.all([
      photo(view.images.day),
      reader.read(view.map),
      reader.read(options.leaves, { gray: true }),
      screen(reader.read(options.screens[0]!, { height }), 0),
      linked(gl, main.p, dust.p),
    ]);
    if (stopped) return;
    textures.day = day;
    textures.map = sendPixels(gl, map, { mips: false });
    textures.leaves = sendPixels(gl, leaves, { repeat: true });
    let others: Promise<unknown> | undefined;
    /** Le soir, la nuit et les autres écrans : après la première image. */
    const rest = () =>
      (others ??= Promise.all([
        ...options.screens.slice(1).map((url, k) => screen(reader.read(url, { height }), k + 1)),
        screen(clockScreen(options.clock, height), evening),
        photo(view.images.dusk).then((image) => (textures.dusk = image)),
        photo(view.images.night).then((image) => (textures.night = image)),
      ]));
    // Page retrouvée par le bas : le décor attend à sa place, au complet.
    if (progress() === null) {
      await rest();
      smoothed = at();
      from = to = view.beats[Math.round(smoothed)]!.screen;
      risen.dusk = risen.night = 1;
    }
    if (stopped) return;
    draw(0);
    host.append(canvas);
    sizes.observe(host);
    ready = true;
    if (!paused) frame = requestAnimationFrame(loop);
    options.onReady();
    await rest();
    reader.close();
  };
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    fail(true);
  });
  load().catch(() => fail());

  return {
    stop,
    pause() {
      if (paused) return;
      paused = true;
      cancelAnimationFrame(frame);
    },
    resume() {
      if (!paused || stopped) return;
      paused = false;
      last = 0;
      if (ready) frame = requestAnimationFrame(loop);
    },
  };
}
