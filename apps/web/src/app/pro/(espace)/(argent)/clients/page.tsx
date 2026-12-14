import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.clients.title} — MENAO` };

/**
 * Carnet de clients (F-285, ADR 0480) : clients saisis par l'artisan et clients venus par MENAO.
 * L'écran est affiché par le navigateur (ADR 0413) ; le serveur envoie le carnet au cache.
 */
export default async function ClientsPage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return <Seed queryKey={carnetKey(artisanId)} seed={fetchCarnet(supabase)} />;
}
