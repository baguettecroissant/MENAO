import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RGBAFormat,
  type Texture,
  type WebGLRenderer,
} from "three";
import type { Pixels } from "../pixels";

/**
 * Envoie une image à la carte graphique, puis en oublie les octets : la page n'en garde rien (F-375).
 * `reduced` : vue en plus petit ou de biais, des tailles intermédiaires évitent qu'elle scintille.
 */
export function send(
  renderer: WebGLRenderer,
  { width, height, data }: Pixels,
  reduced = false,
): Texture {
  const gray = data.length === width * height;
  const texture = new DataTexture(data, width, height, gray ? RedFormat : RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = reduced ? LinearMipmapLinearFilter : LinearFilter;
  texture.generateMipmaps = reduced;
  texture.needsUpdate = true;
  renderer.initTexture(texture);
  texture.source.data = { width, height, data: null };
  return texture;
}
