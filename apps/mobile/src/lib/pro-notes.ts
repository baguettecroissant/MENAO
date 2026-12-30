import {
  ARTISAN_NOTE_MAX_PHOTOS,
  exampleNotes,
  parseArtisanNotes,
  type ArtisanNote,
  type ArtisanNoteLink,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { examplePhotoUrl } from "./example-data";
import { examplesActive } from "./examples";
import { uploadPhoto, type PickedPhoto } from "./photos";
import { invalidateScreen } from "./screen-cache";
import { signedUrlMap } from "./signed-urls";
import { supabase } from "./supabase";
import type { UploadStatus } from "./uploads";

/**
 * « Mes notes » dans l'appli (F-481, ADR 0642) : mêmes fonctions de la base que le site. Une seule
 * lecture sert la liste, la note ouverte et les fiches.
 */
export const NOTES_KEY = "pro-notes";
const t = fr.proNotes;

/** `urls` : adresse signée de chaque photo, par chemin. */
export type Notebook = { notes: ArtisanNote[]; urls: Record<string, string> };

export async function loadNotes(): Promise<Notebook | null> {
  if (examplesActive()) {
    const notes = exampleNotes();
    const urls = notes.flatMap((n) =>
      n.photos.map((p) => [p.path, examplePhotoUrl(p.path) ?? ""] as const),
    );
    return { notes, urls: Object.fromEntries(urls) };
  }
  const { data, error } = await supabase.rpc("my_notes");
  if (error) return null;
  const notes = parseArtisanNotes(data);
  const urls = await signedUrlMap(
    "note-photos",
    notes.flatMap((n) => n.photos.map((p) => p.path)),
  );
  return { notes, urls: Object.fromEntries(urls) };
}

export type NoteDraft = {
  id: string | null;
  text: string;
  link: ArtisanNoteLink | null;
  added: PickedPhoto[];
  removed: string[];
};
/** `id` : la note existe, même si une partie de ses photos n'est pas passée. */
export type NoteSaved = { id: string | null; failed: PickedPhoto[]; error: string | null };

/** Photos envoyées ensemble : assez pour aller vite, sans saturer un réseau de chantier. */
const UPLOADS_AT_ONCE = 3;

const said = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

export async function saveNote(draft: NoteDraft): Promise<NoteSaved> {
  const { data: id, error } = await supabase.rpc("save_my_note", {
    p_texte: draft.text,
    ...(draft.id ? { p_id: draft.id } : {}),
    ...(draft.link?.kind === "chantier" ? { p_chantier_id: draft.link.id } : {}),
    ...(draft.link?.kind === "client" ? { p_client_id: draft.link.id } : {}),
  });
  if (error || !id) {
    return {
      id: draft.id,
      failed: draft.added,
      error: error ? said(error) : fr.errors.generic,
    };
  }
  await Promise.all(
    draft.removed.map((photo) => supabase.rpc("delete_my_note_photo", { p_photo_id: photo })),
  );
  const failed: PickedPhoto[] = [];
  let reason = null as UploadStatus | null;
  for (let at = 0; at < draft.added.length; at += UPLOADS_AT_ONCE) {
    const group = draft.added.slice(at, at + UPLOADS_AT_ONCE);
    const statuses = await Promise.all(
      group.map((photo) => uploadPhoto({ purpose: "note_photo", noteId: id }, photo)),
    );
    statuses.forEach((status, i) => {
      const photo = group[i];
      if (status === "ok" || !photo) return;
      failed.push(photo);
      reason = status;
    });
  }
  // Une note qui ne tenait que dans ses photos : aucune n'est passée, elle ne reste pas vide.
  if (!draft.id && !draft.text.trim() && failed.length === draft.added.length) {
    await supabase.rpc("delete_my_note", { p_id: id });
    return { id: null, failed, error: t.photoFailed(failed.length) };
  }
  invalidateScreen(NOTES_KEY);
  return {
    id,
    failed,
    error:
      failed.length === 0
        ? null
        : reason === "limit"
          ? t.photoLimit(ARTISAN_NOTE_MAX_PHOTOS)
          : t.photoFailed(failed.length),
  };
}

export async function pinNote(id: string, pinned: boolean): Promise<string | null> {
  const { error } = await supabase.rpc("pin_my_note", { p_id: id, p_epinglee: pinned });
  return error ? said(error) : null;
}

export async function deleteNote(id: string): Promise<string | null> {
  const { error } = await supabase.rpc("delete_my_note", { p_id: id });
  if (error) return said(error);
  invalidateScreen(NOTES_KEY);
  return null;
}
