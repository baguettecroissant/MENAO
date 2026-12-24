import { startGlStage } from "../../home-decors/gl-stage";
import { PEEPHOLE_DRAWING } from "./peephole-drawing";
import { type Door, type Step, cover, faceOn, walk } from "./peephole-path";

export type Peephole = {
  /** Avancée voulue : 0 devant la porte, 1 sur le palier. */
  follow(to: number): void;
  stop(): void;
};

/**
 * Le dessin ne vit que pendant la traversée : devant la porte et sur le palier, il se cache et
 * s'arrête, les photos de la page sont exactement à la même place.
 */
export function startPeephole(options: {
  host: HTMLElement;
  /** L'anneau, la porte de près, puis de tout près. */
  photos: { ring: string; near: string; close: string };
  /** Demi-côtés de la porte de près et de tout près, en rayons de l'anneau. */
  reach: readonly [number, number];
  /** Hauteur de la tête vue par la lentille, en parts du diamètre. */
  head: number;
  doorFor: (width: number, height: number) => Door;
  /** À chaque image : le titre, accroché au mur, suit la porte. */
  onStep: (step: Step, width: number, height: number) => void;
  onFail: () => void;
}): Peephole {
  const { host, photos } = options;
  let wanted = 0;
  let at = 0;
  let resting = false;
  const rest = () => at === wanted && (at <= 0 || at >= 1);
  const stage = startGlStage<Door>({
    host,
    fragment: PEEPHOLE_DRAWING,
    layoutFor: options.doorFor,
    photos: ({ door, landing, around }) => ({
      uDoor: door.src,
      uNear: photos.near,
      uClose: photos.close,
      uRing: photos.ring,
      uLanding: landing.src,
      uAround: around.src,
    }),
    onPlace({ gl, u, vw, vh, layout }) {
      const { box, spot, ring } = walk(layout, vw, vh, 0);
      const [x, y, head] = faceOn(layout, vw, vh);
      gl.uniform4f(u("uDoorBox"), ...box);
      const landing = cover(layout.landing, vw, vh);
      const [left, top, width, height] = layout.around.place;
      const [w, h] = [landing[2] / width, landing[3] / height];
      gl.uniform4f(u("uLandingBox"), ...landing);
      gl.uniform4f(u("uAroundBox"), landing[0] - left * w, landing[1] - top * h, w, h);
      gl.uniform3f(u("uSpot"), ...spot, ring);
      gl.uniform2f(u("uReach"), ...options.reach);
      gl.uniform3f(u("uFace"), x, y, head / options.head / 2);
    },
    onDraw({ gl, u, vw, vh, layout }, dt) {
      at = wanted + (at - wanted) * Math.exp(-dt * 9);
      if (Math.abs(at - wanted) < 0.0004) at = wanted;
      host.style.visibility = rest() ? "hidden" : "visible";
      if (rest() && !resting) {
        resting = true;
        queueMicrotask(() => resting && stage.pause());
      }
      const step = walk(layout, vw, vh, at);
      gl.uniform3f(u("uMove"), step.x, step.y, step.zoom);
      options.onStep(step, vw, vh);
    },
    onReady() {},
    onFail() {
      host.style.visibility = "hidden";
      options.onFail();
    },
  });
  return {
    follow(to) {
      wanted = to;
      if (!resting || rest()) return;
      resting = false;
      stage.resume();
    },
    stop: stage.stop,
  };
}
