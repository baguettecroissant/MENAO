"use client";

import { ChevronRight } from "lucide-react";
import { fr } from "@/i18n/fr";
import { tradeOf, type AgendaEntry } from "@/lib/commercial/agenda-data";
import { sireneDisplayName } from "@menao/core";
import { entryName, hourOf, sentence } from "./people";

const t = fr.advisor;

/** Deuxième ligne d'un rendez-vous : où, ou de quoi il s'agit. */
export function entrySub(e: AgendaEntry): string | null {
  if (e.outcome) return t.ride.outcomes[e.outcome];
  if (e.kind === "tournee") return e.stops ? t.planning.stops(e.stops) : null;
  const where = sentence(tradeOf(e), sireneDisplayName(e.city));
  return where ?? (e.kind === "perso" ? null : t.planning.kinds[e.kind]);
}

export function EntryRow({
  entry,
  onOpen,
}: {
  entry: AgendaEntry;
  onOpen: (entry: AgendaEntry) => void;
}) {
  const sub = entrySub(entry);
  return (
    <button
      type="button"
      className={`ev k-${entry.kind} ${entry.status === "fait" ? "past" : ""}`}
      onClick={() => onOpen(entry)}
    >
      <time dateTime={entry.starts_at}>{hourOf(entry.starts_at)}</time>
      <span className="t">
        <b>
          <i className="bar-k" />
          {entryName(entry)}
        </b>
        {sub && <span>{sub}</span>}
      </span>
      <ChevronRight aria-hidden="true" className="i" />
    </button>
  );
}
