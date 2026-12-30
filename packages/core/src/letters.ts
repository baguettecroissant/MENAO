/**
 * Courriers à en-tête (F-489, ADR 0650) : lus et corrigés sur le site et dans l'application. La mise
 * en page est celle de `letterModel` (@menao/documents), la même que le PDF.
 */
export const LETTER_MAX = 8000;
export const LETTER_SUBJECT_MAX = 200;
export const LETTER_RECIPIENT_MAX = 120;

export type Letter = {
  id: string;
  recipient: string;
  address: string[];
  subject: string;
  body: string;
  /** AAAA-MM-JJ. */
  dated: string;
  chantierId: string | null;
  clientId: string | null;
  updatedAt: string;
};
export type LetterDraft = Omit<Letter, "id" | "updatedAt"> & { id: string | null };

/** Colonnes lues pour `parseLetters`. */
export const LETTER_COLUMNS =
  "id, recipient, address, subject, body, dated, chantier_id, client_id, updated_at";

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function parseLetters(value: unknown): Letter[] {
  return (Array.isArray(value) ? value : []).flatMap((item) => {
    const l = (item ?? {}) as Record<string, unknown>;
    return typeof l.id === "string" && typeof l.body === "string"
      ? [
          {
            id: l.id,
            recipient: str(l.recipient),
            address: (Array.isArray(l.address) ? l.address : []).map(String),
            subject: str(l.subject),
            body: l.body,
            dated: str(l.dated),
            chantierId: str(l.chantier_id) || null,
            clientId: str(l.client_id) || null,
            updatedAt: str(l.updated_at),
          },
        ]
      : [];
  });
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Recherche dans le destinataire, l'objet et le texte. */
export function matchLetters(letters: readonly Letter[], query: string): Letter[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return letters.filter((l) => {
    const text = fold([l.recipient, l.subject, l.body, ...l.address].join(" "));
    return words.every((w) => text.includes(w));
  });
}

/** Pour `save_letter`. */
export const letterPayload = (d: LetterDraft) => ({
  ...(d.id ? { id: d.id } : {}),
  nom: d.recipient,
  adresse: d.address,
  objet: d.subject,
  texte: d.body,
  le: d.dated,
  ...(d.chantierId ? { chantier_id: d.chantierId } : {}),
  ...(d.clientId ? { client_id: d.clientId } : {}),
});

/** Lignes d'adresse saisies dans un seul champ. */
export const addressFromText = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6);

/** Première phrase utile, après la formule d'appel, pour la liste. */
export function letterExcerpt(body: string): string {
  const parts = body.split(/\n+/).map((p) => p.trim());
  const useful = parts.filter((p) => p && !/^(madame|monsieur|bonjour|cher|chère)[^.]*,$/i.test(p));
  return useful[0] ?? parts[0] ?? "";
}
