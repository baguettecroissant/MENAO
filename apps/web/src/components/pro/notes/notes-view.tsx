"use client";

import { matchArtisanNotes, sortArtisanNotes, teamCan, type ArtisanNote } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { Mail, Search } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useProSpace } from "@/components/pro/app/space-context";
import { Alert, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { notesKey, pinNote, type Notebook } from "@/lib/artisan/notes-data";
import { createClient } from "@/lib/supabase/client";
import { useArrival } from "@/lib/use-arrival";
import { NoteCard } from "./note-card";
import { NoteDrawer } from "./note-drawer";
import { NoteEditor, type NoteEditorHandle } from "./note-editor";
import { PhotoViewer, type ViewedPhotos } from "./photo-viewer";

const t = fr.pro.notes;
/** En dessous, chercher prend plus de temps que lire. */
const SEARCH_FROM = 6;

/** La page : son titre, la recherche, ce qui s'écrit, puis les notes. Sert aussi aux exemples. */
export function NotesFrame({
  search,
  letters = false,
  notice,
  children,
}: {
  search?: ReactNode;
  /** Lien vers ses courriers (F-489), au patron seul. */
  letters?: boolean;
  notice?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-10 lg:px-10">
        <div className="flex flex-wrap items-end gap-x-5 gap-y-4">
          <div className="mr-auto flex flex-col gap-1.5">
            <h1 className="text-[1.9375rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
            <p className="text-muted-foreground">{t.private}</p>
          </div>
          {letters && (
            <Link
              href="/pro/courriers"
              className={`${buttonClasses({ variant: "secondary", block: false })} max-lg:w-full`}
            >
              <Mail aria-hidden="true" className="size-5" />
              {t.letters}
            </Link>
          )}
          {search}
        </div>
        {notice}
        {children}
      </div>
    </main>
  );
}

/** Les notes : une colonne au téléphone, jusqu'à quatre sur un grand écran. */
export function NoteGrid({ children }: { children: ReactNode }) {
  return (
    <ul
      aria-label={t.title}
      className="grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4 3xl:gap-5 [&>li>article]:h-full"
    >
      {children}
    </ul>
  );
}

/** « Mes notes » (F-481, ADR 0642) : le carnet privé de l'artisan. */
export function NotesView({ notebook, now }: { notebook: Notebook; now: Date }) {
  const { artisanId, teamPosition } = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const editor = useRef<NoteEditorHandle>(null);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [viewed, setViewed] = useState<ViewedPhotos | null>(null);
  const [error, setError] = useState<string | null>(null);
  // « Écrire une note » du bouton « + » : le champ est prêt.
  useArrival("ajouter", () => editor.current?.focus());

  const { notes, urls } = notebook;
  const shown = matchArtisanNotes(notes, query);
  const open = notes.find((n) => n.id === openId) ?? null;

  async function pin(note: ArtisanNote) {
    const key = notesKey(artisanId);
    const pinned = !note.pinned;
    setError(null);
    queryClient.setQueryData<Notebook>(
      key,
      (old) =>
        old && {
          ...old,
          notes: sortArtisanNotes(old.notes.map((n) => (n.id === note.id ? { ...n, pinned } : n))),
        },
    );
    const refused = await pinNote(supabase, note.id, pinned).catch(() => fr.errors.generic);
    if (refused) {
      setError(refused);
      await queryClient.invalidateQueries({ queryKey: key });
    }
  }

  return (
    <NotesFrame
      letters={teamCan(teamPosition, "money")}
      search={
        notes.length >= SEARCH_FROM && (
          <label className="flex h-12 w-full items-center gap-2.5 rounded-pill border border-border bg-surface px-5 focus-within:ring-4 focus-within:ring-primary/20 lg:w-[20.5rem]">
            <Search aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            <span className="sr-only">{t.search}</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.search}
              className="min-w-0 flex-1 bg-transparent text-base text-ellipsis outline-none placeholder:text-muted-foreground"
            />
          </label>
        )
      }
    >
      <section
        aria-label={t.newTitle}
        className="w-full max-w-3xl rounded-card border border-border bg-surface p-5 shadow-card focus-within:border-primary"
      >
        <NoteEditor ref={editor} keepDraft onPhoto={(all, at) => setViewed({ urls: all, at })} />
      </section>
      {error && <Alert tone="error">{error}</Alert>}
      {notes.length === 0 ? (
        <p className="max-w-3xl rounded-card border border-dashed border-border-strong px-5 py-8 text-center text-muted-foreground">
          {t.empty}
        </p>
      ) : shown.length === 0 ? (
        <p className="rounded-card border border-dashed border-border-strong px-5 py-8 text-center text-muted-foreground">
          {t.noMatch}
        </p>
      ) : (
        <NoteGrid>
          {shown.map((note) => (
            <li key={note.id} className="min-w-0">
              <NoteCard
                note={note}
                urls={urls}
                now={now}
                onOpen={() => setOpenId(note.id)}
                onPin={() => void pin(note)}
              />
            </li>
          ))}
        </NoteGrid>
      )}
      {open && <NoteDrawer key={open.id} note={open} urls={urls} onClose={() => setOpenId(null)} />}
      {viewed && <PhotoViewer photos={viewed} onClose={() => setViewed(null)} />}
    </NotesFrame>
  );
}
