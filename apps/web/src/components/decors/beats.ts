const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/**
 * Textes d'un récit qui défilent devant un décor fixe (F-348) : chaque enfant marqué `data-beat` est un
 * temps fort, et son texte `data-fade` s'allume une fois en place.
 */
export function followBeats(block: HTMLElement) {
  const beats = [...block.querySelectorAll<HTMLElement>("[data-beat]")];
  const texts = beats.map((beat) => beat.querySelector<HTMLElement>("[data-fade]"));
  let marks: { from: number; to: number }[] = [];
  /** Textes posés en haut de l'écran, entre le menu et le téléphone ; l'ouverture, elle, défile. */
  let high: boolean[] = [];
  let height = 1;
  let end = 0;

  return {
    beats,
    measure() {
      for (const text of texts) text?.style.removeProperty("transform");
      const base = block.getBoundingClientRect().top;
      height = beats[0]?.offsetHeight || innerHeight;
      marks = beats.map((beat) => {
        const box = beat.getBoundingClientRect();
        const from = box.top - base;
        return { from, to: Math.max(from, from + box.height - height) };
      });
      high = texts.map((text, k) => {
        if (!text?.parentElement || !k) return false;
        const top = text.parentElement.getBoundingClientRect().top;
        return text.getBoundingClientRect().top - top < height * 0.22;
      });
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
        const away = y < from ? y - from : y > to ? y - to : 0;
        const seen = 1 - smooth((Math.abs(away) / height - 0.03) / 0.27);
        text.style.opacity = String(seen);
        text.style.pointerEvents = seen < 0.5 ? "none" : "";
        // Un texte du haut s'efface presque sur place : ni sous le menu, ni devant le téléphone.
        if (high[k]) text.style.transform = away ? `translateY(${(away * 0.86).toFixed(1)}px)` : "";
      });
      return { p, y, end, height, out: y > end || y < -height };
    },
  };
}
