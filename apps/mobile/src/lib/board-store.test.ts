import { NO_PREPARATIONS, type Preparation, type PreparationBoard } from "@menao/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBoardStore, LEAVING_MS, QUIET_MS } from "./board-store";

const p = (id: string): Preparation => ({
  id,
  geste: "relance",
  statut: "programmee",
  view: { de: "Relance", titre: "Relancer ?", dit: "" },
  texte: "Bonjour",
  seule: false,
  le: null,
  depuis: null,
  demande: null,
  chantier: null,
});
const leaving: PreparationBoard = { ...NO_PREPARATIONS, partent: [p("a")] };

function setup(load: () => Promise<PreparationBoard | null>, active = () => true) {
  const departed = vi.fn();
  const live = new Set<() => void>();
  const reads = vi.fn(load);
  const store = createBoardStore({
    load: reads,
    active,
    onChange: (listener) => {
      live.add(listener);
      return () => live.delete(listener);
    },
    onDeparted: departed,
  });
  return { store, reads, departed, live };
}
const settle = () => vi.advanceTimersByTimeAsync(0);

describe("ce que l'assistante a préparé, partagé entre les écrans", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("une seule lecture pour tous les écrans, plus souvent quand un message va partir", async () => {
    let board = NO_PREPARATIONS;
    const { store, reads } = setup(async () => board);
    const stops = [store.subscribe(() => undefined), store.subscribe(() => undefined)];
    await settle();
    expect(reads).toHaveBeenCalledTimes(1);
    board = leaving;
    await vi.advanceTimersByTimeAsync(QUIET_MS);
    expect(store.view().board?.partent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(LEAVING_MS);
    expect(reads).toHaveBeenCalledTimes(3);
    for (const stop of stops) stop();
    await vi.advanceTimersByTimeAsync(QUIET_MS);
    expect(reads).toHaveBeenCalledTimes(3);
  });

  it("prévient les autres écrans quand un message est parti", async () => {
    let board = leaving;
    const { store, departed } = setup(async () => board);
    store.subscribe(() => undefined);
    await settle();
    expect(departed).not.toHaveBeenCalled();
    board = NO_PREPARATIONS;
    await store.refresh();
    expect(departed).toHaveBeenCalledTimes(1);
  });

  it("garde l'écran rempli si une lecture échoue", async () => {
    let cut = false;
    const { store } = setup(() => (cut ? Promise.reject(new Error("réseau")) : settled(leaving)));
    store.subscribe(() => undefined);
    await settle();
    cut = true;
    await store.refresh();
    expect(store.view()).toEqual({ board: leaving, failed: true });
  });

  it("une lecture partie avant une décision n'efface pas la suivante", async () => {
    const answers: ((board: PreparationBoard) => void)[] = [];
    const { store } = setup(() => new Promise((resolve) => answers.push(resolve)));
    store.subscribe(() => undefined);
    const after = store.refresh();
    answers[1]?.(NO_PREPARATIONS);
    await after;
    answers[0]?.(leaving);
    await settle();
    expect(store.view().board).toEqual(NO_PREPARATIONS);
  });

  it("ne lit rien en arrière-plan, relit au retour, et ne redemande pas ce qui n'est pas en service", async () => {
    let front = true;
    const { store, reads, live } = setup(
      async () => leaving,
      () => front,
    );
    store.subscribe(() => undefined);
    await settle();
    front = false;
    await vi.advanceTimersByTimeAsync(QUIET_MS);
    expect(reads).toHaveBeenCalledTimes(1);
    for (const listener of live) listener();
    await settle();
    expect(reads).toHaveBeenCalledTimes(2);

    const off = setup(async () => null);
    off.store.subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(QUIET_MS * 3);
    expect(off.reads).toHaveBeenCalledTimes(1);
  });
});

const settled = <T>(value: T) => Promise.resolve(value);
