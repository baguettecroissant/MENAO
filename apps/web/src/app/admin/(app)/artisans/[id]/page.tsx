import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

/**
 * Fiche d'un artisan (ADR 0284 → 0285) : en-tête, puis quatre onglets selon l'accès (ADR 0286).
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache ;
 * `onglet` et `rge` ne changent que l'affichage.
 */
export default async function AdminArtisanPage({ params }: PageProps<"/admin/artisans/[id]">) {
  const { id } = await params;
  const space = await requireView("artisans");
  return <AdminSeed space={space} kind="artisans-fiche" id={id} />;
}
