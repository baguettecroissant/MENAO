import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";

const bar = "animate-pulse rounded-md bg-border/70 motion-reduce:animate-none";

/**
 * Écran de chargement d'une page des espaces connectés (ADR 0404), à la forme d'une page : titre,
 * sous-titre, cartes. Affiché tout de suite au clic sur un lien du menu, à la place du contenu, le
 * temps que le serveur prépare la page : le menu reste en place et l'action se voit aussitôt.
 */
export function PageLoading({
  cards = 2,
  inMain = false,
  cover,
}: {
  cards?: number;
  /** La mise en page porte déjà le <main> (back-office). */
  inMain?: boolean;
  /** Couverture déjà connue, à la place du titre (accueil du particulier, F-353). */
  cover?: ReactNode;
}) {
  const Root = inMain ? "div" : "main";
  return (
    <Root className="flex-1" aria-busy="true" aria-live="polite">
      <span className="sr-only">{fr.pageLoading}</span>
      {cover}
      <div
        className={
          inMain
            ? "relative flex w-full flex-col gap-6"
            : cover
              ? "relative mx-auto flex w-full max-w-app flex-col gap-6 px-4 pb-8 sm:px-6"
              : "mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10"
        }
      >
        {!cover && (
          <div className="flex flex-col gap-3">
            <span className={`${bar} h-9 w-56`} />
            <span className={`${bar} h-4 w-full max-w-md`} />
          </div>
        )}
        {Array.from({ length: cards }, (_, i) => (
          <div
            key={i}
            className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
          >
            <span className={`${bar} h-5 w-40`} />
            {[0, 1, 2].map((j) => (
              <div key={j} className="flex items-center gap-3 border-t border-border pt-3">
                <span className={`${bar} size-10 shrink-0 rounded-input`} />
                <span className="flex flex-1 flex-col gap-2">
                  <span className={`${bar} h-4 w-2/3`} />
                  <span className={`${bar} h-3 w-1/2`} />
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Root>
  );
}
