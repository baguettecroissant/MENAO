import { letterPayload, parseLetters, type Letter, type LetterDraft } from "@menao/core";
import type { LetterDocument } from "@menao/documents";
import { fr } from "@/i18n/fr";
import type { createClient } from "@/lib/supabase/client";
import type { AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

/** « Mes courriers » (F-489, ADR 0650) : lus et écrits par le navigateur avec la session du patron. */
export const lettersKey = (artisanId: string) => [...PRO_KEY, "courriers", artisanId] as const;

export type LetterBox = {
  letters: Letter[];
  issuer: LetterDocument["issuer"];
  signataire: string | null;
  logoUrl: string | null;
};
/** L'adresse signée du logo vaut une heure. */
export const LETTERS_STALE_MS = 50 * 60_000;

export async function fetchLetters(supabase: AgendaClient): Promise<LetterBox> {
  const { data, error } = await supabase.rpc("my_letters");
  if (error) throw new Error(error.message);
  const box = data as unknown as {
    letters: unknown;
    issuer: LetterDocument["issuer"];
    signataire: string | null;
  } | null;
  if (!box) throw new Error("Réservé au patron");
  const path = box.issuer.logo_path;
  const logo = path
    ? await supabase.storage.from("artisan-logos").createSignedUrl(path, 3600)
    : null;
  return {
    letters: parseLetters(box.letters),
    issuer: box.issuer,
    signataire: box.signataire,
    logoUrl: logo?.data?.signedUrl ?? null,
  };
}

type Client = ReturnType<typeof createClient>;
const said = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

export async function saveLetter(
  supabase: Client,
  draft: LetterDraft,
): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase.rpc("save_letter", { p_letter: letterPayload(draft) });
  return error || !data ? { error: error ? said(error) : fr.errors.generic } : { id: data };
}

export async function deleteLetter(supabase: Client, id: string): Promise<string | null> {
  const { error } = await supabase.rpc("delete_letter", { p_id: id });
  return error ? said(error) : null;
}

export const letterPdfHref = (id: string) => `/courriers/${id}/pdf`;
