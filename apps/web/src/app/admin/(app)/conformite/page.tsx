import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

/**
 * Conformité, onglet « Renouvellements » (ADR 0283, ancienne page « À surveiller ») : documents
 * déposés par des artisans validés ou suspendus, à vérifier sur leur fiche. Les plus anciens
 * d'abord. Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au
 * cache.
 */
export default async function ComplianceRenewalsPage() {
  const space = await requireView("artisans");
  return <AdminSeed space={space} kind="conformite" />;
}
