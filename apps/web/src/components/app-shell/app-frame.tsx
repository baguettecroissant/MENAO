"use client";

import {
  Menu,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { fr } from "@/i18n/fr";
import type { ShellAccount } from "@/lib/client/shell";
import { appTheme } from "@/lib/fonts";
import { useLiveUnreadMessages } from "@/lib/messages/use-live-unread";
import { SearchLink } from "@/components/commercial/search-link";
import { AccountMenu } from "./account-menu";
import {
  accountLinksFor,
  COMMERCIAL_SIGNUP,
  COMMERCIAL_TABS,
  isActive,
  MENU_COOKIE,
  BAY_PAGES,
  SPACE_HOME,
  SPACE_MESSAGES,
  activeItem,
  type Badges,
  type Space,
} from "./nav-config";
import { SidebarContent } from "./sidebar";
import { AGENT_TOP_ID } from "./agent-slots";
import { WorkbenchBar } from "./workbench-bar";
import { WorkbenchMenu, type Visibility } from "./workbench-menu";

const t = fr.appShell;

/**
 * Coque des espaces client, pro et admin (ADR 0035). Ordinateur : menu latéral fixe, repliable
 * en barre d'icônes (choix mémorisé), et barre du haut (rubrique, recherche, cloche), sauf dans les
 * espaces pro, exemples et commercial (ADR 0262) où repli et cloche sont dans le menu. Mobile :
 * barre du haut (messages, cloche, compte) et le même menu latéral, en tiroir ; pas d'onglets en
 * bas d'écran, réservés aux applications iOS et Android (ADR 0043), sauf dans l'espace des
 * conseillers, outil de terrain utilisé au pouce (ADR 0394) : là, les onglets du bas remplacent la
 * barre du haut, et la cloche flotte en haut à droite (ADR 0428) ; et dans l'espace artisan, qui
 * garde les deux (ADR 0616). Le contenu n'est pas enveloppé dans <main> : chaque page porte le sien.
 */
export function AppFrame({
  space,
  badges: badgesInput,
  account,
  visibility,
  company = null,
  initialCollapsed,
  topBanner = null,
  children,
}: {
  space: Space;
  /** Compteurs du menu, ou leur promesse (envoyée après la page, ADR 0404). */
  badges: Badges | Promise<Badges>;
  account: ShellAccount | null;
  visibility: Visibility | null;
  company?: string | null;
  initialCollapsed: boolean;
  /** Bandeau fin au-dessus de la barre du haut (données d'exemple, ADR 0184). */
  topBanner?: ReactNode;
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
  // Le tiroir mobile reste ouvert pour la page où il a été ouvert : il se referme en naviguant.
  const [drawerFor, setDrawerFor] = useState<string | null>(null);
  // Onglet du bas touché, le temps que la page arrive (la page d'où il a été touché).
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const drawerOpen = drawerFor === pathname;
  const drawer = useRef<HTMLDialogElement>(null);
  const current = activeItem(space, pathname);
  const CurrentIcon = current?.icon;
  const messagesHref = SPACE_MESSAGES[space];
  // Espace pro, exemples et commercial (ADR 0262) : pas de barre du haut sur ordinateur, elle ne
  // faisait que répéter le titre de la page ; repli du menu et cloche passent dans le menu latéral.
  // Client et back-office la gardent pour leur recherche.
  const workbench = space === "pro" || space === "exemples" ? space : null;
  const sidebarTools = workbench !== null || space === "commercial";
  // Pastille des messages à jour sans recharger la page (F-40).
  const unreadMessages = useLiveUnreadMessages(badges.messages, Boolean(messagesHref && account));
  const liveBadges = useMemo(
    () => ({ ...badges, messages: unreadMessages }),
    [badges, unreadMessages],
  );

  useEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) dialog.showModal();
    if (!drawerOpen && dialog.open) dialog.close();
  }, [drawerOpen]);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${MENU_COOKIE}=${next ? "reduit" : "ouvert"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <div className={`flex min-h-dvh bg-background ${appTheme} ${workbench ? "wk" : ""}`}>
      <a
        href="#contenu"
        className="sr-only z-50 rounded-pill bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t.skip}
      </a>

      <aside
        data-collapsed={collapsed || undefined}
        className={`sticky top-0 hidden h-dvh shrink-0 lg:block ${
          workbench
            ? "wk-side"
            : `border-r border-border bg-surface transition-[width] duration-200 ${collapsed ? "w-[4.75rem]" : "w-[17rem]"}`
        }`}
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
        ) : (
          <SidebarContent
            space={space as Exclude<Space, "pro" | "exemples">}
            badges={liveBadges}
            account={account}
            collapsed={collapsed}
            onToggle={sidebarTools ? toggle : undefined}
          />
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {topBanner}
        <header
          className={`sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-surface/90 px-3 backdrop-blur sm:gap-3 sm:px-5 ${space === "commercial" ? "hidden" : sidebarTools ? "lg:hidden" : space === "client" ? `lg:static lg:border-transparent lg:bg-transparent lg:backdrop-blur-none ${BAY_PAGES.includes(pathname) ? "bay-bar" : ""}` : ""}`}
        >
          <button
            type="button"
            onClick={() => setDrawerFor(pathname)}
            aria-label={t.openMenu}
            aria-expanded={drawerOpen}
            className="inline-flex size-11 items-center justify-center rounded-full text-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none lg:hidden"
          >
            <Menu aria-hidden="true" className="size-5" />
          </button>
          <Link
            href={SPACE_HOME[space] as Route}
            aria-label={`MENAO, ${t.spaces[space]}`}
            className="shrink-0 rounded-md lg:hidden"
          >
            {/* Téléphones étroits : symbole seul, pour laisser la place aux icônes (ADR 0043). */}
            <LogoMark
              className={`size-7 ${workbench ? "min-[350px]:hidden" : "min-[420px]:hidden"}`}
            />
            <span
              className={`hidden ${workbench ? "min-[350px]:inline-flex" : "min-[420px]:inline-flex"}`}
            >
              <Logo />
            </span>
          </Link>

          {/* Repli du menu et rubrique : dans le menu latéral pour ces espaces (ADR 0262). */}
          {!sidebarTools && (
            <>
              <button
                type="button"
                onClick={toggle}
                aria-label={collapsed ? t.expand : t.collapse}
                aria-pressed={collapsed}
                className="hidden size-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none lg:inline-flex"
              >
                {collapsed ? (
                  <PanelLeftOpen aria-hidden="true" className="size-5" />
                ) : (
                  <PanelLeftClose aria-hidden="true" className="size-5" />
                )}
              </button>
              {/* Particulier (lot 107) : pas de rubrique, le titre de la page la porte déjà. */}
              {space !== "client" && (
                <>
                  <span aria-hidden="true" className="hidden h-6 w-px bg-border lg:block" />
                  <p className="hidden min-w-0 items-center gap-2 text-sm font-medium lg:flex">
                    {CurrentIcon && (
                      <CurrentIcon aria-hidden="true" className="size-4 text-primary" />
                    )}
                    <span className="truncate">{current?.label ?? t.spaces[space]}</span>
                  </p>
                </>
              )}
            </>
          )}

          {/* Particulier (lot 107) : plus de recherche en haut, une seule façon de démarrer un
              chantier, le bouton « Démarrer un chantier » ci-dessous. */}
          {space === "admin" && (
            // Recherche globale du back-office (ADR 0047) : personnes, artisans, devis, factures.
            <form
              action="/admin/recherche"
              role="search"
              className="relative mx-auto hidden w-full max-w-md md:block"
            >
              <label htmlFor="admin-recherche-globale" className="sr-only">
                {fr.admin.search.label}
              </label>
              <input
                id="admin-recherche-globale"
                type="search"
                name="q"
                placeholder={fr.admin.search.placeholder}
                className="min-h-11 w-full rounded-pill border border-border bg-background pr-11 pl-4 text-sm text-foreground placeholder:text-subtle-foreground hover:border-primary/40 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              />
              <button
                type="submit"
                aria-label={fr.admin.search.short}
                className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-foreground hover:bg-surface"
              >
                <Search aria-hidden="true" className="size-4" />
              </button>
            </form>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-1">
            {space === "admin" && (
              <Link
                href="/admin/recherche"
                aria-label={fr.admin.search.label}
                className="inline-flex size-11 items-center justify-center rounded-full text-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none md:hidden"
              >
                <Search aria-hidden="true" className="size-5" />
              </Link>
            )}
            {space === "client" && (
              // « Démarrer un chantier », toujours visible (ADR 0435) ; libellé court sur téléphone.
              <Link
                href="/mon-espace/nouvelle-demande"
                aria-label={fr.clientSpace.top.start}
                className="mr-1 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-primary px-3.5 text-sm font-semibold whitespace-nowrap text-primary-foreground shadow-[0_6px_16px_rgb(72_105_246/0.28)] transition-colors hover:bg-primary-strong focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none sm:min-h-11 sm:px-5 sm:text-[0.9375rem]"
              >
                <Plus aria-hidden="true" className="size-4" />
                <span className="sm:hidden">{fr.clientSpace.top.startShort}</span>
                <span className="max-sm:hidden">{fr.clientSpace.top.start}</span>
              </Link>
            )}
            {/* Le portrait de l'assistante se pose ici sur téléphone (ADR 0616). */}
            {workbench && <span id={AGENT_TOP_ID} className="contents" />}
            {messagesHref && (
              <Link
                href={messagesHref as Route}
                aria-label={t.messages(unreadMessages)}
                className="relative inline-flex size-11 items-center justify-center rounded-full text-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none lg:hidden"
              >
                <MessageCircle aria-hidden="true" className="size-5" />
                {unreadMessages > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] font-medium text-primary-foreground"
                  >
                    {unreadMessages > 9 ? "9+" : unreadMessages}
                  </span>
                )}
              </Link>
            )}
            {/* Back-office aussi : alertes de l'équipe (ADR 0050). */}
            <NotificationBell />
            {/* Espace artisan : le compte est dans le menu ☰ (ADR 0616). */}
            {account && !workbench && (
              <div className="lg:hidden">
                <AccountMenu
                  account={account}
                  links={accountLinksFor(space, account.teamPosition)}
                />
              </div>
            )}
          </div>
        </header>
        {space === "commercial" &&
          // Téléphone du conseiller (ADR 0428) : pas de barre du haut, elle répétait le menu du bas.
          // En pastilles flottantes : la loupe (accueil et Terrain, ADR 0511), la cloche et sa photo,
          // qui ouvre le menu du compte. Rien sur la recherche, qui a sa propre barre.
          !pathname.startsWith("/commercial/recherche") && (
            <div className="fixed top-[calc(0.625rem+env(safe-area-inset-top))] right-3 z-30 flex items-center gap-2 lg:hidden">
              {[
                "/commercial",
                "/commercial/journee",
                "/commercial/prospects",
                "/commercial/artisans",
              ].includes(pathname) && <SearchLink floating />}
              <NotificationBell variant="floating" />
              {account && (
                <AccountMenu
                  account={account}
                  links={accountLinksFor(space, account.teamPosition)}
                  variant="floating"
                />
              )}
            </div>
          )}

        <div
          id="contenu"
          tabIndex={-1}
          className={`flex flex-1 flex-col outline-none ${space === "commercial" ? "pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0" : workbench ? "wk-content" : ""}`}
        >
          {children}
        </div>
      </div>

      {space === "commercial" && (
        // Onglets du conseiller sur téléphone (ADR 0394), les cinq rubriques depuis l'ADR 0427.
        <nav
          aria-label={fr.commercialField.tabs.label}
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-surface/95 px-1.5 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        >
          {COMMERCIAL_TABS.map((tab, index) => {
            // Onglet touché allumé tout de suite, sans attendre la page (ADR 0396).
            const on = isActive(tab, tapped?.from === pathname ? tapped.href : pathname);
            const Icon = tab.icon;
            return (
              <Fragment key={tab.href}>
                {index === 2 && (
                  // « Inscrire un artisan », au centre et au-dessus de la barre (ADR 0427).
                  <Link
                    href={COMMERCIAL_SIGNUP.href as Route}
                    aria-label={COMMERCIAL_SIGNUP.label}
                    aria-current={isActive(COMMERCIAL_SIGNUP, pathname) ? "page" : undefined}
                    className="flex w-[4.5rem] shrink-0 flex-col items-center gap-0.5 text-[0.6875rem] font-semibold text-primary-strong"
                  >
                    <span className="-mt-6 flex size-[3.75rem] items-center justify-center rounded-full border-4 border-surface bg-primary text-white shadow-[0_8px_20px_rgb(72_105_246/0.45)]">
                      <UserPlus aria-hidden="true" className="size-6" />
                    </span>
                    {fr.commercialField.tabs.signupShort}
                  </Link>
                )}
                <Link
                  href={tab.href as Route}
                  onClick={() => setTapped({ href: tab.href, from: pathname })}
                  aria-current={on ? "page" : undefined}
                  className={`flex min-h-[4.25rem] flex-1 flex-col items-center justify-center gap-0.5 text-[0.6875rem] ${on ? "font-bold text-primary-strong" : "font-medium text-muted-foreground"}`}
                >
                  <Icon aria-hidden="true" className="size-[1.4rem]" strokeWidth={on ? 2.3 : 1.9} />
                  {tab.label}
                </Link>
              </Fragment>
            );
          })}
        </nav>
      )}

      {workbench && <WorkbenchBar space={workbench} account={account} badges={badges} />}

      <dialog
        ref={drawer}
        aria-label={t.nav[space]}
        onClose={() => setDrawerFor(null)}
        onClick={(event) => {
          // Clic sur le fond assombri, en dehors du tiroir.
          if (event.target === event.currentTarget) setDrawerFor(null);
        }}
        className={`m-0 h-dvh max-h-none w-[85vw] max-w-xs p-0 text-foreground shadow-raised backdrop:bg-[#0b1230]/50 lg:hidden ${workbench ? "wk-drawer" : "bg-surface"}`}
      >
        <div className="relative h-full">
          <button
            type="button"
            onClick={() => setDrawerFor(null)}
            aria-label={t.closeMenu}
            className="absolute top-3 right-3 z-10 inline-flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
          {drawerOpen &&
            (workbench ? (
              <WorkbenchMenu
                space={workbench}
                company={company}
                badges={liveBadges}
                account={account}
                visibility={visibility}
              />
            ) : (
              <SidebarContent
                space={space as Exclude<Space, "pro" | "exemples">}
                badges={liveBadges}
                account={null}
                role={account?.role}
              />
            ))}
        </div>
      </dialog>
    </div>
  );
}
