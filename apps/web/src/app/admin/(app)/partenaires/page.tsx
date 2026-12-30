import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.partners.title} — ${fr.admin.title}` };

/**
 * Programme Partenaires (F-59, ADR 0136) : partenaires et chiffres clés, réglages du programme,
 * création d'un partenaire, export des commissions à payer. Réservé aux admins. Affiché par le
 * navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminPartnersPage({ searchParams }: PageProps<"/admin/partenaires">) {
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="partenaires" searchParams={await searchParams} />;
}
