"use client";

import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";

/**
 * Recherche des devis et des factures (F-491), au style de celle des dépenses : la liste se filtre
 * à la frappe, sans serveur. `children` : le filtre, à droite.
 */
export function MoneySearch({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  children?: ReactNode;
}) {
  return (
    <div role="search" className="flex items-center gap-2.5">
      <span className="relative min-w-0 flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={fr.pro.lists.searchMoney}
          placeholder={fr.pro.lists.search}
          className="h-12 w-full rounded-pill border border-border bg-surface pr-4 pl-12 text-base text-foreground placeholder:text-muted-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        />
      </span>
      {children}
    </div>
  );
}
