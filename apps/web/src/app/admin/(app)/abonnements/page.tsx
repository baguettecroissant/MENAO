import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.subscriptions.title} — ${fr.admin.title}` };

/**
 * Abonnements des artisans (F-58, ADR 0051), en lecture seule : revenu mensuel récurrent,
 * essais, impayés et résiliations, au tarif des formules. Affiché par le navigateur (ADR 0419) :
 * la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminSubscriptionsPage({
  searchParams,
}: PageProps<"/admin/abonnements">) {
  const space = await requireView("argent");
  return <AdminSeed space={space} kind="abonnements" searchParams={await searchParams} />;
}
