import type { AssistantCall } from "@menao/core";
import { router, type Href } from "expo-router";
import { useSyncExternalStore } from "react";
import { declineCall, endCall, loadCall } from "./calls";
import { emitLiveChange } from "./live-signal";

/**
 * L'appel de l'assistante d'un écran à l'autre (F-510, ADR 0669) : la sonnerie, la conversation, puis
 * ce qui attend. Gardé ici et jamais dans une adresse : un lien ne peut ni décrocher, ni refuser.
 */
type Desk = {
  /** La conversation en cours. */
  call: AssistantCall | null;
  /** « Répondre » touché dans la notification : l'écran décroche dès qu'il l'a. */
  answer: boolean;
  /** Raccroché : ses dernières notes prises, elle dira ce qui attend. */
  ended: boolean;
  /** « 3 choses sont prêtes » : en haut de l'écran. */
  notice: { text: string; waiting: boolean } | null;
  /** Dernier appel réglé sur ce téléphone : il ne sonne plus ici. */
  settled: string | null;
};
let desk: Desk = { call: null, answer: false, ended: false, notice: null, settled: null };
const listeners = new Set<() => void>();
const view = () => desk;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useCallDesk = (): Desk => useSyncExternalStore(subscribe, view, view);
export function setDesk(change: Partial<Desk>): void {
  desk = { ...desk, ...change };
  for (const listener of [...listeners]) listener();
}

export const CALL_PATH = "/pro-appel";
let shown = false;
/** L'écran d'appel, une seule fois : la sonnerie et la notification touchée le demandent toutes deux. */
export function showCall(answer = false): void {
  if (answer) setDesk({ answer });
  if (shown) return;
  shown = true;
  router.push(CALL_PATH as Href);
}
export const callScreenLeft = () => {
  shown = false;
  if (desk.answer) setDesk({ answer: false });
};

/**
 * Raccroche, puis relit la discussion ; `written` : ce qu'elle n'a pas eu le temps de dire s'y écrit.
 */
export async function hangUp(written: boolean, reload: () => Promise<unknown>): Promise<void> {
  const { call } = desk;
  if (!call) return;
  setDesk({ call: null });
  await endCall(call.id, written).catch(() => null);
  await reload().catch(() => null);
  if (!written) setDesk({ ended: true });
}

/** Refusé : elle écrit le point dans la discussion. */
export async function refuseCall(id: string): Promise<void> {
  setDesk({ settled: id });
  await declineCall(id).catch(() => null);
  emitLiveChange();
}

/** « Refuser » touché dans la notification : sans ouvrir l'application. */
export async function refuseRinging(): Promise<void> {
  const call = await loadCall().catch(() => null);
  if (call?.statut === "sonne") await refuseCall(call.id);
}
