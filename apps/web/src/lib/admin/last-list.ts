import type { AdminViewKind } from "./views/specs";

/**
 * Dernière liste consultée de chaque rubrique (filtre, recherche, page), le temps de la visite :
 * la fiche ouverte sur un grand écran montre cette liste à côté d'elle (ADR 0422). Rien n'est
 * gardé après un rechargement : la liste par défaut est alors montrée.
 */
const lists = new Map<AdminViewKind, string | undefined>();

export function rememberList(kind: AdminViewKind, search: string | undefined) {
  lists.set(kind, search);
}

export const lastList = (kind: AdminViewKind) => lists.get(kind);
