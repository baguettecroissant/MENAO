/**
 * Réponse tapée dans la notification d'un message (F-381) : gardée le temps d'ouvrir la
 * conversation, qui l'envoie comme un message ordinaire (bulle affichée tout de suite, texte rendu
 * dans le champ si l'envoi échoue).
 */
const replies = new Map<string, string>();

export function keepReply(chantierId: string, text: string): void {
  replies.set(chantierId, text);
}

/** Réponse à envoyer pour cette conversation, une seule fois. */
export function takeReply(chantierId: string): string | null {
  const text = replies.get(chantierId) ?? null;
  replies.delete(chantierId);
  return text;
}
