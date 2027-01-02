"use client";

import { messageTarget } from "@menao/core";
import type { Database } from "@menao/db";
import { Lock, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fr } from "@/i18n/fr";
import { formatListDate } from "@/lib/format";
import { searchMessages, type MessageSearch } from "@/lib/messages/actions";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { ConversationList } from "./conversation-list";

const t = fr.messages;
type ConversationRow = Database["public"]["Functions"]["my_conversations"]["Returns"][number];

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Liste des conversations de l'artisan avec recherche (client, chantier) et filtre « Non lus »
 * (refonte « Nette », ADR 0249). Filtrage dans le navigateur, sur la liste déjà lue. Dès deux
 * lettres, recherche aussi dans le texte des messages et des notes internes (F-331) ; un résultat
 * ouvre la conversation à ce message (F-491).
 */
export function ConversationBrowser({
  rows,
  avatarUrls,
  now,
  activeId,
  base = "/pro/messages",
  tradeCodes,
}: {
  base?: "/pro/messages" | "/pro/decouvrir/messages" | "/mon-espace/messages";
  rows: readonly ConversationRow[];
  avatarUrls: ReadonlyMap<string, string>;
  now: Date;
  activeId?: string;
  tradeCodes?: Readonly<Record<string, string>>;
}) {
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const needle = normalize(query.trim());
  const term = query.trim();
  const searchable = base !== "/pro/decouvrir/messages" && term.length >= 2;
  const [found, setFound] = useState<{ term: string; result: MessageSearch | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!searchable) return;
    let live = true;
    const timer = setTimeout(() => {
      void reachServer(searchMessages(term)).then((reply) => {
        if (live) setFound({ term, result: reply && "hits" in reply ? reply : null });
      });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [term, searchable, attempt]);
  // Null : la recherche court encore.
  const search = searchable && found?.term === term ? found : null;
  const hits = search?.result?.hits ?? [];
  const unreadCount = rows.filter((r) => r.unread > 0).length;
  const shown = rows.filter(
    (r) =>
      (!unreadOnly || r.unread > 0) &&
      (!needle || normalize(`${r.other_name} ${r.title}`).includes(needle)),
  );
  const chip =
    "inline-flex min-h-8 items-center gap-1 rounded-chip px-2.5 text-xs font-bold aria-pressed:bg-ink aria-pressed:text-surface bg-border/70 text-label focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Téléphone : liste en carte ; grand écran : colonne de gauche, sans cadre. */}
      <div className="flex flex-col gap-2.5 lg:border-b lg:border-border lg:px-4 lg:pt-4 lg:pb-3">
        <label className="flex h-11 items-center gap-2 rounded-input border border-border bg-surface px-3.5 text-muted-foreground focus-within:ring-4 focus-within:ring-primary/20">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">{t.searchLabel}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={base === "/mon-espace/messages" ? t.searchClient : t.search}
            className="min-w-0 flex-1 bg-transparent text-base text-ellipsis text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
          />
        </label>
        <div role="group" aria-label={t.filtersLabel} className="flex gap-2">
          <button
            type="button"
            aria-pressed={!unreadOnly}
            onClick={() => setUnreadOnly(false)}
            className={chip}
          >
            {t.all} · {rows.length}
          </button>
          <button
            type="button"
            aria-pressed={unreadOnly}
            onClick={() => setUnreadOnly(true)}
            className={chip}
          >
            {t.unreadFilter} · {unreadCount}
          </button>
        </div>
      </div>
      <div className="overflow-hidden max-lg:rounded-card max-lg:border max-lg:border-border max-lg:shadow-card lg:-mt-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {shown.length === 0 && !searchable ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t.noMatch}</p>
        ) : shown.length === 0 ? null : (
          <ConversationList
            rows={shown}
            basePath={base}
            avatarUrls={avatarUrls}
            now={now}
            activeId={activeId}
            framed={false}
            tradeCodes={tradeCodes}
          />
        )}
        {searchable && (
          <section aria-label={t.searchResults} className="border-t border-border bg-surface">
            <h2 className="px-4 pt-4 pb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase sm:px-5">
              {t.searchResults}
            </h2>
            {search === null ? (
              <p role="status" className="px-4 pb-4 text-sm text-muted-foreground sm:px-5">
                {t.searching}
              </p>
            ) : search.result === null ? (
              <div role="alert" className="flex flex-col items-start gap-1 px-4 pb-4 sm:px-5">
                <p className="text-sm text-danger">{t.searchFailed}</p>
                <button
                  type="button"
                  onClick={() => {
                    setFound(null);
                    setAttempt((n) => n + 1);
                  }}
                  className="min-h-10 rounded-sm text-sm font-semibold text-primary-strong underline-offset-2 hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  {t.retry}
                </button>
              </div>
            ) : hits.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-5">{t.noMessageMatch}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {hits.map((h) => (
                  <li key={h.id}>
                    <Link
                      href={
                        `${base}/${h.chantierId}?message=${encodeURIComponent(messageTarget(h))}` as AnyRoute
                      }
                      className="flex flex-col gap-0.5 px-4 py-3 hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-5"
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-bold">
                          {h.otherName} · {h.title}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatListDate(h.at, now)}
                        </span>
                      </span>
                      <span className="line-clamp-2 flex items-start gap-1 text-[0.8125rem] text-muted-foreground">
                        {h.note && <Lock aria-hidden="true" className="mt-0.5 size-3 shrink-0" />}
                        <Highlight text={h.mine ? `${t.you}${h.body}` : h.body} term={term} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {search?.result?.more && (
              <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-5">
                {t.searchCapped(hits.length)}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

/** Mots cherchés en gras dans l'extrait (sans tenir compte des accents ni des majuscules). */
function Highlight({ text, term }: { text: string; term: string }) {
  const needle = normalize(term);
  const at = normalize(text).indexOf(needle);
  if (!needle || at < 0) return <span>{text}</span>;
  // Les lettres sans accent gardent la même longueur que l'original (une lettre par lettre).
  const start = Math.max(0, at - 40);
  return (
    <span>
      {start > 0 && "…"}
      {text.slice(start, at)}
      <mark className="rounded-sm bg-warning-soft font-semibold text-foreground">
        {text.slice(at, at + needle.length)}
      </mark>
      {text.slice(at + needle.length)}
    </span>
  );
}
