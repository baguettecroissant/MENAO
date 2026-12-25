import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoToneMapping,
  RedFormat,
  SRGBColorSpace,
  Texture,
  WebGLRenderer,
} from "three";
import { LOGO_SYMBOL } from "@/components/brand/logo-paths";
import { createPace, RATIOS } from "../../pro-landing/pace";
import {
  inflate,
  loadScreen,
  Spring,
  START,
  type Player,
  type PlayerOptions,
} from "./player-tools";
import cars from "./assets/cars.avif";
import carsMask from "./assets/cars-mask.avif";
import tallDay from "./assets/tall-day.avif";
import tallDusk from "./assets/tall-dusk.avif";
import tallMask from "./assets/tall-mask.avif";
import tallNight from "./assets/tall-night.avif";
import tallPeople from "./assets/tall-people.avif";
import tallPeopleMask from "./assets/tall-people-mask.avif";
import tallShade from "./assets/tall-shade.avif";
import wideDay from "./assets/wide-day.avif";
import wideDusk from "./assets/wide-dusk.avif";
import wideMask from "./assets/wide-mask.avif";
import wideNight from "./assets/wide-night.avif";
import widePeople from "./assets/wide-people.avif";
import widePeopleMask from "./assets/wide-people-mask.avif";
import wideShade from "./assets/wide-shade.avif";
import { City, type CityAssets } from "./city";
import { TALL, WIDE } from "./plates-data";
import { isChristmas } from "./season";
import { beatAt, isTall, lensOf, smooth } from "./stage";
import type { CityStory } from "./story";

const FILES = {
  tall: {
    set: TALL,
    images: [tallDay, tallDusk, tallNight, tallMask, tallShade],
    people: [tallPeople, tallPeopleMask],
    depth: () => new URL("./assets/tall-depth.bin", import.meta.url),
  },
  wide: {
    set: WIDE,
    images: [wideDay, wideDusk, wideNight, wideMask, wideShade],
    people: [widePeople, widePeopleMask],
    depth: () => new URL("./assets/wide-depth.bin", import.meta.url),
  },
};

/** Image chargée hors du fil principal ; `gray` : un seul canal (opacité, ombre). */
async function loadImage(url: string, gray: boolean): Promise<Texture> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url);
  const bitmap = await createImageBitmap(await response.blob(), {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
  const texture = new Texture(bitmap);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter = LinearFilter;
  if (gray) texture.format = RedFormat;
  texture.needsUpdate = true;
  return texture;
}
/** Petites silhouettes, vues en réduction : des tailles intermédiaires évitent qu'elles scintillent. */
async function loadPeople(url: string, gray: boolean) {
  const texture = await loadImage(url, gray);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}

async function loadCity(tall: boolean): Promise<CityAssets> {
  const { set, images, people: crowd, depth } = FILES[tall ? "tall" : "wide"];
  const [bytes, ...textures] = await Promise.all([
    inflate(depth()),
    ...images.map((image, i) => loadImage(image.src, i > 2)),
    loadImage(cars.src, false),
    loadImage(carsMask.src, true),
    ...crowd.map((image, i) => loadPeople(image.src, i > 0)),
  ]);
  if (!bytes) throw new Error("distances");
  // Deux octets par sommet, rangés par poids, en différences successives.
  const n = bytes.length / 2;
  const inverse = new Uint16Array(n);
  let value = 0;
  for (let i = 0; i < n; i++) {
    value = (value + bytes[i]! + bytes[n + i]! * 256) & 65535;
    inverse[i] = value;
  }
  const [day, dusk, night, mask, shade, car, carMask, people, peopleMask] = textures as [
    Texture,
    Texture,
    Texture,
    Texture,
    Texture,
    Texture,
    Texture,
    Texture,
    Texture,
  ];
  return {
    set,
    tall,
    day,
    dusk,
    night,
    mask,
    shade,
    depth: inverse,
    cars: car,
    carsMask: carMask,
    people,
    peopleMask,
  };
}
const texturesOf = (a: CityAssets) => [
  a.day,
  a.dusk,
  a.night,
  a.mask,
  a.shade,
  a.cars,
  a.carsMask,
  a.people,
  a.peopleMask,
];
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Lecteur de la grande ville (F-348) : chargé après le premier affichage, il suit le défilement.
 * Résolution adaptée à la carte graphique, 60 images par seconde au plus, arrêt complet hors de
 * l'écran ; composition large ou haute selon la forme de l'écran.
 */
export function startCity(options: PlayerOptions, tale: CityStory): Player {
  const { host } = options;
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 block size-full";
  let stopped = false;
  let running = true;
  let raf = 0;
  let cleanup = () => {};

  const clear = () => {
    cleanup();
    cleanup = () => {};
    canvas.remove();
  };
  const fail = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    void Promise.resolve(options.onFail()).finally(clear);
  };
  function stop() {
    stopped = true;
    cancelAnimationFrame(raf);
    clear();
  }

  async function load() {
    const touch = matchMedia("(pointer: coarse)").matches;
    const renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      // Rendu logiciel : trop lent, on garde les images fixes.
      failIfMajorPerformanceCaveat: true,
    });
    cleanup = () => {
      renderer.dispose();
      renderer.forceContextLoss();
    };
    renderer.toneMapping = NoToneMapping;

    const size = { w: Math.max(1, host.clientWidth), h: Math.max(1, host.clientHeight) };
    let tall = isTall(size.w, size.h);
    const [assets, first] = await Promise.all([
      loadCity(tall),
      loadScreen(options.screens[0]!),
      document.fonts.ready,
    ]);
    if (stopped) return;

    const font = getComputedStyle(host).fontFamily;
    // Les autres écrans arrivent après la première image.
    const screens: Texture[] = options.screens.map(() => first);
    const live = await tale.live();
    if (stopped) return live.stop();
    let stamp = -1;
    const typed = new CanvasTexture(live.canvas);
    typed.colorSpace = SRGBColorSpace;
    typed.anisotropy = 8;
    screens[0] = typed;
    cleanup = () => {
      live.stop();
      renderer.dispose();
      renderer.forceContextLoss();
    };
    /** Envoie les images à la carte graphique une par une, sans bloquer le défilement. */
    const build = async (loaded: CityAssets) => {
      for (const texture of texturesOf(loaded)) {
        renderer.initTexture(texture);
        await frame();
      }
      const built = new City(loaded, {
        logo: LOGO_SYMBOL,
        cards: options.cards,
        font,
        flow: tale.flow,
      });
      built.phone.setScreens(screens);
      return built;
    };
    let current = assets;
    let city = await build(assets);
    if (stopped) return;
    /** Le Père Noël, une fois arrivé : il suit la ville quand l'écran tourne. */
    let welcome: ((to: City) => Promise<void>) | undefined;
    const guests: Texture[] = [];
    const invite = async () => {
      const { Santa, SANTA_FILES } = await import("./santa");
      guests.push(...(await Promise.all(SANTA_FILES.map((url, i) => loadPeople(url, i > 0)))));
      if (stopped) return guests.forEach((texture) => texture.dispose());
      for (const texture of guests) {
        renderer.initTexture(texture);
        await frame();
      }
      if (stopped) return;
      welcome = (to) => to.welcome(renderer, (hour) => new Santa(guests[0]!, guests[1]!, hour));
      await welcome(city);
    };

    /** Temps forts, avec le bas de chaque texte tel qu'il est affiché. */
    let beats = tale.beats(tall);
    const place = () => {
      const floors = options.floors?.() ?? [];
      beats = tale.beats(tall).map((beat, k) => {
        const floor = floors[k] ?? 0;
        if (!beat.fly) return { ...beat, floor };
        if (!tall) return { ...beat, words: floor };
        // En vol sur un écran étroit : juste sous le texte, quelle que soit la hauteur de l'écran.
        return floor ? { ...beat, py: floor / size.h + 0.028 + beat.ph / 2 } : beat;
      });
    };
    place();
    const budget = touch ? 2.6e6 : 5.2e6;
    let level = 0;
    const resize = () => {
      size.w = Math.max(1, host.clientWidth);
      size.h = Math.max(1, host.clientHeight);
      const limit = Math.min(devicePixelRatio || 1, Math.sqrt(budget / (size.w * size.h)));
      renderer.setPixelRatio(Math.min(limit, RATIOS[level]!));
      renderer.setSize(size.w, size.h, false);
      place();
    };

    // La scène remplace l'image d'attente sans bouger, puis la caméra glisse jusqu'à sa place.
    const poster = options.poster();
    let time = START;
    let shown = 0;
    let p = options.progress() ?? 0;
    const pointer = { x: 0, y: 0, dx: 0, dy: 0 };
    const springs = tale.cardsAt.map(() => new Spring());

    /** Une image du récit ; dt en secondes. */
    const draw = (dt: number) => {
      const target = options.progress() ?? p;
      time += dt;
      shown += dt;
      p += (target - p) * (1 - Math.exp(-dt / 0.13));
      const beat = beatAt(beats, p);
      const cards = tale.cardsAt.map((at, k) =>
        springs[k]!.to(Math.abs(p - at) < 0.17 ? 1 : 0, dt),
      );
      if (live.stamp() !== stamp) {
        stamp = live.stamp();
        typed.needsUpdate = true;
      }
      city.answer(tale.answer(), time, dt);
      const left = (1 - smooth((shown - 0.7) / 1.8)) * (1 - smooth(p * 3));
      // À l'arrivée, les repères surgissent un par un sur les toits.
      beat.pins *= Math.min(1, shown / 3);
      beat.text = beats[Math.round(p)]?.floor;
      beat.words = beats[Math.round(p)]?.words;
      pointer.dx += (pointer.x - pointer.dx) * (1 - Math.exp(-dt / 0.35));
      pointer.dy += (pointer.y - pointer.dy) * (1 - Math.exp(-dt / 0.35));
      const drift = Math.sin((time - START) * 0.16) * (tall ? 0.8 : 1.3);
      city.play(
        beat,
        cards,
        time,
        size.w,
        size.h,
        tall,
        drift + pointer.dx * 1.9,
        -pointer.dy * 0.8,
        left > 0 ? { lens: lensOf(poster, size.w, size.h), left } : undefined,
      );
      city.render(renderer);
    };

    resize();
    draw(0);
    await city.compile(renderer);
    if (stopped) return;
    draw(0);
    host.append(canvas);
    options.onReady();

    // ── Suivi : souris, taille, qualité ──
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = (event.clientX / innerWidth) * 2 - 1;
      pointer.y = (event.clientY / innerHeight) * 2 - 1;
    };
    addEventListener("pointermove", move, { passive: true });
    let swapping = false;
    /** L'écran a tourné : on prépare l'autre composition, puis on l'échange d'un coup. */
    const swap = async () => {
      const wanted = isTall(size.w, size.h);
      if (swapping || wanted === tall) return;
      swapping = true;
      const loaded = await loadCity(wanted);
      const next = stopped ? null : await build(loaded);
      if (next) await welcome?.(next);
      swapping = false;
      if (!next || stopped) return;
      const [old, used] = [city, current];
      [city, current, tall] = [next, loaded, wanted];
      place();
      old.dispose();
      for (const texture of texturesOf(used)) texture.dispose();
      draw(0);
      void swap();
    };
    const observer = new ResizeObserver(() => {
      if (host.clientWidth !== size.w || host.clientHeight !== size.h) {
        resize();
        draw(0);
        swap().catch(fail);
      }
    });
    observer.observe(host);
    const lost = (event: Event) => {
      event.preventDefault();
      canvas.remove();
      fail();
    };
    canvas.addEventListener("webglcontextlost", lost);

    let last = performance.now();
    const pace = createPace();
    let finer = 0;
    const loop = (now: number) => {
      if (stopped || !running) return;
      raf = requestAnimationFrame(loop);
      const dt = (now - last) / 1000;
      // Écrans à 120 Hz : 60 images par seconde suffisent.
      if (dt < 1 / 75) return;
      last = now;
      if (options.progress() === null) return;
      draw(Math.min(dt, 1 / 20));
      // Images trop lentes de façon durable : un cran de résolution en moins, puis images fixes.
      const change = pace(dt);
      if (!change) return;
      if (change < -2) return fail();
      if (change > 0) level = finer;
      else {
        const ratio = renderer.getPixelRatio();
        const next = RATIOS.findIndex((r) => r < ratio - 0.05);
        if (next < 0) {
          if (change < -1) fail();
          return;
        }
        finer = level;
        level = next;
      }
      // Changer de taille vide l'image : elle est redessinée aussitôt, sinon la page clignote.
      resize();
      draw(0);
    };
    resume = () => {
      if (stopped) return;
      running = true;
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    };
    if (running) resume();

    cleanup = () => {
      removeEventListener("pointermove", move);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      live.stop();
      city.dispose();
      for (const texture of [...texturesOf(current), ...screens, ...guests]) texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };

    await Promise.all(
      options.screens.map(async (url, i) => {
        if (i === 0) return;
        const texture = await loadScreen(url);
        if (stopped) return texture.dispose();
        renderer.initTexture(texture);
        screens[i] = texture;
      }),
    );
    // Il manque à l'appel ? La ville se passe de lui.
    if (!stopped && isChristmas(new Date())) invite().catch(() => {});
  }

  let resume = () => {
    running = true;
  };
  load().catch(fail);

  return {
    pause: () => {
      running = false;
      cancelAnimationFrame(raf);
    },
    resume: () => resume(),
    stop,
  };
}
