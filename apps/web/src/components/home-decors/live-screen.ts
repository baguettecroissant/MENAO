import type { LiveScreen } from "../decors/city/story";
import base from "./assets/ecran-besoin.webp";
import trades from "./assets/ecran-metiers.webp";
import { onNeed, readNeed } from "./need";

/** Écran de demande de l'application, tel que capturé, sans texte ; mesures prises sur cet écran. */
const SIZE = { w: 804, h: 1748 };
const TEXT = { x: 75, y: 533, width: 654, line: 52, size: 35, lines: 4 };
/** Bande des métiers : une image par métier reconnu, empilées. */
const CHIPS = { x: 24, y: 1009, w: 756, h: 170 };
const ROWS: Record<string, number> = {
  electricien: 0,
  plombier: 1,
  macon: 2,
  peintre: 3,
  terrassier: 4,
};
const BLINK_MS = 530;

async function load(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Coupe le texte aux mots, comme le champ de l'application. */
function wrap(g: CanvasRenderingContext2D, text: string): string[] {
  const lines = [""];
  for (const word of text.split(/(?<=\s)/)) {
    const line = lines.at(-1)!;
    if (line && g.measureText((line + word).trimEnd()).width > TEXT.width) lines.push(word);
    else lines[lines.length - 1] = line + word;
  }
  return lines;
}

/**
 * Écran « Décrivez votre projet » de l'application, redessiné au fil de la saisie dans la recherche
 * de l'accueil : le texte s'y écrit, et le métier reconnu s'y allume.
 */
export async function startNeedScreen(): Promise<LiveScreen> {
  const [screen, chips] = await Promise.all([
    load(base.src),
    load(trades.src),
    document.fonts.ready,
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE.w;
  canvas.height = SIZE.h;
  const g = canvas.getContext("2d")!;
  const font = `400 ${TEXT.size}px ${getComputedStyle(document.body).fontFamily}`;
  let stamp = 0;
  let caret = true;

  const draw = () => {
    const { text, trade } = readNeed();
    g.drawImage(screen, 0, 0);
    const row = trade ? ROWS[trade] : undefined;
    if (row !== undefined) {
      const { x, y, w, h } = CHIPS;
      g.drawImage(chips, 0, row * h, w, h, x, y, w, h);
    }
    g.font = font;
    g.fillStyle = "#111728";
    const lines = wrap(g, text).slice(-TEXT.lines);
    lines.forEach((line, i) => g.fillText(line, TEXT.x, TEXT.y + i * TEXT.line));
    if (caret) {
      const last = lines.length - 1;
      g.fillStyle = "#4869f6";
      const x = TEXT.x + g.measureText(lines[last]!).width + 3;
      g.fillRect(x, TEXT.y + last * TEXT.line - 32, 4, 42);
    }
    stamp += 1;
  };
  draw();
  const forget = onNeed(() => {
    caret = true;
    draw();
  });
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const blink = calm
    ? 0
    : window.setInterval(() => {
        if (document.hidden) return;
        caret = !caret;
        draw();
      }, BLINK_MS);

  return {
    canvas,
    stamp: () => stamp,
    stop() {
      forget();
      clearInterval(blink);
    },
  };
}
