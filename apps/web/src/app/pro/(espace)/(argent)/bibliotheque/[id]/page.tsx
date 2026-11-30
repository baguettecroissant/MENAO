import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { loadLibraryPageView } from "@/lib/artisan/library-page-view";
import { LIBRARY_KEY } from "@/lib/artisan/library-queries";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.library.title} — MENAO` };

/**
 * Un ouvrage de la bibliothèque (F-141, ADR 0293) ; « nouveau » pour en créer un. Affiché par le
 * navigateur (`WorkScreen`, ADR 0415) depuis la Bibliothèque, que la page envoie au cache.
 */
export default async function WorkPage({ params }: PageProps<"/pro/bibliotheque/[id]">) {
  const { id } = await params;
  if (id !== "nouveau" && !UUID.test(id)) notFound();
  const { supabase, artisanId } = await requireTeamPermission("money");
  return <Seed queryKey={LIBRARY_KEY} seed={loadLibraryPageView(supabase, artisanId)} />;
}
