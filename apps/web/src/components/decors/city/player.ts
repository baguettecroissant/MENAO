import { CanvasTexture, NoToneMapping, Vector2, WebGLRenderer, type Texture } from "three";
import { LOGO_SYMBOL } from "@/components/brand/logo-paths";
import { createPace, LIGHT, RATIOS } from "../../pro-landing/pace";
import { FADE } from "../life";
import type { Reader } from "../pixels";
import { City, type CityAssets } from "./city";
import { openKit, type Kit, type Part } from "./kit";
import { fineness, Spring, START, type Player, type PlayerOptions } from "./player-tools";
import { isTall } from "./posters";
import { isChristmas } from "./season";
import { beatAt, lensOf, smooth } from "./stage";
import type { CityStory } from "./story";
import { send } from "./textures";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
/** Le soir tombe en douceur s'il arrive après nous, en secondes. */
const NIGHTFALL = 0.9;

/**
 * Lecteur de la grande ville (F-348) : chargé après le premier affichage, il suit le défilement.
 * Résolution adaptée à la carte graphique, 60 images par seconde au plus, arrêt complet hors de
 * l'écran ; composition large ou haute selon la forme de l'écran.
 *
 * Il se prépare sans bloquer la page et ne garde en mémoire que ce que la carte graphique dessine
 * (F-375, ADR 0545) : le matin d'abord, puis le soir et les autres écrans, enfin l'invité de Noël.
 */
export function startCity(options: PlayerOptions, tale: CityStory): Player {
  const { host, light = false } = options;
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 block size-full";
  let stopped = false;
  let running = true;
  let raf = 0;
  let cleanup = () => {};
  const readers = new Set<Reader>([options.kit.reader]);

  const clear = () => {
    for (const reader of readers) reader.close();
    cleanup();
    cleanup = () => {};
    canvas.remove();
  };
  const fail = (lost = false) => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    if (lost) canvas.remove();
    void Promise.resolve(options.onFail(lost)).finally(clear);
  };
  function stop() {
    stopped = true;
    cancelAnimationFrame(raf);
    clear();
  }

  async function load() {
    const renderer = new WebGLRenderer({
      canvas,
      antialias: !light,
      powerPreference: "high-performance",
      // Rendu logiciel : trop lent, on garde les images fixes.
      failIfMajorPerformanceCaveat: true,
    });
    // Cette vérification fige la page le temps de tout préparer : pour nous seulement.
    renderer.debug.checkShaderErrors = process.env.NODE_ENV === "development";
    renderer.toneMapping = NoToneMapping;
    const lost = (event: Event) => {
      event.preventDefault();
      fail(true);
    };
    canvas.addEventListener("webglcontextlost", lost);
    const release = () => {
      canvas.removeEventListener("webglcontextlost", lost);
      renderer.dispose();
      renderer.forceContextLoss();
    };
    cleanup = release;

    /** Images d'une composition, envoyées l'une après l'autre dès qu'elles sont prêtes. */
    const dress = async ({ first, depth, tall }: Kit): Promise<CityAssets> => {
      const parts = await Promise.all(
        Object.entries(first).map(async ([name, image]) => {
          const pixels = await image;
          if (stopped) throw new Error("arrêt");
          return [name, send(renderer, pixels, name.startsWith("people"))] as const;
        }),
      );
      return { ...(Object.fromEntries(parts) as Record<Part, Texture>), depth: await depth, tall };
    };
    const darken = async (from: Kit, to: City) => {
      const [dusk, night] = await from.evening();
      if (!stopped) to.evening(send(renderer, dusk), send(renderer, night));
    };

    const size = { w: Math.max(1, host.clientWidth), h: Math.max(1, host.clientHeight) };
    let tall = options.kit.tall;
    const [assets, screen] = await Promise.all([
      dress(options.kit),
      options.screen,
      document.fonts.ready,
    ]);
    const live = await tale.live(screen.height);
    if (stopped) return live.stop();
    cleanup = () => {
      live.stop();
      release();
    };
    // Les autres écrans arrivent après la première image.
    const first = send(renderer, screen, true);
    const screens: Texture[] = options.screens.map(() => first);
    /** Ce qui s'écrit dans la recherche : seul le morceau d'écran redessiné repart. */
    const patches = new Map<HTMLCanvasElement, CanvasTexture>();
    const spot = new Vector2();
    const type = () => {
      for (const { canvas: piece, x, y } of live.fresh()) {
        if (!patches.has(piece)) patches.set(piece, new CanvasTexture(piece));
        renderer.copyTextureToTexture(patches.get(piece)!, first, null, spot.set(x, y));
      }
    };
    const font = getComputedStyle(host).fontFamily;
    const build = (loaded: CityAssets) => {
      const built = new City(loaded, {
        logo: LOGO_SYMBOL,
        cards: options.cards,
        font,
        flow: tale.flow,
      });
      built.phone.setScreens(screens);
      return built;
    };
    let city = build(assets);
    let others: Promise<unknown> | undefined;
    /** Le soir et les autres écrans : après la première image, sauf si le récit les montre déjà. */
    const rest = () =>
      (others ??= Promise.all([
        darken(options.kit, city),
        ...options.screens.map(async (url, i) => {
          if (i === 0) return;
          const pixels = await options.kit.reader.read(url, { height: screen.height });
          if (!stopped) screens[i] = send(renderer, pixels, true);
        }),
      ]));
    /** Part de la nuit déjà permise : elle attend ses images. */
    let dark = 0;
    /** Le Père Noël, une fois arrivé : il suit la ville quand l'écran tourne. */
    let welcome: ((to: City) => Promise<void>) | undefined;
    const guests: Texture[] = [];

    /** Temps forts, avec le bas de chaque texte tel qu'il est affiché. */
    let beats = tale.beats(tall);
    const place = () => {
      const floors = options.floors?.() ?? [];
      beats = tale.beats(tall).map((beat, k) => {
        const floor = floors[k] ?? 0;
        if (!beat.fly) return { ...beat, floor };
        if (!tall) {
          // Fenêtre peu large : il s'écarte, sa carte ne touche jamais le texte voisin.
          const edge = Math.max(0.2, Math.min(0.3, 0.545 - (0.51 * beat.ph * size.h) / size.w));
          return { ...beat, floor: 0, words: floor, px: beat.side > 0 ? edge : 1 - edge };
        }
        // En vol sur un écran étroit : juste sous le texte, quelle que soit la hauteur de l'écran.
        const py = floor ? floor / size.h + 0.028 + beat.ph / 2 : beat.py;
        return { ...beat, floor: 0, py };
      });
    };
    let level = light ? LIGHT : 0;
    const resize = () => {
      size.w = Math.max(1, host.clientWidth);
      size.h = Math.max(1, host.clientHeight);
      const ratio = Math.min(fineness(size.w, size.h), RATIOS[level]!);
      renderer.setDrawingBufferSize(size.w, size.h, ratio);
      place();
    };

    // La scène remplace l'image d'attente sans bouger, puis la caméra glisse jusqu'à sa place.
    const poster = options.poster();
    let time = START;
    let shown = 0;
    let p = options.at();
    /** Dernier mouvement de la page. */
    let stirred = START;
    const pointer = { x: 0, y: 0, dx: 0, dy: 0 };
    const springs = tale.cardsAt.map(() => new Spring());

    /** Un instant du récit ; dt en secondes. */
    const play = (dt: number) => {
      const target = shown < FADE ? p : (options.progress() ?? p);
      time += dt;
      shown += dt;
      if (Math.abs(target - p) > 0.002) stirred = time;
      p += (target - p) * (1 - Math.exp(-dt / 0.13));
      const beat = beatAt(beats, p);
      const cards = tale.cardsAt.map((at, k) =>
        springs[k]!.to(Math.abs(p - at) < 0.17 ? 1 : 0, dt),
      );
      if (city.hasEvening) dark = Math.min(1, dark + dt / NIGHTFALL);
      beat.hour = Math.min(beat.hour, dark);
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
    };
    const draw = (dt: number) => {
      type();
      play(dt);
      city.render(renderer);
    };

    // Tout se prépare à côté de la page, puis la première image se dessine, un plan à la fois.
    resize();
    play(0);
    await city.compile(renderer);
    if (stopped) return;
    await city.warm(renderer, frame);
    if (stopped) return;
    if (options.at()) {
      await rest();
      if (stopped) return;
      dark = 1;
    }
    p = options.at();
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
      const kit = openKit(wanted);
      readers.add(kit.reader);
      const next = build(await dress(kit));
      await darken(kit, next);
      await welcome?.(next);
      kit.reader.close();
      readers.delete(kit.reader);
      swapping = false;
      if (stopped) return;
      const old = city;
      [city, tall] = [next, wanted];
      place();
      old.dispose();
      draw(0);
      void swap();
    };
    const observer = new ResizeObserver(() => {
      if (host.clientWidth !== size.w || host.clientHeight !== size.h) {
        resize();
        draw(0);
        swap().catch(() => fail());
      }
    });
    observer.observe(host);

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
      live.stop();
      city.dispose();
      for (const texture of [...screens, ...guests, ...patches.values()]) texture.dispose();
      release();
    };

    // ── Le reste, dans l'ordre où l'on en aura besoin ──
    await rest();
    const { reader } = options.kit;
    /** Page arrêtée depuis un instant, ville à l'écran. */
    const calm = async () => {
      while (!stopped && (!running || time - stirred < 0.5)) await delay(120);
    };
    /** Le Père Noël s'invite quand tout est calme ; il manque à l'appel ? La ville se passe de lui. */
    const invite = async () => {
      const { Santa, SANTA_FILES } = await import("./santa");
      const images = await Promise.all(
        SANTA_FILES.map((url, i) => reader.read(url, { gray: i > 0 })),
      );
      for (const pixels of images) {
        await calm();
        if (stopped) return;
        guests.push(send(renderer, pixels, true));
      }
      welcome = (to) => to.welcome(renderer, (hour) => new Santa(guests[0]!, guests[1]!, hour));
      await welcome(city);
    };
    if (!light && isChristmas(new Date())) await invite().catch(() => {});
    reader.close();
  }

  let resume = () => {
    running = true;
  };
  load().catch(() => fail());

  return {
    pause: () => {
      running = false;
      cancelAnimationFrame(raf);
    },
    resume: () => resume(),
    stop,
  };
}
