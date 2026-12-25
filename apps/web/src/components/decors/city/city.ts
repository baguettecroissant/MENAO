import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  LinearFilter,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Euler,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
  type Object3D,
  type WebGLRenderer,
} from "three";
import { Card, type CardSpec } from "./cards";
import { Crowd, type CrowdAssets } from "./crowd";
import { CityPhone, finish, type Light } from "./phone";
import type { PlateSet } from "./plates";
import { TALL, WIDE } from "./plates-data";
import type { Santa } from "./santa";
import {
  CAR_FRAGMENT,
  CAR_VERTEX,
  GULL_FRAGMENT,
  GULL_VERTEX,
  LINK_FRAGMENT,
  LINK_VERTEX,
  PLATE_FRAGMENT,
  PLATE_VERTEX,
  SKY_FRAGMENT,
  SKY_VERTEX,
} from "./shaders";
import { lensBetween, lensFor, pose, TALLNESS, VIEW, type Beat, type Lens } from "./stage";
import type { Flow } from "./story";

/** Ciel de chaque heure : hauteur en degrés au-dessus de l'horizon, puis la couleur. */
const SKIES: readonly (readonly [number, number, number, number])[][] = [
  [
    [0, 200, 221, 238],
    [1.3, 166, 204, 237],
    [2.8, 112, 170, 228],
    [4.8, 58, 124, 210],
    [8, 38, 98, 196],
    [14, 28, 80, 180],
    [30, 20, 60, 152],
  ],
  [
    [0, 255, 200, 142],
    [1.4, 248, 170, 126],
    [2.8, 218, 130, 126],
    [4.6, 168, 108, 134],
    [7.5, 98, 84, 142],
    [11.5, 52, 66, 134],
    [18, 30, 52, 118],
    [30, 18, 34, 88],
  ],
  [
    [0, 58, 70, 118],
    [1.5, 44, 60, 116],
    [4, 26, 44, 100],
    [8, 14, 28, 78],
    [14, 8, 18, 58],
    [30, 5, 11, 40],
  ],
];
/** Lumière des objets en vraie 3D, aux mêmes heures : ciel haut, horizon, sol, soleil et sa direction, voile du texte. */
const LIGHTS = [
  {
    high: [0.2, 0.42, 0.8],
    low: [0.86, 0.92, 0.98],
    floor: [0.56, 0.52, 0.47],
    sun: [0.95, 0.88, 0.76],
    dir: [0.66, 0.46, 0.6],
    deep: [0.07, 0.22, 0.52],
    gull: [0.97, 0.98, 1],
  },
  {
    high: [0.24, 0.23, 0.48],
    low: [0.98, 0.68, 0.54],
    floor: [0.36, 0.26, 0.29],
    sun: [1, 0.55, 0.27],
    dir: [-0.8, 0.23, 0.55],
    deep: [0.13, 0.12, 0.34],
    gull: [0.96, 0.78, 0.74],
  },
  {
    high: [0.05, 0.09, 0.24],
    low: [0.17, 0.23, 0.44],
    floor: [0.34, 0.25, 0.17],
    sun: [0.1, 0.12, 0.2],
    dir: [-0.3, 0.7, 0.6],
    deep: [0.03, 0.06, 0.2],
    gull: [0.34, 0.4, 0.58],
  },
] as const;

export type CityAssets = CrowdAssets & {
  /** Composition resserrée des écrans étroits. */
  tall: boolean;
  day: Texture;
  mask: Texture;
  shade: Texture;
  depth: Uint16Array;
  cars: Texture;
  carsMask: Texture;
};
export type CityOptions = {
  logo: { roof: string; smile: string };
  cards: readonly CardSpec[];
  font: string;
  flow: (screen: number) => Flow;
};
/** Voitures dans la planche : une colonne par modèle, vers la droite puis vers la gauche. */
const MODELS = 6;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const step = (a: number, b: number, t: number) => {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const pop = (t: number) => {
  const u = clamp(t) - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
};
type Uniforms = Record<string, IUniform>;

/**
 * La grande ville de l'Espace Pro (F-348) : cinq plans calculés d'avance, remis dans l'espace, et
 * devant eux un téléphone, des repères et des mouettes en vraie 3D. Unité : le mètre.
 */
export class City {
  camera = new PerspectiveCamera();
  phone: CityPhone;
  cards: Card[];
  size = new Vector2(1, 1);
  private back = new Scene();
  private middle = new Scene();
  private front = new Scene();
  private uHour = { value: new Vector2() };
  private uTime = { value: 0 };
  private uSide = { value: 0 };
  private uMiddle = { value: 0 };
  private uDeep = { value: new Vector3() };
  private uGull = { value: new Vector3() };
  private uLens = { value: new Vector4() };
  private light: Light = {
    uHigh: { value: new Vector3() },
    uLow: { value: new Vector3() },
    uFloor: { value: new Vector3() },
    uSunDir: { value: new Vector3() },
    uSunTint: { value: new Vector3() },
    uLight: { value: 1 },
  };
  private shadows: Vector2[] = [];
  private pins: { group: Group; x: number; y: number; z: number; at: number }[] = [];
  private link = {
    uHeads: { value: new Array<number>(14).fill(-1) },
    uBack: { value: 0 },
    uEnd: { value: new Vector3() },
    uTint: { value: new Vector3() },
  };
  private tools = { v: new Vector3(), q0: new Quaternion(), q1: new Quaternion(), e: new Euler() };
  private set: PlateSet;
  /** Images du soir et de la nuit : celles du jour, en attendant. */
  private uDusk: IUniform<Texture>;
  private uNight: IUniform<Texture>;
  hasEvening = false;
  private crowd: Crowd;
  private santa: Santa | null = null;
  private flow: CityOptions["flow"];
  /** Images à elle, rendues avec elle. */
  private owned: Texture[];
  /** Toits qui répondent à la recherche, et depuis quand. */
  private asked = -1;
  private since = 0;
  private chosen: number[] = [];
  private power: number[] = [];

  constructor(assets: CityAssets, options: CityOptions) {
    const set = assets.tall ? TALL : WIDE;
    this.set = set;
    this.uDusk = { value: assets.day };
    this.uNight = { value: assets.day };
    this.owned = Object.values(assets).filter((one) => one instanceof Texture);
    this.flow = options.flow;
    const veil: Uniforms = {
      uSize: { value: this.size },
      uSide: this.uSide,
      uMiddle: this.uMiddle,
      uDeep: this.uDeep,
    };
    const shared: Uniforms = { ...veil, uHour: this.uHour, uTime: this.uTime };
    const dome = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: { ...shared, uSky: { value: skies() }, uLens: this.uLens },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        depthTest: false,
        depthWrite: false,
      }),
    );
    dome.frustumCulled = false;
    this.back.add(dome);

    const eye = { value: new Vector3(VIEW.x, VIEW.y, VIEW.z) };
    let from = 0;
    /** Plan des palmiers et des chaises bleues. */
    let scenery: Uniforms = {};
    set.plates.forEach((plate, i) => {
      const count = (plate.cols + 1) * (plate.rows + 1);
      const g = grid(plate.cols, plate.rows, assets.depth.subarray(from, from + count));
      from += count;
      const objects = plate.name === "objets";
      const facades = plate.name === "facades";
      const shadow = new Vector2();
      this.shadows.push(shadow);
      const band = ([a, b]: readonly [number, number]) => ({
        value: new Vector4(0, a / set.shade.height, 1, b / set.shade.height),
      });
      const place: Uniforms = {
        uAlpha: { value: assets.mask },
        uAtlas: {
          value: new Vector4(
            0,
            plate.at / set.atlas,
            1,
            (plate.at + plate.bottom - plate.top) / set.atlas,
          ),
        },
        uArea: {
          value: new Vector4(
            -set.cx / set.focal,
            (plate.top - set.cy) / set.focal,
            (set.width - set.cx) / set.focal,
            (plate.bottom - set.cy) / set.focal,
          ),
        },
        uEye: eye,
      };
      if (objects) scenery = place;
      const mesh = new Mesh(
        g,
        new ShaderMaterial({
          uniforms: {
            ...shared,
            ...place,
            uDay: { value: assets.day },
            uDusk: this.uDusk,
            uNight: this.uNight,
            uShade: { value: assets.shade },
            uShadeDay: band(objects ? set.shade.objectsDay : set.shade.facadesDay),
            uShadeNight: band(set.shade.facadesNight),
            uShadow: { value: shadow },
            uTexel: { value: new Vector2(1 / set.width, 1 / set.atlas) },
            uRange: { value: new Vector2(...plate.range) },
            uSway: { value: objects ? 1 : 0 },
            uSea: { value: facades ? 1 : 0 },
          },
          vertexShader: PLATE_VERTEX,
          fragmentShader: PLATE_FRAGMENT,
          transparent: true,
          depthWrite: false,
          depthTest: objects,
          side: DoubleSide,
        }),
      );
      mesh.frustumCulled = false;
      mesh.renderOrder = i + 1;
      (objects ? this.front : this.back).add(mesh);
    });
    this.back.add(this.traffic(assets, shared));
    this.crowd = new Crowd(assets, shared, scenery, assets.tall);
    this.back.add(this.crowd.back);
    this.front.add(this.crowd.front);

    this.phone = new CityPhone(this.light, options.logo);
    this.middle.add(this.phone.group);
    const paper = finish(this.light, "#ffffff", 0.9, 0);
    this.cards = options.cards.map((spec) => new Card(spec, paper, options.font));
    for (const card of this.cards) this.phone.group.add(card.group);
    this.markers(set.pins, veil);
    this.front.add(this.gulls(veil));
  }

  private traffic(assets: CityAssets, shared: Uniforms) {
    const lanes: number[] = [];
    const models: number[] = [];
    let k = 0;
    // Quatre voies : deux dans chaque sens, comme sur une vraie promenade.
    for (const [offset, dir, speed, n] of [
      [-4.9, -1, 8.6, 6],
      [-7.9, -1, 7.4, 5],
      [-11.1, 1, 7.8, 5],
      [-13.6, 1, 8.8, 6],
    ] as const) {
      for (let i = 0; i < n; i++, k++) {
        const model = (k * 7 + i * 3) % MODELS;
        lanes.push(
          offset,
          dir,
          speed,
          -122 + (244 * (i + 0.62 * Math.abs(Math.sin(k * 12.9)))) / n,
        );
        models.push(model + (dir > 0 ? 0 : MODELS));
      }
    }
    const g = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position!);
    g.setAttribute("uv", quad.attributes.uv!);
    g.setAttribute("lane", new InstancedBufferAttribute(new Float32Array(lanes), 4));
    g.setAttribute("car", new InstancedBufferAttribute(new Float32Array(models), 1));
    const m = new Mesh(
      g,
      new ShaderMaterial({
        uniforms: {
          ...shared,
          uCar: { value: assets.cars },
          uCarAlpha: { value: assets.carsMask },
          uCars: { value: MODELS * 2 },
        },
        vertexShader: CAR_VERTEX,
        fragmentShader: CAR_FRAGMENT,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 10;
    return m;
  }

  /** Repères bleus posés sur les toits, et les messages qui les relient au téléphone. */
  private markers(spots: PlateSet["pins"], veil: Uniforms) {
    const blue = finish(this.light, "#3a5cf0", 0.42, 0);
    const white = finish(this.light, "#ffffff", 0.7, 0);
    // Goutte : pointe en bas, tête ronde.
    const outline = [[0.02, 0], ...arc(0.95, 2.55, -0.62, Math.PI / 2, 18), [0, 3.5]];
    const drop = new LatheGeometry(
      outline.map(([x, y]) => new Vector2(x, y)),
      28,
    );
    const dot = new SphereGeometry(0.4, 20, 12);
    spots.forEach(([x, y, z], i) => {
      const group = new Group();
      const eye = new Mesh(dot, white);
      eye.position.set(0, 2.55, 0.68);
      eye.scale.set(1, 1, 0.8);
      group.add(new Mesh(drop, blue), eye);
      group.position.set(x, y, z);
      this.pins.push({ group, x, y, z, at: i });
      this.middle.add(group);
    });

    const start: number[] = [];
    const info: number[] = [];
    const index: number[] = [];
    const n = 48;
    spots.forEach(([x, y, z], k) => {
      for (let i = 0; i <= n; i++) {
        for (const side of [-1, 1]) {
          start.push(x, y + 3.6, z);
          info.push(i / n, side, k);
        }
        if (i < n) {
          const o = start.length / 3 - 2;
          index.push(o, o + 1, o + 3, o, o + 3, o + 2);
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(start), 3));
    g.setAttribute("info", new BufferAttribute(new Float32Array(info), 3));
    g.setIndex(index);
    const ribbons = new Mesh(
      g,
      new ShaderMaterial({
        uniforms: { ...veil, ...this.link },
        vertexShader: LINK_VERTEX,
        fragmentShader: LINK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    ribbons.frustumCulled = false;
    ribbons.renderOrder = 20;
    this.front.add(ribbons);
  }

  private gulls(veil: Uniforms) {
    const g = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(2, 2);
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position!);
    // Au-dessus des toits, devant le ciel et les collines, et deux au ras de l'eau.
    const flock = [
      [-46, 45, 20, 0.4, -30, 0.17],
      [-30, 41, 16, 3.1, -20, 0.2],
      [44, 43, 22, 4.4, -26, -0.15],
      [72, 47, 18, 1.2, -34, 0.16],
      [-40, 6.5, 15, 5.6, 14, -0.2],
      [30, 7.5, 18, 3.4, 12, 0.18],
    ];
    g.setAttribute(
      "path",
      new InstancedBufferAttribute(
        new Float32Array(flock.flatMap(([x, y, r, a]) => [x!, y!, r!, a!])),
        4,
      ),
    );
    g.setAttribute(
      "air",
      new InstancedBufferAttribute(
        new Float32Array(flock.flatMap(([, , , , z, v]) => [z!, v!])),
        2,
      ),
    );
    const m = new Mesh(
      g,
      new ShaderMaterial({
        uniforms: { ...veil, uTime: this.uTime, uGull: this.uGull },
        vertexShader: GULL_VERTEX,
        fragmentShader: GULL_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 15;
    return m;
  }

  private setHour(h: number) {
    const dusk = step(0.15, 0.65, h);
    const night = step(0.72, 1, h);
    this.uHour.value.set(dusk, night);
    const [a, b, c] = LIGHTS;
    const blend = (key: keyof (typeof LIGHTS)[0], v: Vector3) =>
      v.set(
        ...([0, 1, 2].map((i) => {
          const e = a[key][i as 0] + (b[key][i as 0] - a[key][i as 0]) * dusk;
          return e + (c[key][i as 0] - e) * night;
        }) as [number, number, number]),
      );
    blend("high", this.light.uHigh.value);
    blend("low", this.light.uLow.value);
    blend("floor", this.light.uFloor.value);
    blend("sun", this.light.uSunTint.value);
    blend("dir", this.light.uSunDir.value).normalize();
    blend("deep", this.uDeep.value);
    blend("gull", this.uGull.value);
    this.light.uLight.value = 1 - 0.65 * night;
    return night;
  }

  /**
   * Joue le temps fort `b` à l'instant `t` (secondes), dans une image de w × h pixels d'écran ;
   * `opening` : cadrage de départ, et ce qu'il en reste (1 : entier, 0 : plus rien).
   */
  play(
    b: Beat,
    cardsShown: readonly number[],
    t: number,
    w: number,
    h: number,
    tall: boolean,
    dx: number,
    dy: number,
    opening?: { lens: Lens; left: number },
  ) {
    const { camera, set } = this;
    const settled = lensFor(b, w, h, tall, Math.min(set.cx, set.width - set.cx) / set.focal);
    const lens = opening ? lensBetween(settled, opening.lens, opening.left) : settled;
    camera.position.set(VIEW.x + b.x + dx, VIEW.y + b.lift + dy, VIEW.z - b.dolly);
    camera.updateMatrixWorld(true);
    const near = 12;
    const far = 90000;
    const k = near / lens.f;
    camera.projectionMatrix.makePerspective(
      -lens.cx * k,
      (w - lens.cx) * k,
      lens.cy * k,
      -(h - lens.cy) * k,
      near,
      far,
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.uLens.value.set(lens.cx / w, lens.cy / h, w / lens.f, h / lens.f);

    const night = this.setHour(b.hour);
    this.uTime.value = t;
    this.uSide.value = b.side;
    this.uMiddle.value = tall ? 0 : (1 - Math.min(1, Math.abs(b.side))) * (1 - 0.8 * night);
    const height = tall ? TALLNESS.tall : TALLNESS.wide;
    pose(this.phone.group, camera.position, lens, b, t, height, this.tools);
    const planted = 1 - clamp(b.fly * 2.2);
    this.set.plates.forEach((plate, i) => {
      const own = plate.name === "facades" || plate.name === "objets";
      this.shadows[i]!.set(own ? planted : 0, plate.name === "facades" ? planted : 0);
    });
    this.crowd.play(t, planted);
    this.santa?.play(t, b, settled, tall, planted, night);
    this.phone.show(b.screen);
    this.phone.uniforms.uGlow!.value = 1 - 0.12 * night;

    this.cards.forEach((card, i) => {
      const shown = cardsShown[i] ?? 0;
      const s = b.px > 0.5 || tall ? -1 : 1;
      card.group.position.set(
        s * (tall ? 0.12 : 1.05),
        (tall ? (i === 2 ? -0.42 : 1.55) : i === 0 ? 1.72 : i === 1 ? -1.35 : -2.05) +
          Math.sin(t * 1.1 + i) * 0.05,
        0.62 + 0.5 * shown,
      );
      card.group.rotation.set(0, s * -0.05, s * 0.022);
      card.show(shown * (tall ? 0.86 : 1), 1 - 0.06 * night);
    });
    this.messages(t, b, lens);
  }

  /** La recherche a reconnu un métier : trois toits se lèvent et répondent, les autres s'effacent. */
  answer(n: number, t: number, dt: number) {
    if (n !== this.asked) {
      this.asked = n;
      this.since = t;
      // Un à gauche, deux à droite, ou l'inverse ; jamais derrière le téléphone.
      const sides = [-1, 1].map((side) =>
        this.pins.filter((pin) => pin.x * side > 13).map((pin) => pin.at),
      );
      const [many, few] = n % 2 ? sides : sides.reverse();
      const pick = (list: number[], k: number) => list[(n * 2 + k) % list.length]!;
      this.chosen = n < 0 ? [] : [pick(many!, 0), pick(few!, 1), pick(many!, 1 + (n % 2))];
    }
    this.pins.forEach((_, i) => {
      const target = !this.chosen.length ? 1 : this.chosen.includes(i) ? 1.7 : 0.62;
      this.power[i] =
        (this.power[i] ?? 1) + (target - (this.power[i] ?? 1)) * (1 - Math.exp(-dt / 0.16));
    });
  }

  /** Part d'un repère qui se retire, parce qu'il passerait derrière le texte (0 à 1). */
  private behind({ x, y, z }: { x: number; y: number; z: number }, b: Beat, lens: Lens) {
    if (!b.words) return 0;
    const { position } = this.camera;
    const metre = lens.f / (position.z - z);
    const across = (lens.cx + (x - position.x) * metre) / lens.w;
    const head = lens.cy - (y + 5.5 - position.y) * metre;
    const column = b.side < 0 ? 1 - step(0.42, 0.5, across) : step(0.5, 0.57, across);
    const above = 1 - step(b.words, b.words + 0.06 * lens.h, head);
    return clamp(Math.abs(b.side) * 1.5) * column * above;
  }

  /** Les repères surgissent, puis chacun échange son message avec le téléphone, en boucle. */
  private messages(t: number, b: Beat, lens: Lens) {
    const flow = this.flow(b.screen);
    const loop = 9.5;
    this.pins.forEach((pin, i) => {
      const { group, y, at } = pin;
      const k = pop((b.pins * (this.pins.length + 2) - at) / 1.6) * (1 - this.behind(pin, b, lens));
      const turn = this.chosen.indexOf(i);
      // Un toit qui répond : tout de suite, puis à nouveau toutes les trois secondes.
      const u =
        turn < 0
          ? (((t - at * 0.92) % loop) + loop) % loop
          : (Math.max(0, t - this.since - turn * 0.28) % 3.2) +
            (t > this.since + turn * 0.28 ? 0 : 9);
      const hop = u < 0.5 ? Math.sin((u / 0.5) * Math.PI) * (turn < 0 ? 0.7 : 1.6) : 0;
      group.visible = k > 0.01;
      group.scale.setScalar(Math.max(0.0001, k) * 1.35 * (this.power[i] ?? 1));
      group.position.y = y + 0.3 + hop * k + Math.sin(t * 1.4 + at) * 0.12;
      group.rotation.y = Math.sin(t * 0.8 + at) * 0.2;
      const calm = this.chosen.length > 0 && turn < 0;
      this.link.uHeads.value[i] =
        !calm && k > 0.9 && u > 0.3 && u < 2.3 ? ((u - 0.3) / 2) * 1.45 : -1;
    });
    this.phone.group.getWorldPosition(this.link.uEnd.value);
    this.link.uEnd.value.y += 5 * (1 - b.fly);
    this.link.uBack.value = flow === "quote" ? 1 : 0;
    if (flow === "payments") this.link.uTint.value.set(0.13, 0.78, 0.55);
    else this.link.uTint.value.set(0.3, 0.42, 1);
  }

  /** En décembre, le Père Noël rejoint la ville déjà en place, sans la faire attendre (F-352). */
  async welcome(renderer: WebGLRenderer, make: (hour: IUniform<Vector2>) => Santa) {
    const santa = make(this.uHour);
    await renderer.compileAsync(santa.mesh, this.camera, this.front);
    this.front.add(santa.mesh);
    this.santa = santa;
  }

  render(renderer: WebGLRenderer) {
    renderer.getDrawingBufferSize(this.size);
    renderer.autoClear = false;
    renderer.clear();
    renderer.render(this.back, this.camera);
    renderer.render(this.middle, this.camera);
    renderer.render(this.front, this.camera);
  }
  /** Prépare tous les dessins sans bloquer la page. */
  async compile(renderer: WebGLRenderer) {
    const scenes = [this.back, this.middle, this.front];
    await Promise.all(scenes.map((scene) => renderer.compileAsync(scene, this.camera)));
  }
  /** Premier dessin, un plan à la fois : chacun fait patienter la page un court instant. */
  async warm(renderer: WebGLRenderer, frame: () => Promise<unknown>) {
    for (const card of this.cards) card.show(0.003, 1);
    for (const scene of [this.back, this.middle, this.front]) {
      renderer.render(scene, this.camera);
      await frame();
    }
  }
  /** Le soir et la nuit sont arrivés. */
  evening(dusk: Texture, night: Texture) {
    this.uDusk.value = dusk;
    this.uNight.value = night;
    this.owned.push(dusk, night);
    this.hasEvening = true;
  }
  dispose() {
    for (const scene of [this.back, this.middle, this.front]) {
      scene.traverse((object: Object3D) => {
        const mesh = object as Mesh;
        mesh.geometry?.dispose();
        for (const m of [mesh.material].flat()) m?.dispose();
      });
    }
    for (const texture of this.owned) texture.dispose();
  }
}

/** Maillage d'un plan : coin en haut à gauche en (0, 0), distance inverse à chaque sommet. */
function grid(cols: number, rows: number, inverse: Uint16Array) {
  const uv = new Float32Array((cols + 1) * (rows + 1) * 2);
  const index = new Uint32Array(cols * rows * 6);
  let o = 0;
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= cols; x++) {
      const i = y * (cols + 1) + x;
      uv.set([x / cols, y / rows], i * 2);
      if (x < cols && y < rows) {
        index.set([i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2], o);
        o += 6;
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  g.setAttribute("inverse", new BufferAttribute(inverse, 1, true));
  // Position calculée par la carte graphique ; three.js attend tout de même l'attribut.
  g.setAttribute("position", new BufferAttribute(new Float32Array(uv.length * 1.5), 3));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

function arc(r: number, y: number, from: number, to: number, n: number) {
  return Array.from({ length: n }, (_, i) => {
    const a = from + ((to - from) * i) / (n - 1);
    return [Math.cos(a) * r, y + Math.sin(a) * r];
  });
}

/** Les trois ciels dans une petite image ; plus de détail près de l'horizon. */
function skies() {
  const w = 64;
  const data = new Uint8Array(w * SKIES.length * 4);
  SKIES.forEach((stops, row) => {
    for (let i = 0; i < w; i++) {
      const el = 30 * (i / (w - 1)) ** 2;
      const k = Math.max(
        1,
        stops.findIndex((s) => s[0] >= el),
      );
      const a = stops[k - 1]!;
      const b = stops[k]!;
      const u = clamp((el - a[0]) / (b[0] - a[0]));
      for (let c = 0; c < 3; c++) {
        data[(row * w + i) * 4 + c] = Math.round(a[c + 1]! + (b[c + 1]! - a[c + 1]!) * u);
      }
      data[(row * w + i) * 4 + 3] = 255;
    }
  });
  const t = new DataTexture(data, w, SKIES.length);
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
