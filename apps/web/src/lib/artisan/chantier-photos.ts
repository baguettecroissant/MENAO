import { MAX_UPLOAD_BYTES } from "@menao/core";
import { invokeFunction } from "@/lib/project/client";
import type { UploadStatus } from "@/lib/project/photos";
import { createClient } from "@/lib/supabase/client";
import { resizeImage, uploadRaw } from "@/lib/upload/client";

const PHOTO_MAX_SIDE = 2000;

/** Contrôle avant envoi (F-22) : 10 Mo par photo. Le nombre est libre, l'envoi se fait par lots. */
export function selectChantierPhotos(files: File[]): { accepted: File[]; tooLarge: string[] } {
  return {
    accepted: files.filter((f) => f.size <= MAX_UPLOAD_BYTES),
    tooLarge: files.filter((f) => f.size > MAX_UPLOAD_BYTES).map((f) => f.name),
  };
}

/**
 * Photo du journal de chantier (F-22) : réduite dans le navigateur (JPEG sans métadonnées),
 * déposée dans « uploads », puis vérifiée, rangée et enregistrée par process-upload. Le fichier
 * ne transite pas par Vercel.
 */
export async function uploadChantierPhoto(
  chantierId: string,
  file: File,
  /** Photo du fil (F-22) ou de la visite, visible du client (F-270, ADR 0466). */
  purpose: "chantier_photo" | "visit_photo" = "chantier_photo",
): Promise<UploadStatus> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return "forbidden";
  let blob: Blob;
  try {
    blob = await resizeImage(file, PHOTO_MAX_SIDE);
  } catch {
    return "unreadable";
  }
  const path = await uploadRaw(userId, blob);
  if (!path) return "unavailable";
  const result = await invokeFunction<{ status: UploadStatus }>(supabase, "process-upload", {
    purpose,
    path,
    chantierId,
  });
  return result.status;
}
