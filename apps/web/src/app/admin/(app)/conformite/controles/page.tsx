import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = {
  title: `${fr.admin.spotChecks.title} — MENAO`,
  robots: { index: false },
};

/**
 * Conformité, onglet « Contrôles du mois » (ADR 0283) — contrôles aléatoires (ADR 0121) : chaque
 * mois, 5 % des artisans validés sont tirés au sort et leur dossier est revérifié ; résultat noté
 * ici, inscrit au journal. Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et
 * envoie la vue au cache.
 */
export default async function SpotChecksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const space = await requireView("artisans");
  return <AdminSeed space={space} kind="conformite-controles" searchParams={await searchParams} />;
}
