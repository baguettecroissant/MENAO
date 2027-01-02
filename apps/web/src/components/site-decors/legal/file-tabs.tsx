"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { AnyRoute } from "@/lib/route";

/** Onglets du dossier légal : debout à gauche de la feuille, ou couchés au-dessus sur téléphone. */
export function FileTabs({
  label,
  current,
  pages,
}: {
  label: string;
  current: string;
  pages: readonly { readonly href: string; readonly label: string }[];
}) {
  const list = useRef<HTMLUListElement>(null);
  // Sur téléphone, la rangée défile : l'onglet de la page est amené sous les yeux.
  useEffect(() => {
    const tab = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (tab) list.current?.scrollTo({ left: tab.offsetLeft - 20, behavior: "instant" });
  }, [current]);
  return (
    <nav aria-label={label} className="lf-nav">
      <ul ref={list} className="lf-tabs">
        {pages.map((page) => (
          <li key={page.href}>
            <Link
              href={page.href as AnyRoute}
              aria-current={page.href === current ? "page" : undefined}
              className="lf-tab"
            >
              {page.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
