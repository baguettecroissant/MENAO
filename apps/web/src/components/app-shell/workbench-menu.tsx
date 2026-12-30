"use client";

import { parisToday, type AvailabilityStatus, type VisibilityCondition } from "@menao/core";
import { LifeBuoy, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { availabilityLabel } from "@/components/agenda/availability-label";
import { Logo, LogoMark } from "@/components/brand/logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { OBJECTS } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { settingsHref } from "@/lib/artisan/settings-paths";
import type { ShellAccount } from "@/lib/client/shell";
import { AccountMenu } from "./account-menu";
import { AGENT_MENU_ID } from "./agent-slots";
import {
  accountLinksFor,
  isActive,
  navFor,
  SPACE_HOME,
  type Badges,
  type NavItem,
} from "./nav-config";
import "./workbench.css";

const t = fr.appShell;
const ring = "focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none";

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
 * Menu de l'espace artisan, « Établi » (F-452, ADR 0614) : la plaque de l'entreprise, un objet réel
 * par rubrique, l'assistant et le compte en bas. « collapsed » : les objets seuls. Sur téléphone, la
 * barre du bas et la feuille du compte le remplacent (`WorkbenchBar`, `WorkbenchTop`).
 */
export function WorkbenchMenu({
  space,
  company,
  badges,
  account,
  visibility,
  collapsed,
  onToggle,
}: {
  space: "pro" | "exemples";
  company: string | null;
  badges: Badges;
  account: ShellAccount | null;
  visibility: Visibility | null;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  const items = navFor(space, account?.teamPosition).flatMap((section) => section.items);
  return (
    <div className="wk-menu" data-collapsed={collapsed || undefined}>
      <div className="wk-head">
        <Link
          href={SPACE_HOME[space] as Route}
          aria-label={`MENAO, ${t.spaces[space]}`}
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

      <CompanySign space={space} company={company} visibility={visibility} collapsed={collapsed} />
      {visibility && !collapsed && <VisibilityNote visibility={visibility} />}

      <nav aria-label={t.nav[space]} className="wk-nav">
        <ul>
          {items.map((item) => (
            <li key={item.href}>
              <MenuLink
                item={item}
                active={isActive(item, pathname)}
                count={item.badge ? (badges[item.badge] ?? 0) : 0}
                collapsed={collapsed}
              />
            </li>
          ))}
        </ul>
      </nav>

      <div id={AGENT_MENU_ID} className="contents" />
      <div className="wk-foot">
        {account && (
          <AccountMenu
            account={account}
            links={accountLinksFor(space, account.teamPosition)}
            variant="menu"
            collapsed={collapsed}
          />
        )}
        <Link
          href={(space === "pro" ? "/pro/aide" : "/contact") as Route}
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

/** `ok` absent : une précision sous le nom, sans voyant. */
type SignState = { ok?: boolean; label: string };

/** Ce que la plaque dit de la fiche publique ; rien pour un membre de l'équipe (ADR 0241). */
function stateOf(visibility: Visibility | null): SignState | null {
  if (!visibility) return null;
  if (!visibility.visible) return { ok: false, label: t.visibility.hidden };
  // Fiche retirée du site public par l'équipe : jamais « fiche visible » (point 130 du test de A à Z).
  if (visibility.publicHidden) return { ok: false, label: t.visibility.maskedShort };
  const { availability } = visibility;
  if (availability?.kind === "pause" || availability?.kind === "conges")
    return { ok: false, label: availabilityLabel(availability) };
  return { ok: true, label: t.visibility.visibleShort };
}

/** La plaque de l'entreprise et l'état de sa fiche ; elle mène à ses disponibilités. */
export function CompanySign({
  space,
  company,
  visibility,
  collapsed = false,
}: {
  space: "pro" | "exemples";
  company: string | null;
  visibility: Visibility | null;
  collapsed?: boolean;
}) {
  return (
    <Sign
      name={company ?? t.spaces[space]}
      state={space === "exemples" ? { ok: false, label: t.spaces.exemples } : stateOf(visibility)}
      href={visibility ? AVAILABILITY_HREF : null}
      collapsed={collapsed}
    />
  );
}

/** Plaque émaillée au nom de l'entreprise (ou de l'équipe MENAO) ; menu replié, ses initiales. */
export function Sign({
  name,
  state,
  href,
  collapsed,
}: {
  name: string;
  state: SignState | null;
  href: string | null;
  collapsed: boolean;
}) {
  const dot = state?.ok !== undefined && (
    <i aria-hidden="true" className="wk-dot" data-ok={state.ok || undefined} />
  );
  const said = [name, state?.label].filter(Boolean).join(", ");
  const content = collapsed ? (
    <>
      <b aria-hidden="true">{initialsOf(name)}</b>
      {dot}
      <span className="sr-only">{said}</span>
    </>
  ) : (
    <>
      <b>{name}</b>
      {state && (
        <span className="wk-state">
          {dot}
          <span className="truncate">{state.label}</span>
        </span>
      )}
    </>
  );
  const props = {
    className: `wk-sign ${href ? ring : ""}`,
    "data-size": name.length > 19 ? "s" : name.length > 13 ? "m" : undefined,
    title: collapsed ? said : undefined,
  };
  return href ? (
    <Link href={href as Route} {...props}>
      {content}
    </Link>
  ) : (
    <div {...props}>{content}</div>
  );
}

const initialsOf = (name: string) =>
  name
    .split(/[\s'’-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");

/** Sous la plaque, seulement quand il y a quelque chose à faire ou à savoir sur la fiche. */
export function VisibilityNote({ visibility }: { visibility: Visibility }) {
  const { visible, missing, publicHidden, availability } = visibility;
  if (!visible)
    return (
      <NoteCard text={t.visibility.hiddenText}>
        {missing.map((condition) => (
          <NoteLink key={condition} href={MISSING_HREF[condition]}>
            {fr.pro.onboarding.visibility.missing[condition]}
          </NoteLink>
        ))}
      </NoteCard>
    );
  if (publicHidden)
    return (
      <NoteCard text={t.visibility.maskedText}>
        <NoteLink href="/contact">{t.visibility.maskedAction}</NoteLink>
      </NoteCard>
    );
  if (!availability || availability.kind === "disponible") return null;
  const later = availability.kind === "a_partir_du";
  return (
    <NoteCard
      text={later ? availabilityLabel(availability) : t.availability.hiddenText}
      state={!later}
    >
      <NoteLink href={AVAILABILITY_HREF}>{t.availability.manage}</NoteLink>
    </NoteCard>
  );
}

/** `state` : la plaque le dit déjà, le texte s'efface sur un écran très bas. */
function NoteCard({
  text,
  state = true,
  children,
}: {
  text: string;
  state?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="wk-note" data-state={state || undefined}>
      <p>{text}</p>
      {children}
    </div>
  );
}

function NoteLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href as Route} className={`rounded-sm ${ring}`}>
      {children}
    </Link>
  );
}

export function MenuLink({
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
  return (
    <Link
      href={item.href as Route}
      aria-current={active ? "page" : undefined}
      title={collapsed ? item.label : undefined}
      className={`wk-item ${ring}`}
    >
      {item.object && (
        <span aria-hidden="true" className="wk-object" data-object={item.object}>
          {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
          <img src={OBJECTS[item.object].src} alt="" />
          {/* L'éphéméride est au jour d'aujourd'hui, à Paris. */}
          {item.object === "ephemeride" && (
            <span suppressHydrationWarning>{Number(parisToday().slice(8))}</span>
          )}
        </span>
      )}
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{item.label}</span>
      {count > 0 && (
        <>
          <span className="sr-only">, {t.toDo(count)}</span>
          <span aria-hidden="true" className="wk-count">
            {t.badge(count)}
          </span>
        </>
      )}
    </Link>
  );
}
