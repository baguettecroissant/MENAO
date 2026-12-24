import { startGlStage, watchPointer, type GlStage } from "../gl-stage";
import { layoutFor, OPEN, overview, visit } from "./rooms";

/** Pièces au plus dans une photo. */
const MAX = 18;
/** Décalage du mur du fond quand la caméra s'écarte d'une pièce, en part de cet écart. */
const DEPTH = 0.045;

const FRAGMENT = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uNight, uLit;
uniform vec2 uSize, uView, uCam, uSway; uniform float uScale, uRatio, uHigh, uAll, uDepth;
uniform vec4 uRoom[${MAX}], uWall[${MAX}]; uniform float uLight[${MAX}];
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Profondeur dans une pièce, en largeur et en hauteur : 0 au bord coupé, 1 au mur du fond. Chaque
// sens à part : les lignes droites le restent.
vec2 deep(vec2 q, vec4 r, vec4 w){ return clamp(min((q - r.xy) / w.xy, (r.zw - q) / w.zw), 0.0, 1.0); }
void main(){
  vec2 s = vec2(gl_FragCoord.x, uHigh - gl_FragCoord.y) / uRatio, p = uCam + (s - uView * 0.5) / uScale, q = p;
  float inside = 0.0, spill = 0.0, open = 0.0; int room = -1;
  for (int i = 0; i < ${MAX}; i++) {
    vec4 r = uRoom[i]; float d = length(max(max(r.xy - p, p - r.zw), 0.0));
    // Dehors (terrassement, façade), la lumière n'a pas de bord.
    if (uWall[i].x < 0.0) open = max(open, uLight[i] * smoothstep(-uWall[i].x, 0.0, d));
    else if (d <= 0.0) { room = i; inside = uLight[i]; } else spill += uLight[i] * exp(-d / 24.0) * 0.5;
  }
  // Le fond de la pièce glisse derrière le mur coupé, comme si l'on se déplaçait devant.
  if (room >= 0 && uWall[room].x > 0.0) {
    vec4 r = uRoom[room], w = uWall[room]; vec2 c = (uCam - (r.xy + r.zw) * 0.5) * uDepth + uSway, m = min(w.xy, w.zw) * 0.6; c = clamp(c, -m, m);
    for (int k = 0; k < 7; k++) q = clamp(p - c * deep(q, r, w), r.xy, r.zw);
  }
  // Au-delà de la photo : elle se prolonge en miroir, de plus en plus floue et sombre.
  vec2 uv = abs(q / uSize); uv = 1.0 - abs(1.0 - uv); vec2 rim = vec2(56.0, 0.0);
  float away = length(max(max(rim - q, q - uSize + rim), 0.0)), blur = 6.0 * smoothstep(0.0, 130.0, away);
  vec3 night = texture(uNight, uv, blur).rgb, lit = texture(uLit, uv, blur).rgb;
  float light = max(max(uAll, open), room >= 0 ? max(inside, min(spill, 0.3)) : min(spill, 0.8));
  vec3 c = mix(night, lit, light);
  // Halo chaud des lampes.
  vec3 halo = textureLod(uLit, uv, 5.0).rgb; c += halo * halo * vec3(0.3, 0.2, 0.09) * light * (1.0 - 0.6 * uAll);
  c = mix(c, vec3(0.035, 0.062, 0.18), smoothstep(30.0, 360.0, away) * 0.94);
  o = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

export type BuildingPlayer = GlStage & { hover(room: number): void };
type Options = {
  host: HTMLElement;
  /** Étiquettes des pièces : elles suivent la caméra, vue d'ensemble comprise. */
  map: HTMLElement;
  progress: () => number;
  /** Métier visité, et vue d'ensemble atteinte ou non. */
  onStep: (code: string | null, open: boolean) => void;
  onReady: () => void;
  /** `clean` rend les étiquettes à la feuille de style : à appeler au moment de l'échange. */
  onFail: (clean: () => void) => Promise<void>;
};

const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Courbe qui passe par chaque pièce sans à-coup. */
const curve = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 *
  (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** Une lampe qu'on allume : elle hésite une fois, puis monte. */
const ignite = (t: number) =>
  t <= 0 ? 0 : t < 0.08 ? 0.7 : t < 0.17 ? 0.42 : Math.min(1, 0.62 + (t - 0.17) * 1.7);

/**
 * L'immeuble en coupe (accueil 6) : la photo éteinte et la photo allumée du même immeuble. La caméra
 * va de pièce en pièce, chacune s'allume à son passage et garde sa profondeur : le mur du fond glisse
 * derrière le mur coupé.
 */
export function startBuilding(options: Options): BuildingPlayer {
  const { host, map } = options;
  let layout = layoutFor(host.clientWidth, host.clientHeight);
  let stops = visit(layout);
  let vw = 1;
  let vh = 1;
  let at = options.progress();
  let all = 0;
  let hovered = -1;
  let said = "";
  const since = new Float32Array(MAX).fill(-1);
  const light = new Float32Array(MAX);
  const pointer = watchPointer();

  /** Place de la caméra pour un point de la visite : au centre d'une pièce, ou devant tout l'immeuble. */
  const camera = (p: number) => {
    const home = overview(layout, vw, vh);
    const [W, H] = layout.size;
    const seen = (k: number) => {
      const stop = stops[Math.min(stops.length - 1, Math.max(0, k))]!;
      const scale = home.scale * stop.zoom;
      const hw = vw / 2 / scale;
      const hh = vh / 2 / scale;
      // On ne s'éloigne jamais beaucoup de la photo.
      const hold = (v: number, half: number, size: number, before: number, after: number) =>
        half * 2 > size + before + after
          ? (size + after - before) / 2
          : Math.min(size - half + after, Math.max(half - before, v));
      return {
        x: hold(stop.x + ((0.5 - layout.focus[0]) * vw) / scale, hw, W, W * 0.05, W * 0.05),
        y: hold(stop.y + ((0.5 - layout.focus[1]) * vh) / scale, hh, H, 34 / scale, H * 0.07),
        scale,
      };
    };
    const first = stops[0]!;
    const final = stops.at(-1)!;
    if (p <= first.at) {
      const t = smooth((p - 0.02) / (first.at - 0.02));
      const to = seen(0);
      return {
        x: mix(home.x, to.x, t),
        y: mix(home.y, to.y, t),
        scale: home.scale * Math.pow(to.scale / home.scale, t),
      };
    }
    if (p >= final.at) {
      const t = smooth((p - final.at - 0.012) / (OPEN + 0.01 - final.at));
      const from = seen(stops.length - 1);
      return {
        x: mix(from.x, home.x, t),
        y: mix(from.y, home.y, t),
        scale: from.scale * Math.pow(home.scale / from.scale, t),
      };
    }
    let i = 0;
    while (i < stops.length - 2 && stops[i + 1]!.at < p) i++;
    const f = (p - stops[i]!.at) / (stops[i + 1]!.at - stops[i]!.at);
    // Un léger temps dans chaque pièce, sans jamais s'arrêter tout à fait.
    const t = mix(f, smooth(f), 0.72);
    const [a, b, c, d] = [seen(i - 1), seen(i), seen(i + 1), seen(i + 2)];
    // Plus le trajet est long, plus on recule en chemin.
    const way = Math.hypot(c.x - b.x, c.y - b.y) / Math.hypot(W, H);
    const back = 1 - Math.min(0.22, way * 0.5) * Math.sin(Math.PI * t);
    return {
      x: curve(a.x, b.x, c.x, d.x, t),
      y: curve(a.y, b.y, c.y, d.y, t),
      scale: b.scale * Math.pow(c.scale / b.scale, t) * back,
    };
  };

  const clean = () => {
    pointer.stop();
    map.removeAttribute("style");
  };
  const stage = startGlStage({
    host,
    fragment: FRAGMENT,
    layoutFor,
    photos: ({ lit, night }) => ({ uNight: night, uLit: lit }),
    onReady: options.onReady,
    onFail: () => options.onFail(clean),
    onPlace({ gl, u, ...view }, changed) {
      ({ layout, vw, vh } = view);
      if (changed) {
        stops = visit(layout);
        const boxes = new Float32Array(MAX * 4).fill(-9999);
        const walls = new Float32Array(MAX * 4);
        layout.rooms.forEach((room, k) => {
          boxes.set(room.box, k * 4);
          if (room.walls) walls.set(room.walls, k * 4);
          else if (room.halo) walls[k * 4] = -room.halo;
        });
        gl.uniform4fv(u("uRoom[0]"), boxes);
        gl.uniform4fv(u("uWall[0]"), walls);
        gl.uniform2f(u("uSize"), ...layout.size);
        since.fill(-1);
        light.fill(0);
      }
      const { scale } = overview(layout, vw, vh);
      map.style.width = `${layout.size[0] * scale}px`;
      map.style.height = `${layout.size[1] * scale}px`;
    },
    onDraw({ gl, u }, dt) {
      at += (options.progress() - at) * (1 - Math.exp(-dt * 7.5));
      const { x, y, scale } = camera(at);
      // La souris fait sentir la profondeur.
      const sway = pointer.sway(dt);
      const cam = { x: x + (sway.x * 12) / scale, y: y + (sway.y * 8) / scale };

      // Chaque pièce s'allume à l'approche de la caméra ; en remontant la page, elle s'éteint.
      let name: string | null = null;
      stops.forEach((stop, k) => {
        const before = k ? stops[k - 1]!.at : stop.at - 0.06;
        const on = at > stop.at - (stop.at - before) * 0.52;
        since[k] = on ? Math.max(0, since[k]!) + dt : -1;
        const target = on ? ignite(since[k]!) : 0;
        light[k] = light[k]! + (target - light[k]!) * (1 - Math.exp(-dt / (on ? 0.028 : 0.12)));
        if (on && stop.code) name = stop.code;
      });
      const open = at > OPEN - 0.012;
      const whole = at > stops.at(-1)!.at + 0.022;
      const goal = whole ? (open && hovered >= 0 ? 0.34 : 1) : 0;
      all += (goal - all) * (1 - Math.exp(-dt / 0.18));
      if (whole) name = null;
      const key = `${name}/${open}`;
      if (key !== said) {
        said = key;
        options.onStep(name, open);
      }

      // Les étiquettes suivent l'immeuble.
      const near = scale / overview(layout, vw, vh).scale;
      map.style.transform = `translate(${(vw / 2 - cam.x * scale).toFixed(2)}px, ${(vh / 2 - cam.y * scale).toFixed(2)}px) scale(${near.toFixed(4)})`;

      gl.uniform2f(u("uCam"), cam.x, cam.y);
      gl.uniform2f(u("uSway"), sway.x * 3.2, sway.y * 2.4);
      gl.uniform1f(u("uScale"), scale);
      gl.uniform1f(u("uAll"), all);
      // De loin, la photo telle quelle ; de près, chaque pièce prend du volume.
      gl.uniform1f(u("uDepth"), DEPTH * smooth((near - 1) / (layout.zoom - 1)));
      gl.uniform1fv(u("uLight[0]"), light);
    },
  });
  return {
    ...stage,
    stop() {
      stage.stop();
      clean();
    },
    hover(k) {
      hovered = k;
    },
  };
}
