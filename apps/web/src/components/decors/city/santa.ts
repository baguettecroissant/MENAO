import {
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  type IUniform,
  type Texture,
} from "three";
import {
  AIR,
  drops,
  falling,
  lasting,
  passing,
  plan,
  REST,
  sleighAt,
  team,
  type Drop,
  type Route,
  type Spot,
} from "./santa-flight";
import sheet from "./assets/santa.avif";
import sheetMask from "./assets/santa-mask.avif";
import { SANTA_FRAGMENT, SANTA_VERTEX } from "./santa-shaders";
import type { Beat, Lens } from "./stage";

/** Planche du Père Noël, puis son masque. */
export const SANTA_FILES = [sheet.src, sheetMask.src] as const;
type Vec3 = readonly [number, number, number];
type Point = { x: number; y: number };
type Cell = readonly [x: number, y: number, w: number, h: number];

/** Planche calculée avec la ville : 60 points par mètre. */
const SHEET = { w: 1568, h: 940 };
const DOTS = 60;
/** Suite d'images : taille d'une case, nombre par rangée et en tout, décalage du dessin (mètres). */
type Strip = {
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  n: number;
  dx: number;
  dy: number;
};
const DEER: Strip = { x: 0, y: 0, w: 196, h: 196, row: 8, n: 16, dx: 0.06, dy: -0.27 };
const SLEIGH: Strip = { x: 0, y: 392, w: 261, h: 186, row: 6, n: 12, dx: 0.1, dy: -0.06 };
const GIFT: Strip = { x: 0, y: 764, w: 84, h: 100, row: 6, n: 6, dx: 0, dy: -0.12 };
const CHUTE: Strip = { x: 504, y: 764, w: 168, h: 176, row: 2, n: 2, dx: 0, dy: -0.03 };
/** Haut de chaque paquet, où s'attache le parachute (mètres). */
const HOOKS = [0.95, 0.85, 1.15, 1, 1.2, 1.25];
/** Nez et collier du renne à chaque image du galop ; main du Père Noël. */
const NOSES = [
  1.273, 1.611, 1.257, 1.658, 1.243, 1.692, 1.234, 1.709, 1.233, 1.706, 1.239, 1.685, 1.251, 1.647,
  1.266, 1.599, 1.28, 1.548, 1.293, 1.5, 1.302, 1.465, 1.307, 1.447, 1.309, 1.449, 1.306, 1.471,
  1.299, 1.51, 1.288, 1.559,
];
const COLLARS = [
  0.494, 1.655, 0.478, 1.679, 0.463, 1.693, 0.454, 1.695, 0.452, 1.685, 0.456, 1.665, 0.466, 1.637,
  0.48, 1.606, 0.494, 1.576, 0.506, 1.552, 0.517, 1.537, 0.524, 1.534, 0.527, 1.543, 0.526, 1.564,
  0.52, 1.592, 0.509, 1.624,
];
const HAND = [0.63, 1.7] as const;
const at = (list: number[], f: number) => {
  const k = Math.floor(f);
  const [i, j] = [(k % 16) * 2, ((k + 1) % 16) * 2];
  const u = f - k;
  return [
    list[i]! + (list[j]! - list[i]!) * u,
    list[i + 1]! + (list[j + 1]! - list[i + 1]!) * u,
  ] as const;
};

const GLOW = 1;
const STAR = 2;
const SHADE = 3;
const REIN = 4;
const NOSE = 5;
const GOLD: Vec3 = [1, 0.8, 0.36];
const PEARL: Vec3 = [1, 0.97, 0.88];
const RED: Vec3 = [1, 0.13, 0.09];
const LEATHER: Vec3 = [0.8, 0.58, 0.26];

/** Entre deux passages, en secondes. */
const EVERY = 42;
/** Galop : foulées par seconde. */
const PACE = 1.9;
const MAX = 280;
const STRIDE = 18;
const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};
/** Hasard toujours identique pour un même numéro. */
const chance = (i: number) => {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Le Père Noël traverse la ville avec ses rennes et largue des cadeaux (F-352). Toutes les images
 * tiennent dans un seul dessin, refait à chaque instant : attelage, rênes, étoiles, parachutes.
 */
export class Santa {
  mesh: Mesh;
  private buffer = new InstancedInterleavedBuffer(new Float32Array(MAX * STRIDE), STRIDE);
  private geometry = new InstancedBufferGeometry();
  private count = 0;
  private route: Route | null = null;
  private start = 0;
  private here = false;
  private fade = 1;

  constructor(picture: Texture, mask: Texture, hour: IUniform<Vector2>) {
    const quad = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.geometry.index = quad.index;
    this.geometry.setAttribute("position", quad.attributes.position!);
    this.buffer.setUsage(DynamicDrawUsage);
    let offset = 0;
    for (const [name, size] of [
      ["place", 3],
      ["axes", 4],
      ["cell", 4],
      ["next", 3],
      ["look", 4],
    ] as const) {
      this.geometry.setAttribute(name, new InterleavedBufferAttribute(this.buffer, size, offset));
      offset += size;
    }
    this.mesh = new Mesh(
      this.geometry,
      new ShaderMaterial({
        uniforms: {
          uSanta: { value: picture },
          uSantaAlpha: { value: mask },
          uSheet: { value: new Vector2(SHEET.w, SHEET.h) },
          uHour: hour,
        },
        vertexShader: SANTA_VERTEX,
        fragmentShader: SANTA_FRAGMENT,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 16;
  }

  /** `planted` : 1 tant que le téléphone est sur la promenade ; le Père Noël s'efface quand il s'envole. */
  play(time: number, beat: Beat, lens: Lens, tall: boolean, planted: number, night: number) {
    this.count = 0;
    const here = planted > 0.98;
    // Il passe dès qu'on arrive sur la ville, le jour comme la nuit, puis de temps en temps.
    if (here && (!this.route || (!this.here && time > this.start + lasting(this.route) + 2))) {
      this.depart(time + (this.route ? 0.3 : 1.2), beat, lens, tall);
    } else if (here && time > this.start + EVERY) this.depart(time, beat, lens, tall);
    this.here = here;
    const t = time - this.start;
    this.fade = smooth(planted * 1.6 - 0.6);
    if (this.route && this.fade > 0) {
      const flying = t > 0 && t < lasting(this.route);
      this.gifts(this.route, t, night);
      if (flying) this.sleigh(this.route, t, night);
      this.dust(this.route, t);
    }
    this.mesh.visible = this.count > 0;
    this.geometry.instanceCount = this.count;
    this.buffer.needsUpdate = true;
  }

  private depart(time: number, beat: Beat, lens: Lens, tall: boolean) {
    this.route = plan(beat, lens, tall);
    this.start = time;
  }

  private sleigh(r: Route, t: number, night: number) {
    const k = r.size;
    const seat = sleighAt(r, t);
    seat.y += Math.sin(t * 2.3) * 0.12 * k;
    const ranks = team(r, seat);
    const lead = ranks[ranks.length - 1]!;
    const gait = (i: number) => (((t * PACE + i) % 1) + 1) % 1;
    // Rang du fond un peu en avant, plus haut et plus sombre ; rang proche ; Rodolphe seul devant.
    const deer = ranks.map((place, i) => {
      const alone = i === ranks.length - 1;
      const hop = (f: number) => Math.sin((gait(f) + 0.2) * Math.PI * 2) * 0.07 * k;
      const near = i * 0.31;
      const far = near + 0.42;
      return {
        near: { spot: offset(place, 0, hop(near) / k, k), f: gait(near) * 16 },
        far: alone ? null : { spot: offset(place, 0.4, 0.27 + hop(far) / k, k), f: gait(far) * 16 },
      };
    });
    const wave = ((t * 0.9) % 1) * SLEIGH.n;
    const lantern = smooth(night);

    const hand = offset(seat, HAND[0], HAND[1], k);
    for (const side of ["far", "near"] as const) {
      if (side === "near") {
        this.picture(SLEIGH, wave, seat, seat.angle, k, 1, 0.95 * lantern);
        this.picture(
          DEER,
          deer[deer.length - 1]!.near.f,
          deer[deer.length - 1]!.near.spot,
          lead.angle,
          k,
          1,
          0.42 * lantern,
        );
      }
      for (const [i, rank] of deer.entries()) {
        const one = rank[side];
        if (!one || i === deer.length - 1) continue;
        this.picture(
          DEER,
          one.f,
          one.spot,
          one.spot.angle,
          k,
          side === "far" ? 0.84 : 1,
          (i ? 0.2 : 0.4) * lantern,
        );
      }
      // Les rênes, de la main du Père Noël au collier de chaque renne ; plus bas, les traits qui tirent.
      let from: Point = hand;
      let pull: Point = offset(seat, 1.5, 0.78, k);
      for (const rank of deer) {
        const one = rank[side] ?? rank.near;
        const to = offset(one.spot, ...at(COLLARS, one.f), k);
        this.rein(from, to, k, side === "far" ? 0.75 : 1, 0.16);
        this.rein(pull, offset(one.spot, -0.68, 1.13, k), k, 0.85, 0.05);
        from = to;
        pull = offset(one.spot, 0.3, 1.12, k);
      }
    }
    // Le nez de Rodolphe, et sa lueur.
    const first = deer[deer.length - 1]!.near;
    const nose = offset(first.spot, ...at(NOSES, first.f), k);
    const beam = 0.75 + 0.25 * Math.sin(t * 5);
    this.light(GLOW, nose.x, nose.y, 1.5 * k, RED, (0.42 + 0.5 * night) * beam);
    this.light(NOSE, nose.x, nose.y, 0.2 * k, [0.93, 0.12, 0.09], 1);
    if (night > 0) {
      this.light(GLOW, nose.x, nose.y, 4 * k, RED, 0.2 * night * beam);
      const lamp = offset(seat, 0.5, 1.5, k);
      this.light(GLOW, lamp.x, lamp.y, 7 * k, [1, 0.66, 0.3], 0.3 * night);
    }
  }

  /** Poussière d'étoiles : derrière le traîneau et sous les sabots. */
  private dust(r: Route, t: number) {
    const rate = r.tall ? 30 : 46;
    const now = Math.floor(t * rate);
    for (let i = 0; i < rate * 2; i++) {
      const n = now - i;
      const born = n / rate;
      if (born < 0 || born > lasting(r)) continue;
      const [a, b, c, d] = [chance(n), chance(n + 0.3), chance(n + 0.6), chance(n + 0.9)];
      const age = (t - born) / (0.9 + 1.1 * a);
      if (age >= 1) continue;
      const seat = sleighAt(r, born);
      const tail = c < 0.72;
      const x = tail ? -1.9 - b * 0.7 : -1.5 + b * (r.pairs * 2.7 + 5.5);
      const base = tail ? seat : sleighAt(r, born + (x * r.size) / r.speed);
      const from = offset(base, tail ? x : 0, tail ? 0.1 + d * 1.7 : 0.05 + d * 0.3, r.size);
      const seconds = t - born;
      const twinkle = 0.62 + 0.38 * Math.sin(seconds * 13 + a * 40);
      this.light(
        STAR,
        from.x + (b - 0.5) * seconds * 1.1,
        from.y - (0.35 + d) * seconds * seconds * 0.75,
        (tail ? 0.55 + 1.1 * a * a : 0.4 + 0.4 * a) * r.size * (1 - 0.45 * age),
        d < 0.62 ? GOLD : PEARL,
        smooth(age * 9) * smooth((1 - age) * 2.2) * twinkle,
        AIR - 0.5,
        a * 0.8,
      );
    }
  }

  private gifts(r: Route, t: number, night: number) {
    const k = r.tall ? 2.1 : 1.6;
    for (const [i, drop] of drops(r.tall).entries()) {
      const age = t - passing(r, drop.from);
      if (age > 0) this.gift(r, drop, i, age, k, night);
    }
  }

  private gift(r: Route, drop: Drop, i: number, age: number, k: number, night: number) {
    const fall = falling(r, drop, age);
    const left = fall.landed - REST;
    if (left > 0.4) return;
    const down = fall.landed > 0;
    // Au sol : un petit rebond, il s'écrase à peine, puis il attend sagement.
    const hop = down && fall.landed < 0.5 ? Math.sin((fall.landed / 0.5) * Math.PI) * 0.35 : 0;
    const flat = down ? 0.16 * Math.exp(-fall.landed * 9) * Math.cos(fall.landed * 26) : 0;
    const size = k * smooth(age * 5) * (left > 0 ? 1 - smooth(left / 0.4) : 1);
    const near = smooth(1 - (fall.y - drop.ground) / 16);
    if (drop.ground < 20) {
      const wide = (1.5 + (1 - near) * 2) * k;
      this.quad(
        fall.x,
        drop.ground - 0.11 * wide,
        fall.z,
        [wide, 0, 0, wide * 0.22],
        [0, 0, 0, 0],
        [0, 0, 0],
        SHADE,
        0.42 * near * smooth(size / k),
        1,
        0,
      );
    }
    const hook = HOOKS[drop.gift]! * k;
    const tilt = fall.swing;
    // Le parachute tient le paquet : tout se balance autour de l'anneau.
    const [ax, ay] = [fall.x, fall.y + hook + hop];
    const gone = smooth(fall.landed / 1.1);
    if (fall.open > 0 && gone < 1) {
      const lean = tilt * 0.55 - gone * 1.35;
      this.picture(
        CHUTE,
        i % 2,
        { x: ax, y: ay },
        lean,
        k * (0.2 + 0.8 * fall.open),
        1,
        0.12 * night,
        fall.z,
        1 - gone * gone,
        1 - 0.55 * gone,
        0.35 + 0.65 * fall.open,
      );
    }
    const spin = fall.open < 1 && !down ? (1 - fall.open) * Math.sin(age * 9) * 0.35 : 0;
    const angle = tilt + spin;
    const foot = { x: ax + Math.sin(angle) * hook, y: ay - Math.cos(angle) * hook, angle };
    this.picture(
      GIFT,
      drop.gift,
      foot,
      angle,
      size,
      1,
      0.3 * night,
      fall.z + 0.05,
      1,
      1 - flat,
      1 + flat,
    );
    // Quelques étoiles à l'arrivée.
    if (down && fall.landed < 0.8) {
      for (let n = 0; n < 7; n++) {
        const a = (n / 7) * Math.PI + 0.2;
        const far = (0.7 + 1.2 * smooth(fall.landed * 1.6)) * k * 0.8;
        this.light(
          STAR,
          fall.x + Math.cos(a) * far,
          drop.ground + 0.3 + Math.sin(a) * far * 0.9,
          (0.5 + 0.5 * chance(n + i * 9)) * k * 0.9,
          n % 2 ? GOLD : PEARL,
          smooth((0.8 - fall.landed) * 2.4),
          fall.z + 0.1,
          n,
        );
      }
    }
  }

  /** Deux images de la suite, fondues l'une dans l'autre ; `f` : numéro de l'image, virgule comprise. */
  private picture(
    strip: Strip,
    f: number,
    spot: Point,
    angle: number,
    k: number,
    light: number,
    warm: number,
    z = AIR,
    opacity = 1,
    tallness = 1,
    width = 1,
  ) {
    const cell = (i: number): Cell => [
      strip.x + (i % strip.row) * strip.w + 1,
      strip.y + Math.floor(i / strip.row) * strip.h + 1,
      strip.w - 2,
      strip.h - 2,
    ];
    const i = Math.floor(f) % strip.n;
    const [cos, sin] = [Math.cos(angle) * k, Math.sin(angle) * k];
    const [w, h] = [((strip.w - 2) / DOTS) * width, ((strip.h - 2) / DOTS) * tallness];
    const [dx, dy] = [strip.dx, strip.dy * tallness];
    const second = cell((i + 1) % strip.n);
    this.quad(
      spot.x + cos * dx - sin * dy,
      spot.y + sin * dx + cos * dy,
      z,
      [cos * w, sin * w, -sin * h, cos * h],
      cell(i),
      [second[0], second[1], strip.n > 6 ? f % 1 : 0],
      0,
      opacity,
      light,
      warm,
    );
  }

  /** Lueur, étoile ou nez : centré sur (x, y). */
  private light(
    kind: number,
    x: number,
    y: number,
    size: number,
    tint: Vec3,
    power: number,
    z = AIR,
    turn = 0,
  ) {
    const [cos, sin] = [Math.cos(turn) * size, Math.sin(turn) * size];
    this.quad(
      x + sin / 2,
      y - cos / 2,
      z,
      [cos, sin, -sin, cos],
      [...tint, 0],
      [0, 0, 0],
      kind,
      power,
      1,
      0,
    );
  }

  /** Lanière entre deux points ; `sag` : combien elle pend au milieu. */
  private rein(a: Point, b: Point, k: number, power: number, sag: number) {
    const n = sag > 0.1 ? 4 : 2;
    const point = (i: number) => {
      const u = i / n;
      return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - sag * k * 4 * u * (1 - u)] as const;
    };
    for (let i = 0; i < n; i++) {
      const [x0, y0] = point(i);
      const [x1, y1] = point(i + 1);
      const [dx, dy] = [x1 - x0, y1 - y0];
      const w = (0.075 * k) / Math.hypot(dx, dy);
      this.quad(
        x0,
        y0,
        AIR,
        [dy * w, -dx * w, dx, dy],
        [...LEATHER, 0],
        [0, 0, 0],
        REIN,
        power,
        1,
        0,
      );
    }
  }

  private quad(
    x: number,
    y: number,
    z: number,
    axes: readonly [number, number, number, number],
    cell: Cell | readonly [number, number, number, number],
    next: Vec3,
    kind: number,
    opacity: number,
    light: number,
    warm: number,
  ) {
    if (this.count >= MAX) return;
    (this.buffer.array as Float32Array).set(
      [x, y, z, ...axes, ...cell, ...next, kind, opacity * this.fade, light, warm],
      this.count++ * STRIDE,
    );
  }
}

/** Point du dessin (mètres, avant agrandissement) reporté sur le vol, avec la pente. */
function offset(spot: Spot, x: number, y: number, k: number): Spot {
  const [cos, sin] = [Math.cos(spot.angle) * k, Math.sin(spot.angle) * k];
  return { x: spot.x + cos * x - sin * y, y: spot.y + sin * x + cos * y, angle: spot.angle };
}
