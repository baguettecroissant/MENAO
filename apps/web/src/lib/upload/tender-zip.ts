/**
 * ZIP dont le DPGF vient d'être pris (F-412, ADR 0582) : ses plans servent ensuite à contrôler les
 * quantités, sur la page de l'appel d'offres. Gardé le temps de la visite, jamais envoyé ; un seul à
 * la fois. La page rechargée l'oublie : l'artisan redépose ses plans.
 */
export type WaitingZip = { file: File; plans: number };

let waiting: (WaitingZip & { tenderId: string }) | null = null;

export function keepZip(tenderId: string, zip: WaitingZip) {
  waiting = { ...zip, tenderId };
}

export const zipFor = (tenderId: string): WaitingZip | null =>
  waiting?.tenderId === tenderId ? waiting : null;

export function forgetZip() {
  waiting = null;
}
