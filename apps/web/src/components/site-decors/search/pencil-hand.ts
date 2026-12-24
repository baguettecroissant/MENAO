/**
 * Une main qui tient un crayon, vue de dessus (F-05, écran d'analyse) : elle se lève pour aller d'un
 * endroit à l'autre, suit les lignes d'un texte, trace un trait ou écrit un mot. Tout est mesuré au
 * moment du geste, dans le repère de la table : la fenêtre peut changer de taille entre deux gestes.
 */

export type Point = { x: number; y: number };
export type Line = { left: number; right: number; y: number };

/** Départ et arrivée en douceur. */
const soft = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);
const between = (a: number, b: number, p: number) => a + (b - a) * p;

export class PencilHand {
  private at: Point = { x: 0, y: 0 };
  private stopped = false;

  constructor(
    private readonly table: HTMLElement,
    private readonly hand: HTMLElement,
    private readonly shade: HTMLElement,
  ) {}

  /** Arrête tout : le geste en cours ne se termine jamais, la suite n'est pas jouée. */
  stop() {
    this.stopped = true;
  }

  /** Joue une image après l'autre pendant `ms` ; ne se résout pas si la main est arrêtée. */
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
  private put(point: Point, lift: number) {
    this.at = point;
    const { offsetWidth: width, offsetHeight: height } = this.table;
    const elbow = Math.atan2(height * 1.45 - point.y, width * 1.02 - point.x);
    const rest = Math.atan2(height * 0.95, width * 0.5);
    const tilt = (elbow - rest) * 20 - lift * 1.5;
    this.hand.style.transform = `translate3d(${point.x.toFixed(1)}px, ${(point.y - lift * 10).toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg) scale(${(1 + lift * 0.03).toFixed(3)})`;
    this.shade.style.transform = `translate3d(${(lift * 2.6).toFixed(2)}%, ${(lift * 2.4).toFixed(2)}%, 0)`;
    this.shade.style.opacity = (1 - lift * 0.4).toFixed(2);
  }

  /** Place d'un élément sur la table. */
  box(node: Element) {
    const table = this.table.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    return {
      left: box.left - table.left,
      right: box.right - table.left,
      top: box.top - table.top,
      bottom: box.bottom - table.top,
      width: box.width,
      height: box.height,
    };
  }

  /** Hors de l'écran, en bas à droite. */
  hide() {
    this.put(this.away(), 1);
  }
  private away(): Point {
    return { x: this.table.offsetWidth * 1.25, y: this.table.offsetHeight * 1.3 };
  }
  leave() {
    return this.go(this.away(), 700);
  }
  wait(ms: number) {
    return this.run(ms, () => {});
  }

  /** Va jusqu'à un point, crayon levé : plus c'est loin, plus la main se lève. */
  async go(to: Point, ms?: number) {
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

  /** Les lignes d'un texte telles qu'elles sont affichées, sans celles qui dépassent du cadre. */
  lines(text: HTMLElement): Line[] {
    const range = document.createRange();
    range.selectNodeContents(text);
    const table = this.table.getBoundingClientRect();
    const end = text.getBoundingClientRect().bottom + 2;
    const found: (Line & { middle: number; height: number })[] = [];
    for (const box of range.getClientRects()) {
      if (box.width < 3 || box.bottom > end) continue;
      const middle = box.top + box.height / 2 - table.top;
      const same = found.find((line) => Math.abs(line.middle - middle) < line.height * 0.45);
      const left = box.left - table.left;
      const right = box.right - table.left;
      if (same) {
        same.left = Math.min(same.left, left);
        same.right = Math.max(same.right, right);
      } else {
        found.push({ left, right, middle, height: box.height, y: middle + box.height * 0.42 });
      }
    }
    return found.sort((a, b) => a.y - b.y);
  }

  /** Suit une ligne du bout du crayon, sans écrire. `pace` : millisecondes par pixel. */
  follow(from: Point, to: Point, pace: number) {
    return this.run(Math.max(60, Math.abs(to.x - from.x) * pace), (p) => {
      const e = soft(p);
      this.put({ x: between(from.x, to.x, e), y: between(from.y, to.y, e) }, 0.1);
    });
  }

  /** Trace un chemin SVG : le trait avance avec la pointe du crayon. */
  async trace(path: SVGPathElement, ms: number) {
    const svg = path.ownerSVGElement;
    if (!svg) return;
    const view = svg.viewBox.baseVal;
    const length = path.getTotalLength();
    const spot = (p: number): Point => {
      const box = this.box(svg);
      const point = path.getPointAtLength(length * p);
      return {
        x: box.left + ((point.x - view.x) / view.width) * box.width,
        y: box.top + ((point.y - view.y) / view.height) * box.height,
      };
    };
    await this.go(spot(0));
    await this.run(ms, (p) => {
      this.put(spot(p), 0);
      path.style.strokeDashoffset = String((1 - p) * 1.02);
    });
  }

  /** Écrit une valeur : le texte se découvre sous le crayon. */
  async write(value: HTMLElement) {
    const box = this.box(value);
    const y = box.top + box.height * 0.66;
    await this.go({ x: box.left, y });
    await this.run(200 + box.width * 1.6, (p) => {
      this.put(
        {
          x: box.left + box.width * p,
          y: y + Math.sin(p * box.width * 0.42) * box.height * 0.13,
        },
        0,
      );
      value.style.clipPath = `inset(-30% ${((1 - p) * 100).toFixed(1)}% -30% -10%)`;
    });
    value.style.clipPath = "none";
  }

  /** Juste après un élément, là où la main se pose. */
  beside(node: Element): Point {
    const box = this.box(node);
    return { x: box.right + 6, y: box.top + box.height * 0.6 };
  }
}
