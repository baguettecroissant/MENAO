import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { fetchLetters, lettersKey } from "@/lib/artisan/letters-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.letters.title} — MENAO` };

/** « Mes courriers » (F-489) : au patron seul ; la page vérifie le droit et remplit le cache. */
export default async function LettersPage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return <Seed queryKey={lettersKey(artisanId)} seed={fetchLetters(supabase)} />;
}
