import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.tickets.title} — ${fr.admin.title}` };

/**
 * Boîte de réception de l'équipe (F-56, ADR 0049) : messages, dossiers, signalements et litiges,
 * les plus urgents d'abord, avec leur responsable. Ouverte au rôle support. Affiché par le
 * navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function TicketsPage({ searchParams }: PageProps<"/admin/tickets">) {
  const space = await requireView("clients");
  return <AdminSeed space={space} kind="tickets" searchParams={await searchParams} />;
}
