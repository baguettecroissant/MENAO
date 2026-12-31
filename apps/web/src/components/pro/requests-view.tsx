"use client";

import { inboxGroups, matchRequests, REQUEST_SEARCH_FROM } from "@menao/core";
import { Inbox, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { formatDuration } from "@/lib/format";
import { Fold, FoldGroup } from "./fold";
import { InboxList, type InboxItem, type InboxOpen } from "./inbox-list";
import { ListGroupTitle } from "./list-group-title";

const t = fr.pro.onboarding.requests;
const l = fr.pro.worklists;

/** Grand écran (xl de Tailwind) : la demande choisie s'affiche à côté de la liste. */
const WIDE = "(min-width: 96rem)";

/**
 * Page « Demandes » (F-16, F-17 ; F-454, ADR 0616) : les demandes à traiter en grand, la plus
 * pressée en tête, et celles déjà traitées dans une ligne qui s'ouvre. Le temps de réponse moyen
 * est dit sous le titre. Même vue pour les vraies demandes et les exemples.
 * Lot 102 (ADR 0444) : avec `preview`, en grand écran, la liste reste à gauche et la demande
 * choisie s'affiche à droite sans changer de page ; sur un écran plus petit, le clic ouvre la fiche.
 */
export function RequestsView({
  rows,
  now,
  responseMinutes,
  base,
  example = false,
  notice,
  empty,
  tabs,
  preview,
}: {
  rows: readonly InboxItem[];
  now: Date;
  /** Temps de réponse moyen sur 6 mois (my_response_stats), null sans réponse. */
  responseMinutes: number | null;
  base?: string;
  example?: boolean;
  /** Bandeau au-dessus des demandes (exemples, limite de la formule). */
  notice?: ReactNode;
  /** État vide, à la place des listes. */
  empty?: ReactNode;
  /** Onglets « Demandes » et « Appels d'offres » (ADR 0287). */
  tabs?: ReactNode;
  /** Aperçu d'une demande à côté de la liste en grand écran (espace pro, hors exemples). */
  preview?: (id: string) => ReactNode;
}) {
  const { open, done } = inboxGroups(rows, now);
  const [chosen, setChosen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const shownDone = matchRequests(done, query);
  // Demande affichée : celle choisie si elle est toujours là, sinon la plus pressée.
  const selected =
    (chosen && rows.some((r) => r.request_id === chosen) ? chosen : null) ??
    open[0]?.request_id ??
    done[0]?.request_id ??
    null;
  const onOpen: InboxOpen | undefined = preview
    ? (id, event) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (window.matchMedia(WIDE).matches) {
          setChosen(id);
          return;
        }
        // Fiche affichée par le navigateur (ADR 0415), comme les autres liens de l'espace.
        window.history.pushState(null, "", event.currentTarget.href);
        window.scrollTo(0, 0);
      }
    : undefined;
  const aside = preview && selected && !empty;
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="text-[0.9375rem] text-label sm:text-base">
            {responseMinutes === null
              ? t.subtitle
              : fr.proLive.requests.answerTime(formatDuration(responseMinutes))}
          </p>
        </div>
        {tabs}
        {notice}
        {empty ??
          (open.length > 0 || done.length > 0 ? (
            <div
              className={
                aside
                  ? "grid items-start gap-6 2xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] 3xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]"
                  : "flex flex-col gap-6"
              }
            >
              <div className="flex min-w-0 flex-col gap-6">
                {open.length > 0 && (
                  <section aria-labelledby="demandes-a-traiter" className="flex flex-col gap-3">
                    <ListGroupTitle
                      id="demandes-a-traiter"
                      title={l.openGroup}
                      count={open.length}
                    />
                    <InboxList
                      rows={open}
                      now={now}
                      base={base}
                      example={example}
                      onOpen={onOpen}
                      selectedId={aside ? selected : null}
                    />
                  </section>
                )}
                {done.length > 0 && (
                  <FoldGroup>
                    <Fold
                      icon={Inbox}
                      title={l.doneGroup}
                      detail={fr.proLive.requests.doneCount(done.length)}
                      open={open.length === 0}
                      flush
                    >
                      {done.length >= REQUEST_SEARCH_FROM && (
                        <div className="relative border-b border-border px-4 py-3 sm:px-5">
                          <Search
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 left-8 size-5 -translate-y-1/2 text-muted-foreground sm:left-9"
                          />
                          <input
                            type="search"
                            aria-label={l.doneSearch}
                            placeholder={l.doneSearch}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            className="h-12 w-full rounded-pill bg-background pr-4 pl-12 text-base text-foreground placeholder:text-muted-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                          />
                        </div>
                      )}
                      {shownDone.length === 0 ? (
                        <p className="px-5 py-6 text-center text-sm text-muted-foreground">
                          {l.doneNoMatch}
                        </p>
                      ) : (
                        <InboxList
                          rows={shownDone}
                          now={now}
                          variant="done"
                          label={l.doneGroup}
                          base={base}
                          example={example}
                          onOpen={onOpen}
                          selectedId={aside ? selected : null}
                        />
                      )}
                    </Fold>
                  </FoldGroup>
                )}
              </div>
              {aside && (
                <aside
                  aria-label={fr.proLive.requests.preview}
                  className="sticky top-6 hidden min-w-0 2xl:block"
                >
                  {preview(selected)}
                </aside>
              )}
            </div>
          ) : null)}
      </div>
    </main>
  );
}
