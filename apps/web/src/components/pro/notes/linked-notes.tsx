"use client";

import { artisanNoteTitle, type ArtisanNote, type ArtisanNoteLink } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { Camera, ChevronRight, Plus, StickyNote } from "lucide-react";
import { useState } from "react";
import { useProSpace } from "@/components/pro/app/space-context";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { fetchNotes, NOTES_STALE_MS, notesKey, type Notebook } from "@/lib/artisan/notes-data";
import { formatDayNearTitle } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { NoteDrawer } from "./note-drawer";

const t = fr.pro.notes;

/** Notes du carnet rangées avec ce chantier ou ce client. */
export function useLinkedNotes(id: string, enabled = true): Notebook | null {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const { data } = useQuery({
    queryKey: notesKey(artisanId),
    queryFn: () => fetchNotes(supabase),
    staleTime: NOTES_STALE_MS,
    enabled,
  });
  return data ? { urls: data.urls, notes: data.notes.filter((n) => n.link?.id === id) } : null;
}

/** Depuis la fiche d'un chantier ou d'un client (F-481) : ses notes, et en écrire une. */
export function LinkedNotes({
  link,
  notebook,
}: {
  link: ArtisanNoteLink;
  notebook: Notebook | null;
}) {
  const [open, setOpen] = useState<ArtisanNote | "new" | null>(null);
  const notes = notebook?.notes ?? [];
  return (
    <div className="flex flex-col gap-3">
      {notes.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-[1.25rem] border border-border">
          {notes.map((note) => (
            <li key={note.id}>
              <button
                type="button"
                onClick={() => setOpen(note)}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none"
              >
                {note.text ? (
                  <StickyNote
                    aria-hidden="true"
                    className="size-5 shrink-0 text-muted-foreground"
                  />
                ) : (
                  <Camera aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="line-clamp-2 break-words">
                    {artisanNoteTitle(note) ?? t.photosOnly}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {[
                      formatDayNearTitle(note.updatedAt),
                      note.photos.length > 0 && note.text ? t.photos(note.photos.length) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-5 shrink-0 text-subtle-foreground"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        block={false}
        onClick={() => setOpen("new")}
        className="sm:self-start"
      >
        <Plus aria-hidden="true" className="size-4" />
        {t.write}
      </Button>
      {open && (
        <NoteDrawer
          key={open === "new" ? "new" : open.id}
          note={open === "new" ? null : open}
          urls={notebook?.urls ?? {}}
          defaultLink={link}
          showLink={false}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

/** Les notes de carnet d'un client, sur sa fiche. */
export function ClientNotes({ id, name }: { id: string; name: string }) {
  return (
    <LinkedNotes
      link={{ kind: "client", id, title: name, detail: null }}
      notebook={useLinkedNotes(id)}
    />
  );
}
