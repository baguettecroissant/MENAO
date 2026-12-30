import { cookies } from "next/headers";
import type { ReactNode } from "react";
import type { ShellAccount, ShellHome } from "@/lib/client/shell";
import { AppFrame } from "./app-frame";
import { MENU_COOKIE, type Badges, type Space } from "./nav-config";
import type { Visibility } from "./workbench-menu";

/**
 * Coque des espaces connectés (ADR 0035) : lit le choix « menu replié » dans le cookie pour un
 * premier affichage sans saut, puis délègue l'affichage à AppFrame.
 */
export async function AppShell({
  space,
  account,
  badges = {},
  visibility = null,
  company = null,
  home = null,
  topBanner = null,
  demo = false,
  children,
}: {
  space: Space;
  account: ShellAccount | null;
  /** Compteurs du menu, ou leur promesse : la page s'affiche sans les attendre (ADR 0404). */
  badges?: Badges | Promise<Badges>;
  visibility?: Visibility | null;
  /** Espace artisan : nom de l'entreprise, sur la plaque du menu (ADR 0614). */
  company?: string | null;
  /** Particulier : son logement, en tête du menu (F-461). */
  home?: ShellHome | null;
  /** Bandeau fin en haut de l'écran (données d'exemple, ADR 0184). */
  topBanner?: ReactNode;
  /** Administration : données d'exemple affichées. */
  demo?: boolean;
  children: ReactNode;
}) {
  const collapsed = (await cookies()).get(MENU_COOKIE)?.value === "reduit";
  return (
    <AppFrame
      space={space}
      account={account}
      badges={badges}
      visibility={visibility}
      company={company}
      home={home}
      initialCollapsed={collapsed}
      topBanner={topBanner}
      demo={demo}
    >
      {children}
    </AppFrame>
  );
}
