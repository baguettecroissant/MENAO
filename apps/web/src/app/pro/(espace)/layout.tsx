import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { SpaceAgent } from "@/components/pro/agent/agent";
import { GoneNotice } from "@/components/pro/app/gone";
import { ScreenSwitch } from "@/components/pro/app/screens/screen-switch";
import { ProSpaceProvider } from "@/components/pro/app/space-context";
import { SpaceQuickMenu } from "@/components/pro/quick/space-quick-menu";
import { QueryProvider } from "@/components/query-provider";
import { proShellBadges, proShellFrame, proSpaceInfo } from "@/lib/artisan/space";

/**
 * Espace pro (F-16 à F-18, ADR 0035) : menu latéral avec les compteurs (demandes à traiter,
 * devis attendus, messages) et l'état de visibilité ; barre d'onglets sur mobile. Les pages
 * partagent un cache de données (mode appli, ADR 0405), et les écrans qui en ont un s'affichent
 * dans le navigateur sans redemander la page au serveur (ADR 0413). L'assistante personnelle se
 * tient au coin de chaque page (ADR 0590).
 */
export default async function ProSpaceLayout({ children }: { children: ReactNode }) {
  const [{ account, visibility }, space] = await Promise.all([proShellFrame(), proSpaceInfo()]);
  // Compteurs du menu : envoyés après la page, sans la retarder (ADR 0404).
  return (
    <AppShell
      space="pro"
      account={account}
      badges={proShellBadges()}
      visibility={visibility}
      company={space.company}
    >
      <QueryProvider owner={space.owner}>
        <ProSpaceProvider space={space}>
          <ScreenSwitch>{children}</ScreenSwitch>
          <GoneNotice />
          <SpaceQuickMenu />
          <SpaceAgent />
        </ProSpaceProvider>
      </QueryProvider>
    </AppShell>
  );
}
