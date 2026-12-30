"use client";

import { LifeBuoy, PanelLeftClose, PanelLeftOpen, UserPlus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { fr } from "@/i18n/fr";
import type { ShellAccount } from "@/lib/client/shell";
import { AccountMenu } from "./account-menu";
import {
  accountLinksFor,
  COMMERCIAL_SIGNUP,
  commercialTabs,
  isActive,
  SPACE_HOME,
} from "./nav-config";
import { MenuLink } from "./workbench-menu";
import "./workbench.css";
import "./home-menu.css";

const t = fr.appShell;
const tabs = fr.commercialField.tabs;
const ring = "focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none";

/**
 * Menu du conseiller (F-462, ADR 0624), de la même famille que l'espace artisan (« Établi », ADR
 * 0614) : « Inscrire un artisan » en tête, le geste qui rapporte, puis un objet réel par rubrique.
 */
export function FieldMenu({
  account,
  collapsed,
  onToggle,
}: {
  account: ShellAccount | null;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  return (
    <div className="wk-menu" data-collapsed={collapsed || undefined}>
      <div className="wk-head">
        <Link
          href={SPACE_HOME.commercial as Route}
          aria-label={`MENAO, ${t.spaces.commercial}`}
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

      <Link
        href={COMMERCIAL_SIGNUP.href as Route}
        title={collapsed ? COMMERCIAL_SIGNUP.label : undefined}
        aria-label={COMMERCIAL_SIGNUP.label}
        aria-current={isActive(COMMERCIAL_SIGNUP, pathname) ? "page" : undefined}
        className={`flex h-14 shrink-0 items-center justify-center gap-2.5 rounded-full bg-primary text-[1.0625rem] font-semibold text-white shadow-[0_10px_20px_-6px_rgb(39_70_201/0.6)] transition-colors hover:bg-primary-hover ${collapsed ? "w-14" : "px-4"} ${ring}`}
      >
        <UserPlus aria-hidden="true" className="size-5 shrink-0" />
        {!collapsed && COMMERCIAL_SIGNUP.label}
      </Link>

      <nav aria-label={t.nav.commercial} className="wk-nav">
        <ul>
          {commercialTabs(account?.employee).map((item) => (
            <li key={item.href}>
              <MenuLink
                item={item}
                active={isActive(item, pathname)}
                count={0}
                collapsed={collapsed}
              />
            </li>
          ))}
        </ul>
      </nav>

      <div className="wk-foot">
        {account && (
          <AccountMenu
            account={account}
            links={accountLinksFor("commercial")}
            variant="menu"
            collapsed={collapsed}
          />
        )}
        <Link
          href="/commercial/aide"
          aria-label={t.help}
          title={t.help}
          className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-surface ${ring}`}
        >
          <LifeBuoy aria-hidden="true" className="size-5" />
        </Link>
        <NotificationBell />
      </div>
    </div>
  );
}

/** Barre du bas du conseiller (ADR 0394, 0427) : quatre rubriques, « Inscrire » au centre. */
export function FieldBar({ employee }: { employee?: boolean }) {
  const pathname = usePathname();
  // Onglet touché allumé tout de suite, sans attendre la page (ADR 0396).
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const here = tapped?.from === pathname ? tapped.href : pathname;
  return (
    <nav aria-label={tabs.label} className="wk-bar">
      {commercialTabs(employee).map((item, index) => {
        const on = isActive(item, here);
        const Icon = item.icon;
        return (
          <Fragment key={item.href}>
            {index === 2 && (
              <Link
                href={COMMERCIAL_SIGNUP.href as Route}
                aria-label={COMMERCIAL_SIGNUP.label}
                aria-current={isActive(COMMERCIAL_SIGNUP, here) ? "page" : undefined}
                className="wk-tab wk-signup"
              >
                <span aria-hidden="true" className="wk-signup-sign">
                  <UserPlus className="size-6" />
                </span>
                {tabs.signupShort}
              </Link>
            )}
            <Link
              href={item.href as Route}
              onClick={() => setTapped({ href: item.href, from: pathname })}
              aria-current={on ? "page" : undefined}
              className="wk-tab"
            >
              <Icon aria-hidden="true" className="size-6" strokeWidth={on ? 2.3 : 1.9} />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}
