import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.market.title} — ${fr.admin.title}` };

/**
 * Marché (ADR 0181) : les artisans de MENAO sur une carte, la demande des particuliers par commune
 * et l'entonnoir recherches → résultats → demandes, avec les communes où il faut recruter.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminMarketPage({ searchParams }: PageProps<"/admin/marche">) {
  const space = await requireView("croissance");
  return <AdminSeed space={space} kind="marche" searchParams={await searchParams} />;
}
