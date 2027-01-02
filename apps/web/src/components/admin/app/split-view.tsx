"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { Face } from "@/components/admin/face";
import { fr } from "@/i18n/fr";
import { lastList } from "@/lib/admin/last-list";
import { adminQuery } from "@/lib/admin/queries";
import type { AdminViewKind } from "@/lib/admin/views/specs";
import type { AnyRoute } from "@/lib/route";

/**
 * Fiche à côté de sa liste (ADR 0422) : sur un grand écran, la fiche d'un artisan ou d'un ticket
 * garde à sa gauche la dernière liste consultée (filtre, recherche et page compris). Passer d'une
 * ligne à l'autre ne quitte pas la liste. En dessous de 1 800 px, la fiche s'affiche seule, comme
 * avant.
 */

const WIDE = "(min-width: 1800px)";

function subscribe(notify: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

/** Écran assez large pour montrer la liste à côté de la fiche. */
export function useWideScreen() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/**
 * Dernière liste consultée d'une rubrique, lue seulement sur un grand écran (le plus souvent déjà
 * dans le cache), et l'adresse pour y revenir.
 */
export function useListBeside<K extends AdminViewKind>(kind: K, path: string) {
  const wide = useWideScreen();
  const search = lastList(kind);
  const { data } = useQuery({ ...adminQuery(kind, undefined, search), enabled: wide });
  return { wide, view: wide ? data : undefined, href: search ? `${path}?${search}` : path };
}

export type SplitItem = {
  id: string;
  href: string;
  title: string;
  detail?: string | null;
  /** Petit repère à droite du titre (retard, état). */
  mark?: ReactNode;
};

export function SplitView({
  wide,
  title,
  allHref,
  items,
  activeId,
  children,
}: {
  wide: boolean;
  /** Nom de la liste (« Dossiers artisans »). */
  title: string;
  /** Adresse de la liste entière. */
  allHref: string;
  /** Lignes de la liste ; absentes le temps de la lecture. */
  items: readonly SplitItem[] | undefined;
  activeId: string;
  children: ReactNode;
}) {
  const t = fr.admin.split;
  const active = useRef<HTMLAnchorElement>(null);
  const count = items?.length ?? 0;
  // La ligne ouverte reste visible dans la liste.
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [activeId, count]);

  if (!wide) return <>{children}</>;
  return (
    <div className="fi-beside">
      <nav aria-label={t.label(title)} className="ad-card">
        <div className="ad-card-head">
          <h2>{title}</h2>
          <Link href={allHref as AnyRoute} className="ad-link">
            {t.all}
          </Link>
        </div>
        {items === undefined ? (
          <div aria-hidden="true" className="flex flex-col gap-3 p-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="flex flex-col gap-1.5">
                <span className="h-3.5 w-2/3 animate-pulse rounded bg-border/70 motion-reduce:animate-none" />
                <span className="h-3 w-1/2 animate-pulse rounded bg-border/70 motion-reduce:animate-none" />
              </span>
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <ul>
            {items.map((item) => {
              const current = item.id === activeId;
              return (
                <li key={item.id}>
                  <Link
                    ref={current ? active : undefined}
                    href={item.href as AnyRoute}
                    prefetch={false}
                    aria-current={current ? "page" : undefined}
                    className="fi-beside-row"
                  >
                    <Face name={item.title} size="m" />
                    <span className="ad-text">
                      <b>{item.title}</b>
                      {item.detail && <small>{item.detail}</small>}
                    </span>
                    {item.mark}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
