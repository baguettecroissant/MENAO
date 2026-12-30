import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

/**
 * Dossiers artisans, onglet « Inscriptions en cours » (ADR 0283, ancienne page « Inscriptions
 * bloquées », ADR 0219) : dossier pas encore envoyé, compléments attendus, dossier envoyé dont
 * les attestations manquent encore (ADR 0376), ou dossier validé sans paiements ni formule ; étapes
 * manquantes, attente et relances automatiques envoyées depuis le début de l'attente. Les plus
 * anciennes d'abord. Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la
 * vue au cache.
 */
export default async function AdminStalledSignupsPage() {
  const space = await requireView("artisans");
  return <AdminSeed space={space} kind="artisans-inscriptions" />;
}
