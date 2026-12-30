import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { fetchNotes, notesKey } from "@/lib/artisan/notes-data";
import { proSpaceInfo, requireProSpace } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.notes.title} — MENAO` };

/** « Mes notes » (F-481) : la page vérifie l'accès et envoie le carnet au cache. */
export default async function NotesPage() {
  const [{ supabase }, info] = await Promise.all([requireProSpace(), proSpaceInfo()]);
  return <Seed queryKey={notesKey(info.artisanId)} seed={fetchNotes(supabase)} />;
}
