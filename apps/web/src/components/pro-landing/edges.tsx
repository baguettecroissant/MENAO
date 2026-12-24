/**
 * Bords de l'écran sur iPhone (F-348). Derrière l'heure et sous la barre d'adresse, Safari ne
 * dessine jamais un décor collé à l'écran : il y étend la couleur de ce qui est fixé au bord. On lui
 * donne celle du haut et du bas de l'image, au fil du récit, et l'image s'y fond : elle semble
 * continuer jusqu'au bout. Sans effet ailleurs (voir `.pl-edge` et `.pl-ground` dans landing.css).
 */
export type Edges = {
  /** Du matin à la nuit, un par temps du récit, en `#rrggbb`. */
  top: readonly [string, string, ...string[]];
  bottom: readonly [string, string, ...string[]];
};

const SIDES = ["top", "bottom"] as const;

const channel = (color: string, k: number) => parseInt(color.slice(1 + k * 2, 3 + k * 2), 16);

/** Couleur au temps p, entre deux temps du récit. */
export function edgeAt(colors: readonly string[], p: number): string {
  const q = Math.min(colors.length - 1.0001, Math.max(0, p));
  const i = Math.floor(q);
  const [from, to] = [colors[i]!, colors[i + 1]!];
  const t = q - i;
  const rgb = [0, 1, 2].map((k) => Math.round(channel(from, k) * (1 - t) + channel(to, k) * t));
  return `rgb(${rgb.join(" ")})`;
}

/** Les deux fondus à poser par-dessus le décor, et la place des bandes lues par Safari. */
export function EdgeFades({ edges }: { edges: Edges }) {
  return (
    <>
      <div className="pl-edge" data-edge="top" style={{ backgroundColor: edges.top[0] }} />
      <div className="pl-edge" data-edge="bottom" style={{ backgroundColor: edges.bottom[0] }} />
    </>
  );
}

/**
 * Les deux premières bandes, présentes dès la première image, à poser à la fin du bloc. Safari garde
 * pour toute la page la couleur mesurée sur le premier élément fixe ou collant qu'il trouve au bord,
 * tant que cet élément existe : ce sera l'une d'elles, qu'on saura cacher. Avec elles, le fondu de la
 * suite de la page, derrière l'en-tête.
 */
export function FirstBands({ edges }: { edges: Edges }) {
  return (
    <>
      {SIDES.map((side) => (
        <div
          key={side}
          aria-hidden="true"
          className="pl-band"
          data-side={side}
          data-first=""
          style={{ backgroundColor: edges[side][0] }}
        />
      ))}
      <div aria-hidden="true" className="pl-haze" />
    </>
  );
}

/** Finesse des changements de couleur : huit par temps du récit. */
const STEPS = 8;
/** Fond de la suite de la page : une fiche aux coins ronds, qui glisse par-dessus le décor. */
const SHEET = "#f9f7f0";
const CORNERS = 40;

/** Une couleur pleine, telle que Safari la donne : trois composantes, sans transparence. */
const opaque = (color: string) => color.startsWith("rgb(") && !color.includes("/");

/** Ce qui se voit à cet endroit de l'écran, sous les bandes et l'en-tête. */
const seenAt = (x: number, y: number) =>
  document.elementsFromPoint(x, y).find((node) => !node.closest(".pl-band, .sh")) ?? null;

/** Premier fond plein, de l'élément vers la page. */
function ground(from: Element | null): string {
  for (let node = from; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (opaque(color)) return color;
  }
  return SHEET;
}

/**
 * Couleur du bloc qui passe en haut de l'écran, au bord gauche : son fond, ou la suite de couleurs
 * qu'il annonce dans `data-edge-top` (`#rrggbb`, espacées), du premier au dernier pixel.
 */
function atTop(): string {
  const node = seenAt(2, 3);
  const told = node?.closest("[data-edge-top]");
  const list = told?.getAttribute("data-edge-top")?.split(" ");
  if (!told || !list) return ground(node);
  const box = told.getBoundingClientRect();
  const place = (-box.top / box.height) * (list.length - 1);
  return list.length < 2 ? list[0]! : edgeAt(list, Math.round(place * STEPS) / STEPS);
}

/**
 * Fond d'une autre scène collante en bas de l'écran, s'il y en a une. En passant du décor à elle d'un
 * coup (une ancre, un rechargement), Safari garderait la couleur du décor : elle reçoit sa bande.
 */
function stageBelow(root: HTMLElement): string | null {
  for (let node = seenAt(innerWidth / 2, innerHeight - 3); node; node = node.parentElement)
    if (getComputedStyle(node).position === "sticky")
      return root.contains(node) ? null : ground(node);
  return null;
}

/**
 * Suit la page. À appeler à chaque défilement avec le temps p du récit, la place y dans le décor, sa
 * fin et la hauteur de l'écran. Safari ne lit la couleur d'un élément fixe qu'une seule fois : on
 * pose donc une bande neuve à chaque changement, assez épaisse (6 px) pour être prise en compte.
 * Après le décor, la bande du haut prend la couleur de chaque bloc : sans elle, Safari garderait
 * celle du ciel jusqu'en bas de la page.
 */
export function followEdges(root: HTMLElement, edges: Edges) {
  const fades = SIDES.map((side) => root.querySelector<HTMLElement>(`[data-edge="${side}"]`));
  const active = CSS.supports("-webkit-touch-callout", "none") && fades.every(Boolean);
  const firsts = SIDES.map((side) =>
    root.querySelector<HTMLElement>(`.pl-band[data-first][data-side="${side}"]`),
  );
  const haze = root.querySelector<HTMLElement>(".pl-haze");
  const bands = [...firsts];
  const seen = SIDES.map((side, i) => (firsts[i] ? edgeAt(edges[side], 0) : null));

  firsts.forEach((band) => band?.style.removeProperty("display"));

  /** Les premières bandes appartiennent à la page : on les cache sans les retirer. */
  const drop = (band: HTMLElement | null | undefined) => {
    if (!band) return;
    if (firsts.includes(band)) band.style.setProperty("display", "none");
    else band.remove();
  };

  return {
    move(p: number, { y, end, height }: { y: number; end: number; height: number }) {
      if (!active) return;
      const after = y > end;
      const step = Math.round(p * STEPS) / STEPS;
      let top: string | null = null;
      if (after) top = y < end + CORNERS ? SHEET : atTop();
      else if (y >= -height) top = edgeAt(edges.top, step);
      let bottom: string | null = null;
      if (y < end - height - 120) bottom = edgeAt(edges.bottom, step);
      else if (bands[1]) bottom = stageBelow(root);
      const wanted = [top, bottom];
      SIDES.forEach((side, i) => {
        const color = edgeAt(edges[side], p);
        fades[i]!.style.backgroundColor = color;
        if (side === "bottom") root.style.setProperty("--ground", color);
        const next = wanted[i] ?? null;
        if (next === seen[i]) return;
        seen[i] = next;
        drop(bands[i]);
        bands[i] = null;
        if (!next) return;
        const band = document.createElement("div");
        band.className = "pl-band";
        band.dataset.side = side;
        band.style.backgroundColor = next;
        root.append(band);
        bands[i] = band;
      });
      // Sous l'heure, la suite de la page s'estompe dans la couleur de la bande.
      if (haze) {
        haze.style.color = seen[0] ?? "transparent";
        haze.style.opacity = after ? "1" : "0";
      }
    },
    stop() {
      bands.forEach(drop);
    },
  };
}

/**
 * Bas d'une scène plein écran, sur les pages sans récit : le sol se fond dans la couleur que Safari
 * étend sous la barre d'adresse. Le bloc l'annonce aussi, dans `data-edge-bottom`.
 */
export function Floor({ color }: { color: string }) {
  return (
    <div
      aria-hidden="true"
      className="pl-edge"
      data-page-floor=""
      style={{ backgroundColor: color }}
    />
  );
}

/** Couleur du sol de la scène qui touche le bas de l'écran, s'il y en a une. */
const atBottom = () =>
  seenAt(innerWidth / 2, innerHeight - 3)
    ?.closest("[data-edge-bottom]")
    ?.getAttribute("data-edge-bottom") ?? null;

/**
 * Les pages sans récit : les bandes suivent les couleurs annoncées par chaque bloc, puis celle de la
 * suite. Sans rien d'annoncé, Safari garde la couleur de la page ; un récit, lui, s'en charge seul.
 */
export function followPage() {
  const active = CSS.supports("-webkit-touch-callout", "none");
  const bands: (HTMLElement | null)[] = [null, null];
  const seen: (string | null)[] = [null, null];
  return {
    move() {
      if (!active) return;
      const told =
        document.querySelector("[data-edge-top]") && !document.querySelector("[data-edge]");
      const wanted = told ? [atTop(), atBottom()] : [null, null];
      SIDES.forEach((side, i) => {
        const next = wanted[i] ?? null;
        if (next === seen[i]) return;
        seen[i] = next;
        bands[i]?.remove();
        bands[i] = null;
        if (!next) return;
        const band = document.createElement("div");
        band.className = "pl-band";
        band.dataset.side = side;
        band.style.backgroundColor = next;
        document.body.append(band);
        bands[i] = band;
      });
    },
    stop() {
      bands.forEach((band) => band?.remove());
    },
  };
}
