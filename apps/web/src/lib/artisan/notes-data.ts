import {
  ARTISAN_NOTE_MAX_PHOTOS,
  MAX_UPLOAD_BYTES,
  parseArtisanNotes,
  type ArtisanNote,
  type ArtisanNoteLink,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { invokeFunction } from "@/lib/project/client";
import type { UploadStatus } from "@/lib/project/photos";
import type { createClient } from "@/lib/supabase/client";
import { resizeImage, uploadRaw } from "@/lib/upload/client";
import type { AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

/**
 * « Mes notes » (F-481, ADR 0642) : le carnet privé de l'artisan, lu et écrit par le navigateur avec
 * sa session. Une seule lecture sert la page, les fiches de chantier et les fiches de client.
 */
export const notesKey = (artisanId: string) => [...PRO_KEY, "notes", artisanId] as const;

/** `urls` : adresse signée de chaque photo, par chemin. */
export type Notebook = { notes: ArtisanNote[]; urls: Record<string, string> };

const BUCKET = "note-photos";
const PHOTO_MAX_SIDE = 2000;
/** Adresses signées pour deux heures, relues avant qu'elles ne passent. */
const SIGNED_SECONDS = 7200;
export const NOTES_STALE_MS = 60 * 60_000;

export async function fetchNotes(supabase: AgendaClient): Promise<Notebook> {
  const { data, error } = await supabase.rpc("my_notes");
  if (error) throw new Error(error.message);
  const notes = parseArtisanNotes(data);
  const paths = notes.flatMap((n) => n.photos.map((p) => p.path));
  if (paths.length === 0) return { notes, urls: {} };
  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, SIGNED_SECONDS);
  return {
    notes,
    urls: Object.fromEntries(
      (signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl]] : [])),
    ),
  };
}

type Client = ReturnType<typeof createClient>;
const t = fr.pro.notes;

/** Ce que l'artisan vient d'écrire ; `added` : photos à envoyer, `removed` : photos à retirer. */
export type NoteDraft = {
  id: string | null;
  text: string;
  link: ArtisanNoteLink | null;
  added: File[];
  removed: string[];
};
/** `id` : la note existe, même si une partie de ses photos n'est pas passée. */
export type NoteSaved = { id: string | null; failed: File[]; error: string | null };

/** Photos envoyées ensemble : assez pour aller vite, sans saturer un réseau de chantier. */
const UPLOADS_AT_ONCE = 3;

const said = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

export async function saveNote(supabase: Client, draft: NoteDraft): Promise<NoteSaved> {
  const refused = (error: string): NoteSaved => ({ id: draft.id, failed: draft.added, error });
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return refused(fr.errors.generic);
  const { data: id, error } = await supabase.rpc("save_my_note", {
    p_texte: draft.text,
    ...(draft.id ? { p_id: draft.id } : {}),
    ...(draft.link?.kind === "chantier" ? { p_chantier_id: draft.link.id } : {}),
    ...(draft.link?.kind === "client" ? { p_client_id: draft.link.id } : {}),
  });
  if (error || !id) return refused(error ? said(error) : fr.errors.generic);
  await Promise.all(
    draft.removed.map((photo) => supabase.rpc("delete_my_note_photo", { p_photo_id: photo })),
  );
  const failed: File[] = [];
  let reason = null as UploadStatus | null;
  for (let at = 0; at < draft.added.length; at += UPLOADS_AT_ONCE) {
    const group = draft.added.slice(at, at + UPLOADS_AT_ONCE);
    const statuses = await Promise.all(
      group.map((file) => uploadNotePhoto(supabase, userId, id, file)),
    );
    statuses.forEach((status, i) => {
      const file = group[i];
      if (status === "ok" || !file) return;
      failed.push(file);
      reason = status;
    });
  }
  // Une note qui ne tenait que dans ses photos : aucune n'est passée, elle ne reste pas vide.
  if (!draft.id && !draft.text.trim() && failed.length === draft.added.length) {
    await supabase.rpc("delete_my_note", { p_id: id });
    return { id: null, failed, error: t.photoErrors.failed(failed.length) };
  }
  return {
    id,
    failed,
    error:
      failed.length === 0
        ? null
        : reason === "limit"
          ? t.photoErrors.limit(ARTISAN_NOTE_MAX_PHOTOS)
          : t.photoErrors.failed(failed.length),
  };
}

async function uploadNotePhoto(
  supabase: Client,
  userId: string,
  noteId: string,
  file: File,
): Promise<UploadStatus> {
  let blob: Blob;
  try {
    blob = await resizeImage(file, PHOTO_MAX_SIDE);
  } catch {
    return "unreadable";
  }
  const path = await uploadRaw(userId, blob);
  if (!path) return "unavailable";
  const result = await invokeFunction<{ status: UploadStatus }>(supabase, "process-upload", {
    purpose: "note_photo",
    path,
    noteId,
  });
  return result.status;
}

export async function pinNote(supabase: Client, id: string, pinned: boolean) {
  const { error } = await supabase.rpc("pin_my_note", { p_id: id, p_epinglee: pinned });
  return error ? said(error) : null;
}

export async function deleteNote(supabase: Client, id: string) {
  const { error } = await supabase.rpc("delete_my_note", { p_id: id });
  return error ? said(error) : null;
}

/** Photos choisies : 10 Mo chacune, dix par note en tout. */
export function pickNotePhotos(files: File[], already: number): { files: File[]; error: string } {
  const sized = files.filter((f) => f.size <= MAX_UPLOAD_BYTES);
  const room = Math.max(0, ARTISAN_NOTE_MAX_PHOTOS - already);
  const errors = files
    .filter((f) => f.size > MAX_UPLOAD_BYTES)
    .map((f) => t.photoErrors.tooLarge(f.name));
  if (sized.length > room) errors.push(t.photoErrors.limit(ARTISAN_NOTE_MAX_PHOTOS));
  return { files: sized.slice(0, room), error: errors.join(" ") };
}
