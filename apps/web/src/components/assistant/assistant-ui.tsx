"use client";

import { ArrowUp, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { focusRing, inputClasses } from "@/components/ui";
import { frenchSpacing } from "@/lib/site/typography";
import { AssistantAvatar } from "./assistant-avatar";
import "./tape.css";

/**
 * Éléments communs des assistants MENAO (pages Pro, ADR 0218 ; particuliers, ADR 0220) : fenêtre
 * plein écran sur téléphone (page derrière figée) et en bas à droite sur grand écran, bulles,
 * questions à poser d'un toucher, attente de la réponse, champ de saisie, bouton d'ouverture.
 */

/** Arrêt du visiteur avant que le ruban sorte, puis temps passé dehors. */
const PAUSE_MS = 2600;
const OUT_MS = 5200;
/** Le ruban ne sort seul qu'une fois par visite. */
let told = false;

/**
 * Le ruban sort quand le visiteur s'arrête en haut de la page, et rentre dès qu'il lit la suite. Il
 * reste rentré pendant une saisie et au-dessus d'une barre fixe (`data-dock`).
 */
function useTape() {
  const [out, setOut] = useState(false);
  useEffect(() => {
    let timer = 0;
    const wait = () => {
      window.clearTimeout(timer);
      if (told) return;
      timer = window.setTimeout(() => {
        if (document.activeElement?.matches("input, textarea")) return wait();
        const dock = document.querySelector<HTMLElement>("[data-dock]");
        if (window.scrollY > 80 || dock?.offsetHeight) return;
        told = true;
        setOut(true);
        timer = window.setTimeout(() => setOut(false), OUT_MS);
      }, PAUSE_MS);
    };
    const onScroll = () => {
      setOut(false);
      wait();
    };
    wait();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  return out;
}

/**
 * Bouton de l'assistant en bas à droite (F-348) : un mètre ruban MENAO. Son ruban porte quelques
 * mots ; il sort seul une fois en haut de la page, puis au survol. Animations réduites : sans
 * mouvement.
 */
export function AssistantBubble({
  label,
  text,
  onOpen,
}: {
  /** Nom du bouton pour les lecteurs d'écran ; commence par les mots du ruban. */
  label: string;
  /** Mots écrits sur le ruban. */
  text: string;
  onOpen: () => void;
}) {
  const out = useTape();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      data-out={out}
      className={`tape animate-menao-bubble-in fixed right-4 bottom-4 z-40 rounded-[1.875rem_1.875rem_1rem_1rem] sm:right-6 sm:bottom-6 ${focusRing}`}
    >
      <span aria-hidden="true" className="tape-slot">
        <span className="tape-strip font-display">{text}</span>
      </span>
      <AssistantAvatar className="tape-case" />
    </button>
  );
}

/**
 * Safari sur iPhone prolonge sous sa barre la couleur de ce qui est fixé au bas de l'écran, et garde
 * le blanc de la fenêtre après sa fermeture. Une bande invisible, le temps que le clavier descende,
 * le lui fait oublier.
 */
function clearToolbarColour() {
  const strip = document.createElement("div");
  strip.style.cssText = "position:fixed;inset:auto 0 0;height:14px;z-index:50;opacity:0";
  document.body.append(strip);
  window.setTimeout(() => strip.remove(), 700);
}

/** Clavier du téléphone ouvert : la partie visible est nettement plus courte que la page. */
function keyboardIsOpen() {
  const view = window.visualViewport;
  return !!view && view.scale < 1.01 && view.height < window.innerHeight - 80;
}

export function AssistantDialog({
  id,
  title,
  subtitle,
  closeLabel,
  onClose,
  children,
}: {
  id: string;
  title: string;
  subtitle: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [closing, setClosing] = useState(false);
  useEffect(() => closeRef.current?.focus(), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Clavier ouvert : il descend d'abord, la fenêtre reprenant tout l'écran, et elle ne se ferme
  // qu'ensuite. Fermée pendant ce mouvement, elle laisse parfois la page décalée dans Safari.
  useEffect(() => {
    if (!closing) return;
    const view = window.visualViewport;
    let timer = window.setTimeout(onClose, 900);
    const settle = () => {
      if (keyboardIsOpen()) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(onClose, 100);
    };
    view?.addEventListener("resize", settle);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    return () => {
      view?.removeEventListener("resize", settle);
      window.clearTimeout(timer);
    };
  }, [closing, onClose]);
  // Plein écran sur téléphone : la page derrière ne défile plus. Le clavier ne réduit pas la page,
  // il la pousse vers le haut : la fenêtre prend alors la place restée visible, en-tête compris.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 39.99rem)").matches) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    const { pathname } = window.location;
    const { scrollY } = window;
    root.style.overflow = "hidden";
    const view = window.visualViewport;
    const fit = (event: Event) => {
      const dialog = dialogRef.current;
      if (!view || !dialog) return;
      const typing = keyboardIsOpen();
      dialog.style.top = typing ? `${view.offsetTop}px` : "";
      dialog.style.height = typing ? `${view.height}px` : "";
      document.body.toggleAttribute("data-typing", typing);
      if (!typing || event.type !== "resize") return;
      const list = dialog.querySelector("[data-conversation]");
      if (list) list.scrollTop = list.scrollHeight;
      else document.activeElement?.scrollIntoView({ block: "nearest" });
    };
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);
    return () => {
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
      document.body.removeAttribute("data-typing");
      root.style.overflow = previous;
      // Le clavier a pu faire défiler la page : elle revient où le visiteur l'avait laissée.
      if (window.location.pathname === pathname)
        window.scrollTo({ top: scrollY, behavior: "instant" });
      clearToolbarColour();
    };
  }, []);

  // Rangée au bout de la page : la section qui l'ouvre peut passer sous l'en-tête du site.
  return createPortal(
    <section
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      data-closing={closing || undefined}
      className="animate-menao-assistant fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-surface text-left max-sm:data-closing:top-0! max-sm:data-closing:h-dvh! sm:inset-auto sm:right-6 sm:bottom-6 sm:h-auto sm:max-h-[min(42rem,85dvh)] sm:w-[25rem] sm:rounded-card sm:border sm:border-border sm:shadow-raised"
    >
      <header className="flex items-center gap-3 bg-[linear-gradient(120deg,#0b1438_0%,#1a2b85_50%,#4869f6_100%)] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white">
        <AssistantAvatar className="mx-0.5 size-10 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 id={`${id}-title`} className="font-medium">
            {title}
          </h2>
          <p className="text-xs text-white/75">{subtitle}</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={() => (keyboardIsOpen() ? setClosing(true) : onClose())}
          aria-label={closeLabel}
          className={`inline-flex size-10 items-center justify-center rounded-pill text-white/90 hover:bg-white/15 ${focusRing}`}
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      {children}
    </section>,
    document.body,
  );
}

/** Message de la conversation ; l'auteur est annoncé aux lecteurs d'écran. */
export function Bubble({
  role,
  speaker,
  avatar = false,
  children,
}: {
  role: "user" | "assistant";
  speaker: string;
  /** Avatar de l'assistant à gauche de ses messages (ADR 0272). */
  avatar?: boolean;
  /** Texte, ou texte avec les liens vers les guides (F-266). */
  children: ReactNode;
}) {
  const text = typeof children === "string" ? frenchSpacing(children) : children;
  if (role === "assistant" && avatar) {
    return (
      <div className="flex max-w-[94%] items-end gap-2 self-start">
        <AssistantAvatar className="size-7 shrink-0" />
        <p className="min-w-0 rounded-card rounded-bl-md bg-background px-3.5 py-2.5 text-[0.9375rem] whitespace-pre-line in-[.app-nette]:rounded-[1.125rem] in-[.app-nette]:rounded-bl-md in-[.app-nette]:border in-[.app-nette]:border-border in-[.app-nette]:px-4">
          <span className="sr-only">{speaker} : </span>
          {text}
        </p>
      </div>
    );
  }
  return role === "user" ? (
    // Espaces connectés (refonte « Nette ») : bulle bleu nuit comme les messages ; site public inchangé.
    <p className="max-w-[85%] self-end rounded-card rounded-br-md bg-primary px-3.5 py-2.5 text-[0.9375rem] whitespace-pre-line text-white in-[.app-nette]:rounded-[1.125rem] in-[.app-nette]:rounded-br-md in-[.app-nette]:bg-foreground in-[.app-nette]:px-4">
      <span className="sr-only">{speaker} : </span>
      {text}
    </p>
  ) : (
    <p className="max-w-[90%] self-start rounded-card rounded-bl-md bg-background px-3.5 py-2.5 text-[0.9375rem] whitespace-pre-line in-[.app-nette]:rounded-[1.125rem] in-[.app-nette]:rounded-bl-md in-[.app-nette]:border in-[.app-nette]:border-border in-[.app-nette]:px-4">
      <span className="sr-only">{speaker} : </span>
      {text}
    </p>
  );
}

/** Questions à poser d'un toucher (questions fréquentes, puis relances proposées). */
export function Chips({
  items,
  onPick,
  label,
}: {
  items: readonly string[];
  onPick: (text: string) => void;
  label?: string;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {label && <p className="text-xs text-subtle-foreground">{label}</p>}
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onPick(item)}
            className={`min-h-10 rounded-pill border border-primary/25 bg-primary-soft px-3.5 text-left text-sm text-primary-strong transition hover:border-primary/50 active:scale-[0.98] ${focusRing}`}
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * « L'assistant écrit… » : avec `avatar`, le ruban du mètre va et vient ; sinon, trois points qui
 * s'animent. Fixe si les animations sont réduites.
 */
export function Typing({ label, avatar = false }: { label: string; avatar?: boolean }) {
  if (avatar) {
    return (
      <p role="status" className="animate-menao-fade-up flex items-end self-start pb-1 pl-0.5">
        <span className="sr-only">{label}</span>
        <AssistantAvatar className="relative z-10 size-7 shrink-0" />
        <span aria-hidden="true" className="tape-wait">
          <span className="tape-strip" />
        </span>
      </p>
    );
  }
  return (
    <p
      role="status"
      className="animate-menao-fade-up flex items-center gap-1 self-start rounded-card rounded-bl-md bg-background px-4 py-3.5"
    >
      <span className="sr-only">{label}</span>
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          aria-hidden="true"
          className="animate-menao-typing size-2 rounded-pill bg-muted-foreground"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </p>
  );
}

/** Champ de saisie et bouton d'envoi. */
export function Composer({
  id,
  value,
  onChange,
  onSubmit,
  pending,
  maxLength,
  placeholder,
  label,
  sendLabel,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  pending: boolean;
  maxLength: number;
  placeholder: string;
  label: string;
  sendLabel: string;
}) {
  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }
  return (
    <form onSubmit={submit} className="flex items-end gap-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="send"
        className={inputClasses}
      />
      <button
        type="submit"
        disabled={pending || !value.trim()}
        aria-label={sendLabel}
        className={`inline-flex size-12 shrink-0 items-center justify-center rounded-pill bg-primary text-white transition hover:bg-primary-strong active:scale-95 disabled:opacity-50 ${focusRing}`}
      >
        <ArrowUp aria-hidden="true" className="size-5" />
      </button>
    </form>
  );
}
