"use client";

import { LifeBuoy, LogOut, MessageCircle, UserRound } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { OBJECTS } from "@/components/objects/objects";
import { FoldRow } from "@/components/pro/fold";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { fr } from "@/i18n/fr";
import { signOut } from "@/lib/auth/actions";
import { markSigningOut } from "@/lib/auth/signing-out";
import type { ShellAccount } from "@/lib/client/shell";
import {
  accountLinksFor,
  barItems,
  navFor,
  SPACE_MESSAGES,
  type Badges,
  type NavItem,
} from "./nav-config";
import { CompanySign, VisibilityNote, type Visibility } from "./workbench-menu";
import "@/components/pro/quick/quick-menu.css";

const t = fr.appShell;
const ring = "focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none";

/**
 * Téléphone et tablette debout (F-456, ADR 0619) : à droite du titre des rubriques, les messages, la
 * cloche et le rond du compte. Le rond ouvre ce qui n'est pas dans la barre du bas : la plaque de
 * l'entreprise, Appels, Ma vitrine, Mon entreprise, le compte et l'aide. La ligne défile avec la page.
 */
export function WorkbenchTop({
  space,
  company,
  badges,
  account,
  visibility,
}: {
  space: "pro" | "exemples";
  company: string | null;
  badges: Badges;
  account: ShellAccount | null;
  visibility: Visibility | null;
}) {
  const pathname = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  // Une page s'ouvre : la feuille se referme.
  useEffect(() => sheet.current?.close(), [pathname]);

  const bar = barItems(space, account?.role, account?.teamPosition);
  const inBar = (href: string) => bar.some((item) => item.href === href);
  const messagesHref = SPACE_MESSAGES[space];
  const showMessages = messagesHref !== undefined && !inBar(messagesHref);
  // Le reste : ni dans la barre, ni à côté (messages), ni en tête de Chantiers (demandes).
  const rest = navFor(space, account?.role, account?.teamPosition)
    .flatMap((section) => section.items)
    .filter(
      (item) =>
        !inBar(item.href) &&
        item.badge !== "requests" &&
        !(showMessages && item.href === messagesHref),
    );
  const waiting = rest.reduce((sum, item) => sum + count(item, badges), 0);
  const name = [account?.firstName, account?.lastName].filter(Boolean).join(" ");
  const unread = badges.messages ?? 0;
  return (
    <div className="cv-top" data-wide="">
      {showMessages && (
        <Link
          href={messagesHref as Route}
          aria-label={t.messages(unread)}
          className={`relative inline-flex size-11 items-center justify-center rounded-full text-foreground hover:bg-surface ${ring}`}
        >
          <MessageCircle aria-hidden="true" className="size-[1.375rem]" />
          {unread > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] font-semibold text-primary-foreground"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>
      )}
      <NotificationBell />
      <button
        type="button"
        aria-label={waiting > 0 ? `${t.more}, ${t.toDo(waiting)}` : t.more}
        aria-haspopup="dialog"
        onClick={() => sheet.current?.showModal()}
        className={`relative ml-1 rounded-full ${ring}`}
      >
        {name ? (
          <ArtisanPhoto
            url={account?.avatarUrl ?? null}
            name={name}
            className="size-10 rounded-full"
            initialsClassName="text-sm"
          />
        ) : (
          <span className="grid size-10 place-items-center rounded-full bg-primary-soft text-primary-strong">
            <UserRound aria-hidden="true" className="size-5" />
          </span>
        )}
        {waiting > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 size-3.5 rounded-full border-2 border-background bg-primary"
          />
        )}
      </button>

      <dialog
        ref={sheet}
        aria-label={t.more}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="quick-menu"
      >
        <div className="quick-body">
          <div className="flex items-center gap-3 px-4 pb-3.5">
            <div className="min-w-0 flex-1">
              <CompanySign space={space} company={company} visibility={visibility} />
            </div>
            <button
              type="button"
              onClick={close}
              className={`min-h-11 rounded-md px-1 text-[0.9375rem] font-medium text-muted-foreground ${ring}`}
            >
              {t.close}
            </button>
          </div>
          {visibility && (
            <div className="px-4 empty:hidden">
              <VisibilityNote visibility={visibility} />
            </div>
          )}
          <nav aria-label={t.nav[space]} className="wk-tiles">
            {rest.map((item) => (
              <Tile key={item.href} item={item} count={count(item, badges)} onClick={close} />
            ))}
          </nav>
          <div className="quick-list">
            {account &&
              accountLinksFor(space, account.teamPosition)
                .filter((link) => link.href !== "/contact")
                .map((link, i) => (
                  <FoldRow
                    key={link.href}
                    icon={UserRound}
                    title={i === 0 && name ? name : link.label}
                    href={link.href}
                    onClick={close}
                  />
                ))}
            <FoldRow
              icon={LifeBuoy}
              title={t.help}
              href={space === "pro" ? "/pro/aide" : "/contact"}
              onClick={close}
            />
            {account && (
              <form action={signOut} onSubmit={markSigningOut} data-sign-out>
                <button
                  type="submit"
                  className={`flex min-h-[3.875rem] w-full items-center gap-3.5 rounded-xl px-4 text-left font-semibold text-danger hover:bg-danger-soft ${ring}`}
                >
                  <span className="grid size-10 shrink-0 place-items-center">
                    <LogOut aria-hidden="true" className="size-5" />
                  </span>
                  {fr.clientApp.signOut}
                </button>
              </form>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
}

const count = (item: NavItem, badges: Badges) => (item.badge ? (badges[item.badge] ?? 0) : 0);

/** Une rubrique du menu, en case : la première prend toute la largeur (Appels). */
function Tile({ item, count, onClick }: { item: NavItem; count: number; onClick: () => void }) {
  return (
    <Link
      href={item.href as Route}
      onClick={onClick}
      data-object={item.object}
      className={`wk-tile ${ring}`}
    >
      {item.object && (
        // eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4)
        <img src={OBJECTS[item.object].src} alt="" />
      )}
      <span className="min-w-0 truncate">{item.label}</span>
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
