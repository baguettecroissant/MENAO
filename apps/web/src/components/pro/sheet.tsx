import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AnyRoute } from "@/lib/route";

/**
 * Briques des fiches de l'espace pro (refonte « Nette », ADR 0246) : en-tête à grand titre, gros
 * boutons, cartes blanches et mise en page sur deux colonnes.
 * Mêmes briques pour la fiche d'une demande et la fiche d'un chantier.
 */

export const sheetCard =
  "flex flex-col gap-3.5 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6";

/** Page d'une fiche : colonne centrale large, enfants dans l'ordre (voir `order-*`). */
export function SheetPage({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-app flex-1 flex-col gap-6 px-4 pt-5 pb-0 sm:px-6 sm:pt-8 lg:pb-12 xl:px-10">
        {children}
      </div>
    </main>
  );
}

/** En-tête : retour, puces, grand titre, ligne d'informations ; à droite, un encadré ou des boutons. */
export function SheetHeader({
  backHref,
  backLabel,
  chips,
  title,
  meta,
  aside,
  cover = null,
  coverAt = 50,
}: {
  backHref: string;
  backLabel: string;
  chips?: ReactNode;
  title: string;
  meta?: ReactNode;
  aside?: ReactNode;
  /**
   * Photo du chantier (URL signée) : l'en-tête devient un bandeau photo, texte en blanc sur un
   * dégradé sombre, boutons en bas à droite (lot 102, ADR 0444). Sans photo, l'en-tête habituel.
   */
  cover?: string | null;
  /** Hauteur du sujet dans la photo, en % (`object-position`). */
  coverAt?: number;
}) {
  if (cover) {
    return (
      <div className="relative isolate flex min-h-[15rem] flex-col overflow-hidden rounded-[1.625rem] text-white shadow-raised sm:min-h-[14.5rem]">
        {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13) */}
        <img
          src={cover}
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover"
          style={{ objectPosition: `50% ${coverAt}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(10,14,26,0.35)_0%,rgba(10,14,26,0.85)_100%)] sm:bg-[linear-gradient(90deg,rgba(10,14,26,0.85)_0%,rgba(10,14,26,0.3)_75%)]"
        />
        <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
          <Link
            href={backHref as AnyRoute}
            className="inline-flex items-center gap-1 self-start rounded-md text-sm font-semibold text-white/85 hover:text-white focus-visible:ring-4 focus-visible:ring-white/40 focus-visible:outline-none"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {backLabel}
          </Link>
          <header className="mt-auto flex flex-wrap items-end justify-between gap-5">
            <div className="flex min-w-0 max-w-2xl flex-col gap-2.5">
              {chips && <div className="flex flex-wrap items-center gap-2">{chips}</div>}
              <h1 className="text-[1.875rem] leading-[1.08] text-white sm:text-[2.25rem] sm:leading-[1.05]">
                {title}
              </h1>
              {meta && <p className="text-[0.9375rem] text-white/90 sm:text-base">{meta}</p>}
            </div>
            {aside}
          </header>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <Link
        href={backHref as AnyRoute}
        className="inline-flex items-center gap-1 self-start rounded-md text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {backLabel}
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-5">
        {/* Le titre cède de la place au compte à rebours ou aux boutons avant de les renvoyer dessous. */}
        <div className="flex max-w-2xl min-w-0 flex-[1_1_20rem] flex-col gap-2.5">
          {chips && <div className="flex flex-wrap items-center gap-2">{chips}</div>}
          <h1 className="text-[1.875rem] leading-[1.08] sm:text-[2.5rem] sm:leading-[1.05]">
            {title}
          </h1>
          {meta && <p className="text-[0.9375rem] text-label sm:text-base">{meta}</p>}
        </div>
        {aside}
      </header>
    </div>
  );
}

/**
 * Tête d'une demande ou d'un chantier (F-454, ADR 0616) : retour d'un mot, vignette (photo du
 * client, sinon les outils du métier), grand titre, une ligne de repères, et à droite les gestes.
 */
export function SheetTop({
  backHref,
  backLabel,
  picture,
  chips,
  title,
  meta,
  children,
  pictureOnPhone = true,
}: {
  backHref: string;
  backLabel: string;
  picture: ReactNode;
  chips?: ReactNode;
  title: string;
  meta?: ReactNode;
  /** Gestes : à droite sur ordinateur, sous le titre sur téléphone. */
  children?: ReactNode;
  pictureOnPhone?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 sm:gap-5">
      <Link
        href={backHref as AnyRoute}
        className="-mx-1 inline-flex min-h-9 items-center gap-2 self-start rounded-md px-1 text-[0.9375rem] font-semibold hover:text-ink focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <ArrowLeft aria-hidden="true" className="size-[1.125rem]" />
        {backLabel}
      </Link>
      <header className="flex flex-wrap items-center gap-x-6 gap-y-5">
        <span
          className={`relative size-[4.875rem] shrink-0 overflow-hidden rounded-[1.125rem] sm:size-24 lg:size-28 lg:rounded-[1.375rem] ${
            pictureOnPhone ? "max-sm:-mr-2" : "max-sm:hidden"
          }`}
        >
          {picture}
        </span>
        <div className="flex min-w-0 flex-[1_1_11rem] flex-col gap-1.5 sm:flex-[1_1_18rem]">
          {chips && <div className="flex flex-wrap items-center gap-2 empty:hidden">{chips}</div>}
          <h1 className="text-[1.625rem] leading-[1.1] text-pretty sm:text-[2.125rem] lg:text-[2.5rem] lg:leading-[1.08]">
            {title}
          </h1>
          {meta && (
            <p className="text-[0.9375rem] text-muted-foreground sm:text-[1.0625rem]">{meta}</p>
          )}
        </div>
        {children}
      </header>
    </div>
  );
}

/** Un des gros boutons en tête d'une fiche : carré blanc et son nom dessous. */
export const QUICK_TILE =
  "group/tile relative flex w-[4.75rem] flex-col items-center gap-2 text-sm font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
export const QUICK_ICON =
  "grid size-[3.375rem] place-items-center rounded-[1.125rem] border border-border bg-surface text-ink shadow-card transition-colors group-hover/tile:border-primary/50 group-hover/tile:bg-primary-softer";

/** Puce d'une fiche (métier, état) : gris, bleue, verte, orange ou rouge, point facultatif. */
export function SheetChip({
  children,
  tone = "primary",
  dot = false,
}: {
  children: ReactNode;
  tone?: "neutral" | "primary" | "success" | "warning" | "danger";
  dot?: boolean;
}) {
  const tones = {
    neutral: "bg-border/70 text-label",
    primary: "bg-primary-soft text-primary-strong",
    success: "bg-success-soft text-success",
    warning: "bg-warning-soft text-warning",
    danger: "bg-danger-soft text-danger",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-xs font-bold whitespace-nowrap ${tones[tone]}`}
    >
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** Une carte de la colonne de droite qui passe en tête de la fiche sur une seule colonne. */
export function SheetFirst({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col empty:hidden max-lg:order-first">{children}</div>;
}

/**
 * Deux colonnes en grand écran (contenu, puis colonne de droite), une seule sur téléphone, où
 * `SheetFirst` fait passer l'action attendue avant le reste (F-410, ADR 0579).
 */
export function SheetColumns({
  main,
  aside,
  lines = false,
}: {
  main: ReactNode;
  aside: ReactNode;
  /** Colonne de droite faite de lignes à ouvrir (F-454) : plus large, leur contenu y tient. */
  lines?: boolean;
}) {
  return (
    // iPad à l'horizontale : le menu prend sa part, la colonne de droite se resserre (F-353).
    <div
      className={`items-start gap-6 max-lg:flex max-lg:flex-col max-lg:items-stretch lg:grid ${
        lines
          ? "lg:grid-cols-[minmax(0,1fr)_clamp(19rem,40%,30rem)]"
          : "lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_22rem] 3xl:grid-cols-[minmax(0,1fr)_26rem]"
      }`}
    >
      <div className="min-w-0 max-lg:contents lg:flex lg:flex-col lg:gap-6">{main}</div>
      <div className="min-w-0 max-lg:contents lg:flex lg:flex-col lg:gap-6">{aside}</div>
    </div>
  );
}

/** Carte blanche à titre (« La demande en bref », « Argent du chantier »). */
export function SheetSection({
  id,
  title,
  badge,
  action,
  children,
}: {
  id: string;
  title: string;
  /** Pastille à droite du titre (« Résumé MENAO »). */
  badge?: ReactNode;
  /** Lien à droite du titre (« Voir le devis »). */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={sheetCard}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="text-lg sm:text-xl">
          {title}
        </h2>
        {badge}
        {action}
      </div>
      {children}
    </section>
  );
}

/** Ligne « intitulé : valeur » des petites cartes (planning, détails). */
export function SheetRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-border py-2.5 first:border-t-0 first:pt-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-right text-sm font-semibold">{children}</dd>
    </div>
  );
}
