"use client";

import { collapseSameLink, notificationGroups } from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatTimeAgo } from "@/lib/format";
import { loadOlderNotifications } from "@/lib/notifications/actions";
import type { CenterItem, NotificationCursor } from "@/lib/notifications/center";

const t = fr.notificationCenter;

/**
 * Liste du centre de notifications (F-41) par pages (ADR 0441) : les 20 plus récentes, rangées
 * par jour, puis « Afficher les notifications plus anciennes » ajoute les 20 suivantes.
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
  const groups = notificationGroups(items, now);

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

  const row = (item: CenterItem & { count: number }) => (
    <li key={item.id}>
      <Link
        href={item.href as Route}
        className={`flex items-start gap-3 px-4 py-4 hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-5 ${
          item.unread ? "bg-primary-softer/40" : ""
        }`}
      >
        <span
          aria-hidden="true"
          className={`mt-1.5 size-2.5 shrink-0 rounded-full ${item.unread ? "bg-primary" : "bg-transparent"}`}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={`text-[0.9375rem] ${item.unread ? "font-bold" : "font-semibold"}`}>
            {item.title}
            {item.unread && <span className="sr-only"> ({t.unread})</span>}
            {/* Même page, plusieurs notifications (lot 107) : une ligne, avec leur nombre. */}
            {item.count > 1 && (
              <span className="ml-2 inline-flex rounded-full bg-background px-2 py-0.5 align-middle text-xs font-semibold text-label">
                {t.count(item.count)}
              </span>
            )}
          </span>
          <span className="text-sm text-muted-foreground">{item.preview}</span>
        </span>
        <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
          {formatTimeAgo(item.createdAt, now)}
        </span>
      </Link>
    </li>
  );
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
