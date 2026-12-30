import type { PreparationBoard } from "@menao/core";
import { sameScreenData } from "./screen-cache";

/** Ce qui part se relit souvent : l'heure du départ approche. */
export const LEAVING_MS = 20_000;
export const QUIET_MS = 120_000;
/** Lu à l'instant par un autre écran : pas relu à l'ouverture du suivant. */
export const FRESH_MS = 10_000;

export type BoardState = {
  /** `undefined` : pas encore lu ; `null` : pas en service pour ce compte. */
  board: PreparationBoard | null | undefined;
  /** Dernière lecture ratée ; ce qui était affiché reste. */
  failed: boolean;
};
export type BoardStore = {
  view: () => BoardState;
  subscribe: (listener: () => void) => () => void;
  refresh: () => Promise<void>;
};

const UNREAD: BoardState = { board: undefined, failed: false };

/**
 * Pile et journal de l'assistante (F-483), partagés par l'accueil, son portrait et leur écran : une
 * seule lecture pour tous, au rythme du site. Relus tant que quelque chose peut encore partir.
 */
export function createBoardStore({
  load,
  active,
  onChange,
  onDeparted,
}: {
  load: () => Promise<PreparationBoard | null>;
  /** Application au premier plan. */
  active: () => boolean;
  /** Changement poussé par la base, ou retour au premier plan. */
  onChange: (listener: () => void) => () => void;
  /** Un message vient de partir : les autres écrans se relisent. */
  onDeparted: () => void;
}): BoardStore {
  let state = UNREAD;
  let readAt = -Infinity;
  let turn = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;
  const listeners = new Set<() => void>();

  const refresh = async () => {
    const mine = ++turn;
    clearTimeout(timer);
    let next: BoardState;
    try {
      next = { board: await load(), failed: false };
    } catch {
      next = { board: state.board, failed: true };
    }
    // Une décision a relancé la lecture entre-temps : la plus récente seule compte.
    if (mine !== turn) return;
    readAt = Date.now();
    const before = state.board?.partent.length ?? 0;
    if (!sameScreenData(state, next)) {
      state = next;
      for (const listener of [...listeners]) listener();
    }
    if ((next.board?.partent.length ?? 0) < before) onDeparted();
    plan();
  };

  const plan = () => {
    clearTimeout(timer);
    // Pas en service : seul un changement de compte peut la faire venir.
    if (listeners.size === 0 || state.board === null) return;
    timer = setTimeout(
      () => {
        if (active()) void refresh();
      },
      state.board?.partent.length ? LEAVING_MS : QUIET_MS,
    );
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
