import { parisToday } from "./project";

const DAY_MS = 86_400_000;

/**
 * Notifications rangées en « Aujourd'hui », « Hier », « Cette semaine » (sept derniers jours) puis
 * « Plus tôt » (refonte « Nette », ADR 0258 ; par pages, ADR 0441), au jour de Paris ; l'ordre
 * d'arrivée est conservé dans chaque groupe.
 */
export function notificationGroups<T extends { createdAt: string }>(
  items: readonly T[],
  now: Date,
): { today: T[]; yesterday: T[]; week: T[]; earlier: T[] } {
  const today = Date.parse(parisToday(now));
  const groups = { today: [] as T[], yesterday: [] as T[], week: [] as T[], earlier: [] as T[] };
  for (const item of items) {
    const days = Math.round((today - Date.parse(parisToday(new Date(item.createdAt)))) / DAY_MS);
    const group =
      days <= 0
        ? groups.today
        : days === 1
          ? groups.yesterday
          : days < 7
            ? groups.week
            : groups.earlier;
    group.push(item);
  }
  return groups;
}
