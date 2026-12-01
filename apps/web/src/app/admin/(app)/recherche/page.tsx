import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireTeam } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.search.title} — ${fr.admin.title}` };

/**
 * Recherche globale du back-office (F-52, ADR 0047) : personnes, artisans (nom ou SIRET),
 * chantiers, devis et factures (numéro), chacun menant à sa fiche. Affiché par le navigateur
 * (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminSearchPage({ searchParams }: PageProps<"/admin/recherche">) {
  const space = await requireTeam();
  return <AdminSeed space={space} kind="recherche" searchParams={await searchParams} />;
}
