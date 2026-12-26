import { createClient } from "@/lib/supabase/client";
import { MAX_FILE_BYTES } from "@/lib/upload/plan-upload";
import { readWrittenDocument, type WrittenDocument } from "@/lib/upload/written-document";

const MIMES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

export type DocumentError =
  "tooLarge" | "upload" | Extract<WrittenDocument, { error: string }>["error"];

/** Pièce écrite que MENAO sait lire : un PDF ou un document Word. */
export const isWrittenPiece = (name: string) => /\.(pdf|docx)$/i.test(name);
export const tooHeavyToAttach = (file: File) => file.size > MAX_FILE_BYTES;

/**
 * Joint une pièce écrite à un appel d'offres (F-391, ADR 0560) : lue ici, puis gardée avec son
 * texte. Rend le motif si elle ne l'est pas.
 */
export async function attachTenderDocument(
  tenderId: string,
  artisanId: string,
  file: File,
): Promise<DocumentError | null> {
  if (tooHeavyToAttach(file)) return "tooLarge";
  const read = await readWrittenDocument(file);
  if ("error" in read) return read.error;
  const supabase = createClient();
  const path = `${artisanId}/${crypto.randomUUID()}.${read.kind}`;
  const files = supabase.storage.from("tender-files");
  const sent = await files.upload(path, file, { contentType: MIMES[read.kind], upsert: false });
  if (sent.error) return "upload";
  const { error } = await supabase.rpc("artisan_add_tender_document", {
    p_tender_id: tenderId,
    p_name: file.name,
    p_path: path,
    p_pages: read.pages,
  });
  if (!error) return null;
  await files.remove([path]);
  return "upload";
}
