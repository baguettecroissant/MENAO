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

/**
 * Notifications qui mènent à la même page dans un même groupe (devis reçu puis rappel du même
 * devis, par exemple) : une seule ligne, la plus récente, avec leur nombre ; non lue si l'une
 * l'est (lot 107). L'ordre d'arrivée est conservé.
 */
export function collapseSameLink<T extends { href: string; unread: boolean }>(
  items: readonly T[],
): (T & { count: number })[] {
  const byHref = new Map<string, T & { count: number }>();
  const out: (T & { count: number })[] = [];
  for (const item of items) {
    const first = byHref.get(item.href);
    if (first) {
      first.count += 1;
      first.unread ||= item.unread;
      continue;
    }
    const entry = { ...item, count: 1 };
    byHref.set(item.href, entry);
    out.push(entry);
  }
  return out;
}
