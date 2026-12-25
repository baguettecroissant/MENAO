import type { LiveScreen, Piece } from "../decors/city/story";
import base from "./assets/ecran-besoin.webp";
import trades from "./assets/ecran-metiers.webp";
import { onNeed, readNeed } from "./need";

/** Écran de demande de l'application, tel que capturé, sans texte ; mesures prises sur cet écran. */
const HEIGHT = 1748;
const TEXT = { x: 75, y: 533, width: 654, line: 52, size: 35, lines: 4 };
/** Ce que le texte et son curseur peuvent couvrir. */
const FIELD = { x: 72, y: 496, w: 665, h: 208 };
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

/** Un morceau de l'écran, à l'échelle `k`, où l'on dessine avec les mesures de l'écran entier. */
function cut(screen: HTMLImageElement, k: number, { x, y, w, h }: typeof FIELD) {
  const piece = { x: Math.floor(x * k), y: Math.floor(y * k) };
  const blank = document.createElement("canvas");
  blank.width = Math.ceil((x + w) * k) - piece.x;
  blank.height = Math.ceil((y + h) * k) - piece.y;
  const canvas = blank.cloneNode() as HTMLCanvasElement;
  // Gardés par le processeur : la carte graphique les reçoit dix fois plus vite.
  const [clean, g] = [blank, canvas].map((one) => {
    const context = one.getContext("2d", { willReadFrequently: true })!;
    context.imageSmoothingQuality = "high";
    context.setTransform(k, 0, 0, k, -piece.x, -piece.y);
    return context;
  }) as [CanvasRenderingContext2D, CanvasRenderingContext2D];
  clean.drawImage(screen, 0, 0);
  const wipe = () => {
    g.save();
    g.resetTransform();
    g.drawImage(blank, 0, 0);
    g.restore();
  };
  return { piece: { ...piece, canvas } satisfies Piece, g, wipe };
}

/**
 * Écran « Décrivez votre projet » de l'application, redessiné au fil de la saisie dans la recherche
 * de l'accueil : le texte s'y écrit, et le métier reconnu s'y allume. Seuls ces deux morceaux
 * changent : l'écran entier ne repart jamais (F-375).
 */
export async function startNeedScreen(height: number): Promise<LiveScreen> {
  const [screen, chips] = await Promise.all([
    load(base.src),
    load(trades.src),
    document.fonts.ready,
  ]);
  const k = height / HEIGHT;
  const field = cut(screen, k, FIELD);
  const band = cut(screen, k, CHIPS);
  const font = `400 ${TEXT.size}px ${getComputedStyle(document.body).fontFamily}`;
  const changed = new Set<Piece>();
  let lit: string | null = null;
  let caret = true;

  const write = () => {
    const { text, trade } = readNeed();
    const { g } = field;
    field.wipe();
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
    changed.add(field.piece);
    if (trade === lit) return;
    lit = trade;
    band.wipe();
    const row = trade ? ROWS[trade] : undefined;
    const { x, y, w, h } = CHIPS;
    if (row !== undefined) band.g.drawImage(chips, 0, row * h, w, h, x, y, w, h);
    changed.add(band.piece);
  };
  write();
  const forget = onNeed(() => {
    caret = true;
    write();
  });
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const blink = calm
    ? 0
    : window.setInterval(() => {
        if (document.hidden) return;
        caret = !caret;
        write();
      }, BLINK_MS);

  return {
    fresh() {
      const pieces = [...changed];
      changed.clear();
      return pieces;
    },
    stop() {
      forget();
      clearInterval(blink);
    },
  };
}
