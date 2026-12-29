import { List, Map as MapIcon, Route as RouteIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { fr } from "@/i18n/fr";

const t = fr.commercialField.terrain;

const TABS = [
  { key: "liste", href: "/commercial/prospects", icon: List },
  { key: "carte", href: "/commercial/prospects?vue=carte", icon: MapIcon },
  { key: "tournee", href: "/commercial/tournee", icon: RouteIcon },
] as const;

/**
 * Rubrique « Terrain » (ADR 0427) : la liste des prospects, leur carte et la tournée sont trois
 * vues d'un même endroit. `hrefs` remplace une adresse (la liste garde ses filtres).
 */
export function TerrainTabs({
  active,
  hrefs,
}: {
  active: (typeof TABS)[number]["key"];
  hrefs?: Partial<Record<(typeof TABS)[number]["key"], string>>;
}) {
  return (
    <nav
      aria-label={t.viewsLabel}
      className="flex w-full gap-1 rounded-2xl border border-border bg-surface p-1 sm:w-auto sm:self-start lg:self-auto"
    >
      {TABS.map(({ key, href, icon: Icon }) => (
        <Link
          key={key}
          href={(hrefs?.[key] ?? href) as Route}
          aria-current={active === key ? "page" : undefined}
          className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-label hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-[current=page]:bg-foreground aria-[current=page]:text-white sm:flex-none"
        >
          <Icon aria-hidden="true" className="size-4" />
          {t.views[key]}
        </Link>
      ))}
    </nav>
  );
}
