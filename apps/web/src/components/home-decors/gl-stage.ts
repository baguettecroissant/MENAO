import { hasGraphics } from "../decors/graphics";
import { createPace, RATIOS } from "../pro-landing/pace";

/** Scène photo de l'accueil, dessinée par la carte graphique : plein écran, WebGL 2, sans bibliothèque. */
export type GlStage = { pause(): void; resume(): void; stop(): void };

export type GlView<Layout> = {
  gl: WebGL2RenderingContext;
  /** Adresse d'un réglage du dessin. */
  u: (name: string) => WebGLUniformLocation | null;
  layout: Layout;
  /** Taille de la scène, en pixels de la page. */
  vw: number;
  vh: number;
};

type Options<Layout> = {
  host: HTMLElement;
  /** Le dessin (GLSL). Reçoit `uView` (taille), `uRatio` (finesse) et `uHigh` (hauteur en points). */
  fragment: string;
  /** Composition pour ces dimensions : la même tant que les photos ne changent pas. */
  layoutFor: (width: number, height: number) => Layout;
  /** Photos d'une composition : nom dans le dessin et adresse. */
  photos: (layout: Layout) => Record<string, string>;
  /** Composition ou dimensions nouvelles. */
  onPlace: (view: GlView<Layout>, changed: boolean) => void;
  /** Une image : `dt` secondes depuis la précédente. */
  onDraw: (view: GlView<Layout>, dt: number) => void;
  onReady: () => void;
  /**
   * Pas de carte graphique, ou trop lente : la page passe aux images fixes. La dernière image de la
   * scène reste à l'écran jusqu'à la fin de la promesse.
   */
  onFail: () => void | Promise<void>;
};

const VERTEX = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

function link(gl: WebGL2RenderingContext, fragment: string) {
  const program = gl.createProgram()!;
  for (const [type, code] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? "");
  return program;
}

export function startGlStage<Layout>(options: Options<Layout>): GlStage {
  const { host } = options;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  const context = hasGraphics()
    ? canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        powerPreference: "high-performance",
      })
    : null;
  if (!context) {
    void options.onFail();
    return { pause() {}, resume() {}, stop() {} };
  }
  const gl = context;
  const program = link(gl, options.fragment);
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  const places = new Map<string, WebGLUniformLocation | null>();
  const view: GlView<Layout> = {
    gl,
    u: (name) => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      return places.get(name)!;
    },
    layout: options.layoutFor(host.clientWidth, host.clientHeight),
    vw: 1,
    vh: 1,
  };

  let textures: WebGLTexture[] = [];
  let ready = false;
  let loading = false;
  let stopped = false;
  let paused = false;
  let frame = 0;
  let last = 0;
  let level = 0;
  let finer = 0;
  const pace = createPace();
  const touch = matchMedia("(pointer: coarse)").matches;

  const texture = async (url: string) => {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(url);
    const image = await createImageBitmap(await answer.blob(), { colorSpaceConversion: "none" });
    const target = gl.createTexture();
    gl.activeTexture(gl.TEXTURE15);
    gl.bindTexture(gl.TEXTURE_2D, target);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    image.close();
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return target;
  };

  const resize = (changed = false) => {
    view.vw = host.clientWidth || 1;
    view.vh = host.clientHeight || 1;
    const budget = Math.sqrt((touch ? 2.4e6 : 4.8e6) / (view.vw * view.vh));
    const ratio = Math.min(devicePixelRatio, RATIOS[level]!, budget);
    canvas.width = Math.round(view.vw * ratio);
    canvas.height = Math.round(view.vh * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(view.u("uView"), view.vw, view.vh);
    gl.uniform1f(view.u("uRatio"), canvas.width / view.vw);
    gl.uniform1f(view.u("uHigh"), canvas.height);
    options.onPlace(view, changed);
    draw(0);
  };
  const draw = (dt: number) => {
    options.onDraw(view, dt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const freeze = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    sizes.disconnect();
  };
  const clear = () => {
    canvas.remove();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  const fail = () => {
    if (stopped) return;
    freeze();
    void Promise.resolve(options.onFail()).finally(clear);
  };
  const loop = (now: number) => {
    if (stopped || paused) return;
    frame = requestAnimationFrame(loop);
    const dt = (now - last) / 1000;
    if (dt < 1 / 75) return;
    last = now;
    draw(Math.min(dt, 1 / 20));
    const change = pace(dt);
    if (!change) return;
    if (change < -2) return fail();
    if (change > 0) level = finer;
    else {
      const next = RATIOS.findIndex((r) => r < canvas.width / view.vw - 0.05);
      if (next < 0) {
        if (change < -1) fail();
        return;
      }
      finer = level;
      level = next;
    }
    resize();
  };

  /** Photos de la composition voulue ; l'ancienne reste affichée en attendant. */
  const load = async () => {
    if (loading) return;
    loading = true;
    const layout = options.layoutFor(host.clientWidth, host.clientHeight);
    const photos = Object.entries(options.photos(layout));
    const fresh = await Promise.all(photos.map(([, url]) => texture(url)));
    loading = false;
    if (stopped) return;
    textures.forEach((old) => gl.deleteTexture(old));
    textures = fresh;
    photos.forEach(([name], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, fresh[unit]!);
      gl.uniform1i(view.u(name), unit);
    });
    view.layout = layout;
    resize(true);
    if (!ready) {
      ready = true;
      host.append(canvas);
      options.onReady();
      if (!paused) stage.resume();
    }
    if (options.layoutFor(host.clientWidth, host.clientHeight) !== layout) void load().catch(fail);
  };
  const sizes = new ResizeObserver(() => {
    if (!ready || (host.clientWidth === view.vw && host.clientHeight === view.vh)) return;
    if (options.layoutFor(host.clientWidth, host.clientHeight) !== view.layout)
      void load().catch(fail);
    else resize();
  });
  sizes.observe(host);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    canvas.remove();
    fail();
  });

  const stage: GlStage = {
    pause() {
      paused = true;
      cancelAnimationFrame(frame);
    },
    resume() {
      paused = false;
      if (stopped || !ready) return;
      last = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(loop);
    },
    stop() {
      freeze();
      clear();
    },
  };
  load().catch(fail);
  return stage;
}

/** Souris suivie avec retard, de -1 à 1 ; au doigt, un léger balancement prend sa place. */
export function watchPointer() {
  const target = { x: 0, y: 0 };
  const now = { x: 0, y: 0 };
  let clock = 0;
  const touch = matchMedia("(pointer: coarse)").matches;
  const move = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    target.x = (event.clientX / innerWidth) * 2 - 1;
    target.y = (event.clientY / innerHeight) * 2 - 1;
  };
  addEventListener("pointermove", move, { passive: true });
  return {
    sway(dt: number) {
      clock += dt;
      const t = 1 - Math.exp(-dt * 3);
      now.x += (target.x - now.x) * t;
      now.y += (target.y - now.y) * t;
      return {
        x: now.x + Math.sin(clock * 0.33) * (touch ? 0.7 : 0.25),
        y: now.y * 0.5 + Math.sin(clock * 0.27 + 1) * 0.2,
      };
    },
    stop: () => removeEventListener("pointermove", move),
  };
}
