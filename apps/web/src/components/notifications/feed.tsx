"use client";

import { collapseSameLink, notificationGroups } from "@menao/core";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatTimeAgo } from "@/lib/format";
import { loadOlderNotifications, markNotificationsRead } from "@/lib/notifications/actions";
import type { CenterItem, NotificationCursor } from "@/lib/notifications/center";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.notificationCenter;

/**
 * Liste du centre de notifications (F-41) par pages (ADR 0441) : les 20 plus récentes, rangées
 * par jour, puis « Afficher les notifications plus anciennes » ajoute les 20 suivantes.
 * Lecture (F-267) : une notification est lue quand on l'ouvre (ou qu'on déplie son groupe), ou
 * toutes d'un coup avec « Tout marquer comme lu » ; ouvrir le centre ne marque rien.
 */
export function NotificationFeed({
  initial,
  initialNext,
}: {
  initial: CenterItem[];
  initialNext: NotificationCursor | null;
}) {
  const [items, setItems] = useState(initial);
  const [next, setNext] = useState(initialNext);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [now] = useState(() => new Date());
  const router = useRouter();
  const groups = notificationGroups(items, now);
  const unreadCount = items.filter((item) => item.unread).length;

  /** Lues à l'écran tout de suite, puis en base ; la cloche suit au prochain rendu serveur. */
  const markRead = (ids: string[] | undefined) => {
    const set = ids && new Set(ids);
    if (set && !items.some((item) => item.unread && set.has(item.id))) return;
    setItems((current) =>
      current.map((item) => (!set || set.has(item.id) ? { ...item, unread: false } : item)),
    );
    void markNotificationsRead(ids).then(() => router.refresh());
  };

  const loadMore = () => {
    if (!next) return;
    setFailed(false);
    startTransition(async () => {
      try {
        const page = await loadOlderNotifications(next);
        setItems((current) => [
          ...current,
          ...page.items.filter((item) => !current.some((c) => c.id === item.id)),
        ]);
        setNext(page.next);
      } catch {
        setFailed(true);
      }
    });
  };

  const line = (item: CenterItem, extra?: ReactNode) => (
    <>
      <span
        aria-hidden="true"
        className={`mt-1.5 size-2.5 shrink-0 rounded-full ${item.unread ? "bg-primary" : "bg-transparent"}`}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`text-[0.9375rem] ${item.unread ? "font-bold" : "font-semibold"}`}>
          {frenchSpacing(item.title)}
          {item.unread && <span className="sr-only"> ({t.unread})</span>}
          {extra}
        </span>
        <span className="text-sm text-muted-foreground">{frenchSpacing(item.preview)}</span>
      </span>
      <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
        {formatTimeAgo(item.createdAt, now)}
      </span>
    </>
  );
  const rowClass = (unread: boolean) =>
    `flex items-start gap-3 px-4 py-4 hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-5 ${
      unread ? "bg-primary-softer/40" : ""
    }`;

  const row = (item: CenterItem & { count: number; items: CenterItem[] }) => {
    if (item.count === 1) {
      return (
        <li key={item.id}>
          <Link
            href={item.href as AnyRoute}
            onClick={() => markRead([item.id])}
            className={rowClass(item.unread)}
          >
            {line(item)}
          </Link>
        </li>
      );
    }
    // Même type et même page (F-267) : une ligne avec leur nombre, qui se déplie.
    const ids = item.items.map((i) => i.id);
    return (
      <li key={item.id}>
        <details
          className="group"
          onToggle={(event) => {
            if (event.currentTarget.open) markRead(ids);
          }}
        >
          <summary
            className={`${rowClass(item.unread)} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
          >
            {line(
              item,
              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-background px-2 py-0.5 align-middle text-xs font-semibold text-label">
                {t.count(item.count)}
                <ChevronDown
                  aria-hidden="true"
                  className="size-3.5 transition-transform group-open:rotate-180"
                />
              </span>,
            )}
          </summary>
          <ul className="flex flex-col divide-y divide-border border-t border-border bg-background/40">
            {item.items.map((child) => (
              <li key={child.id}>
                <Link
                  href={child.href as AnyRoute}
                  onClick={() => markRead([child.id])}
                  className={`${rowClass(false)} pl-9 sm:pl-10`}
                >
                  {line({ ...child, unread: false })}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      </li>
    );
  };
  const group = (key: string, title: string, list: CenterItem[]) =>
    list.length > 0 && (
      <section
        key={key}
        aria-labelledby={`notifications-${key}`}
        className="overflow-hidden rounded-card border border-border bg-surface shadow-card"
      >
        <h2 id={`notifications-${key}`} className="px-4 pt-4 pb-2.5 text-base sm:px-5">
          {title}
        </h2>
        <ul className="flex flex-col divide-y divide-border border-t border-border">
          {collapseSameLink(list).map(row)}
        </ul>
      </section>
    );

  return (
    <>
      {unreadCount > 0 && (
        <div className="flex justify-end">
          <Button variant="secondary" block={false} onClick={() => markRead(undefined)}>
            {t.markAllRead}
          </Button>
        </div>
      )}
      {group("aujourdhui", t.today, groups.today)}
      {group("hier", t.yesterday, groups.yesterday)}
      {group("semaine", t.week, groups.week)}
      {group("plus-tot", t.earlier, groups.earlier)}
      <div className="flex flex-col items-center gap-2 pt-1" aria-live="polite">
        {next ? (
          <Button variant="secondary" onClick={loadMore} disabled={pending}>
            {pending ? t.loadingMore : t.more}
          </Button>
        ) : (
          items.length > initial.length && (
            <p className="text-sm text-muted-foreground">{t.allShown}</p>
          )
        )}
        {failed && <p className="text-sm text-danger">{t.moreError}</p>}
      </div>
    </>
  );
}
