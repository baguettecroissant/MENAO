import { sameScreenData } from "./screen-cache";

/** Lu à l'instant par un autre écran : pas relu à l'ouverture du suivant. */
export const FRESH_MS = 10_000;

export type ReadState<T> = {
  /** `undefined` : pas encore lu ; `null` : rien pour ce compte. */
  data: T | null | undefined;
  /** Dernière lecture ratée ; ce qui était affiché reste. */
  failed: boolean;
};
export type ReadStore<T> = {
  view: () => ReadState<T>;
  subscribe: (listener: () => void) => () => void;
  /** Relit, et rend la main quand la lecture la plus récente est là. */
  refresh: () => Promise<void>;
};

/**
 * Une lecture partagée par plusieurs écrans : une seule à la fois pour tous, relue au rythme que ses
 * données demandent et à chaque changement poussé par la base.
 */
export function createReadStore<T>({
  load,
  pace,
  active,
  onChange,
  onRead,
}: {
  load: () => Promise<T | null>;
  /** Délai avant la prochaine lecture ; `null` : seul un changement la fait venir. */
  pace: (data: T | null | undefined) => number | null;
  /** Application au premier plan. */
  active: () => boolean;
  /** Changement poussé par la base, ou retour au premier plan. */
  onChange: (listener: () => void) => () => void;
  onRead?: (before: T | null | undefined, now: T | null | undefined) => void;
}): ReadStore<T> {
  let state: ReadState<T> = { data: undefined, failed: false };
  let readAt = -Infinity;
  let turn = 0;
  let latest: Promise<void> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;
  const listeners = new Set<() => void>();

  const refresh = () => (latest = read());
  const read = async (): Promise<void> => {
    const mine = ++turn;
    clearTimeout(timer);
    let next: ReadState<T>;
    try {
      next = { data: await load(), failed: false };
    } catch {
      next = { data: state.data, failed: true };
    }
    // Une décision a relancé la lecture entre-temps : la plus récente seule compte.
    if (mine !== turn) return latest;
    readAt = Date.now();
    const before = state.data;
    if (!sameScreenData(state, next)) {
      state = next;
      for (const listener of [...listeners]) listener();
    }
    onRead?.(before, next.data);
    plan();
  };

  const plan = () => {
    clearTimeout(timer);
    const delay = pace(state.data);
    if (listeners.size === 0 || delay === null) return;
    timer = setTimeout(() => {
      if (active()) void refresh();
    }, delay);
  };

  return {
    view: () => state,
    refresh,
    subscribe: (listener) => {
      listeners.add(listener);
      if (listeners.size === 1) {
        stop = onChange(() => void refresh());
        if (Date.now() - readAt > FRESH_MS) void refresh();
        else plan();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        clearTimeout(timer);
        stop?.();
      };
    },
  };
}

const NOTHING: ReadState<never> = { data: null, failed: false };
/** Autre compte ou exemples : rien à lire. */
const nobody: ReadStore<never> = {
  view: () => NOTHING,
  subscribe: () => () => undefined,
  refresh: () => Promise.resolve(),
};

/** La lecture du compte connecté, oubliée dès qu'il change. */
export function perAccount<T>(open: () => ReadStore<T>) {
  let current: { userId: string; store: ReadStore<T> } | null = null;
  return (userId: string | null): ReadStore<T> => {
    if (!userId) return nobody;
    if (current?.userId !== userId) current = { userId, store: open() };
    return current.store;
  };
}
