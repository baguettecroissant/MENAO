"use client";

import { parisDateTime, searchAgenda } from "@menao/core";
import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Drawer } from "@/components/drawer";
import { fr } from "@/i18n/fr";
import type { AgendaItem } from "@/lib/artisan/agenda";
import { formatDayLong } from "@/lib/format";
import { ItemCard } from "./item-card";

const tb = fr.pro.agenda.board;
const MAX = 30;

/** Retrouver un rendez-vous (F-450) : par client, ville ou chantier, passés récents et à venir. */
export function SearchDrawer({
  items,
  clientOf,
  detailOf,
  onOpen,
  onClose,
}: {
  /** Éléments où chercher ; null tant qu'ils se lisent. */
  items: readonly AgendaItem[] | null;
  clientOf: (item: AgendaItem) => string | null;
  detailOf: (item: AgendaItem) => string | null;
  onOpen: (item: AgendaItem) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => input.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, []);
  const found = searchAgenda(items ?? [], query, clientOf).slice(0, MAX);
  return (
    <Drawer open onClose={onClose} title={tb.searchLabel} backLabel={tb.searchClose} side>
      <label className="flex h-12 items-center gap-2.5 rounded-input border border-border-strong bg-input px-3.5 focus-within:border-primary">
        <span className="sr-only">{tb.searchLabel}</span>
        <Search aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        <input
          ref={input}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tb.searchPlaceholder}
          className="min-w-0 flex-1 bg-transparent text-base outline-none"
        />
      </label>
      {query.trim() !== "" &&
        (found.length > 0 ? (
          <ul className="flex flex-col gap-4">
            {found.map((item) => (
              <li key={item.id} className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-label">
                  {formatDayLong(parisDateTime(new Date(item.start)).date)}
                </span>
                <ItemCard item={item} detail={detailOf(item)} onOpen={() => onOpen(item)} />
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="text-[0.9375rem] text-muted-foreground">
            {items ? tb.searchEmpty : tb.searching}
          </p>
        ))}
    </Drawer>
  );
}
