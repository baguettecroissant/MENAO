"use client";

import { agentMatches, teamCan, type ArtisanNoteLink } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { Check, HardHat, Search, UserRound, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Drawer } from "@/components/drawer";
import { useProSpace } from "@/components/pro/app/space-context";
import { fr } from "@/i18n/fr";
import { agendaActivityQuery } from "@/lib/artisan/agenda-queries";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import { createClient } from "@/lib/supabase/client";

const t = fr.pro.notes;
/** Sans recherche, les plus récents suffisent. */
const SHORT = 8;

/** « Ranger avec… » (F-481) : un de ses chantiers, ou un client de son carnet. */
export function NoteLinkPicker({
  current,
  onPick,
  onClose,
}: {
  current: ArtisanNoteLink | null;
  onPick: (link: ArtisanNoteLink) => void;
  onClose: () => void;
}) {
  const { artisanId, teamPosition } = useProSpace();
  const [supabase] = useState(createClient);
  const [query, setQuery] = useState("");
  const { data: activity } = useQuery(agendaActivityQuery(supabase, artisanId));
  const { data: carnet } = useQuery({
    queryKey: carnetKey(artisanId),
    queryFn: () => fetchCarnet(supabase),
    // Le carnet de clients va avec l’argent de l’entreprise (ADR 0466).
    enabled: teamCan(teamPosition, "money"),
  });
  const chantiers: ArtisanNoteLink[] = (activity?.chantiers ?? []).map((c) => ({
    kind: "chantier",
    id: c.chantier_id,
    title: c.title,
    detail:
      [[c.client_first_name, c.client_last_name].filter(Boolean).join(" "), c.ville_nom]
        .filter(Boolean)
        .join(", ") || null,
  }));
  // Un client venu par MENAO se retrouve par son chantier.
  const clients: ArtisanNoteLink[] = (carnet?.clients ?? [])
    .filter((c) => c.origin === "client" && !c.archived)
    .map((c) => ({ kind: "client", id: c.client_id, title: c.display_name, detail: c.ville_nom }));
  const searching = query.trim().length > 1;
  const shown = (links: ArtisanNoteLink[]) =>
    searching ? agentMatches(links, query, (l) => [l.title, l.detail]) : links.slice(0, SHORT);
  const groups = [
    { title: t.chantiers, icon: HardHat, links: shown(chantiers) },
    { title: t.clients, icon: UserRound, links: shown(clients) },
  ].filter((g) => g.links.length > 0);
  return (
    <Drawer open onClose={onClose} title={t.linkTitle} backLabel={fr.appShell.close}>
      <label className="flex h-12 items-center gap-2.5 rounded-pill border border-border bg-input px-5 focus-within:ring-4 focus-within:ring-primary/20">
        <Search aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        <span className="sr-only">{t.linkSearch}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // Entrée ne garde pas la note : le tiroir est posé dans son formulaire.
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder={t.linkSearch}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </label>
      {groups.length === 0 && (
        <p className="py-4 text-center text-muted-foreground">
          {activity ? (searching ? t.linkNoMatch : t.linkEmpty) : t.loading}
        </p>
      )}
      {groups.map((group) => (
        <section key={group.title} className="flex flex-col gap-1">
          <h3 className="px-1 text-sm font-semibold text-muted-foreground">{group.title}</h3>
          <ul className="flex flex-col">
            {group.links.map((link) => (
              <li key={link.id}>
                <PickRow
                  link={link}
                  icon={group.icon}
                  on={current?.id === link.id}
                  onPick={() => onPick(link)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Drawer>
  );
}

function PickRow({
  link,
  icon: Icon,
  on,
  onPick,
}: {
  link: ArtisanNoteLink;
  icon: LucideIcon;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={on}
      className="flex min-h-14 w-full items-center gap-3.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background text-ink">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{link.title}</span>
        {link.detail && (
          <span className="truncate text-sm text-muted-foreground">{link.detail}</span>
        )}
      </span>
      {on && <Check aria-hidden="true" className="size-5 shrink-0 text-primary-strong" />}
    </button>
  );
}
