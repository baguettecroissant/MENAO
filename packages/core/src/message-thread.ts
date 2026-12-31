/** Fil d'une conversation (F-330, F-491) : pages récentes et anciennes réunies dans un seul fil. */

/** Fichiers joints au plus en un envoi (F-491) : ils partent l'un après l'autre. */
export const MAX_MESSAGE_FILES = 10;
/** Résultats montrés dans la recherche des messages ; un de plus est demandé pour le savoir. */
export const MESSAGE_SEARCH_LIMIT = 30;

/** `at` : date d'envoi donnée par la base, absente des exemples. */
export type ThreadMessage = { id: string; at?: string };
export type MessageThread<T> = { messages: T[]; hasOlder: boolean };

/**
 * Deux pages d'un même fil réunies, sans doublon, de la plus ancienne à la plus récente. Un message
 * présent dans les deux garde sa version de `recent` (lu entre-temps, créneau choisi…). Les dates de
 * la base se comparent telles quelles : elles vont jusqu'à la microseconde, `Date` non.
 */
export function mergeMessages<T extends ThreadMessage>(
  older: readonly T[],
  recent: readonly T[],
): T[] {
  const newer = new Map(recent.map((m) => [m.id, m]));
  const merged = [...older.filter((m) => !newer.has(m.id)), ...newer.values()];
  if (merged.some((m) => m.at === undefined)) return merged;
  return merged.sort((a, b) => {
    const [x, y] = [a.at ?? "", b.at ?? ""];
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

/**
 * Page récente relue : les messages déjà vus restent, même poussés hors de cette page par les
 * nouveaux. Si plus rien ne les relie (longue absence), le fil repart de la page relue plutôt que
 * de cacher un trou.
 */
export function followThread<T extends ThreadMessage>(
  thread: MessageThread<T>,
  page: MessageThread<T>,
): MessageThread<T> {
  const first = page.messages[0];
  if (!first || thread.messages.length === 0) return page;
  const ids = new Set(page.messages.map((m) => m.id));
  if (page.hasOlder && !thread.messages.some((m) => ids.has(m.id))) return page;
  // La page relue fait foi pour la période qu'elle couvre.
  const kept = thread.messages.filter(
    (m) => ids.has(m.id) || m.at === undefined || first.at === undefined || m.at <= first.at,
  );
  return { messages: mergeMessages(kept, page.messages), hasOlder: thread.hasOlder };
}

/** Page plus ancienne ajoutée en tête du fil. */
export function prependPage<T extends ThreadMessage>(
  thread: MessageThread<T>,
  page: MessageThread<T>,
): MessageThread<T> {
  return { messages: mergeMessages(page.messages, thread.messages), hasOlder: page.hasOlder };
}

/** Pages lues au plus pour rejoindre un message ancien. */
const MAX_PAGES = 50;

/**
 * Pages anciennes à ajouter pour atteindre un message trouvé par la recherche (F-491). `found` :
 * il est dans le fil ; `failed` : une page n'a pas pu être lue (celles d'avant sont gardées).
 */
export async function loadThreadUntil<T extends ThreadMessage>(
  thread: MessageThread<T>,
  target: { id: string; at: string },
  loadOlder: (before: string) => Promise<MessageThread<T> | null>,
): Promise<{ older: MessageThread<T> | null; found: boolean; failed: boolean }> {
  let current = thread;
  let older: MessageThread<T> | null = null;
  const has = () => current.messages.some((m) => m.id === target.id);
  for (let page = 0; page < MAX_PAGES && !has(); page += 1) {
    const before = current.messages.find((m) => m.at)?.at;
    if (!current.hasOlder || !before || before < target.at) break;
    const next = await loadOlder(before);
    if (!next) return { older, found: false, failed: true };
    current = prependPage(current, next);
    older = older ? prependPage(older, next) : next;
  }
  return { older, found: has(), failed: false };
}

/** Message visé par un lien de la recherche : « identifiant_date », dans l'adresse. */
export const messageTarget = (hit: { id: string; at: string }) => `${hit.id}_${hit.at}`;

export function parseMessageTarget(value: string): { id: string; at: string } | null {
  const [id, at, rest] = value.split("_");
  if (!id || !at || rest !== undefined) return null;
  return /^[0-9a-f-]{36}$/i.test(id) && Number.isFinite(Date.parse(at)) ? { id, at } : null;
}

/** Message envoyé dont on attend l'arrivée ; `after` : date du dernier message reçu avant l'envoi. */
export type SentMessage = {
  body: string;
  after: string;
  status: "sending" | "failed";
  lost?: boolean;
};

/**
 * Envois à montrer encore sous le fil : ceux que la base n'a pas rendus, et ceux qu'elle a refusés.
 * Un envoi coupé (`lost`) a pu passer quand même : retrouvé dans le fil, il n'est plus à refaire.
 * Chaque message reçu ne vaut que pour un envoi (deux « ok » de suite restent deux messages).
 */
export function waitingMessages<P extends SentMessage>(
  sent: readonly P[],
  messages: readonly { id: string; mine: boolean; body: string | null; at?: string }[],
): P[] {
  const taken = new Set<string>();
  return sent.filter((p) => {
    if (p.status === "failed" && !p.lost) return true;
    const arrived = messages.find(
      (m) => m.mine && m.body === p.body && (m.at ?? "") > p.after && !taken.has(m.id),
    );
    if (arrived) taken.add(arrived.id);
    return !arrived;
  });
}
