import type { VisitCall, VisitCallRefusal } from "./visit-call";

/** Textes de l'appel de confirmation d'une visite (F-508), communs au site et à l'application. */
export const VISIT_CALL_TEXTS = {
  start: (name: string) => `Faire appeler par ${name}`,
  again: (name: string) => `Faire rappeler par ${name}`,
  hint: (name: string) =>
    `${name} appelle votre client maintenant, lui rappelle la visite et note sa réponse ici. Un appel compte comme un SMS du mois.`,
  starting: "L'appel part…",
  live: (name: string) => `${name} appelle votre client…`,
  liveHint: "Vous pouvez fermer cette fiche : la réponse s'affichera dans votre agenda.",
  told: (note: string) => `Son message : « ${note} »`,
  demonstration: "Compte de démonstration : aucun vrai appel ne part.",
  refusals: {
    non_inclus: "L'appel de vos clients n'est pas compris dans votre formule.",
    quota: "Vous avez utilisé tous vos appels et SMS du mois. Le compteur repart le 1er.",
    heure: "Les appels partent de 9 h à 19 h, jamais le dimanche ni un jour férié.",
    trop_tot: "L'appel est possible à partir de sept jours avant la visite.",
    passe: "Cette visite n'est plus à confirmer.",
    sans_numero: "Ce client n'a pas donné de numéro français valide.",
    refuse: "Ce client a demandé à ne plus être appelé. Écrivez-lui plutôt.",
    trop: "Ce client a déjà été appelé deux fois aujourd'hui pour cette visite.",
    en_cours: "Un appel est déjà en cours. Attendez qu'il se termine.",
    indisponible: "L'appel n'a pas pu partir. Réessayez dans un instant.",
  } satisfies Record<VisitCallRefusal, string>,
} as const;

/** Ce qu'a donné l'appel, en une phrase ; `time` : « 16 h 04 ». */
export function visitCallResult(call: VisitCall, name: string, time: string): string {
  if (call.status === "repondeur") return `Répondeur à ${time} : ${name} a laissé un message.`;
  if (call.status === "sans_reponse") return `Pas de réponse à ${time}.`;
  if (call.status === "echec") return `L'appel de ${time} n'a pas abouti.`;
  if (call.answer === "confirme") return `Visite confirmée au téléphone à ${time}.`;
  if (call.answer === "a_decaler") return `Au téléphone à ${time}, le client demande à décaler.`;
  return `Le client a décroché à ${time}, sans dire s'il sera là.`;
}

/** Proposer un nouvel appel : personne n'a répondu, ou le client n'a pas tranché. */
export const canCallAgain = (call: VisitCall) =>
  call.status !== "lance" && call.answer !== "confirme" && call.answer !== "a_decaler";
