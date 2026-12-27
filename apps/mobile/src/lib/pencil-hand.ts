import type { SharedValue } from "react-native-reanimated";
import type { Stroke, StrokePoint } from "./pencil-strokes";

export type Box = { left: number; top: number; width: number; height: number };
type Values = Record<"x" | "y" | "lift" | "tilt", SharedValue<number>>;

/** Départ et arrivée en douceur. */
const soft = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);
const between = (a: number, b: number, p: number) => a + (b - a) * p;

/**
 * Une main qui tient un crayon, vue de dessus (F-05, écran d'analyse ; F-444), la même que sur le
 * site : elle se lève pour aller d'un endroit à l'autre, suit les lignes d'un texte, trace un trait
 * ou écrit un mot. Les places sont mesurées par l'écran au moment du geste.
 */
export class PencilHand {
  private at: StrokePoint;
  private stopped = false;

  constructor(
    private readonly values: Values,
    private readonly width: number,
    private readonly height: number,
  ) {
    // Une main déjà sur la table reprend d'où elle est.
    this.at = { x: values.x.get(), y: values.y.get() };
  }

  /** Arrête tout : le geste en cours ne se termine jamais, la suite n'est pas jouée. */
  stop() {
    this.stopped = true;
  }

  private run(ms: number, draw: (p: number) => void) {
    return new Promise<void>((resolve) => {
      let start = 0;
      const step = (now: number) => {
        if (this.stopped) return;
        start ||= now;
        const p = Math.min(1, (now - start) / ms);
        draw(p);
        if (p < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  /** Pose la pointe du crayon. `lift` : 0 sur le papier, 1 levée ; l'avant-bras tourne un peu. */
  private put(point: StrokePoint, lift: number) {
    this.at = point;
    const elbow = Math.atan2(this.height * 1.45 - point.y, this.width * 1.02 - point.x);
    const rest = Math.atan2(this.height * 0.95, this.width * 0.5);
    this.values.x.set(point.x);
    this.values.y.set(point.y - lift * 10);
    this.values.lift.set(lift);
    this.values.tilt.set((elbow - rest) * 20 - lift * 1.5);
  }

  /** Hors de l'écran, en bas à droite. */
  private away(): StrokePoint {
    return { x: this.width * 1.25, y: this.height * 1.3 };
  }
  hide() {
    this.put(this.away(), 1);
  }
  leave() {
    return this.go(this.away(), 700);
  }
  wait(ms: number) {
    return this.run(ms, () => {});
  }

  /** Va jusqu'à un point, crayon levé : plus c'est loin, plus la main se lève. */
  async go(to: StrokePoint, ms?: number) {
    const from = this.at;
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    if (far < 1) return;
    const height = Math.min(1, far / 260);
    await this.run(ms ?? Math.min(520, 90 + far * 0.62), (p) => {
      const e = soft(p);
      this.put(
        { x: between(from.x, to.x, e), y: between(from.y, to.y, e) },
        Math.sin(Math.PI * p) * height,
      );
    });
  }

  /** Suit une ligne du bout du crayon, sans écrire. `pace` : millisecondes par point. */
  follow(from: StrokePoint, to: StrokePoint, pace: number) {
    return this.run(Math.max(60, Math.abs(to.x - from.x) * pace), (p) => {
      const e = soft(p);
      this.put({ x: between(from.x, to.x, e), y: between(from.y, to.y, e) }, 0.1);
    });
  }

  /** Trace un trait posé dans `box` : il avance avec la pointe du crayon. */
  async trace(
    stroke: Stroke,
    box: Box,
    view: readonly [number, number],
    drawn: SharedValue<number>,
    ms: number,
  ) {
    const spot = (p: number): StrokePoint => {
      const point = stroke.at(p);
      return {
        x: box.left + (point.x / view[0]) * box.width,
        y: box.top + (point.y / view[1]) * box.height,
      };
    };
    await this.go(spot(0));
    await this.run(ms, (p) => {
      this.put(spot(p), 0);
      drawn.set(p);
    });
  }

  /** Écrit une valeur : le texte se découvre sous le crayon. */
  async write(box: Box, shown: SharedValue<number>) {
    const y = box.top + box.height * 0.66;
    await this.go({ x: box.left, y });
    await this.run(200 + box.width * 1.6, (p) => {
      this.put(
        { x: box.left + box.width * p, y: y + Math.sin(p * box.width * 0.42) * box.height * 0.13 },
        0,
      );
      shown.set(p);
    });
  }
}
