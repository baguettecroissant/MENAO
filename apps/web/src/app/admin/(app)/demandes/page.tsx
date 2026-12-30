import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = {
  title: `${fr.admin.followUp.requests.title} — ${fr.admin.title}`,
};

/**
 * Suivi des demandes (F-53, ADR 0046) : chaque projet d'un particulier, de la recherche au
 * rendez-vous, avec son étape, ses artisans et le délai de réponse restant. Affiché par le
 * navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminRequestsPage({ searchParams }: PageProps<"/admin/demandes">) {
  const space = await requireView("clients");
  return <AdminSeed space={space} kind="demandes" searchParams={await searchParams} />;
}
