const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** Bas du menu, une fois la page descendue, en pixels. */
const HEAD = 56;
/** Une ligne de l'ouverture commence à s'effacer à cette distance du menu. */
const NEAR = 90;

/**
 * Textes d'un récit devant un décor fixe (F-348) : chaque enfant marqué `data-beat` est un temps fort,
 * et son texte `data-fade` s'allume une fois en place. Le navigateur les tient ou les fait défiler
 * (`data-hold`, voir beats.css) : ici, on ne règle que leur opacité.
 */
export function followBeats(block: HTMLElement) {
  const beats = [...block.querySelectorAll<HTMLElement>("[data-beat]")];
  const texts = beats.map((beat) => beat.querySelector<HTMLElement>("[data-fade]"));
  /** L'ouverture défile avec la page : chaque ligne s'efface avant d'atteindre le menu. */
  const lines = [...(texts[0]?.children ?? [])] as HTMLElement[];
  const seen = new Map<HTMLElement, string>();
  let tops: number[] = [];
  let marks: { from: number; to: number }[] = [];
  let height = 1;
  let end = 0;

  const light = (text: HTMLElement, value: number) => {
    const opacity = value.toFixed(3);
    if (seen.get(text) === opacity) return;
    seen.set(text, opacity);
    text.style.opacity = opacity;
  };

  return {
    beats,
    measure() {
      const base = block.getBoundingClientRect().top;
      height = beats[0]?.offsetHeight || innerHeight;
      marks = beats.map((beat) => {
        const box = beat.getBoundingClientRect();
        const from = box.top - base;
        return { from, to: Math.max(from, from + box.height - height) };
      });
      tops = lines.map((line) => line.getBoundingClientRect().top - base - HEAD);
      end = block.offsetHeight - height;
    },
    /**
     * Allume les textes et rend la place dans le récit : un palier pendant qu'un texte est en place,
     * puis le trajet au suivant. `out` : décor recouvert par la suite de la page, ou pas encore là.
     */
    follow() {
      const y = -block.getBoundingClientRect().top;
      let p = beats.length - 1;
      for (let k = 0; k < marks.length; k++) {
        const { from, to } = marks[k]!;
        if (y > to) continue;
        const left = k > 0 ? marks[k - 1]!.to : from;
        p = y >= from || k === 0 ? k : k - 1 + (y - left) / (from - left);
        break;
      }
      texts.forEach((text, k) => {
        if (!text) return;
        const { from, to } = marks[k]!;
        const away = y > to ? y - to : k ? Math.max(0, from - y) : 0;
        const shown = 1 - smooth((away / height - 0.03) / 0.27);
        if (k) light(text, shown);
        else
          lines.forEach((line, i) => {
            const top = tops[i]!;
            light(line, Math.min(shown, smooth((top - y) / Math.min(NEAR, Math.max(1, top)))));
          });
        text.style.pointerEvents = shown < 0.5 ? "none" : "";
      });
      return { p, y, end, height, out: y > end || y < -height };
    },
  };
}
