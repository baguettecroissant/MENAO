"use client";

import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DemoSwitch } from "@/components/admin/demo-mode";
import { TASKS_HREF, adminMenu, adminPlace } from "@/components/admin/sections";
import { Logo, LogoMark } from "@/components/brand/logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { OBJECTS } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import type { ShellAccount } from "@/lib/client/shell";
import { FIELD_SPACE_PATH } from "@/lib/commercial/field-space";
import type { AnyRoute } from "@/lib/route";
import { AccountMenu } from "./account-menu";
import { SpaceSwitch } from "./space-switch";
import { MenuLink, Sign } from "./workbench-menu";
import "./workbench.css";
import "./home-menu.css";
import "@/components/pro/quick/quick-menu.css";
import "@/components/admin/admin.css";

const t = fr.appShell;
const s = fr.admin.sections;
const ring = "focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none";
const round = `inline-flex size-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-surface ${ring}`;

function useAdminMenu(account: ShellAccount | null) {
  const pathname = usePathname();
  return {
    pathname,
    items: account?.access ? adminMenu(account.access) : [],
    current: adminPlace(pathname)?.section.id,
  };
}

/** Plaque de l'équipe : elle dit à chacun avec quel rôle il est entré. */
function TeamSign({ account, collapsed }: { account: ShellAccount | null; collapsed?: boolean }) {
  return (
    <Sign
      name={s.team}
      state={account ? { label: fr.admin.team.jobs[account.role] ?? "" } : null}
      href={null}
      collapsed={collapsed ?? false}
    />
  );
}

function SearchButton() {
  return (
    <Link
      href="/admin/recherche"
      aria-label={fr.admin.search.label}
      title={fr.admin.search.label}
      className={round}
    >
      <Search aria-hidden="true" className="size-5" />
    </Link>
  );
}

/**
 * Menu de l'administration (F-479, ADR 0640), de la même famille que les autres espaces (« Établi »,
 * ADR 0614) : la plaque de l'équipe, un objet réel par rubrique, l'interrupteur des données
 * d'exemple, puis le compte.
 */
export function AdminMenu({
  account,
  tasks,
  demo,
  collapsed,
  onToggle,
}: {
  account: ShellAccount | null;
  /** Nombre d'éléments à traiter. */
  tasks: number;
  /** Données d'exemple affichées à la place des vraies. */
  demo: boolean;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const { items, current } = useAdminMenu(account);
  return (
    <div className="wk-menu" data-collapsed={collapsed || undefined}>
      <div className="wk-head">
        <Link
          href="/admin"
          aria-label={`MENAO, ${t.spaces.admin}`}
          className={`flex rounded-md ${ring}`}
        >
          {collapsed ? <LogoMark className="size-9" /> : <Logo />}
        </Link>
        <div className={`flex ${collapsed ? "flex-col" : ""}`}>
          <SearchButton />
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? t.expand : t.collapse}
            aria-pressed={collapsed}
            title={collapsed ? t.expand : t.collapse}
            className={`${round} text-muted-foreground hover:text-foreground`}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-5" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-5" />
            )}
          </button>
        </div>
      </div>

      <TeamSign account={account} collapsed={collapsed} />

      <nav aria-label={t.nav.admin} className="wk-nav">
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <MenuLink
                item={item}
                active={item.id === current}
                count={item.href === TASKS_HREF ? tasks : 0}
                collapsed={collapsed}
              />
            </li>
          ))}
        </ul>
      </nav>

      {account?.fieldSpace && <SpaceSwitch to="terrain" collapsed={collapsed} />}
      <DemoSwitch active={demo} collapsed={collapsed} />
      <div className="wk-foot">
        {account && (
          <AccountMenu account={account} links={[]} variant="menu" collapsed={collapsed} />
        )}
        <NotificationBell />
      </div>
    </div>
  );
}

/** Téléphone : recherche, cloche et compte, à côté du titre. */
export function AdminTop({ account }: { account: ShellAccount | null }) {
  return (
    <div className="cv-top" data-search="">
      <SearchButton />
      <NotificationBell />
      {account && (
        <AccountMenu
          account={account}
          links={
            account.fieldSpace
              ? [{ href: FIELD_SPACE_PATH, label: fr.appShell.spaceSwitch.terrain }]
              : []
          }
        />
      )}
    </div>
  );
}

/** Barre du bas, sur téléphone : quatre rubriques, puis les autres et l'interrupteur dans « Plus ». */
export function AdminBar({
  account,
  tasks,
  demo,
}: {
  account: ShellAccount | null;
  tasks: number;
  demo: boolean;
}) {
  const { pathname, items, current } = useAdminMenu(account);
  const sheet = useRef<HTMLDialogElement>(null);
  // Rubrique touchée, allumée tout de suite, sans attendre la page.
  const [tapped, setTapped] = useState<{ id: string; from: string } | null>(null);
  const here = tapped?.from === pathname ? tapped.id : current;
  useEffect(() => sheet.current?.close(), [pathname]);
  const main = items.slice(0, 4);
  const rest = items.slice(4);
  const close = () => sheet.current?.close();
  const face = (object: keyof typeof OBJECTS) => (
    // eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4)
    <img src={OBJECTS[object].src} alt="" className="ad-bar-object" />
  );
  return (
    <>
      <nav aria-label={t.bar.label} className="wk-bar ad-bar">
        {main.map((item) => (
          <Link
            key={item.id}
            href={item.href as AnyRoute}
            onClick={() => setTapped({ id: item.id, from: pathname })}
            aria-current={item.id === here ? "page" : undefined}
            className="wk-tab"
          >
            <span className="relative">
              {face(item.object)}
              {item.href === TASKS_HREF && tasks > 0 && (
                <span aria-hidden="true" className="wk-tab-count ad-bar-count">
                  {t.badge(tasks)}
                </span>
              )}
            </span>
            <span className="max-w-full truncate">{item.label}</span>
            {item.href === TASKS_HREF && tasks > 0 && (
              <span className="sr-only">, {t.toDo(tasks)}</span>
            )}
          </Link>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-current={rest.some((item) => item.id === here) ? "page" : undefined}
          onClick={() => sheet.current?.showModal()}
          className="wk-tab"
        >
          {face("carnet")}
          {s.more}
        </button>
      </nav>
      <dialog
        ref={sheet}
        aria-label={s.more}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="quick-menu"
      >
        <div className="quick-body">
          <div className="flex items-center gap-3 px-4 pb-3.5">
            <div className="min-w-0 flex-1">
              <TeamSign account={account} />
            </div>
            <button
              type="button"
              onClick={close}
              className={`min-h-11 rounded-md px-1 text-[0.9375rem] font-medium text-muted-foreground ${ring}`}
            >
              {t.close}
            </button>
          </div>
          {rest.length > 0 && (
            <nav aria-label={t.nav.admin} className="wk-tiles">
              {rest.map((item) => (
                <Link
                  key={item.id}
                  href={item.href as AnyRoute}
                  onClick={close}
                  className={`wk-tile ${ring}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
                  <img src={OBJECTS[item.object].src} alt="" />
                  <span className="min-w-0 truncate">{item.label}</span>
                </Link>
              ))}
            </nav>
          )}
          <div className="px-4 pt-3 pb-2">
            {account?.fieldSpace && <SpaceSwitch to="terrain" />}
            <DemoSwitch active={demo} />
          </div>
        </div>
      </dialog>
    </>
  );
}
