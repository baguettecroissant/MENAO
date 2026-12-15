"use client";

import { ChevronDown, ChevronRight, Plus, UserRound } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { fr } from "@/i18n/fr";
import { NewQuoteDrawer } from "./clients/new-quote-drawer";

const t = fr.pro.dashboard.activity.shortcuts;

export type QuoteChoice = { href: string; title: string; place: string };

/**
 * « Préparer un devis » de l'accueil. Le menu propose d'abord « Pour un de mes clients » (carnet ou
 * nouveau client, F-291), puis les chantiers qui attendent un devis, puis « Tous mes devis ». Sans
 * ce choix ni chantier en attente (exemples), le bouton mène aux devis.
 */
export function QuoteShortcut({
  href,
  choices,
  forMyClient = false,
  className,
}: {
  /** Tous les devis. */
  href: string;
  choices: readonly QuoteChoice[];
  forMyClient?: boolean;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !root.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const icon = <Plus aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={2.4} />;
  if (choices.length === 0 && !forMyClient) {
    return (
      <Link href={href as Route} className={className}>
        {icon}
        {t.quote}
      </Link>
    );
  }
  const row =
    "flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none";
  return (
    <div ref={root} className="relative col-span-2 sm:order-last">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className={`${className} w-full`}
      >
        {icon}
        {t.quote}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          id={menuId}
          className="absolute left-0 z-30 mt-2 flex w-[20rem] max-w-[calc(100vw-2rem)] flex-col rounded-[1.25rem] border border-border bg-surface py-1.5 shadow-raised sm:right-0 sm:left-auto"
        >
          {forMyClient && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setDrawer(true);
              }}
              className={`${row} ${choices.length > 0 ? "border-b border-border pb-3" : ""}`}
            >
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-strong"
              >
                <UserRound className="size-[18px]" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold text-foreground">
                  {t.forMyClient}
                </span>
                <span className="truncate text-xs text-muted-foreground">{t.forMyClientHint}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            </button>
          )}
          {choices.length > 0 && (
            <p className="px-4 pt-2 pb-1 text-xs font-semibold text-muted-foreground">
              {t.quoteMenu}
            </p>
          )}
          <ul className="flex max-h-[18rem] flex-col overflow-y-auto">
            {choices.map((choice) => (
              <li key={choice.href}>
                <Link href={choice.href as Route} onClick={() => setOpen(false)} className={row}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {choice.title}
                    </span>
                    {choice.place && (
                      <span className="truncate text-xs text-muted-foreground">{choice.place}</span>
                    )}
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={href as Route}
            onClick={() => setOpen(false)}
            className={`${row} border-t border-border text-sm font-semibold text-primary-strong`}
          >
            {t.allQuotes}
          </Link>
        </div>
      )}
      {drawer && <NewQuoteDrawer start="clients" onClose={() => setDrawer(false)} />}
    </div>
  );
}
