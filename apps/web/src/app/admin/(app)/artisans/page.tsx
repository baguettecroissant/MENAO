import { redirect } from "next/navigation";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";
import type { AnyRoute } from "@/lib/route";

/**
 * Dossiers artisans (ADR 0283) : un onglet par statut, 50 dossiers par page (ADR 0146), état des
 * documents (refonte « Nette », ADR 0252). Affiché par le navigateur (ADR 0419) : la page vérifie
 * l'accès et envoie la vue au cache.
 */
export default async function AdminArtisansPage({ searchParams }: PageProps<"/admin/artisans">) {
  const params = await searchParams;
  // Les brouillons sont dans l'onglet « Inscriptions en cours » (ADR 0283).
  if (params.statut === "brouillon") redirect("/admin/artisans/inscriptions" as AnyRoute);
  const space = await requireView("artisans");
  return <AdminSeed space={space} kind="artisans" searchParams={params} />;
}
