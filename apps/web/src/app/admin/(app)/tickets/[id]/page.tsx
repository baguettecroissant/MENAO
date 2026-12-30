import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.admin.tickets.title} — ${fr.admin.title}` };

/**
 * Page d'un ticket (F-56, ADR 0049) : déclarant et objet lié, message d'origine, fil d'échange,
 * modération ou décision, prise en charge et notes internes ; accès à la conversation du chantier
 * pour un litige ou un message signalé (ADR 0277). Affiché par le navigateur (ADR 0419) : la page
 * vérifie l'accès et envoie la vue au cache.
 */
export default async function TicketPage({ params }: PageProps<"/admin/tickets/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await requireView("clients");
  return <AdminSeed space={space} kind="tickets-fiche" id={id} />;
}
