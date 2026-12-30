import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.webhooks;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Suivi technique, onglet « Notifications Stripe et DocuSeal » (ADR 0283, ADR 0051).
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminWebhooksPage({
  searchParams,
}: PageProps<"/admin/technique/notifications">) {
  const space = await requireView("reglages");
  return (
    <AdminSeed space={space} kind="technique-notifications" searchParams={await searchParams} />
  );
}
