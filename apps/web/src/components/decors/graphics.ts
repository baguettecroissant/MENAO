/** Images calculées par le processeur : l'appareil n'a pas de carte graphique, ou ne s'en sert pas. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

let known: boolean | undefined;

/** Vraie carte graphique ? Sinon les décors animés ralentiraient toute la page : ils restent fixes. */
export function hasGraphics(): boolean {
  if (known !== undefined) return known;
  if (typeof WebGL2RenderingContext === "undefined") return (known = false);
  const gl = document
    .createElement("canvas")
    .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return (known = false);
  // Firefox donne le nom de la carte directement ; Chrome et Safari, par une extension.
  let renderer = String(gl.getParameter(gl.RENDERER));
  const info = renderer.startsWith("WebKit") && gl.getExtension("WEBGL_debug_renderer_info");
  if (info) renderer = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return (known = !SOFTWARE.test(renderer));
}
