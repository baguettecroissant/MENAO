import { letterPayload, parseLetters, type Letter, type LetterDraft } from "@menao/core";
import type { LetterDocument } from "@menao/documents";
import { fr } from "@/i18n/fr";
import { examplesActive } from "./examples";
import { invalidateScreen } from "./screen-cache";
import { supabase } from "./supabase";

/** « Mes courriers » dans l'appli (F-489, ADR 0650) : mêmes fonctions de la base que le site. */
export const LETTERS_KEY = "pro-courriers";

export type LetterBox = {
  letters: Letter[];
  issuer: LetterDocument["issuer"];
  signataire: string | null;
  logoUrl: string | null;
};

export async function loadLetters(): Promise<LetterBox | null> {
  if (examplesActive()) return null;
  const { data, error } = await supabase.rpc("my_letters");
  const box = data as unknown as {
    letters: unknown;
    issuer: LetterDocument["issuer"];
    signataire: string | null;
  } | null;
  if (error || !box) return null;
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

const said = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

export async function saveLetter(draft: LetterDraft): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase.rpc("save_letter", { p_letter: letterPayload(draft) });
  if (error || !data) return { error: error ? said(error) : fr.errors.generic };
  invalidateScreen(LETTERS_KEY);
  return { id: data };
}

export async function deleteLetter(id: string): Promise<string | null> {
  const { error } = await supabase.rpc("delete_letter", { p_id: id });
  if (error) return said(error);
  invalidateScreen(LETTERS_KEY);
  return null;
}
