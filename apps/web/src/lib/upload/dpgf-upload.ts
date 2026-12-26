import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/client";
import { MAX_FILE_BYTES } from "@/lib/upload/plan-upload";

const errors = fr.pro.tenders.errors;
const TYPES = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;
export const DPGF_ACCEPT = `.xlsx,.pdf,${TYPES.xlsx},${TYPES.pdf}`;

/** Excel, ou PDF (ADR 0288) ; null pour tout autre fichier. */
export function dpgfKind(file: { name: string }): keyof typeof TYPES | null {
  const extension = file.name.toLowerCase().split(".").pop();
  return extension === "xlsx" || extension === "pdf" ? extension : null;
}

/** Dépose le DPGF de l'architecte dans le dossier privé de l'entreprise (tender-files). */
export async function uploadDpgf(
  artisanId: string,
  file: File | null,
): Promise<{ path: string } | { error: string }> {
  const kind = file && file.size > 0 ? dpgfKind(file) : null;
  if (!file || !kind) return { error: errors.file ?? "" };
  if (file.size > MAX_FILE_BYTES) return { error: errors.tooLarge ?? "" };
  const path = `${artisanId}/${crypto.randomUUID()}.${kind}`;
  const { error } = await createClient()
    .storage.from("tender-files")
    .upload(path, file, { contentType: TYPES[kind], upsert: false });
  return error ? { error: errors.upload ?? "" } : { path };
}
