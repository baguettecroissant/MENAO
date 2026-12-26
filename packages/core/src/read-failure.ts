/** Réponse d'une lecture en base, réduite à ce qui dit si elle a échoué. */
export type ReadOutcome = { status: number; error: { code?: string | null } | null };

/** Session arrivée à échéance pendant la lecture : la suivante passera avec un jeton renouvelé. */
const EXPIRED_SESSION = new Set(["PGRST301", "PGRST303"]);

/**
 * La lecture a échoué pour une raison passagère (réseau coupé, base occupée, délai dépassé) : on ne
 * sait pas si la donnée existe, donc on ne dit surtout pas qu'elle n'existe pas. Un refus (droits,
 * règle métier) ou une ligne absente n'en font pas partie.
 */
export function isPassingReadFailure({ status, error }: ReadOutcome): boolean {
  if (!error) return false;
  if (EXPIRED_SESSION.has(error.code ?? "")) return true;
  // 0 : aucune réponse reçue. 408 et 429 : trop long, trop de demandes. 5xx : panne du serveur.
  return status === 0 || status === 408 || status === 429 || status >= 500;
}
