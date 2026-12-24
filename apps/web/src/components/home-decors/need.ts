/**
 * Besoin en cours d'écriture dans la recherche de l'accueil : ce que tape le visiteur, ou l'exemple
 * qui s'écrit tout seul. Le téléphone du décor le recopie en direct.
 */
export type Need = {
  text: string;
  /** Code du métier reconnu, s'il l'est. */
  trade: string | null;
  /** Écrit par le visiteur, et non un exemple. */
  own: boolean;
};

let need: Need = { text: "", trade: null, own: false };
const listeners = new Set<() => void>();

export const readNeed = (): Need => need;

export function tellNeed(next: Need): void {
  if (next.text === need.text && next.trade === need.trade && next.own === need.own) return;
  need = next;
  for (const listener of listeners) listener();
}

export function onNeed(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
