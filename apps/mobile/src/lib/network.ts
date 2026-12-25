/**
 * Coupures de réseau vues par l'application (F-377). Supabase rend `null` aussi bien pour une
 * lecture impossible que pour une absence : l'heure de la dernière coupure permet de les
 * distinguer, et de ne jamais remplacer un écran rempli par un message d'erreur.
 */
let failedAt = 0;

export function noteNetworkFailure(at: number = Date.now()): void {
  failedAt = at;
}

/** Vrai si une requête a échoué faute de réseau (ou de serveur) depuis `since`. */
export function networkFailedSince(since: number): boolean {
  return failedAt >= since;
}

/** `fetch` donné à Supabase : note les coupures. Une lecture abandonnée par l'écran n'en est pas une. */
export const watchedFetch: typeof fetch = async (input, init) => {
  try {
    const response = await fetch(input, init);
    if (response.status >= 500) noteNetworkFailure();
    return response;
  } catch (error) {
    if (!(error instanceof Error && error.name === "AbortError")) noteNetworkFailure();
    throw error;
  }
};
