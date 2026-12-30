import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.admin.commercials.title} — ${fr.admin.title}` };

/**
 * Fiche d'un commercial (F-65, lot 3, ADR 0207) : zone de prospection, transfert ou libération de
 * ses prospects, artisans inscrits avec son code, primes (virement des primes cochées,
 * annulation). Réservé aux admins. Affiché par le navigateur (ADR 0419) : la page vérifie l'accès
 * et envoie la vue au cache. Une adresse sans identifiant n'a pas d'écran : introuvable ici.
 */
export default async function AdminCommercialPage({
  params,
}: PageProps<"/admin/commerciaux/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="commerciaux-fiche" id={id} />;
}
