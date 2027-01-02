"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { buttonClasses } from "@/components/ui";
import type { AnyRoute } from "@/lib/route";

export type MoreMenuItem =
  | { kind: "link"; href: string; label: string }
  /** Fichier téléchargé (route), pas une page. */
  | { kind: "download"; href: string; label: string }
  /** Élément annoncé mais pas encore actif (« Bientôt »). */
  | { kind: "soon"; label: string; soon: string; note: string }
  /** Action sur la page (ouvre un tiroir…). */
  | { kind: "action"; label: string; onSelect: () => void; danger?: boolean };

/**
 * Menu « … » des actions secondaires d'une liste (ADR 0189) : exporter, envoi au comptable…
 * Le bouton principal reste seul à côté. Se ferme au clic dehors et avec Échap.
 */
export function MoreMenu({
  label,
  items,
  compact = false,
  anchored = false,
}: {
  label: string;
  items: readonly MoreMenuItem[];
  /** Bouton discret, dans une ligne de liste. */
  compact?: boolean;
  /** Ligne d'une carte qui ne coupe rien : le menu reste accroché à son bouton. */
  anchored?: boolean;
}) {
  const floating = compact && !anchored;
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Menu d'une ligne de liste : placé sous le bouton, hors du cadre de la liste qui le couperait.
  const [place, setPlace] = useState<{ top: number; right: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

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
    const leave = () => setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    if (floating) {
      window.addEventListener("scroll", leave, true);
      window.addEventListener("resize", leave);
    }
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("scroll", leave, true);
      window.removeEventListener("resize", leave);
    };
  }, [open, floating]);

  const item =
    "flex min-h-11 w-full items-center justify-between gap-3 rounded-input px-3 text-left text-sm hover:bg-background focus-visible:bg-background focus-visible:outline-none";
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          if (floating) {
            const rect = event.currentTarget.getBoundingClientRect();
            setPlace({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
          }
          setOpen((value) => !value);
          setNote(null);
        }}
        className={
          compact
            ? "flex size-11 items-center justify-center rounded-input text-muted-foreground hover:bg-background"
            : `${buttonClasses({ variant: "secondary", block: false })} px-3`
        }
      >
        <Ellipsis aria-hidden="true" className="size-5" />
      </button>
      {open && (
        <div
          role="menu"
          style={floating && place ? { top: place.top, right: place.right } : undefined}
          className={`${floating ? "fixed z-40" : `absolute right-0 z-20 ${anchored ? "" : "mt-2"}`} flex ${anchored ? "w-52" : "w-72"} flex-col gap-0.5 rounded-card border border-border bg-surface p-1.5 shadow-raised`}
        >
          {items.map((entry) =>
            entry.kind === "link" ? (
              <Link
                key={entry.label}
                role="menuitem"
                href={entry.href as AnyRoute}
                className={item}
              >
                {entry.label}
              </Link>
            ) : entry.kind === "download" ? (
              <a key={entry.label} role="menuitem" href={entry.href} className={item}>
                {entry.label}
              </a>
            ) : entry.kind === "action" ? (
              <button
                key={entry.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  entry.onSelect();
                }}
                className={`${item} ${entry.danger ? "text-danger" : ""}`}
              >
                {entry.label}
              </button>
            ) : (
              <button
                key={entry.label}
                type="button"
                role="menuitem"
                onClick={() => setNote(entry.note)}
                className={`${item} text-muted-foreground`}
              >
                {entry.label}
                <span className="rounded-chip bg-background px-2 py-0.5 text-xs">{entry.soon}</span>
              </button>
            ),
          )}
          {note && (
            <p role="status" className="px-3 pt-1 pb-2 text-xs text-muted-foreground">
              {note}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
