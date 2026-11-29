import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { proShellBadges, proShellFrame } from "@/lib/artisan/space";

/**
 * Espace pro (F-16 à F-18, ADR 0035) : menu latéral avec les compteurs (demandes à traiter,
 * devis attendus, messages) et l'état de visibilité ; barre d'onglets sur mobile.
 */
export default async function ProSpaceLayout({ children }: { children: ReactNode }) {
  const { account, visibility } = await proShellFrame();
  // Compteurs du menu : envoyés après la page, sans la retarder (ADR 0404).
  return (
    <AppShell space="pro" account={account} badges={proShellBadges()} visibility={visibility}>
      {children}
    </AppShell>
  );
}
