import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.einvoices;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Suivi technique, onglet « Factures électroniques » (lot 120, F-313, ADR 0504) : entreprises
 * reliées à SUPER PDP, dernière relève, erreurs et statuts à renvoyer.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminEInvoicesPage({
  searchParams,
}: PageProps<"/admin/technique/factures-electroniques">) {
  const space = await requireView("reglages");
  return <AdminSeed space={space} kind="technique-factures" searchParams={await searchParams} />;
}
