export type Moving = { pause(): void; resume(): void; stop(): void };

/** L'appareil a repris la carte graphique : page immobile avant un nouvel essai, puis essais au plus. */
const CALM_MS = 1500;
const RETRIES = 2;
/** Le décor part à un écran de distance, et rend sa mémoire au-delà de trois. */
const NEAR = "100% 0px";
const FAR = "300% 0px";
/** Le décor apparaît sur l'image fixe, sans bouger le temps du fondu, puis rejoint le récit (secondes). */
export const FADE = 0.3;

type Options = {
  target: HTMLElement;
  /** Lance le décor, plus léger s'il a déjà été arrêté ; `wanted` : est-il encore attendu ? */
  start: (light: boolean, wanted: () => boolean) => Promise<Moving | null>;
  /** Plus de décor animé : la page reprend ses images fixes. */
  clear: () => void;
};

/**
 * Vie d'un décor animé dans sa page (F-375, ADR 0545). Il part une fois la page chargée, quand on
 * s'en approche ; il se tait hors de vue, et rend toute sa mémoire quand on s'en éloigne ou que la
 * page s'en va : la suivante en a besoin. Si l'appareil lui reprend la carte graphique, il revient,
 * plus léger, une fois la page immobile.
 */
export function liveDecor({ target, start, clear }: Options) {
  let player: Moving | null = null;
  /** Page chargée, décor proche ; `over` : cet appareil ne suit pas, on n'insiste plus. */
  let armed = false;
  let near = false;
  let over = false;
  let light = false;
  let losses = 0;
  let moved = 0;
  let timer = 0;
  /** Chaque départ a son numéro ; 0 : aucun décor en route. */
  let turn = 0;
  let count = 0;

  const later = (run: () => void, ms: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = 0;
      run();
    }, ms);
  };
  const begin = () => {
    if (!armed || !near || over || turn || timer) return;
    // Déjà arrêté une fois : il attend que la page ne bouge plus.
    const calm = !document.hidden && performance.now() - moved > CALM_MS;
    if (light && !calm) return later(begin, CALM_MS);
    const mine = (turn = ++count);
    const wanted = () => turn === mine;
    start(light, wanted).then(
      (made) => {
        if (!wanted()) return made?.stop();
        player = made;
        if (!near) player?.pause();
      },
      () => {},
    );
  };
  const drop = () => {
    clearTimeout(timer);
    timer = turn = 0;
    player?.stop();
    player = null;
  };
  const release = () => {
    drop();
    clear();
  };

  const closeBy = new IntersectionObserver(
    ([entry]) => {
      near = Boolean(entry?.isIntersecting);
      if (near) player?.resume();
      else player?.pause();
      begin();
    },
    { rootMargin: NEAR },
  );
  const farAway = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting && turn) release();
    },
    { rootMargin: FAR },
  );
  const ready = () =>
    later(() => {
      armed = true;
      begin();
    }, 60);
  const leave = () => {
    armed = false;
    release();
  };
  const back = (event: PageTransitionEvent) => {
    if (event.persisted) ready();
  };
  const stir = () => {
    moved = performance.now();
  };
  if (document.readyState === "complete") ready();
  else addEventListener("load", ready, { once: true });
  addEventListener("scroll", stir, { passive: true });
  addEventListener("pagehide", leave);
  addEventListener("pageshow", back);
  closeBy.observe(target);
  farAway.observe(target);

  return {
    /** Le décor s'est arrêté de lui-même ; `lost` : l'appareil lui a repris la carte graphique. */
    fell(lost: boolean) {
      player = null;
      turn = 0;
      light = true;
      over = !lost || losses++ === RETRIES;
      later(begin, CALM_MS);
    },
    /** Autre composition : tout reprend du début. */
    restart() {
      release();
      begin();
    },
    stop() {
      removeEventListener("load", ready);
      removeEventListener("scroll", stir);
      removeEventListener("pagehide", leave);
      removeEventListener("pageshow", back);
      closeBy.disconnect();
      farAway.disconnect();
      armed = false;
      drop();
    },
  };
}
