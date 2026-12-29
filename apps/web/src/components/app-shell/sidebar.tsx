"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo, LogoMark } from "@/components/brand/logo";
import { fr } from "@/i18n/fr";
import type { ShellAccount } from "@/lib/client/shell";
import { AccountMenu } from "./account-menu";
import {
  ACCOUNT_LINKS,
  SPACE_HOME,
  isActive,
  navFor,
  type Badges,
  type NavItem,
} from "./nav-config";

const t = fr.appShell;

/**
 * Contenu du menu latéral du back-office (ADR 0035) : logo, rubriques avec compteurs d'éléments à
 * traiter, compte. Les autres espaces ont le leur. « collapsed » : barre d'icônes.
 */
export function SidebarContent({
  badges,
  account,
  collapsed = false,
  role = account?.role,
}: {
  badges: Badges;
  account: ShellAccount | null;
  collapsed?: boolean;
  /** Rôle du compte, pour les rubriques du back-office (le tiroir n'affiche pas le compte). */
  role?: string | null;
}) {
  const pathname = usePathname();
  const sections = navFor("admin", role);
  return (
    <div className="flex h-full flex-col">
      <div
        className={`flex shrink-0 border-b border-border ${
          collapsed
            ? "h-16 flex-col items-center justify-center gap-2"
            : "h-16 items-center gap-2.5 px-5"
        }`}
      >
        <Link
          href={SPACE_HOME.admin as Route}
          aria-label={`MENAO, ${t.spaces.admin}`}
          className="rounded-md focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          {collapsed ? <LogoMark className="size-8" /> : <Logo />}
        </Link>
        {!collapsed && (
          <span className="rounded-chip bg-primary-soft px-2 py-1 text-xs font-semibold whitespace-nowrap text-primary-strong">
            {t.spaces.admin}
          </span>
        )}
      </div>

      <nav aria-label={t.nav.admin} className="flex-1 overflow-y-auto px-3 py-4">
        {sections.map((section, index) => (
          <div key={section.label ?? index} className="mb-4 last:mb-0">
            {section.label &&
              (collapsed ? (
                index > 0 && <hr className="mx-3 mb-3 border-border" />
              ) : (
                <p className="px-3 pb-2 text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase">
                  {section.label}
                </p>
              ))}
            <ul className="flex flex-col gap-1">
              {section.items.map((item) => (
                <li key={item.href}>
                  <NavLink
                    item={item}
                    active={isActive(item, pathname)}
                    count={item.badge ? (badges[item.badge] ?? 0) : 0}
                    collapsed={collapsed}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="flex shrink-0 flex-col gap-0.5 border-t border-border p-2.5">
        {account && (
          <AccountMenu
            account={account}
            links={ACCOUNT_LINKS.admin}
            variant="sidebar"
            collapsed={collapsed}
          />
        )}
      </div>
    </div>
  );
}

function NavLink({
  item,
  active,
  count,
  collapsed,
}: {
  item: NavItem;
  active: boolean;
  count: number;
  collapsed: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href as Route}
      aria-current={active ? "page" : undefined}
      title={collapsed ? item.label : undefined}
      className={`group relative flex min-h-11 items-center gap-3 rounded-xl text-[0.9375rem] lg:min-h-10 transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
        collapsed ? "justify-center" : "px-3"
      } ${
        // Refonte « Nette » (ADR 0245) : rubrique active pleine, en bleu nuit.
        active
          ? "bg-foreground font-semibold text-surface"
          : "font-medium text-foreground hover:bg-background"
      }`}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{item.label}</span>
      {count > 0 && (
        <>
          <span className="sr-only">, {fr.appShell.toDo(count)}</span>
          <span
            aria-hidden="true"
            className={
              collapsed
                ? "absolute top-2 right-2.5 size-2.5 rounded-full bg-primary ring-2 ring-surface"
                : "rounded-pill bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground tabular-nums"
            }
          >
            {collapsed ? null : fr.appShell.badge(count)}
          </span>
        </>
      )}
    </Link>
  );
}
