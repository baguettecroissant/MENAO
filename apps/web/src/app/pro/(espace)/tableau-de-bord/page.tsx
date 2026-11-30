import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { proActivityKey } from "@/lib/artisan/agenda-queries";
import { dashboardKey, fetchDashboardData } from "@/lib/artisan/dashboard-data";
import { artisanActivity, proSpaceInfo, requireProSpace } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.dashboard.title} — MENAO` };

/**
 * Tableau de bord artisan (F-16) : indicateurs, « À faire maintenant » (ADR 0131, comme
 * l'application) et rendez-vous des jours suivants. L'écran est affiché par le navigateur
 * (ADR 0406, 0414) ; le serveur envoie ses chiffres au cache.
 */
export default async function DashboardPage() {
  const [{ supabase }, info] = await Promise.all([requireProSpace(), proSpaceInfo()]);
  // Ouvrier (ADR 0241) : ses rendez-vous et ses chantiers, sans montants ni demandes.
  if (info.teamPosition === "ouvrier") {
    return <Seed queryKey={proActivityKey(info.artisanId)} seed={artisanActivity()} />;
  }
  return (
    <Seed
      queryKey={dashboardKey(info.artisanId)}
      seed={artisanActivity().then((activity) => fetchDashboardData(supabase, info, activity))}
    />
  );
}
