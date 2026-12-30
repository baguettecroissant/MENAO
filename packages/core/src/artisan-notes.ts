/**
 * « Mes notes » (F-481, ADR 0642) : le carnet de l'artisan. Un texte, des photos ou les deux,
 * rangés, s'il le veut, avec un chantier ou un client. Lui seul les lit ; l'assistante aussi, quand
 * il lui parle.
 */
import { agentMatches } from "./space-agent-context.ts";

export const ARTISAN_NOTE_MAX_LENGTH = 5000;
export const ARTISAN_NOTE_MAX_PHOTOS = 10;

export type ArtisanNotePhoto = { id: string; path: string };
/** Avec quoi une note est rangée ; `detail` : le client d'un chantier. */
export type ArtisanNoteLink = {
  kind: "chantier" | "client";
  id: string;
  title: string;
  detail: string | null;
};
export type ArtisanNote = {
  id: string;
  text: string;
  pinned: boolean;
  /** Dernière écriture (ISO). */
  updatedAt: string;
  link: ArtisanNoteLink | null;
  photos: ArtisanNotePhoto[];
};

type Raw = Record<string, unknown>;
const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value : null;
const object = (value: unknown): Raw | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : null;

function parseLink(note: Raw): ArtisanNoteLink | null {
  const chantier = object(note.chantier);
  const site = text(chantier?.id);
  if (chantier && site) {
    return {
      kind: "chantier",
      id: site,
      title: text(chantier.titre) ?? "Chantier",
      detail: text(chantier.client),
    };
  }
  const client = object(note.client);
  const person = text(client?.id);
  return client && person
    ? { kind: "client", id: person, title: text(client.nom) ?? "Client", detail: null }
    : null;
}

/** Notes rendues par `my_notes`, dans l'ordre de la base. */
export function parseArtisanNotes(raw: unknown): ArtisanNote[] {
  return (Array.isArray(raw) ? raw : []).flatMap((value) => {
    const note = object(value);
    const id = text(note?.id);
    if (!note || !id) return [];
    const photos = (Array.isArray(note.photos) ? note.photos : []).flatMap((p) => {
      const photo = object(p);
      const key = text(photo?.id);
      const path = text(photo?.path);
      return key && path ? [{ id: key, path }] : [];
    });
    return [
      {
        id,
        text: typeof note.texte === "string" ? note.texte : "",
        pinned: note.epinglee === true,
        updatedAt: text(note.le) ?? "",
        link: parseLink(note),
        photos,
      },
    ];
  });
}

/** Épinglées d'abord, puis les dernières écrites (même ordre que la base). */
export function sortArtisanNotes(notes: readonly ArtisanNote[]): ArtisanNote[] {
  return [...notes].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt),
  );
}

/** Recherche dans le texte et dans le nom du chantier ou du client, sans accents ni majuscules. */
export function matchArtisanNotes(notes: readonly ArtisanNote[], query: string): ArtisanNote[] {
  const q = query.trim();
  // Une seule lettre ne trie rien : la liste reste entière.
  if (q.length < 2) return [...notes];
  return agentMatches(notes, q, (n) => [n.text, n.link?.title, n.link?.detail]);
}

/** Ce qu'une note dit en une ligne : sa première ligne écrite. */
export function artisanNoteTitle(note: Pick<ArtisanNote, "text">): string | null {
  return (
    note.text
      .split("\n")
      .map((line) => line.trim())
      .find(Boolean) ?? null
  );
}

/** Une dictée s'ajoute à la suite de ce qui est déjà écrit. */
export function appendDictation(current: string, said: string): string {
  const before = current.trimEnd();
  const joined = before ? `${before}${/[.!?:…]$/.test(before) ? " " : "\n"}${said}` : said;
  return joined.slice(0, ARTISAN_NOTE_MAX_LENGTH);
}

/**
 * Notes données à l'assistante : une ligne par note, texte coupé, avec ce à quoi elle est liée.
 * `when` met la date en mots.
 */
export function artisanNoteLines(
  notes: readonly ArtisanNote[],
  options: { max: number; length: number; when: (iso: string) => string; link?: boolean },
): string[] {
  return notes.slice(0, options.max).map((note) => {
    const flat = note.text.replace(/\s+/g, " ").trim();
    const body =
      flat.length > options.length ? `${flat.slice(0, options.length).trimEnd()}…` : flat;
    const photos = note.photos.length;
    const parts = [
      note.updatedAt ? options.when(note.updatedAt) : null,
      options.link !== false && note.link
        ? [note.link.title, note.link.detail].filter(Boolean).join(", ")
        : null,
      note.pinned ? "épinglée" : null,
      photos > 0 ? `${photos} photo${photos > 1 ? "s" : ""}` : null,
    ].filter(Boolean);
    return `- ${body || "(photos seules)"}${parts.length > 0 ? ` (${parts.join(" ; ")})` : ""}`;
  });
}
