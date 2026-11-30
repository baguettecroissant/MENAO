import type { ReactNode } from "react";
import { advancedAccountingKey, fetchAdvancedAccounting } from "@/lib/artisan/money-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

/**
 * Rubrique « Argent » du menu regroupé (ADR 0188). Les onglets et les listes sont affichés par le
 * navigateur (ADR 0413) ; le serveur vérifie le droit et envoie d'avance ce que la formule
 * comprend (« Suivi », agent comptable avancé, ADR 0237).
 */
export default async function MoneyLayout({ children }: { children: ReactNode }) {
  // Patron et chef d'équipe seulement (ADR 0241) : aucun montant pour un ouvrier.
  const { supabase } = await requireTeamPermission("money");
  return (
    <>
      <Seed queryKey={advancedAccountingKey} seed={fetchAdvancedAccounting(supabase)} />
      {children}
    </>
  );
}
