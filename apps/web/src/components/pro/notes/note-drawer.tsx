"use client";

import type { ArtisanNote, ArtisanNoteLink } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Drawer } from "@/components/drawer";
import { useProSpace } from "@/components/pro/app/space-context";
import { Alert, Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { deleteNote, notesKey } from "@/lib/artisan/notes-data";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/client";
import { NoteEditor, type NoteEditorHandle } from "./note-editor";
import { PhotoViewer, type ViewedPhotos } from "./photo-viewer";

const t = fr.pro.notes;

/**
 * Une note rouverte, ou une nouvelle depuis une fiche. Fermer garde ce qui a changé : rien de ce
 * qu'on vient d'écrire ne se perd.
 */
export function NoteDrawer({
  note,
  urls,
  defaultLink = null,
  showLink = true,
  onClose,
}: {
  note: ArtisanNote | null;
  urls: Record<string, string>;
  defaultLink?: ArtisanNoteLink | null;
  /** « Ouvrir le chantier » : inutile depuis sa propre fiche. */
  showLink?: boolean;
  onClose: () => void;
}) {
  const { artisanId } = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const editor = useRef<NoteEditorHandle>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewed, setViewed] = useState<ViewedPhotos | null>(null);

  async function leave() {
    if ((await editor.current?.leave()) !== false) onClose();
  }
  async function remove() {
    if (!note) return;
    const refused = await deleteNote(supabase, note.id).catch(() => fr.errors.generic);
    if (refused) return setError(refused);
    await queryClient.invalidateQueries({ queryKey: notesKey(artisanId) });
    onClose();
  }
  const chantier = showLink && note?.link?.kind === "chantier" ? note.link : null;
  return (
    <>
      <Drawer
        open
        onClose={() => void leave()}
        title={note ? t.one : t.newTitle}
        backLabel={fr.appShell.close}
        side
        holdOpen
      >
        <NoteEditor
          ref={editor}
          note={note}
          urls={urls}
          defaultLink={defaultLink}
          onSaved={onClose}
          onPhoto={(all, at) => setViewed({ urls: all, at })}
        />
        {chantier && (
          <Link
            href={`/pro/chantiers/${chantier.id}` as AnyRoute}
            className={`flex min-h-12 items-center justify-between gap-3 rounded-xl bg-background px-4 font-semibold hover:bg-border ${focusRing}`}
          >
            {t.openChantier}
            <ChevronRight aria-hidden="true" className="size-5 text-subtle-foreground" />
          </Link>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        {note && (
          <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-border pt-4">
            {asking ? (
              <>
                <p className="mr-auto font-semibold">{t.deleteAsk}</p>
                <Button
                  type="button"
                  variant="outline"
                  block={false}
                  onClick={() => setAsking(false)}
                >
                  {t.keep}
                </Button>
                <Button type="button" variant="danger" block={false} onClick={() => void remove()}>
                  {t.deleteConfirm}
                </Button>
              </>
            ) : (
              <Button type="button" variant="danger-text" size="sm" onClick={() => setAsking(true)}>
                {t.delete}
              </Button>
            )}
          </div>
        )}
      </Drawer>
      {viewed && <PhotoViewer photos={viewed} onClose={() => setViewed(null)} />}
    </>
  );
}
