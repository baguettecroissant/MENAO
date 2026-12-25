import type { Pixels } from "./pixels";

/** Un programme de dessin. Sa préparation continue à côté de la page : voir `linked`. */
export function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

/**
 * Attend que les programmes soient prêts. Les interroger avant figerait la page le temps de leur
 * traduction, un quart de seconde sur un téléphone (F-375, ADR 0545).
 */
export async function linked(gl: WebGL2RenderingContext, ...programs: WebGLProgram[]) {
  const status = gl.getExtension("KHR_parallel_shader_compile")?.COMPLETION_STATUS_KHR;
  for (const program of programs) {
    while (status && !gl.isContextLost() && !gl.getProgramParameter(program, status))
      await new Promise((resolve) => setTimeout(resolve, 16));
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) ?? "programme");
  }
}

type Sending = {
  /** Photo : la carte graphique fait ses calculs sur la vraie lumière. */
  srgb?: boolean;
  /** Vue en plus petit ou de biais : des tailles intermédiaires évitent qu'elle scintille. */
  mips?: boolean;
  repeat?: boolean;
};

/** Envoie une image à la carte graphique ; la page peut ensuite en oublier les octets. */
export function sendPixels(
  gl: WebGL2RenderingContext,
  { width, height, data }: Pixels,
  { srgb = false, mips = true, repeat = false }: Sending = {},
): WebGLTexture {
  const texture = gl.createTexture();
  const gray = data.length === width * height;
  const format = gray ? gl.RED : gl.RGBA;
  const inside = gray ? gl.R8 : srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8;
  // Hors des emplacements du dessin en cours.
  gl.activeTexture(gl.TEXTURE15);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, inside, width, height, 0, format, gl.UNSIGNED_BYTE, data);
  const set = (name: number, value: number) => gl.texParameteri(gl.TEXTURE_2D, name, value);
  const edge = repeat ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
  set(gl.TEXTURE_WRAP_S, edge);
  set(gl.TEXTURE_WRAP_T, edge);
  set(gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}
