/**
 * Adresse calculée, donnée à un lien ou à une redirection : `href={adresse as AnyRoute}`.
 *
 * Même effet que `as Route`, qui fait comparer l'adresse à toutes les pages du site (`typedRoutes`) :
 * plus d'une demi-seconde par lien, des minutes pour tout le projet. Ce type est l'un de ceux que
 * Next accepte d'emblée. Une adresse écrite en toutes lettres (`href="/pro"`) se passe de conversion
 * et reste vérifiée.
 */
export type AnyRoute = `${string}:${string}`;
