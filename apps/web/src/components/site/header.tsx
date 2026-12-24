"use client";

import { ArrowRight, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { LogoMark, LogoWordmark } from "@/components/brand/logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { fr } from "@/i18n/fr";
import { useHeaderTone } from "./header-tone";
import "./header.css";
import { NAV_LINKS, PRO_NAV_LINKS, isProPath } from "./nav-links";

const t = fr.nav;

/** Le logo en grand : son symbole passe du bleu au blanc avec le fond. */
function Brand() {
  return (
    <span aria-hidden="true" className="sh-brand">
      <span className="sh-mark">
        <LogoMark />
        <LogoMark tone="white" />
      </span>
      <LogoWordmark className="sh-word" />
    </span>
  );
}

/**
 * En-tête du site (F-01) : le grand MENAO posé directement sur l'image, sans cadre (retour de Mickaël,
 * 24/12/2026). Il garde la place de l'ancienne pilule (ADR 0199) : 76 px de haut, 96 px dès `sm`, et
 * 64 px une fois collé en haut, où le logo se réduit et l'action principale le rejoint sur téléphone.
 * - Sa couleur suit le bloc qui passe dessous : voir `useHeaderTone`.
 * - Seuls le logo, les liens et les boutons captent les clics.
 * - Liens et boutons dès 1 280 px (`xl`) ; en dessous, un menu plein écran.
 * - Pages publiques de l'Espace Pro (F-348, ADR 0525) : tout y mène à l'inscription de l'artisan ; le
 *   particulier arrivé là garde un lien vers l'accueil.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const bar = useHeaderTone();
  const menu = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  const onPro = isProPath(pathname);
  const links = onPro ? PRO_NAV_LINKS : NAV_LINKS;
  const main = onPro
    ? ({ href: "/pro/inscription", label: t.proSignUp } as const)
    : ({ href: "/recherche", label: t.describeProject } as const);
  const account = onPro
    ? ({ href: "/connexion", label: t.proSignIn } as const)
    : ({ href: "/mon-espace", label: t.myClientSpace } as const);
  /** L'autre public. */
  const other = onPro
    ? ({ href: "/", label: t.clientCta } as const)
    : ({ href: "/pro", label: t.proCta } as const);

  // Le menu plein écran n'existe pas sur grand écran : il se referme si la fenêtre s'élargit.
  useEffect(() => {
    const wide = matchMedia("(min-width: 80rem)");
    const close = () => menu.current?.close();
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  return (
    <header ref={bar} className="sh">
      <nav aria-label={t.main} className="sh-row">
        <Link href="/" aria-label="MENAO, accueil" className="sh-logo">
          <Brand />
        </Link>
        <ul className="sh-links">
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} aria-current={pathname === link.href ? "page" : undefined}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="sh-actions">
          <NotificationBell />
          <Link href={other.href} className="sh-button sh-other">
            {other.label}
          </Link>
          <Link href={account.href} className="sh-button sh-account">
            <UserRound aria-hidden="true" className="size-[1.125rem]" />
            {account.label}
          </Link>
          <Link href={main.href} className="sh-button sh-main">
            {main.label}
            {!onPro && <Search aria-hidden="true" className="size-4" />}
          </Link>
        </div>
        <button
          type="button"
          onClick={() => {
            menu.current?.showModal();
            // Sur le menu lui-même : Safari encadrerait sinon le logo, premier lien trouvé.
            menu.current?.focus({ preventScroll: true });
            setOpen(true);
          }}
          aria-expanded={open}
          aria-controls="menu-mobile"
          aria-label={t.menu}
          className="sh-burger"
        >
          <span aria-hidden="true" />
        </button>
      </nav>

      <dialog
        ref={menu}
        id="menu-mobile"
        tabIndex={-1}
        aria-label={t.menu}
        className="sh-menu"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if ((event.target as Element).closest("a")) menu.current?.close();
        }}
      >
        {/* Couleur du menu, que Safari étend derrière l'heure et la barre d'adresse (`edges.tsx`). */}
        {open &&
          ["top", "bottom"].map((side) => (
            <span key={side} aria-hidden="true" className="sh-menu-edge" data-side={side} />
          ))}
        <div className="sh-menu-head">
          <Link href="/" aria-label="MENAO, accueil" className="sh-logo">
            <Brand />
          </Link>
          <button
            type="button"
            onClick={() => menu.current?.close()}
            aria-label={t.closeMenu}
            className="sh-burger"
            data-open=""
          >
            <span aria-hidden="true" />
          </button>
        </div>
        <ul className="sh-menu-links">
          {links.map((link, i) => (
            <li key={link.href} style={{ "--i": i } as CSSProperties}>
              <Link href={link.href} aria-current={pathname === link.href ? "page" : undefined}>
                {link.label}
                <ArrowRight aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <div className="sh-menu-actions">
          <Link href={main.href} className="sh-button sh-main">
            {main.label}
            {!onPro && <Search aria-hidden="true" className="size-4" />}
          </Link>
          <Link href={account.href} className="sh-button sh-account">
            <UserRound aria-hidden="true" className="size-[1.125rem]" />
            {account.label}
          </Link>
          <Link href={other.href} className="sh-button sh-other">
            {other.label}
          </Link>
        </div>
      </dialog>
    </header>
  );
}
