/**
 * « Mes échanges avec MENAO » (ADR 0041, 0596) : ce qu'une personne retrouve de ses dossiers.
 * Certains dossiers sont ouverts par MENAO, sans que la personne ait rien écrit : leur texte
 * d'origine est un résumé pour l'équipe, jamais « votre message ».
 */

/** Dossiers ouverts automatiquement, au nom de la personne concernée. */
const OPENED_BY_MENAO: readonly string[] = [
  "demande_sans_reponse",
  "reserves",
  "accompagnement",
  "particulier_a_verifier",
];

/** Dossiers suivis ailleurs (Demandes, équipe) : ici seulement une fois la réponse reçue. */
const FOLLOWED_ELSEWHERE: readonly string[] = [
  "reserves",
  "accompagnement",
  "particulier_a_verifier",
  "demande_signalee",
  "rappel_pro",
];

/** Le texte d'origine a été écrit par la personne : il peut s'afficher comme « votre message ». */
export function isOwnExchange(type: string): boolean {
  return !OPENED_BY_MENAO.includes(type);
}

/** Dossier présent dans la liste : toujours, ou dès que l'équipe y a répondu. */
export function showsInExchanges(type: string, answered: boolean): boolean {
  return answered || !FOLLOWED_ELSEWHERE.includes(type);
}
