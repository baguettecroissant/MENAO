"use client";

import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useAdvisor } from "@/components/commercial/v3/advisor";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { OBJECTS, type ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { appTheme } from "@/lib/fonts";
import type { AnyRoute } from "@/lib/route";
import "./v3.css";

/** Briques de l'espace des conseillers, V3 (F-514, ADR 0673) : celles de la maquette validée. */

const t = fr.advisor;

/** Une page de l'espace : sa largeur, son air, son ordre. */
export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <main className={`cx ${className}`}>
      <div className="page">{children}</div>
    </main>
  );
}

export const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

/** Pastille d'une personne, toujours de la même couleur. */
export function Ava({ name, src = null }: { name: string; src?: string | null }) {
  const tone = [...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 5;
  return (
    <span aria-hidden="true" className={`rnd ava ${tone ? `a${tone}` : ""}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar déjà réduit (spec §4.4)
        <img src={src} alt="" className="size-full rounded-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}

/** Titre de la page ; au téléphone, la cloche et l'espace personnel sont à côté. */
export function Head({
  title,
  small,
  right,
  tools = false,
  me: own = true,
}: {
  title: ReactNode;
  small?: ReactNode;
  right?: ReactNode;
  /** Accueil : la recherche et la cloche, en plus de l'avatar. */
  tools?: boolean;
  /** Une fiche : le nom garde toute la largeur. */
  me?: boolean;
}) {
  const me = useAdvisor();
  return (
    <header className="head" data-tools="">
      <h1 data-clear="">
        {small && <small>{small}</small>}
        {title}
      </h1>
      {right}
      {tools && (
        <Link
          href={"/commercial/recherche" as AnyRoute}
          aria-label={fr.commercialSearch.open}
          className="rnd"
        >
          <Search aria-hidden="true" className="i" />
        </Link>
      )}
      {tools && (
        <span className="only-p">
          <NotificationBell />
        </span>
      )}
      {own && (
        <Link href={"/commercial/moi" as AnyRoute} aria-label={t.me.open} className="me-link">
          <Ava name={me.name} src={me.avatarUrl} />
        </Link>
      )}
    </header>
  );
}

/** Retour : la page d'avant, ou `href` quand l'écran a été ouvert directement. */
export function Back({ href, label = t.back }: { href: string; label?: string }) {
  const router = useRouter();
  return (
    <Link
      href={href as AnyRoute}
      className="back"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        // Déjà dans l'espace : on revient où l'on était (filtres et défilement compris).
        if ((window.navigation?.currentEntry?.index ?? 0) > 0 && label === t.back) {
          event.preventDefault();
          router.back();
        }
      }}
    >
      <ChevronLeft aria-hidden="true" className="i" />
      {label}
    </Link>
  );
}

export function H2({
  children,
  right,
  id,
}: {
  children: ReactNode;
  right?: ReactNode;
  id?: string;
}) {
  return (
    <div className="h2">
      <h2 id={id}>{children}</h2>
      {right}
    </div>
  );
}

export function Chip({
  on,
  children,
  ...props
}: { on: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="chip" aria-pressed={on} {...props}>
      {children}
    </button>
  );
}

export function ChipLink({
  href,
  on,
  children,
}: {
  href: string;
  on: boolean;
  children: ReactNode;
}) {
  return (
    <Link href={href as AnyRoute} className="chip" aria-current={on ? "page" : undefined}>
      {children}
    </Link>
  );
}

export type TagTone = "" | "b" | "r" | "o" | "g";
export const Tag = ({ tone = "", children }: { tone?: TagTone; children: ReactNode }) => (
  <span className={`tag ${tone}`}>{children}</span>
);

export function Obj({ name, className = "obj" }: { name: ObjectName; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4)
    <img className={className} src={OBJECTS[name].src} alt="" />
  );
}

/** Ligne avec son objet, qui ouvre un écran ou une feuille. */
export function ObjRow({
  object,
  title,
  text,
  href,
  onClick,
  newTab,
  badge,
}: {
  object: ObjectName;
  title: ReactNode;
  text?: ReactNode;
  href?: string;
  onClick?: () => void;
  newTab?: boolean;
  badge?: ReactNode;
}) {
  const inside = (
    <>
      <Obj name={object} />
      <span className="t">
        <b>{title}</b>
        {text && <span>{text}</span>}
      </span>
      {badge}
      <ChevronRight aria-hidden="true" className="i" />
    </>
  );
  return href ? (
    <Link
      href={href as AnyRoute}
      className="row"
      {...(newTab ? { target: "_blank", rel: "noopener" } : {})}
    >
      {inside}
    </Link>
  ) : (
    <button type="button" className="row" onClick={onClick}>
      {inside}
    </button>
  );
}

export function Meter({ percent, color }: { percent: number; color?: string }) {
  return (
    <div className="meter">
      <i
        style={
          {
            "--p": `${Math.max(0, Math.min(100, percent))}%`,
            ...(color ? { background: color } : {}),
          } as CSSProperties
        }
      />
    </div>
  );
}

const noop = () => () => undefined;
/** Vrai seulement dans le navigateur : les calques sont posés sur la page, hors du cadre. */
const useMounted = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

/** Calque posé sur toute la page, avec le thème et les styles de l'espace. */
export function Overlay({ children }: { children: ReactNode }) {
  const mounted = useMounted();
  if (!mounted) return null;
  return createPortal(<div className={`cx ${appTheme}`}>{children}</div>, document.body);
}

/** Feuille : du bas au téléphone, au milieu à l'ordinateur. */
export function Sheet({
  title,
  wide = false,
  onClose,
  children,
}: {
  title: ReactNode;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = box.current;
    if (el && !el.contains(before)) el.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close.current();
      }
      if (event.key !== "Tab" || !el) return;
      const items = [
        ...el.querySelectorAll<HTMLElement>(
          "a[href],button:not(:disabled),input,textarea,select,[tabindex='0']",
        ),
      ];
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === el)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <Overlay>
      <div
        className="veil"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <section
          ref={box}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby={id}
          className={`up-s ${wide ? "wide" : ""}`}
        >
          <header>
            <h2 id={id}>{title}</h2>
            <button type="button" className="rnd" onClick={onClose} aria-label={t.close}>
              <X aria-hidden="true" className="i" />
            </button>
          </header>
          {children}
        </section>
      </div>
    </Overlay>
  );
}

// ---------------------------------------------------------------------------
// Message bref, avec « Annuler ».
type Toast = { id: number; text: string; undo?: () => void; tone?: "error" };
let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function toast(text: string, options: { undo?: () => void; error?: boolean } = {}) {
  clearTimeout(timer);
  current = {
    id: Date.now(),
    text,
    undo: options.undo,
    tone: options.error ? "error" : undefined,
  };
  emit();
  timer = setTimeout(
    () => {
      current = null;
      emit();
    },
    options.undo ? 7000 : 4500,
  );
}

/** Posé une fois dans le cadre de l'espace. */
export function Toaster() {
  const shown = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => null,
  );
  return (
    <Overlay>
      <div aria-live="polite">
        {shown && (
          <div key={shown.id} className="toast" data-tone={shown.tone}>
            <span>{shown.text}</span>
            {shown.undo && (
              <button
                type="button"
                onClick={() => {
                  const undo = shown.undo;
                  clearTimeout(timer);
                  current = null;
                  emit();
                  undo?.();
                }}
              >
                {t.undo}
              </button>
            )}
          </div>
        )}
      </div>
    </Overlay>
  );
}

/** Bouton « Inscrire », posé en bas à droite ; rond dès qu'on lit la page. */
export function useScrolled(limit = 40) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const read = () => setScrolled(window.scrollY > limit);
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, [limit]);
  return scrolled;
}
