import {
  type NoteCorrection,
  type NoteMoney,
  parseNoteMoney,
  parseQuoteNote,
  type QuoteNote,
} from "@menao/core";
import { createClient } from "@/lib/supabase/client";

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

export const technicalNoteKey = (chantierId: string) => ["note-technique", chantierId] as const;

type NoteRequest =
  | { action: "lire"; reessayer?: boolean }
  | { action: "corriger"; poste: string; change: NoteCorrection }
  | { action: "corriger"; mot: string };

export async function askTechnicalNote(
  chantierId: string,
  request: NoteRequest,
): Promise<TechnicalNoteView> {
  const { data, error } = await createClient().functions.invoke<Record<string, unknown>>(
    "quote-note",
    { body: { chantierId, ...request } },
  );
  if (error || !data) throw new Error("note technique illisible");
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
