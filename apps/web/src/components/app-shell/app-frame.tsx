"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { fr } from "@/i18n/fr";
import type { ShellAccount, ShellHome } from "@/lib/client/shell";
import { appTheme } from "@/lib/fonts";
import { useLiveUnreadMessages } from "@/lib/messages/use-live-unread";
import { SearchLink } from "@/components/commercial/search-link";
import { AccountMenu } from "./account-menu";
import {
  accountLinksFor,
  MENU_COOKIE,
  SPACE_MESSAGES,
  isTopPage,
  type Badges,
  type Space,
} from "./nav-config";
import { AdminBar, AdminMenu, AdminTop } from "./admin-menu";
import { FieldBar, FieldMenu } from "./field-menu";
import { HomeBar, HomeMenu } from "./home-menu";
import { WorkbenchBar } from "./workbench-bar";
import { WorkbenchMenu, type Visibility } from "./workbench-menu";
import { WorkbenchTop } from "./workbench-top";

const t = fr.appShell;

/**
 * Coque des espaces connectés (ADR 0035). Ordinateur : le menu de l'espace, repliable en barre
 * d'objets (choix mémorisé). Téléphone : ses rubriques en bas de l'écran ; recherche, cloche et
 * compte à côté du titre de la page. Le contenu n'est pas enveloppé dans <main> : chaque page porte
 * le sien.
 */
export function AppFrame({
  space,
  badges: badgesInput,
  account,
  visibility,
  company = null,
  home = null,
  initialCollapsed,
  topBanner = null,
  demo = false,
  children,
}: {
  space: Space;
  /** Compteurs du menu, ou leur promesse (envoyée après la page, ADR 0404). */
  badges: Badges | Promise<Badges>;
  account: ShellAccount | null;
  visibility: Visibility | null;
  company?: string | null;
  /** Particulier : son logement, en tête du menu (F-461). */
  home?: ShellHome | null;
  initialCollapsed: boolean;
  /** Bandeau fin au-dessus de la barre du haut (données d'exemple, ADR 0184). */
  topBanner?: ReactNode;
  /** Administration : données d'exemple affichées (ADR 0423, 0640). */
  demo?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // Compteurs arrivés après la page (ADR 0404) : vides le temps qu'ils arrivent.
  const [settled, setSettled] = useState<{ from: Promise<Badges>; value: Badges } | null>(null);
  useEffect(() => {
    if (!(badgesInput instanceof Promise)) return;
    let active = true;
    void badgesInput.then((value) => {
      if (active) setSettled({ from: badgesInput, value });
    });
    return () => {
      active = false;
    };
  }, [badgesInput]);
  const badges = useMemo<Badges>(
    () =>
      badgesInput instanceof Promise
        ? settled?.from === badgesInput
          ? settled.value
          : (settled?.value ?? {})
        : badgesInput,
    [badgesInput, settled],
  );
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const workbench = space === "pro" || space === "exemples" ? space : null;
  const chezVous = space === "client";
  const field = space === "commercial";
  const admin = space === "admin";
  // La recherche du conseiller a sa propre barre.
  const inSearch = pathname.startsWith("/commercial/recherche");
  // Pastille des messages à jour sans recharger la page (F-40).
  const unreadMessages = useLiveUnreadMessages(
    badges.messages,
    Boolean(SPACE_MESSAGES[space] && account),
  );
  const liveBadges = useMemo(
    () => ({ ...badges, messages: unreadMessages }),
    [badges, unreadMessages],
  );

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${MENU_COOKIE}=${next ? "reduit" : "ouvert"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <div className={`flex min-h-dvh bg-background ${appTheme} wk`}>
      <a
        href="#contenu"
        className="sr-only z-50 rounded-pill bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t.skip}
      </a>

      <aside
        data-collapsed={collapsed || undefined}
        className="wk-side sticky top-0 hidden h-dvh shrink-0 lg:block"
      >
        {workbench ? (
          // Espace artisan : son propre menu, « Établi » (ADR 0614).
          <WorkbenchMenu
            space={workbench}
            company={company}
            badges={liveBadges}
            account={account}
            visibility={visibility}
            collapsed={collapsed}
            onToggle={toggle}
          />
        ) : chezVous ? (
          // Espace particulier : « Chez vous » (F-461).
          <HomeMenu
            badges={liveBadges}
            account={account}
            home={home}
            collapsed={collapsed}
            onToggle={toggle}
          />
        ) : field ? (
          // Conseillers : la même famille (F-462).
          <FieldMenu account={account} collapsed={collapsed} onToggle={toggle} />
        ) : (
          // Administration (F-479, ADR 0640).
          <AdminMenu
            account={account}
            tasks={badges.tasks ?? 0}
            demo={demo}
            collapsed={collapsed}
            onToggle={toggle}
          />
        )}
      </aside>

      <div className="relative flex min-w-0 flex-1 flex-col">
        {topBanner}
        {(admin || (field ? !inSearch : isTopPage(space, pathname))) && (
          <div className="cv-row" data-back={isTopPage(space, pathname) ? undefined : ""}>
            {workbench ? (
              <WorkbenchTop
                space={workbench}
                company={company}
                badges={liveBadges}
                account={account}
                visibility={visibility}
              />
            ) : admin ? (
              <AdminTop account={account} />
            ) : (
              <div className="cv-top" data-search={field || undefined}>
                {field && <SearchLink plain />}
                <NotificationBell />
                {account && (
                  <AccountMenu
                    account={account}
                    links={[
                      ...accountLinksFor(space),
                      // Direction sur le terrain (F-516) : retour à l'administration.
                      ...(field && account.fieldSpace
                        ? [{ href: "/admin", label: t.spaceSwitch.admin }]
                        : []),
                    ]}
                  />
                )}
              </div>
            )}
          </div>
        )}
        <div id="contenu" tabIndex={-1} className="wk-content flex flex-1 flex-col outline-none">
          {children}
        </div>
      </div>

      {field && <FieldBar lead={account?.lead} />}
      {admin && <AdminBar account={account} tasks={badges.tasks ?? 0} demo={demo} />}

      {chezVous && <HomeBar badges={liveBadges} />}
      {workbench && <WorkbenchBar space={workbench} account={account} badges={liveBadges} />}
    </div>
  );
}
