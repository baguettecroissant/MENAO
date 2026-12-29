import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TechnicalNoteScreen } from "@/components/pro/app/screens/technical-note-screen";
import { fr } from "@/i18n/fr";
import { requireProSpace } from "@/lib/artisan/space";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.note.title} — MENAO` };

/**
 * Note technique du devis (F-470, ADR 0633), privée : l'écran la lit lui-même, avec les droits de
 * la personne.
 */
export default async function TechnicalNotePage({ params }: PageProps<"/pro/chantiers/[id]/note">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  await requireProSpace();
  return <TechnicalNoteScreen params={{ id }} />;
}
