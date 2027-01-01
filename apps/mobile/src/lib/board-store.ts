import type { PreparationBoard } from "@menao/core";
import { createReadStore, type ReadStore } from "./read-store";

/** Ce qui part se relit souvent : l'heure du départ approche. */
export const LEAVING_MS = 20_000;
export const QUIET_MS = 120_000;

/**
 * Pile et journal de l'assistante (F-483), partagés par l'accueil, son portrait et leur écran : une
 * seule lecture pour tous, au rythme du site. Relus tant que quelque chose peut encore partir.
 */
export const createBoardStore = ({
  onDeparted,
  ...read
}: {
  load: () => Promise<PreparationBoard | null>;
  active: () => boolean;
  onChange: (listener: () => void) => () => void;
  /** Un message vient de partir : les autres écrans se relisent. */
  onDeparted: () => void;
}): ReadStore<PreparationBoard> =>
  createReadStore({
    ...read,
    // Pas en service : seul un changement de compte peut la faire venir.
    pace: (board) => (board === null ? null : board?.partent.length ? LEAVING_MS : QUIET_MS),
    onRead: (before, now) => {
      if ((now?.partent.length ?? 0) < (before?.partent.length ?? 0)) onDeparted();
    },
  });
