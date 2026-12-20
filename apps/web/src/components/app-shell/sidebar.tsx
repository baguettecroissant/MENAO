"use client";

import { settingsHref } from "@/lib/artisan/settings-paths";
import type { AvailabilityStatus, TeamPosition, VisibilityCondition } from "@menao/core";
import {
  CalendarClock,
  Eye,
  EyeOff,
  LifeBuoy,
  PanelLeftClose,
  PanelLeftOpen,
  Palmtree,
  CirclePause,
  UserPlus,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { availabilityLabel } from "@/components/agenda/availability-label";
import { Logo, LogoMark } from "@/components/brand/logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { fr } from "@/i18n/fr";
import type { ShellAccount } from "@/lib/client/shell";
import { AccountMenu } from "./account-menu";
import {
  ACCOUNT_LINKS,
  CLIENT_FOOTER_LINKS,
  COMMERCIAL_SIGNUP,
  SPACE_HOME,
  isActive,
  navFor,
  type Badges,
  type NavItem,
  type Space,
} from "./nav-config";

const t = fr.appShell;

export type Visibility = {
  visible: boolean;
  missing: VisibilityCondition[];
  /** Statut de disponibilité (F-44) : pause et congés retirent l'artisan des recherches. */
  availability?: AvailabilityStatus;
  /** Fiche retirée du site public par l'équipe (`masque_public`, ADR 0387). */
  publicHidden?: boolean;
};

const AVAILABILITY_HREF = "/pro/agenda/disponibilites";

/** Réglage de « Mon entreprise » qui lève chaque condition de visibilité (F-332, ADR 0515). */
const MISSING_HREF: Record<VisibilityCondition, string> = {
  validation: "/pro/entreprise",
  abonnement: settingsHref("formule"),
  paiements: settingsHref("paiements"),
};

/**
 * Contenu du menu latéral (ADR 0035) : logo et espace, rubriques avec compteurs d'éléments à
 * traiter, état de visibilité de l'artisan, aide et compte. « collapsed » : barre d'icônes.
 */
export function SidebarContent({
  space,
  badges,
  account,
  visibility,
  collapsed = false,
  role = account?.role,
  teamPosition = account?.teamPosition,
  onToggle,
}: {
  space: Space;
  badges: Badges;
  account: ShellAccount | null;
  visibility: Visibility | null;
  collapsed?: boolean;
  /** Rôle du compte, pour les rubriques du back-office (le tiroir n'affiche pas le compte). */
  role?: string | null;
  /** Place dans l'entreprise, pour les rubriques de l'espace pro (ADR 0241). */
  teamPosition?: TeamPosition;
  /**
   * Espaces sans barre du haut sur ordinateur (ADR 0262) : le bouton qui replie le menu passe
   * dans son en-tête, et la cloche des notifications dans son pied.
   */
  onToggle?: () => void;
}) {
  const pathname = usePathname();
  const sections = navFor(space, role, teamPosition);
  return (
    <div className="flex h-full flex-col">
      <div
        className={`flex shrink-0 border-b border-border ${
          collapsed
            ? `flex-col items-center justify-center gap-2 ${onToggle ? "py-3" : "h-16"}`
            : `h-16 items-center ${onToggle ? "gap-2 pr-3 pl-5" : "gap-2.5 px-5"}`
        }`}
      >
        <Link
          href={SPACE_HOME[space] as Route}
          aria-label={`MENAO, ${t.spaces[space]}`}
          className="rounded-md focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          {collapsed ? <LogoMark className="size-8" /> : <Logo />}
        </Link>
        {!collapsed && (
          <span
            className={`rounded-chip px-2 py-1 text-xs font-semibold whitespace-nowrap ${
              space === "exemples"
                ? "bg-example-soft text-example-strong"
                : "bg-primary-soft text-primary-strong"
            }`}
          >
            {onToggle ? t.spacesShort[space] : t.spaces[space]}
          </span>
        )}
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? t.expand : t.collapse}
            aria-pressed={collapsed}
            title={collapsed ? t.expand : t.collapse}
            className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${collapsed ? "" : "ml-auto"}`}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-5" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-5" />
            )}
          </button>
        )}
      </div>

      <nav aria-label={t.nav[space]} className="flex-1 overflow-y-auto px-3 py-4">
        {space === "commercial" && (
          // « Inscrire un artisan » en tête du menu (ADR 0427).
          <Link
            href={COMMERCIAL_SIGNUP.href as Route}
            title={collapsed ? COMMERCIAL_SIGNUP.label : undefined}
            aria-current={isActive(COMMERCIAL_SIGNUP, pathname) ? "page" : undefined}
            className={`mb-4 flex min-h-13 items-center justify-center gap-2.5 rounded-full bg-primary font-semibold text-white shadow-[0_8px_20px_rgb(72_105_246/0.3)] transition-colors hover:bg-primary-strong focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none ${collapsed ? "px-0" : "px-4"}`}
          >
            <UserPlus aria-hidden="true" className="size-5 shrink-0" />
            {!collapsed && COMMERCIAL_SIGNUP.label}
          </Link>
        )}
        {sections
          .filter((section) => !section.footer)
          .map((section, index) => (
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

      {visibility && !collapsed && <VisibilityCard visibility={visibility} />}

      {/* Bas du menu (lot 104, ADR 0447) : « Mon entreprise », au-dessus des notifications. */}
      {sections
        .filter((section) => section.footer)
        .map((section, index) => (
          <ul
            key={section.label ?? `bas-${index}`}
            className="flex shrink-0 flex-col gap-1 px-2.5 pb-1"
          >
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
        ))}

      <div className="flex shrink-0 flex-col gap-0.5 border-t border-border p-2.5">
        {onToggle && <NotificationBell variant="sidebar" collapsed={collapsed} />}
        {space === "client" &&
          // Aide et application en bas du menu du particulier (ADR 0435).
          CLIENT_FOOTER_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href as Route}
                aria-current={isActive(item, pathname) ? "page" : undefined}
                title={collapsed ? item.label : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm text-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-[current=page]:font-semibold ${collapsed ? "justify-center px-0" : ""}`}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0 text-label" />
                <span className={collapsed ? "sr-only" : ""}>{item.label}</span>
              </Link>
            );
          })}
        {space !== "admin" && space !== "client" && (
          <Link
            href={
              (space === "pro"
                ? "/pro/aide"
                : space === "commercial"
                  ? "/commercial/aide"
                  : "/contact") as Route
            }
            title={collapsed ? t.help : undefined}
            className={`flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${collapsed ? "justify-center px-0" : ""}`}
          >
            <LifeBuoy aria-hidden="true" className="size-5 shrink-0" />
            <span className={collapsed ? "sr-only" : ""}>{t.help}</span>
          </Link>
        )}
        {account && (
          <AccountMenu
            account={account}
            links={ACCOUNT_LINKS[space]}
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
  const showNew = useNewFlag(item.isNew ? item.href : null, active);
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
      {item.color ? (
        // Espace du particulier (ADR 0435) : icône dans une pastille de couleur.
        <span
          aria-hidden="true"
          style={active ? undefined : { color: item.color.fg, backgroundColor: item.color.bg }}
          className={`-ml-1 inline-flex size-8 shrink-0 items-center justify-center rounded-[0.625rem] ${active ? "bg-white/15 text-surface" : ""}`}
        >
          <Icon className="size-[1.0625rem]" />
        </span>
      ) : (
        <Icon aria-hidden="true" className="size-5 shrink-0" />
      )}
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{item.label}</span>
      {showNew && !collapsed && count === 0 && (
        <span className="shrink-0 rounded-full bg-[#fef3c7] px-1.5 py-0.5 text-[0.6875rem] font-bold text-[#92400e]">
          {fr.clientSpace.nav.isNew}
        </span>
      )}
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

const NEW_SEEN_KEY = "menao-rubriques-vues";
const subscribeNone = () => () => {};

function seenRubriques(): string[] {
  try {
    return JSON.parse(localStorage.getItem(NEW_SEEN_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

/**
 * Pastille « Nouveau » d'une rubrique (ADR 0435) : affichée jusqu'à sa première visite, mémorisée
 * dans le navigateur. Rien côté serveur, pour ne pas la montrer à qui l'a déjà vue.
 */
function useNewFlag(href: string | null, active: boolean): boolean {
  const seen = useSyncExternalStore(
    subscribeNone,
    () => (href ? seenRubriques().includes(href) : true),
    () => true,
  );
  useEffect(() => {
    if (!href || !active || seen) return;
    try {
      localStorage.setItem(NEW_SEEN_KEY, JSON.stringify([...seenRubriques(), href]));
    } catch {
      // Navigation privée : la pastille reviendra, sans gêne.
    }
  }, [href, active, seen]);
  return Boolean(href) && !seen && !active;
}

function VisibilityCard({ visibility }: { visibility: Visibility }) {
  const missingLabels = fr.pro.onboarding.visibility.missing;
  const availability = visibility.availability;
  // Fiche retirée du site public par l'équipe : jamais « fiche visible » (point 130 du test de A à
  // Z) ; seule l'équipe peut la remettre.
  if (visibility.visible && visibility.publicHidden) {
    return (
      <div className="mx-3 mb-3 rounded-card bg-warning-soft px-3 py-2.5">
        <p className="flex items-center gap-2 text-sm font-medium text-warning">
          <EyeOff aria-hidden="true" className="size-4 shrink-0" />
          {t.visibility.masked}
        </p>
        <p className="mt-0.5 text-xs leading-snug text-foreground/75">{t.visibility.maskedText}</p>
        <Link
          href="/contact"
          className="mt-1.5 block text-xs font-medium text-warning underline underline-offset-2 hover:no-underline"
        >
          {t.visibility.maskedAction}
        </Link>
      </div>
    );
  }
  if (visibility.visible && (availability?.kind === "pause" || availability?.kind === "conges")) {
    const Icon = availability.kind === "pause" ? CirclePause : Palmtree;
    return (
      <Link
        href={AVAILABILITY_HREF}
        className="mx-3 mb-3 block rounded-card bg-warning-soft px-3 py-2.5 transition-colors hover:bg-warning-soft/70 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <span className="flex items-center gap-2 text-sm font-medium text-warning">
          <Icon aria-hidden="true" className="size-4 shrink-0" />
          {availabilityLabel(availability)}
        </span>
        <span className="mt-0.5 block text-xs leading-snug text-foreground/75">
          {t.availability.hiddenText}
        </span>
        <span className="mt-1.5 block text-xs font-medium text-warning underline underline-offset-2">
          {t.availability.manage}
        </span>
      </Link>
    );
  }
  if (visibility.visible) {
    return (
      <Link
        href={AVAILABILITY_HREF}
        title={t.visibility.visibleText}
        className="mx-3 mb-3 flex flex-col gap-0.5 rounded-xl bg-success-soft px-3 py-2 text-xs font-medium text-success transition-colors hover:bg-success-soft/70 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <span className="flex items-center gap-2">
          <Eye aria-hidden="true" className="size-4 shrink-0" />
          {/* « Disponible · fiche visible » (lot 104) ; « Fiche visible » si dispo plus tard. */}
          {availability?.kind === "a_partir_du" ? t.visibility.visibleShort : t.visibility.visible}
        </span>
        {availability?.kind === "a_partir_du" && (
          <span className="flex items-center gap-2 font-normal text-foreground/75">
            <CalendarClock aria-hidden="true" className="size-4 shrink-0 text-primary" />
            {availabilityLabel(availability)}
          </span>
        )}
      </Link>
    );
  }
  return (
    <div className="mx-3 mb-3 rounded-card bg-warning-soft px-3 py-2.5">
      <p className="flex items-center gap-2 text-sm font-medium text-warning">
        <EyeOff aria-hidden="true" className="size-4" />
        {t.visibility.hidden}
      </p>
      <p className="mt-0.5 text-xs leading-snug text-foreground/75">{t.visibility.hiddenText}</p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {visibility.missing.map((condition) => (
          <li key={condition}>
            <Link
              href={MISSING_HREF[condition] as Route}
              className="text-xs font-medium text-warning underline underline-offset-2 hover:no-underline"
            >
              {missingLabels[condition]}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
