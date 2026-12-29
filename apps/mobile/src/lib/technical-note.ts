import {
  type NoteCorrection,
  type NoteMoney,
  parseNoteMoney,
  parseQuoteNote,
  type QuoteNote,
} from "@menao/core";
import { supabase } from "./supabase";

/** Note technique d'un devis (F-470, ADR 0633), telle que la fonction quote-note la rend. */
export type TechnicalNoteView = {
  status: "prete" | "preparation" | "echec" | "sans_devis";
  note: QuoteNote | null;
  /** Prix d'achat et rentabilité : le patron seul. */
  money: NoteMoney | null;
  title: string;
  city: string | null;
  draft: boolean;
  editable: boolean;
};

type NoteRequest =
  | { action: "lire"; reessayer?: boolean }
  | { action: "corriger"; poste: string; change: NoteCorrection }
  | { action: "corriger"; mot: string };

/** null : la note n'a pas pu être lue. */
export async function askTechnicalNote(
  chantierId: string,
  request: NoteRequest,
): Promise<TechnicalNoteView | null> {
  const { data, error } = await supabase.functions.invoke<Record<string, unknown>>("quote-note", {
    body: { chantierId, ...request },
  });
  if (error || !data) return null;
  return {
    status: data.status as TechnicalNoteView["status"],
    note: parseQuoteNote(data.note),
    money: parseNoteMoney(data.money),
    title: typeof data.title === "string" ? data.title : "",
    city: typeof data.city === "string" ? data.city : null,
    draft: data.draft === true,
    editable: data.editable === true,
  };
}

/** Clé de la note en mémoire : lue par l'écran de correction, réécrite après enregistrement. */
export const technicalNoteKey = (chantierId: string) => `note-technique:${chantierId}`;
