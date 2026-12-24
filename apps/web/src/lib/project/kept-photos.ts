/**
 * Photos choisies dans la recherche de l'accueil (F-01), passées à la page de saisie : la navigation
 * se fait sans recharger la page, elles restent donc en mémoire (rien n'est envoyé d'ici). Reprises
 * une seule fois, comme la demande préparée par l'assistant (`assistant-draft.ts`).
 */
const NONE: File[] = [];
let kept = NONE;

export function keepPhotos(files: File[]): void {
  kept = files;
}

/** Lecture sans effet (initialisation de l'état) ; `clearPhotos` les retire ensuite. */
export function peekPhotos(): File[] {
  return kept;
}

export function clearPhotos(): void {
  kept = NONE;
}
