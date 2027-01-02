"use client";

import { LifeBuoy, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { HomeFacade } from "@/components/client/space/home-facade";
import { HouseNumber } from "@/components/client/space/house-number";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { EnamelPlate } from "@/components/objects/enamel-plate";
import { OBJECTS } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import type { ShellAccount, ShellHome } from "@/lib/client/shell";
import type { AnyRoute } from "@/lib/route";
import { AccountMenu } from "./account-menu";
import { accountLinksFor, barItems, isActive, navFor, SPACE_HOME, type Badges } from "./nav-config";
import "./workbench.css";
import "./home-menu.css";

const t = fr.appShell;
const c = fr.clientSpace;
const ring = "focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none";
const START = "/mon-espace/nouvelle-demande";
const LOGEMENT = "/mon-espace/logement";

/**
 * Menu du particulier, « Chez vous » (F-461) : la même famille que l'espace artisan (« Établi »,
 * ADR 0614), mais on est chez soi. En haut, sa maison ou son immeuble, dont les fenêtres
 * s'allument à mesure que la fiche se remplit ; un objet réel par rubrique, la plaque de la rue
 * pour « Mon logement ».
 */
export function HomeMenu({
  badges,
  account,
  home,
  collapsed,
  onToggle,
}: {
  badges: Badges;
  account: ShellAccount | null;
  home: ShellHome | null;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  const items = navFor("client").flatMap((section) => section.items);
  return (
    <div className="wk-menu" data-collapsed={collapsed || undefined}>
      <div className="wk-head">
        <Link
          href={SPACE_HOME.client as AnyRoute}
          aria-label={`MENAO, ${t.spaces.client}`}
          className={`flex rounded-md ${ring}`}
        >
          {collapsed ? <LogoMark className="size-9" /> : <Logo />}
        </Link>
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? t.expand : t.collapse}
          aria-pressed={collapsed}
          title={collapsed ? t.expand : t.collapse}
          className={`inline-flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-surface hover:text-foreground ${ring}`}
        >
          {collapsed ? (
            <PanelLeftOpen aria-hidden="true" className="size-5" />
          ) : (
            <PanelLeftClose aria-hidden="true" className="size-5" />
          )}
        </button>
      </div>

      {!collapsed && (
        <Link href={LOGEMENT} className={`cv-home ${ring}`}>
          <HomeFacade
            type={home?.type ?? null}
            floor={home?.floor ?? null}
            done={home?.done ?? 0}
            total={home?.total ?? 4}
            className="cv-view"
          />
          <span className="cv-name">
            <b>{c.menu.home(account?.firstName ?? null)}</b>
            <span>{home?.street ?? c.menu.noAddress}</span>
          </span>
        </Link>
      )}

      <nav aria-label={t.nav.client} className="wk-nav">
        <ul>
          {items.map((item) => {
            const active = isActive(item, pathname);
            const count = item.badge ? (badges[item.badge] ?? 0) : 0;
            // « Mes logements » dès le deuxième (F-477).
            const label =
              item.href === LOGEMENT && (home?.count ?? 0) > 1 ? c.nav.logements : item.label;
            return (
              <li key={item.href}>
                <Link
                  href={item.href as AnyRoute}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  className={`wk-item ${ring}`}
                >
                  <span aria-hidden="true" className="wk-object" data-object={item.object}>
                    {item.object ? (
                      // eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4)
                      <img src={OBJECTS[item.object].src} alt="" />
                    ) : home?.numbered ? (
                      <HouseNumber address={home.street} className="cv-plate" />
                    ) : (
                      <EnamelPlate text="N°" className="cv-plate" />
                    )}
                  </span>
                  <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{label}</span>
                  {count > 0 && (
                    <>
                      <span className="sr-only">, {t.toDo(count)}</span>
                      <span aria-hidden="true" className="wk-count">
                        {t.badge(count)}
                      </span>
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* « Démarrer un chantier », toujours sous la main (ADR 0435). */}
      <Link href={START} aria-label={c.top.start} className={`wk-manon cv-start ${ring}`}>
        <span aria-hidden="true" className="cv-plus">
          <Plus className="size-6" strokeWidth={2.4} />
        </span>
        {!collapsed && <span className="font-semibold">{c.top.start}</span>}
      </Link>
      <div className="wk-foot">
        {account && (
          <AccountMenu
            account={account}
            links={accountLinksFor("client")}
            variant="menu"
            collapsed={collapsed}
          />
        )}
        <Link
          href="/mon-espace/aide"
          aria-label={c.nav.help}
          title={c.nav.help}
          className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-surface ${ring}`}
        >
          <LifeBuoy aria-hidden="true" className="size-5" />
        </Link>
        <NotificationBell />
      </div>
    </div>
  );
}

/** Barre du bas sur téléphone et tablette debout : les mêmes rubriques, « + » au centre. */
export function HomeBar({ badges }: { badges: Badges }) {
  const pathname = usePathname();
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const here = tapped?.from === pathname ? tapped.href : pathname;
  return (
    <nav aria-label={t.nav.client} className="wk-bar">
      {barItems("client").map((item, index) => {
        const on = isActive(item, here);
        const Icon = item.icon;
        const count = item.badge ? (badges[item.badge] ?? 0) : 0;
        return (
          <Fragment key={item.href}>
            {index === 2 && (
              <Link href={START} aria-label={c.top.start} className="wk-plus">
                <span aria-hidden="true" className="wk-plus-sign">
                  <Plus strokeWidth={2.4} />
                </span>
              </Link>
            )}
            <Link
              href={item.href as AnyRoute}
              onClick={() => setTapped({ href: item.href, from: pathname })}
              aria-current={on ? "page" : undefined}
              className="wk-tab"
            >
              <span className="relative">
                {Icon && (
                  <Icon aria-hidden="true" className="size-6" strokeWidth={on ? 2.3 : 1.9} />
                )}
                {count > 0 && (
                  <span aria-hidden="true" className="wk-tab-count">
                    {t.badge(count)}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{c.bar[item.href] ?? item.label}</span>
              {count > 0 && <span className="sr-only">, {t.toDo(count)}</span>}
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}
