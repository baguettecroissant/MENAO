/**
 * Boutons des notifications push de l'application (F-381, ADR 0551) : « Accepter » et « Voir » sur
 * une nouvelle demande, « Répondre » sur un message, « Répondre » et « Refuser » quand l'assistante
 * appelle (F-510, ADR 0669). Fichier autonome (aucun import) : il est aussi
 * importé par l'Edge Function notify.
 */

/** Catégories connues de l'application (ni « : » ni « - » dans le nom : limite d'Expo). */
export const PUSH_CATEGORIES = {
  request: "menao_demande",
  message: "menao_message",
  call: "menao_appel",
} as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[keyof typeof PUSH_CATEGORIES];

export const PUSH_ACTIONS = {
  accept: "accepter",
  view: "voir",
  reply: "repondre",
  answer: "decrocher",
  decline: "refuser",
} as const;
/** Lien de la notification d'un appel ; l'écran lit lui-même l'appel qui sonne. */
export const CALL_LINK = "/pro/tableau-de-bord?assistante=appel";

/** Sonnerie d'un appel : canal Android et son du téléphone, trente secondes au plus (limite d'Apple). */
export const CALL_CHANNEL = "appels";
export const CALL_SOUND = "appel_manon.wav";
/** Passé ce délai, en secondes, un appel ne sonne plus : mieux vaut le point écrit. */
export const CALL_TTL_SECONDS = 45;

/** Boutons d'une notification, d'après son type : demande reçue et ses rappels, appel de l'assistante. */
export function pushCategoryFor(type: string, moment?: unknown): PushCategory | undefined {
  if (type === "assistante_message") return moment === "appel" ? PUSH_CATEGORIES.call : undefined;
  return type === "nouvelle_demande" || type === "demande_relance"
    ? PUSH_CATEGORIES.request
    : undefined;
}

export type PushActionTarget =
  | { kind: "accept"; requestId: string }
  | { kind: "reply"; chantierId: string; text: string }
  | { kind: "answer" }
  | { kind: "decline" };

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
  if (link === CALL_LINK) {
    if (actionId === PUSH_ACTIONS.answer) return { kind: "answer" };
    if (actionId === PUSH_ACTIONS.decline) return { kind: "decline" };
  }
  return null;
}
