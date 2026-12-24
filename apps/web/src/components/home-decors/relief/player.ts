import type { StaticImageData } from "next/image";
import { startGlStage, watchPointer, type GlStage } from "../gl-stage";
import { ease, span } from "../use-stage";
import type { Place } from "./places";

export type ReliefView = {
  key: "wide" | "tall";
  size: readonly [number, number];
  day: StaticImageData;
  night: StaticImageData;
  /** Rouge : proximité ; vert : distance à Nice, sur `REACH` km ; bleu : mer. */
  depth: StaticImageData;
};
const REACH = 64;
/** Point de fuite et plan qui ne bouge pas, pour le rapprochement. */
const VANISH = [0.5, 0.1] as const;
const STILL = 0.42;

const FRAGMENT = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uDay, uNight, uDepth; uniform vec2 uView, uFrom, uSpan, uShift; uniform float uRatio, uHigh, uPush, uDusk, uFront, uAll, uTime;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
void main(){
  vec2 s = vec2(gl_FragCoord.x, uHigh - gl_FragCoord.y) / uRatio, base = uFrom + s / uView * uSpan, uv = base;
  // Le premier plan avance plus vite que les montagnes.
  for (int k = 0; k < 6; k++) uv = base - (uShift + (base - vec2(${VANISH[0]}, ${VANISH[1]})) * uPush) * (texture(uDepth, uv).r - ${STILL});
  vec3 g = texture(uDepth, uv).rgb; float sea = g.b * step(uv.y, 1.0), under = smoothstep(0.985, 1.12, uv.y);
  // Reflets : l'eau bouge à peine.
  float close = g.r * g.r; vec2 wave = sea * vec2(noise(vec2(uv.x * 260.0, uv.y * 900.0 - uTime * 0.7)) - 0.5, 0.0) * 0.0022 * close;
  vec2 at = uv + wave; float blur = 5.0 * under;
  vec3 day = texture(uDay, at, blur).rgb, night = texture(uNight, at, blur).rgb;
  // Le soir tombe : tout bleuit, la neige garde un peu de clarté.
  float l = dot(day, vec3(0.3, 0.59, 0.11));
  vec3 dusk = day * vec3(0.15, 0.22, 0.42) + l * l * l * vec3(0.26, 0.31, 0.36), c = mix(day, dusk, uDusk);
  // Puis la lumière part de Nice et court sur le relief.
  float far = g.g * ${REACH}.0 + (noise(uv * vec2(110.0, 74.0)) - 0.5) * 1.1 + (noise(uv * vec2(420.0, 280.0)) - 0.5) * 0.8, lit = max(smoothstep(uFront, uFront - 2.6, far), uAll) * uDusk;
  float lamp = smoothstep(0.42, 0.95, night.r) * (1.0 - smoothstep(0.55, 0.9, night.b)) * step(g.g, 0.99);
  night += lamp * (noise(uv * 700.0 + uTime * 0.9) - 0.42) * 0.42;
  c = mix(c, night, lit);
  float ring = exp(-pow((far - uFront + 0.8) / mix(1.15, 1.7, sea), 2.0)) * smoothstep(0.0, 3.0, uFront) * (1.0 - uAll) * step(g.g, 0.99);
  c += ring * mix(vec3(1.0, 0.68, 0.3) * 0.62, vec3(0.28, 0.5, 1.0) * 0.3, sea) * uDusk;
  o = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

type Options = {
  host: HTMLElement;
  /** Points et noms des communes, posés sur l'image. */
  map: HTMLElement;
  /** Titre et bouton, écrits en mer : la côte reste au-dessus. */
  text: HTMLElement;
  views: Record<ReliefView["key"], ReliefView>;
  places: readonly Place[];
  progress: () => number;
  /** Distance atteinte par la lumière, en km. */
  onReach: (km: number) => void;
  onReady: () => void;
  /** `clean` rend les étiquettes à la feuille de style : à appeler au moment de l'échange. */
  onFail: (clean: () => void) => Promise<void>;
};

/** Relief des Alpes-Maritimes vu du ciel : le soir tombe, puis les villes s'allument depuis Nice. */
export function startRelief(options: Options): GlStage {
  const { host, map, text, places, views } = options;
  const marks = [...map.querySelectorAll<HTMLElement>("[data-place]")];
  const pointer = watchPointer();
  let at = options.progress();
  let time = 0;
  let reached = -1;
  /** Image à l'écran : largeur, hauteur et coin, en pixels. */
  let box = { w: 1, h: 1, x: 0, y: 0 };
  const clean = () => {
    pointer.stop();
    map.removeAttribute("style");
    marks.forEach((mark) => (mark.style.transform = ""));
  };

  const stage = startGlStage<ReliefView>({
    host,
    fragment: FRAGMENT,
    layoutFor: (w, h) => (w < h ? views.tall : views.wide),
    photos: ({ day, night, depth }) => ({ uDay: day.src, uNight: night.src, uDepth: depth.src }),
    onReady: options.onReady,
    onFail: () => options.onFail(clean),
    onPlace({ gl, u, layout, vw, vh }) {
      const [W, H] = layout.size;
      if (layout.key === "wide") {
        const scale = Math.max(vw / W, vh / H);
        box = { w: W * scale, h: H * scale, x: (vw - W * scale) / 2, y: (vh - H * scale) * 0.6 };
      } else {
        // Étroit : toute la côte tient en largeur, la mer continue sous le texte.
        const w = vw * 1.17;
        const h = (w * H) / W;
        box = { w, h, x: -0.02 * w, y: Math.min(0, text.offsetTop - 16 - 0.69 * h) };
      }
      gl.uniform2f(u("uFrom"), -box.x / box.w, -box.y / box.h);
      gl.uniform2f(u("uSpan"), vw / box.w, vh / box.h);
      Object.assign(map.style, {
        width: `${box.w}px`,
        height: `${box.h}px`,
        transform: `translate(${box.x}px, ${box.y}px)`,
      });
      map.style.setProperty("--map-h", `${box.h}px`);
    },
    onDraw({ gl, u, layout }, dt) {
      time += dt;
      at += (options.progress() - at) * (1 - Math.exp(-dt * 7));
      const dusk = ease(span(at, 0, 0.34));
      const front = 38 * span(at, 0.27, 0.86) ** 1.15;
      const push = 0.075 * ease(at);
      const { x, y } = pointer.sway(dt);
      const shift = [-x * 0.008, -y * 0.006] as const;
      gl.uniform2f(u("uShift"), ...shift);
      gl.uniform1f(u("uPush"), push);
      gl.uniform1f(u("uDusk"), dusk);
      gl.uniform1f(u("uFront"), front);
      gl.uniform1f(u("uAll"), ease(span(at, 0.8, 0.97)));
      gl.uniform1f(u("uTime"), time);
      // Les noms suivent le terrain, comme l'image.
      places.forEach((place, k) => {
        const [px, py, close] = place[layout.key];
        const d = close - STILL;
        const move = (v: number, axis: 0 | 1) =>
          (v + (shift[axis] - VANISH[axis] * push) * d) / (1 - push * d) - v;
        const [mx, my] = [move(px / 100, 0) * box.w, move(py / 100, 1) * box.h];
        marks[k]!.style.transform = `translate(${mx.toFixed(2)}px, ${my.toFixed(2)}px)`;
      });
      const km = Math.round(front * 2) / 2;
      if (km !== reached) {
        reached = km;
        options.onReach(km);
      }
    },
  });
  return {
    ...stage,
    stop() {
      stage.stop();
      clean();
    },
  };
}
