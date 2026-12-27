import { useEffect, useState } from "react";

/** Hauteur occupée en bas de l'écran, au droit de la sonnette, par une barre d'action ou un bouton. */
function dockHeight(): number {
  const bottom = window.innerHeight;
  // Sous toute la sonnette : sur un grand écran, la page centrée s'arrête avant le bord.
  const bell = document.querySelector(".agent-bell")?.getBoundingClientRect();
  const right = window.innerWidth - 46;
  const across = bell ? [right, bell.left + bell.width / 2, bell.left + 8] : [right];
  for (const up of [6, 48]) {
    for (const start of across.flatMap((x) => document.elementsFromPoint(x, bottom - up))) {
      if (start.closest("[data-agent]")) continue;
      for (let node: Element | null = start; node && node !== document.body;) {
        const { position, bottom: anchor } = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        // Une colonne qui colle en haut (détail d'un appel) n'est pas une barre du bas.
        const held = position === "fixed" || (position === "sticky" && anchor !== "auto");
        if (held && box.bottom >= bottom - 32 && box.height < bottom / 2) return bottom - box.top;
        node = node.parentElement;
      }
    }
  }
  return 0;
}

const CONTROL = "a, button, input, select, textarea, summary, label, [role=button]";
/** Écart entre la sonnette et le bouton qu'elle évite. */
const GAP = 12;

/** Haut du bouton que la sonnette cacherait pour l'essentiel, posée à cette hauteur ; sinon `null`. */
function hiddenControl(left: number, top: number, width: number, height: number): number | null {
  for (const y of [top + height / 2, top + 6, top + height - 6]) {
    for (const x of [left + 8, left + width / 2, left + width - 8]) {
      for (const under of document.elementsFromPoint(x, y)) {
        const control = under.closest("[data-agent]") ? null : under.closest(CONTROL);
        if (!control) continue;
        const box = control.getBoundingClientRect();
        const wide = Math.min(box.right, left + width) - Math.max(box.left, left);
        const high = Math.min(box.bottom, top + height) - Math.max(box.top, top);
        if (wide * high > 0.3 * box.width * box.height) return box.top;
      }
    }
  }
  return null;
}

/**
 * Bas de page atteint, plus rien ne défile : un bouton placé là (« Continuer ») resterait caché. La
 * sonnette passe au-dessus.
 */
function clearOfControls(lift: number): number {
  const bell = document.querySelector<HTMLElement>(".agent-bell");
  const page = document.documentElement;
  if (!bell || window.scrollY + window.innerHeight < page.scrollHeight - 8) return lift;
  const margin = window.matchMedia("(min-width: 64rem)").matches ? 24 : 16;
  const { offsetWidth: width, offsetHeight: height } = bell;
  const left = window.innerWidth - margin - width;
  let free = lift;
  for (let turn = 0; turn < 4; turn++) {
    const top = hiddenControl(left, window.innerHeight - margin - free - height, width, height);
    if (top === null) return free;
    free = window.innerHeight - margin - top + GAP;
  }
  // Des boutons partout à cet endroit : aucune place n'est meilleure qu'une autre.
  return lift;
}

/**
 * Place à laisser sous la sonnette : bien des écrans ont en bas une barre (total d'un devis, saisie
 * d'un message) ou un bouton rond (agenda) qu'elle ne doit pas couvrir.
 */
export function useDock(pathname: string): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    let timer = 0;
    const measure = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setHeight(Math.round(clearOfControls(dockHeight()))), 120);
    };
    measure();
    const content = document.getElementById("contenu");
    const seen = new MutationObserver(measure);
    if (content) seen.observe(content, { childList: true, subtree: true });
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.clearTimeout(timer);
      seen.disconnect();
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [pathname]);
  return height;
}
