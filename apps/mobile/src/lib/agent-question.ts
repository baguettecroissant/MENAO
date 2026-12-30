import { router, type Href } from "expo-router";

/**
 * Question posée à Manon d'un toucher, depuis un autre écran (F-486). Gardée en mémoire et jamais
 * dans l'adresse : un lien reçu d'ailleurs ne doit pas pouvoir la faire agir.
 */
let waiting: string | null = null;

export function askAssistant(question: string, { replace = false } = {}): void {
  waiting = question;
  // `replace` : la discussion prend la place de l'écran d'où vient la question.
  router[replace ? "replace" : "push"]("/pro-assistante" as Href);
}

/** La question en attente, une seule fois. */
export function takeAssistantQuestion(): string | null {
  const question = waiting;
  waiting = null;
  return question;
}
