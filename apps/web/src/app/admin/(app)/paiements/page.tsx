import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.payments.title} — ${fr.admin.title}` };

/**
 * Paiements des chantiers (F-54, ADR 0051), en lecture seule : versés par les clients sur le
 * compte Stripe de l'artisan, MENAO n'encaisse rien (CLAUDE.md règle 12). Affiché par le
 * navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminPaymentsPage({ searchParams }: PageProps<"/admin/paiements">) {
  const space = await requireView("argent");
  return <AdminSeed space={space} kind="paiements" searchParams={await searchParams} />;
}
