import { exampleNotes } from "@menao/core";
import type { Metadata } from "next";
import { NoteCard } from "@/components/pro/notes/note-card";
import { NoteGrid, NotesFrame } from "@/components/pro/notes/notes-view";
import { fr } from "@/i18n/fr";
import { examplePhotoUrl, requireExampleViewer } from "@/lib/artisan/examples";

export const metadata: Metadata = { title: `${fr.pro.notes.title} — MENAO` };

/** Carnet d'exemple (ADR 0184, F-481) : il se lit, rien ne s'écrit. */
export default async function ExampleNotesPage() {
  await requireExampleViewer();
  const now = new Date();
  const notes = exampleNotes(now);
  const urls = Object.fromEntries(
    notes.flatMap((n) => n.photos.map((p) => [p.path, examplePhotoUrl(p.path) ?? ""])),
  );
  return (
    <NotesFrame>
      <NoteGrid>
        {notes.map((note) => (
          <li key={note.id} className="min-w-0">
            <NoteCard note={note} urls={urls} now={now} />
          </li>
        ))}
      </NoteGrid>
    </NotesFrame>
  );
}
