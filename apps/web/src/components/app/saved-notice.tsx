"use client";

import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { fr } from "@/i18n/fr";
import { formatDayTimeInline } from "@/lib/format";
import { restoredDate } from "@/lib/query/saved";

const t = fr.savedReads;

/** Une relecture ordinaire passe inaperçue : le témoin ne sort que si elle dure. */
const PATIENCE_MS = 1200;

type Notice = { failed: boolean; at: number } | null;

/** Données de la mémoire de l'appareil affichées en ce moment : en cours de relecture, ou en échec. */
function currentNotice(queryClient: QueryClient): Notice {
  let notice: Notice = null;
  for (const query of queryClient.getQueryCache().getAll()) {
    if (!query.isActive()) continue;
    const at = restoredDate(queryClient, query.queryKey);
    if (at === null) continue;
    const { fetchStatus, status } = query.state;
    // Hors connexion, la lecture est en pause : même chose pour la personne.
    const failed = fetchStatus === "paused" || (fetchStatus === "idle" && status === "error");
    // Lecture pas encore lancée : rien à dire.
    if (!failed && fetchStatus !== "fetching") continue;
    if (!notice || (failed && !notice.failed) || (failed === notice.failed && at < notice.at))
      notice = { failed, at };
  }
  return notice;
}

/**
 * Témoin discret (F-506, ADR 0665) : l'écran montre les données de la dernière visite et la relecture
 * dure, ou n'a pas pu se faire. La personne sait alors de quand date ce qu'elle voit.
 */
export function SavedNotice() {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<Notice>(null);
  const waiting = notice !== null;
  useEffect(() => {
    let timer: number | undefined;
    const check = () => {
      // Rien d'affiché : on patiente ; affiché : il part dès que les données sont là.
      timer ??= window.setTimeout(
        () => {
          timer = undefined;
          setNotice(currentNotice(queryClient));
        },
        waiting ? 100 : PATIENCE_MS,
      );
    };
    const stop = queryClient.getQueryCache().subscribe(check);
    check();
    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, [queryClient, waiting]);

  if (!notice) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 lg:bottom-6"
    >
      <p className="pointer-events-auto flex min-h-9 items-center gap-2 rounded-pill border border-border bg-surface px-4 py-1.5 text-sm text-label shadow-raised">
        {notice.failed ? (
          <>
            {t.failed(formatDayTimeInline(new Date(notice.at).toISOString()))}
            <button
              type="button"
              className="min-h-9 font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              onClick={() => void queryClient.refetchQueries({ type: "active", stale: true })}
            >
              {fr.pageLate.retry}
            </button>
          </>
        ) : (
          <>
            <RefreshCw
              aria-hidden="true"
              className="size-4 animate-spin text-primary-strong motion-reduce:animate-none"
            />
            {t.updating}
          </>
        )}
      </p>
    </div>
  );
}
