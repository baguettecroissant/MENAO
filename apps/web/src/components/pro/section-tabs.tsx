"use client";

import { ChevronDown, Plus, SlidersHorizontal } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fr } from "@/i18n/fr";

const t = fr.pro.space;

/** Rubriques regroupées du menu (ADR 0188) et leurs onglets (adresse sous l'espace pro). */
const SECTIONS = {
  // « Argent » : grand titre et phrase d'introduction au-dessus des onglets (ADR 0247).
  // Lot B (lot 104, ADR 0447) : quatre onglets, un bouton « Réglages » (échéancier, devis,
  // comptable) et « Ajouter une dépense » ; la bibliothèque s'ouvre depuis l'onglet Devis.
  argent: {
    label: t.money,
    tabs: t.moneyTabs as Readonly<Record<string, string>>,
    intro: t.moneyIntro,
    width: "max-w-app",
    settings: t.moneySettings,
    add: t.moneyAddExpense,
    // Pages rattachées à un onglet : la bibliothèque d'ouvrages fait partie des devis.
    aliases: { bibliotheque: "devis" } as Readonly<Record<string, string>>,
  },
  // « Ma vitrine » : même en-tête (ADR 0250), onglet « Partager » (ADR 0447).
  vitrine: {
    label: t.storefront,
    tabs: t.storefrontTabs as Readonly<Record<string, string>>,
    intro: t.storefrontIntro,
    width: "max-w-app",
    settings: null,
    add: null,
    aliases: {} as Readonly<Record<string, string>>,
  },
} as const;

/** Pastille des boutons de l'en-tête de rubrique, reprise par « Nouveau devis ». */
export const pill =
  "inline-flex min-h-[2.625rem] items-center gap-2 rounded-pill px-4 text-[0.9375rem] font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * Onglets en haut des pages d'une rubrique regroupée : « Argent » (vue d'ensemble, devis,
 * factures, dépenses) et « Ma vitrine » (fiche, avis, niveau, partager). Affichés sur les listes
 * et les réglages de la rubrique, pas sur une fiche ou un formulaire (`/pro/depenses/…`).
 * `base` : espace pro, ou ses exemples (ADR 0184).
 */
export function SectionTabs({
  section,
  base = "/pro",
  hidden = [],
  accounting = true,
  primary = null,
}: {
  section: keyof typeof SECTIONS;
  base?: string;
  /** Onglets absents (pages sans exemple, ADR 0184). */
  hidden?: readonly string[];
  /** Envoi au comptable permis à cette place de l'équipe (ADR 0241). */
  accounting?: boolean;
  /** Bouton principal de la rubrique (« Nouveau devis », ADR 0480), dans l'espace réel. */
  primary?: ReactNode;
}) {
  const pathname = usePathname();
  const { label, tabs, intro, width, settings, add, aliases } = SECTIONS[section];
  const entries = Object.entries(tabs).filter(([slug]) => !hidden.includes(slug));
  const slugHere = pathname.startsWith(`${base}/`) ? pathname.slice(base.length + 1) : null;
  const activeTab = slugHere ? (aliases[slugHere] ?? slugHere) : null;
  // Réglages et ajout : dans l'espace réel seulement, pas dans les exemples (ADR 0364).
  const real = base === "/pro";
  const settingsItems =
    settings && real
      ? settings.items.filter((item) => accounting || item.slug !== "comptable")
      : [];
  const addLink = real ? add : null;
  const primaryAction = real ? primary : null;
  const onSettings = settingsItems.some((item) => item.slug === slugHere);
  if (!onSettings && !entries.some(([slug]) => slug === activeTab)) return null;
  return (
    <div className={`mx-auto flex w-full flex-col gap-5 px-4 pt-6 sm:px-6 sm:pt-8 ${width}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{label}</h1>
          <p className="text-base text-label">{intro}</p>
        </div>
        {(settingsItems.length > 0 || addLink || primaryAction) && (
          <div className="flex flex-wrap gap-2">
            {settings && settingsItems.length > 0 && (
              <SettingsMenu
                label={settings.label}
                items={settingsItems.map((item) => ({ ...item, href: `${base}/${item.slug}` }))}
                current={pathname}
              />
            )}
            {addLink && (
              <Link
                href={`${base}/${addLink.slug}` as Route}
                className={`${pill} border border-border bg-surface text-foreground hover:bg-background`}
              >
                <Plus aria-hidden="true" className="size-4" />
                {addLink.label}
              </Link>
            )}
            {primaryAction}
          </div>
        )}
      </div>
      <nav
        aria-label={label}
        className="flex w-max max-w-full gap-1 overflow-x-auto rounded-pill border border-border bg-surface p-1 shadow-card"
      >
        {entries.map(([slug, name]) => (
          <Link
            key={slug}
            href={`${base}/${slug}` as Route}
            aria-current={activeTab === slug ? "page" : undefined}
            className="flex min-h-10 items-center rounded-pill px-4 text-[0.9375rem] font-medium whitespace-nowrap text-foreground hover:bg-background aria-[current=page]:bg-foreground aria-[current=page]:font-semibold aria-[current=page]:text-surface"
          >
            {name}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Bouton « Réglages » d'Argent : un menu de trois pages (lot 104, ADR 0447). */
function SettingsMenu({
  label,
  items,
  current,
}: {
  label: string;
  items: readonly { href: string; label: string; hint: string }[];
  current: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const here = items.some((item) => item.href === current);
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
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className={`${pill} ${here ? "bg-foreground text-surface hover:bg-foreground/90" : "border border-border bg-surface text-foreground hover:bg-background"}`}
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        {label}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <ul className="absolute left-0 z-30 mt-2 flex w-[19rem] max-w-[calc(100vw-2rem)] flex-col rounded-[1.25rem] border border-border bg-surface py-1.5 shadow-raised">
          {items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href as Route}
                aria-current={item.href === current ? "page" : undefined}
                // Fermé en changeant de page.
                onClick={() => setOpen(false)}
                className="flex flex-col px-4 py-2.5 hover:bg-background focus-visible:bg-background focus-visible:outline-none aria-[current=page]:bg-background"
              >
                <span className="text-sm font-semibold">{item.label}</span>
                <span className="text-[0.8125rem] text-muted-foreground">{item.hint}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
