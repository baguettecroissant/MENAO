import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AnyRoute } from "@/lib/route";

/**
 * Briques des listes de l'espace pro (ADR 0189), façon iPhone : un en-tête court (titre, un seul
 * bouton principal, le reste dans « … »), des filtres avec leur montant, puis des lignes fines
 * dans un seul cadre. Les mêmes partout : dépenses, factures, devis, chantiers, demandes.
 */

export type ListTone = "success" | "danger" | "warning" | "neutral" | "primary" | "example";

const TONES: Record<ListTone, string> = {
  success: "text-success",
  danger: "text-danger",
  warning: "text-warning",
  neutral: "text-muted-foreground",
  primary: "text-primary-strong",
  example: "text-example-strong",
};

/** Pastilles d'état et icônes des lignes (refonte « Nette », ADR 0247). */
const CHIPS: Record<ListTone, string> = {
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  neutral: "bg-border/70 text-label",
  primary: "bg-primary-soft text-primary-strong",
  example: "bg-example-soft text-example-strong",
};

/**
 * En-tête d'une liste : titre à gauche, actions à droite (bouton principal en dernier). `level`
 * 2 : sous une page qui a déjà son grand titre (rubrique « Argent », ADR 0247).
 */
export function ListHeader({
  title,
  detail,
  actions,
  level = 1,
}: {
  title: string;
  /** L'essentiel en une phrase, sous le titre (F-454). */
  detail?: ReactNode;
  actions?: ReactNode;
  level?: 1 | 2;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Heading
          className={
            level === 1
              ? "text-[1.75rem] leading-tight font-medium tracking-tight sm:text-[2rem]"
              : "text-xl leading-tight"
          }
        >
          {title}
        </Heading>
        {detail && <p className="text-[0.9375rem] text-label">{detail}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Filtres soulignés, avec leur nombre ou leur montant (« À payer · 1 528 € »). */
export function ListFilters({
  label,
  items,
}: {
  label: string;
  items: readonly {
    href: string;
    label: string;
    detail?: string;
    active: boolean;
    tone?: ListTone;
  }[];
}) {
  return (
    <nav
      aria-label={label}
      className="-mx-1 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]"
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href as AnyRoute}
          aria-current={item.active ? "page" : undefined}
          className="-mb-px flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-2 text-[0.9375rem] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
        >
          {item.label}
          {item.detail && (
            <span
              className={`tabular-nums ${item.tone ? TONES[item.tone] : "text-muted-foreground"}`}
            >
              · {item.detail}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** Cadre des lignes, séparées par un trait fin. */
export function ListPanel({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul
      aria-label={label}
      className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      {children}
    </ul>
  );
}

/**
 * Une ligne : titre (deux lignes au plus) et détail à gauche ; une colonne de contexte (chantier) sur ordinateur ;
 * montant et état à droite, état en un mot et une couleur. Lien vers la fiche si `href`.
 */
export function ListRow({
  href,
  external = false,
  label,
  title,
  detail,
  context,
  value,
  status,
  badge,
  icon,
  visual,
  trailing,
  trailingBelow = false,
}: {
  href?: string;
  /** Fichier ouvert dans un nouvel onglet (PDF), pas une page. */
  external?: boolean;
  /** Nom accessible du lien (« Ouvrir la dépense … »). */
  label?: string;
  title: ReactNode;
  detail?: ReactNode;
  /** Colonne du milieu, sur ordinateur seulement (repris dans `detail` sur téléphone). */
  context?: ReactNode;
  value?: ReactNode;
  status?: { text: string; tone: ListTone };
  /** Pastille après le titre (« Exemple »). */
  badge?: ReactNode;
  /** Icône à gauche, sur fond de la couleur de l'état (ADR 0247). */
  icon?: {
    icon: LucideIcon;
    tone: ListTone;
    /** Masquée sur téléphone, où la place manque. */ wideOnly?: boolean;
  };
  /**
   * Petite feuille du document, à la place de l'icône (F-354). Au téléphone, le montant et l'état
   * passent sous le texte : le titre garde toute la largeur.
   */
  visual?: ReactNode;
  /** Action à droite de la ligne, hors du lien (menu « … »). */
  trailing?: ReactNode;
  /** Au téléphone, cette action passe sous le texte : le titre garde toute la largeur (F-454). */
  trailingBelow?: boolean;
}) {
  const Icon = icon?.icon;
  const body = (
    <>
      {visual}
      {Icon && icon && (
        <span
          className={`size-11 shrink-0 items-center justify-center rounded-xl ${icon.wideOnly ? "hidden sm:flex" : "flex"} ${CHIPS[icon.tone]}`}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
      )}
      <span
        className={
          visual
            ? "flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4"
            : "contents"
        }
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="line-clamp-2 text-base font-semibold">{title}</span>
            {badge}
          </span>
          {detail && (
            // Deux lignes au plus (téléphone, iPad) : ne pas couper une date, une heure ou un avoir.
            <span className="line-clamp-2 text-sm text-muted-foreground">{detail}</span>
          )}
        </span>
        {context !== undefined && (
          <span className="hidden w-44 shrink-0 md:block xl:w-60 3xl:w-80">
            <span className="line-clamp-2 text-sm text-muted-foreground">{context}</span>
          </span>
        )}
        {(value !== undefined || status) && (
          <span
            className={`flex shrink-0 flex-col items-end gap-1 text-right xl:min-w-36 ${visual ? `max-sm:flex-row-reverse max-sm:items-center ${value === undefined ? "max-sm:justify-end" : "max-sm:justify-between"}` : ""}`}
          >
            {value !== undefined && (
              <span className="font-display text-base font-bold tabular-nums">{value}</span>
            )}
            {status && (
              <span
                className={`rounded-chip px-2 py-0.5 text-xs font-bold whitespace-nowrap ${CHIPS[status.tone]}`}
              >
                {status.text}
              </span>
            )}
          </span>
        )}
      </span>
      {href && (
        <ChevronRight
          aria-hidden="true"
          className={`size-5 shrink-0 text-muted-foreground ${trailing && trailingBelow ? "sm:hidden" : ""}`}
        />
      )}
    </>
  );
  const row = "flex min-h-[4.5rem] items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-5";
  const linkRow =
    "transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none";
  const content =
    href && external ? (
      <a
        href={href}
        target="_blank"
        rel="noopener"
        aria-label={label}
        className={`${row} ${linkRow}`}
      >
        {body}
      </a>
    ) : href ? (
      <Link href={href as AnyRoute} aria-label={label} className={`${row} ${linkRow}`}>
        {body}
      </Link>
    ) : (
      <div className={row}>{body}</div>
    );
  return trailing ? (
    <li className={`flex sm:items-center ${trailingBelow ? "max-sm:flex-col" : "items-center"}`}>
      <div className="min-w-0 flex-1">{content}</div>
      <div
        className={`shrink-0 sm:pr-3 ${trailingBelow ? "max-sm:flex max-sm:justify-end max-sm:px-4 max-sm:pb-4" : "pr-2"}`}
      >
        {trailing}
      </div>
    </li>
  ) : (
    <li>{content}</li>
  );
}
