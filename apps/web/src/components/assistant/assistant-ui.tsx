"use client";

import { ArrowUp, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { focusRing, inputClasses } from "@/components/ui";
import { AssistantAvatar } from "./assistant-avatar";

/**
 * Éléments communs des assistants MENAO (pages Pro, ADR 0218 ; particuliers, ADR 0220) : fenêtre
 * plein écran sur téléphone (page derrière figée) et en bas à droite sur grand écran, bulles,
 * questions à poser d'un toucher, points « en train d'écrire », champ de saisie, bulle d'ouverture.
 */

/** Message d'accroche de la bulle : nom, phrase et raccourcis (un toucher ouvre la fenêtre). */
export type AssistantTeaser = {
  name: string;
  text: string;
  chips: readonly string[];
  closeLabel: string;
  typingLabel: string;
  onPick: (chip: string) => void;
};

const TEASER_SEEN = "menao-clara-accroche";

/**
 * Bulle de Clara en bas à droite (ADR 0430) : elle dépasse du cercle, monte, salue une fois, puis
 * ne garde qu'une respiration légère. Avec `teaser`, elle écrit ensuite son message d'accroche,
 * une seule fois par visite. Animations réduites : tout est affiché sans mouvement.
 */
export function AssistantBubble({
  label,
  title,
  onOpen,
  teaser,
}: {
  label: string;
  title: string;
  onOpen: () => void;
  teaser?: AssistantTeaser;
}) {
  const [waving, setWaving] = useState(false);
  const [teaserStep, setTeaserStep] = useState<"off" | "typing" | "text">("off");
  const wantsTeaser = teaser !== undefined;

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(TEASER_SEEN) === "1";
    } catch {
      // Stockage indisponible : l'accroche s'affiche, sans mémoire.
    }
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
    if (!calm) {
      later(() => setWaving(true), 1600);
      later(() => setWaving(false), 3400);
    }
    if (wantsTeaser && !seen) {
      later(() => setTeaserStep(calm ? "text" : "typing"), calm ? 1200 : 3600);
      later(() => {
        setTeaserStep("text");
        try {
          window.sessionStorage.setItem(TEASER_SEEN, "1");
        } catch {
          // Sans stockage, rien à retenir.
        }
      }, 4700);
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [wantsTeaser]);

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-40 flex items-end gap-3 sm:right-6 sm:bottom-6">
      {teaser && teaserStep !== "off" && (
        <div className="animate-menao-teaser pointer-events-auto relative mb-2 w-[min(18rem,calc(100vw-7.5rem))] rounded-[1.125rem] rounded-br-md bg-surface px-4 py-3.5 text-left shadow-[0_1px_2px_rgb(17_23_40/0.08),0_14px_36px_rgb(17_23_40/0.16)]">
          <button
            type="button"
            onClick={() => setTeaserStep("off")}
            aria-label={teaser.closeLabel}
            className={`absolute -top-2.5 -left-2.5 inline-flex size-7 items-center justify-center rounded-pill bg-foreground text-white ${focusRing}`}
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
            <span aria-hidden="true" className="size-1.5 rounded-pill bg-[#22c55e]" />
            {teaser.name}
          </p>
          <div aria-live="polite" className="mt-1 min-h-[1.3125rem]">
            {teaserStep === "typing" ? (
              <Typing label={teaser.typingLabel} bare />
            ) : (
              <button
                type="button"
                onClick={onOpen}
                className={`rounded-md text-left text-[0.9375rem] leading-snug font-medium ${focusRing}`}
              >
                {teaser.text}
              </button>
            )}
          </div>
          {teaserStep === "text" && teaser.chips.length > 0 && (
            <div className="mt-2.5 hidden flex-wrap gap-1.5 sm:flex">
              {teaser.chips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => teaser.onPick(chip)}
                  className={`animate-menao-fade-up rounded-pill bg-primary-soft px-3 py-1.5 text-[0.8125rem] font-semibold text-primary hover:bg-primary/15 ${focusRing}`}
                >
                  {chip}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={onOpen}
        aria-label={label}
        title={title}
        className={`animate-menao-bubble-in group pointer-events-auto relative size-16 shrink-0 rounded-pill transition-transform duration-200 active:scale-95 ${focusRing}`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-pill shadow-[0_12px_30px_rgb(72_105_246/0.45)]"
        />
        <span aria-hidden="true" className="menao-clara-ring absolute -inset-1 rounded-pill" />
        <span aria-hidden="true" className="absolute -inset-px rounded-pill bg-white" />
        <span
          aria-hidden="true"
          className="absolute inset-0.5 rounded-pill bg-[radial-gradient(120%_120%_at_30%_15%,#7f98fa_0%,#4869f6_45%,#2f49c9_100%)]"
        />
        {/* Clara dépasse du cercle ; quand elle salue, elle monte et sa main sort à gauche. */}
        <span
          aria-hidden="true"
          className="menao-clara-cut pointer-events-none absolute bottom-0.5 left-1/2 -ml-16 h-[8.375rem] w-32 overflow-hidden"
        >
          {/* eslint-disable @next/next/no-img-element -- petits fichiers statiques, sans optimisation. */}
          <img
            src="/assistant/clara.webp"
            alt=""
            width={276}
            height={276}
            className={`menao-clara-pose absolute -bottom-2.5 left-1/2 w-[5.75rem] max-w-none ${waving ? "invisible" : ""}`}
          />
          {waving && (
            <img
              src="/assistant/clara-salut.webp"
              alt=""
              width={336}
              height={275}
              className="menao-clara-wave absolute -bottom-2.5 left-1/2 -ml-2.5 w-28 max-w-none"
            />
          )}
          {/* eslint-enable @next/next/no-img-element */}
        </span>
        <span
          aria-hidden="true"
          className="absolute right-0 bottom-0.5 size-4 rounded-pill border-[3px] border-white bg-[#22c55e]"
        />
      </button>
    </div>
  );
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
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Plein écran sur téléphone : la page derrière ne défile plus.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 39.99rem)").matches) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      className="animate-menao-assistant fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-surface text-left sm:inset-auto sm:right-6 sm:bottom-6 sm:h-auto sm:max-h-[min(42rem,85dvh)] sm:w-[25rem] sm:rounded-card sm:border sm:border-border sm:shadow-raised"
    >
      <header className="flex items-center gap-3 bg-[linear-gradient(120deg,#0b1438_0%,#1a2b85_50%,#4869f6_100%)] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white">
        <AssistantAvatar className="size-10 shrink-0 ring-2 ring-white/25" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 id={`${id}-title`} className="font-medium">
            {title}
          </h2>
          <p className="text-xs text-white/75">{subtitle}</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className={`inline-flex size-10 items-center justify-center rounded-pill text-white/90 hover:bg-white/15 ${focusRing}`}
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      {children}
    </section>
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
  if (role === "assistant" && avatar) {
    return (
      <div className="flex max-w-[94%] items-end gap-2 self-start">
        <AssistantAvatar className="size-7 shrink-0" />
        <p className="min-w-0 rounded-card rounded-bl-md bg-background px-3.5 py-2.5 text-[0.9375rem] whitespace-pre-line in-[.app-nette]:rounded-[1.125rem] in-[.app-nette]:rounded-bl-md in-[.app-nette]:border in-[.app-nette]:border-border in-[.app-nette]:px-4">
          <span className="sr-only">{speaker} : </span>
          {children}
        </p>
      </div>
    );
  }
  return role === "user" ? (
    // Espaces connectés (refonte « Nette ») : bulle bleu nuit comme les messages ; site public inchangé.
    <p className="max-w-[85%] self-end rounded-card rounded-br-md bg-primary px-3.5 py-2.5 text-[0.9375rem] whitespace-pre-line text-white in-[.app-nette]:rounded-[1.125rem] in-[.app-nette]:rounded-br-md in-[.app-nette]:bg-foreground in-[.app-nette]:px-4">
      <span className="sr-only">{speaker} : </span>
      {children}
    </p>
  ) : (
    <p className="max-w-[90%] self-start rounded-card rounded-bl-md bg-background px-3.5 py-2.5 text-[0.9375rem] whitespace-pre-line in-[.app-nette]:rounded-[1.125rem] in-[.app-nette]:rounded-bl-md in-[.app-nette]:border in-[.app-nette]:border-border in-[.app-nette]:px-4">
      <span className="sr-only">{speaker} : </span>
      {children}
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

/** « L'assistant écrit… » : trois points qui s'animent (fixes si les animations sont réduites). */
export function Typing({ label, bare = false }: { label: string; bare?: boolean }) {
  return (
    <p
      role="status"
      className={
        bare
          ? "flex items-center gap-1 py-1.5"
          : "animate-menao-fade-up flex items-center gap-1 self-start rounded-card rounded-bl-md bg-background px-4 py-3.5"
      }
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
