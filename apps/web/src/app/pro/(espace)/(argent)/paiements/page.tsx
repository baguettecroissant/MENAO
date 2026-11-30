import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { fetchPaymentDefaults, paymentDefaultsKey } from "@/lib/artisan/money-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: fr.pro.payments.metaTitle };

/**
 * Argent › « Mes paiements » (F-146, maquette lot 40) : échéancier par défaut proposé à chaque
 * devis. Patron et chef d'équipe, comme l'envoi des devis (ADR 0241). L'écran est affiché par le
 * navigateur (ADR 0413).
 * TODO(legal) : délai de rétractation hors établissement et paiements avant sa fin (L221-10,
 * L221-25), à faire confirmer par l'avocat (ADR 0301).
 */
export default async function PaymentsPage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return (
    <Seed
      queryKey={paymentDefaultsKey(artisanId)}
      seed={fetchPaymentDefaults(supabase, artisanId)}
    />
  );
}
