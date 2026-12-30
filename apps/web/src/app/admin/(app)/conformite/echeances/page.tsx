import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

/**
 * Conformité, onglet « Échéances » (ADR 0283) : documents surveillés et certifications qui
 * arrivent à échéance sous 30 jours ou déjà expirés, les plus proches d'abord. Affiché par le
 * navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function ComplianceExpiringPage() {
  const space = await requireView("artisans");
  return <AdminSeed space={space} kind="conformite-echeances" />;
}
