/**
 * Les papiers du tableau de bord entrent dans le téléphone, au fil du défilement (F-515) : ouverture,
 * trois papiers, puis le tableau de bord rangé. Tout est posé en `transform` et en opacité.
 */
type Mode = "large" | "haut";

/** Place de chaque papier sur la photo, en % : gauche, haut, largeur. */
const PAPERS: Record<
  Mode,
  { ratio: number; y: number; at: Record<string, readonly [number, number, number]> }
> = {
  large: {
    ratio: 1.5,
    y: 0.3,
    at: {
      devis: [30.01, 56.45, 30.08],
      note: [24.74, 69.73, 8.4],
      ticket: [12.37, 53.22, 21.03],
      factures: [48.96, 48.93, 26.69],
      lettre: [72.66, 51.17, 18.62],
    },
  },
  haut: {
    ratio: 2 / 3,
    y: 0.86,
    at: {
      devis: [27.64, 66.15, 36.33],
      note: [21.68, 75.91, 11.23],
      ticket: [6.05, 63.22, 28.42],
      factures: [50, 60.42, 33.3],
      lettre: [78.91, 61.85, 21.29],
    },
  },
};
export const PAPER_NAMES = ["note", "devis", "ticket", "lettre", "factures"] as const;
/** Étape, retard au départ et rotation de chaque papier. */
const FLIGHT: Record<string, { step: number; delay: number; turn: number }> = {
  note: { step: 0, delay: 0, turn: -14 },
  devis: { step: 0, delay: 0.05, turn: 16 },
  ticket: { step: 1, delay: 0, turn: -26 },
  lettre: { step: 2, delay: 0, turn: 22 },
  factures: { step: 2, delay: 0.07, turn: -12 },
};
const START = 0.1;
const STEP = 0.25;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const part = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Anime la scène ; rend la fonction qui l'arrête. */
export function startDeskScene(scene: HTMLElement): () => void {
  const one = (selector: string) => scene.querySelector<HTMLElement>(selector)!;
  const all = (selector: string) => [...scene.querySelectorAll<HTMLElement>(selector)];
  const stage = one(".plateau");
  const layers = [one(".photo"), one(".vol")];
  const phone = one(".tel");
  const photos = all(".photo img");
  const papers = all(".vol img") as HTMLImageElement[];
  const screens = all(".pile > img");
  const words = all(".mots");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let box = { mode: "large" as Mode, W: 0, H: 0, x: 0, y: 0, w: 0, h: 0 };
  let tel = { width: 0, height: 0, x: 0, y: 0, hidden: 0 };
  let position = 0;
  let drawn = -1;
  let frame = 0;

  function measure() {
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const mode: Mode = W >= H ? "large" : "haut";
    const large = mode === "large";
    const { ratio, y, at } = PAPERS[mode];
    const short = !large && H < 760;
    const w = Math.max(W, H * ratio) * (short ? 1.13 : 1);
    const h = w / ratio;
    box = { mode, W, H, w, h, x: (W - w) / 2, y: (H - h) * (short ? 0 : y) };
    for (const layer of layers) {
      layer.style.width = `${w}px`;
      layer.style.height = `${h}px`;
      layer.style.left = `${box.x}px`;
      layer.style.top = `${box.y}px`;
    }
    const width = large ? Math.min(H * 0.375, W * 0.27) : Math.min(W * 0.63, H * 0.3);
    const height = width * 2.33;
    phone.style.setProperty("--l", `${width}px`);
    tel = {
      width,
      height,
      x: (large ? W * 0.765 : W / 2) - width / 2,
      y: large
        ? H * 0.54 - height / 2
        : Math.max(H * 0.375, ...words.slice(1).map((e) => e.offsetTop + e.offsetHeight + 18)),
      hidden: large ? H * 1.05 : H * 0.9,
    };
    for (const paper of papers) {
      const [left, top, size] = at[paper.dataset.paper!]!;
      paper.style.left = `${left}%`;
      paper.style.top = `${top}%`;
      paper.style.width = `${size}%`;
    }
    drawn = -1;
  }

  function draw(p: number) {
    const { mode, W, H } = box;
    if (!W || !H) return;
    const large = mode === "large";
    const t = [0, 1, 2].map((k) => (p - START - k * STEP) / STEP) as [number, number, number];
    const end = (p - START - 3 * STEP) / (1 - START - 3 * STEP);
    const step = p < START ? -1 : Math.min(2, Math.floor((p - START) / STEP));

    // Le téléphone : posé une fois sur grand écran, il descend entre deux papiers sur téléphone.
    let up = 0;
    if (large) up = ease(part(t[0], 0, 0.3));
    else if (step >= 0) {
      up = ease(part(t[step]!, 0.36, 0.58));
      if (step < 2) up *= 1 - ease(part(t[step]!, 0.93, 1));
    }
    const enter = large ? 1 : ease(part(t[0], -0.1, 0.12));
    const y = mix(mix(H * 1.05, tel.hidden, enter), tel.y, up);
    phone.style.transform = `translate(${tel.x}px,${y}px)`;
    phone.style.opacity = String(large ? part(t[0], 0, 0.05) : 1);

    const leave = large ? 0.16 : 0.06;
    photos.forEach((photo, i) => {
      if (i) photo.style.opacity = String(part(t[i - 1]!, leave, leave + 0.08));
    });
    for (const paper of papers) {
      const name = paper.dataset.paper!;
      const { step: k, delay, turn } = FLIGHT[name]!;
      const from = leave + delay;
      const u = part(t[k]!, from, from + (large ? 0.42 : 0.36));
      if (u <= 0 || u >= 1) {
        paper.style.opacity = "0";
        continue;
      }
      const [left, top, size] = PAPERS[mode].at[name]!;
      const w = (size / 100) * box.w;
      const h = w * (paper.naturalHeight / paper.naturalWidth || 0.7);
      const fromX = box.x + (left / 100) * box.w + w / 2;
      const fromY = box.y + (top / 100) * box.h + h / 2;
      const toX = tel.x + tel.width / 2;
      const toY = y + (large ? tel.height * 0.5 : tel.width * 0.3);
      const e = ease(u);
      const lift = Math.sin(Math.PI * Math.min(1, u * 1.15)) * H * (large ? 0.2 : 0.13);
      const scale =
        u < 0.35
          ? mix(1, 1.1, ease(u / 0.35))
          : mix(1.1, Math.min(0.5, (tel.width * 0.5) / w), ease((u - 0.35) / 0.65));
      paper.style.opacity = String(u > 0.86 ? 1 - part(u, 0.86, 1) : 1);
      paper.style.transform = `translate(${(toX - fromX) * e}px,${(toY - fromY) * e - lift}px) rotate(${turn * Math.sin(Math.PI * u)}deg) scale(${scale})`;
    }

    const arrive = large ? 0.5 : 0.34;
    screens.forEach((screen, i) => {
      screen.style.opacity = String(
        i === 3 ? part(end, 0.05, 0.25) : part(t[i]!, arrive, arrive + 0.1),
      );
    });
    const shown = large ? 0.2 : 0.1;
    const opacity = [1 - part(p, START * 0.45, START * 0.95)];
    for (let i = 0; i < 3; i++) {
      const out =
        i < 2 ? 1 - part(t[i + 1]!, large ? 0.02 : 0, large ? 0.14 : 0.1) : 1 - part(end, 0, 0.16);
      opacity.push(part(t[i]!, shown, shown + 0.14) * out);
    }
    opacity.push(part(end, 0.18, 0.4));
    words.forEach((word, i) => {
      const o = opacity[i]!;
      word.style.opacity = String(o);
      word.style.transform = `translateY(${(1 - o) * (i === 0 ? -14 : 14)}px)`;
      word.style.pointerEvents = o > 0.6 ? "auto" : "none";
      word.style.visibility = o > 0 ? "visible" : "hidden";
    });
  }

  function loop() {
    const rect = scene.getBoundingClientRect();
    const p = clamp(-rect.top / (rect.height - box.H));
    position = calm || Math.abs(p - position) > 0.3 ? p : position + (p - position) * 0.16;
    if (Math.abs(p - position) < 0.0004) position = p;
    if (position !== drawn) {
      drawn = position;
      draw(position);
    }
    frame = requestAnimationFrame(loop);
  }

  const onResize = () => {
    // La barre d'adresse du téléphone change à peine la hauteur : rien à remesurer.
    if (stage.clientWidth !== box.W || Math.abs(stage.clientHeight - box.H) > 2) measure();
  };
  const sight = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry?.isIntersecting) frame = requestAnimationFrame(loop);
  });
  measure();
  draw(0);
  sight.observe(scene);
  addEventListener("resize", onResize);
  // Les polices changent la hauteur des titres, donc la place du téléphone.
  void document.fonts?.ready.then(measure);
  return () => {
    cancelAnimationFrame(frame);
    sight.disconnect();
    removeEventListener("resize", onResize);
  };
}
