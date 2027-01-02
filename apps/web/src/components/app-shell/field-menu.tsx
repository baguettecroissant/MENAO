"use client";

import { LifeBuoy, PanelLeftClose, PanelLeftOpen, UserPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { fr } from "@/i18n/fr";
import type { ShellAccount } from "@/lib/client/shell";
import type { AnyRoute } from "@/lib/route";
import { AccountMenu } from "./account-menu";
import {
  accountLinksFor,
  COMMERCIAL_SIGNUP,
  COMMERCIAL_TABS,
  fieldHome,
  isActive,
  isLeadView,
  LEAD_TABS,
} from "./nav-config";
import { useLateCount } from "./late-count";
import { SpaceSwitch } from "./space-switch";
import { MenuLink } from "./workbench-menu";
import "./workbench.css";
import "./home-menu.css";

const t = fr.appShell;
const tabs = fr.commercialField.tabs;
const ring = "focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none";

/** Rubriques affichées, et le nombre de tâches en retard posé sur la première. */
function useTabs(lead: boolean | undefined) {
  const pathname = usePathname();
  const late = useLateCount();
  const team = isLeadView(pathname, lead);
  const items = team ? LEAD_TABS : COMMERCIAL_TABS;
  return { pathname, team, items, late: (index: number) => (index === 0 && !team ? late : 0) };
}

/**
 * Menu du conseiller (F-462, ADR 0624 ; F-514, ADR 0673), de la même famille que l'espace artisan (« Établi », ADR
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
  const { pathname, team, items, late } = useTabs(account?.lead);
  return (
    <div className="wk-menu" data-collapsed={collapsed || undefined}>
      <div className="wk-head">
        <Link
          href={fieldHome(team) as AnyRoute}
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

      {!team && (
        <Link
          href={COMMERCIAL_SIGNUP.href as AnyRoute}
          title={collapsed ? COMMERCIAL_SIGNUP.label : undefined}
          aria-label={COMMERCIAL_SIGNUP.label}
          aria-current={isActive(COMMERCIAL_SIGNUP, pathname) ? "page" : undefined}
          className={`flex h-14 shrink-0 items-center justify-center gap-2.5 rounded-full bg-primary text-[1.0625rem] font-semibold text-white shadow-[0_10px_20px_-6px_rgb(39_70_201/0.6)] transition-colors hover:bg-primary-hover ${collapsed ? "w-14" : "px-4"} ${ring}`}
        >
          <UserPlus aria-hidden="true" className="size-5 shrink-0" />
          {!collapsed && COMMERCIAL_SIGNUP.label}
        </Link>
      )}

      <nav aria-label={t.nav.commercial} className="wk-nav">
        <ul>
          {items.map((item, index) => (
            <li key={item.href}>
              <MenuLink
                item={item}
                active={isActive(item, pathname)}
                count={late(index)}
                collapsed={collapsed}
              />
            </li>
          ))}
        </ul>
      </nav>

      {account?.fieldSpace && <SpaceSwitch to="admin" collapsed={collapsed} />}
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

/** Barre du bas du conseiller (F-514) : cinq rubriques ; les retards se voient sur l'accueil. */
export function FieldBar({ lead }: { lead?: boolean }) {
  const { pathname, items, late } = useTabs(lead);
  // Onglet touché allumé tout de suite, sans attendre la page (ADR 0396).
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const here = tapped?.from === pathname ? tapped.href : pathname;
  return (
    <nav aria-label={tabs.label} className="wk-bar" data-even="">
      {items.map((item, index) => {
        if (item.wide) return null;
        // Les pages des rubriques de l'ordinateur ouvrent, au téléphone, celle d'où l'on vient.
        const on =
          isActive(item, here) ||
          (item.href === "/commercial/prospects" && here.startsWith("/commercial/artisans")) ||
          (item.href === "/commercial/resultats" && here.startsWith("/commercial/livre-dor"));
        const count = late(index);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href as AnyRoute}
            onClick={() => setTapped({ href: item.href, from: pathname })}
            aria-current={on ? "page" : undefined}
            className="wk-tab"
          >
            <span className="relative">
              <Icon aria-hidden="true" className="size-6" strokeWidth={on ? 2.3 : 1.9} />
              {count > 0 && (
                <span aria-hidden="true" className="wk-tab-count" data-late="">
                  {count}
                </span>
              )}
            </span>
            <span className="max-w-full truncate">{item.label}</span>
            {count > 0 && <span className="sr-only">, {fr.advisor.tabs.late(count)}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
