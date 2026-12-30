import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.commercials.title} — ${fr.admin.title}` };

/**
 * Commerciaux de terrain (F-65, ADR 0205) : liste, inscrits et validés par code, suspension, et
 * invitation d'un nouveau commercial ; base de prospects et son import (lot 2, ADR 0206) ;
 * abonnés, prospects suivis, primes à payer, réglages des primes et export (lot 3, ADR 0207).
 * Réservé aux admins. Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la
 * vue au cache.
 */
export default async function AdminCommercialsPage({
  searchParams,
}: PageProps<"/admin/commerciaux">) {
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="commerciaux" searchParams={await searchParams} />;
}
