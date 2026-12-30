import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.people.title} — ${fr.admin.title}` };

/**
 * Personnes (F-52, ADR 0047) : tous les comptes, filtrés par rôle, avec recherche. Sous « Équipe
 * MENAO », invitation d'un admin ou d'un membre du support (F-67, ADR 0210). Affiché par le
 * navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminPeoplePage({ searchParams }: PageProps<"/admin/personnes">) {
  const space = await requireView("clients");
  return <AdminSeed space={space} kind="personnes" searchParams={await searchParams} />;
}
