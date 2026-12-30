import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.referrals.title} — ${fr.admin.title}` };

/**
 * Parrainages entre artisans (F-60, ADR 0137, 0143 et 0154) : chiffres clés, liste avec le parrain,
 * le filleul et leurs récompenses (mois offert du parrain, cadeau de bienvenue du filleul),
 * annulation d'un abus avant la récompense. Réservé aux admins. Affiché par le navigateur
 * (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminReferralsPage({
  searchParams,
}: PageProps<"/admin/parrainages">) {
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="parrainages" searchParams={await searchParams} />;
}
