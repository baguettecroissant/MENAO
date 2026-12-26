/**
 * Boutons des notifications push de l'application (F-381, ADR 0551) : « Accepter » et « Voir » sur
 * une nouvelle demande, « Répondre » sur un message. Fichier autonome (aucun import) : il est aussi
 * importé par l'Edge Function notify.
 */

/** Catégories connues de l'application (ni « : » ni « - » dans le nom : limite d'Expo). */
export const PUSH_CATEGORIES = { request: "menao_demande", message: "menao_message" } as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[keyof typeof PUSH_CATEGORIES];

export const PUSH_ACTIONS = { accept: "accepter", view: "voir", reply: "repondre" } as const;

/** Boutons d'une notification, d'après son type : demande reçue et ses rappels, rien d'autre. */
export function pushCategoryFor(type: string): PushCategory | undefined {
  return type === "nouvelle_demande" || type === "demande_relance"
    ? PUSH_CATEGORIES.request
    : undefined;
}

export type PushActionTarget =
  { kind: "accept"; requestId: string } | { kind: "reply"; chantierId: string; text: string };

const UUID = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})";
const REQUEST = new RegExp(`^/pro/demandes/${UUID}$`);
const CONVERSATION = new RegExp(`^/(?:pro|mon-espace)/messages/${UUID}$`);

/**
 * Ce que demande le bouton touché, ou null : la notification s'ouvre alors comme d'habitude
 * (toucher simple, « Voir », réponse vide, lien inattendu).
 */
export function pushActionTarget(
  actionId: string,
  link: unknown,
  userText?: string | null,
): PushActionTarget | null {
  if (typeof link !== "string") return null;
  if (actionId === PUSH_ACTIONS.accept) {
    const requestId = REQUEST.exec(link)?.[1];
    return requestId ? { kind: "accept", requestId } : null;
  }
  if (actionId === PUSH_ACTIONS.reply) {
    const chantierId = CONVERSATION.exec(link)?.[1];
    const text = userText?.trim();
    return chantierId && text ? { kind: "reply", chantierId, text } : null;
  }
  return null;
}
