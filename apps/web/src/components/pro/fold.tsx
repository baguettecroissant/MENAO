import { ChevronDown, ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClasses } from "@/components/ui";
import type { AnyRoute } from "@/lib/route";

/**
 * Lignes de l'espace artisan (F-454, ADR 0616) : ce qui ne sert pas tout de suite tient en une
 * ligne (icône, titre, résumé) et s'ouvre d'un toucher, sur place (`Fold`) ou sur sa page
 * (`FoldRow`). Rien n'est retiré, tout est rangé.
 */

const LINE = "flex min-h-[3.875rem] w-full items-center gap-3.5 px-4 py-3.5 text-left sm:px-5";
const ROW = `${LINE} transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none`;
const CHEVRON = "size-5 shrink-0 text-subtle-foreground";

/** Une carte posée dans une ligne perd son cadre : la ligne en est déjà un. */
const BARE =
  "[&>section]:rounded-none [&>section]:border-0 [&>section]:bg-transparent [&>section]:p-0 [&>section]:shadow-none";

type Line = {
  icon?: LucideIcon;
  /** À la place de l'icône : badge du niveau, photo. */
  visual?: ReactNode;
  title: ReactNode;
  /** Résumé : ce que la ligne contient, sans l'ouvrir. */
  detail?: ReactNode;
  /** Résumé sur une seule ligne, coupé (le texte entier est dans la ligne ouverte). */
  brief?: boolean;
  /** À droite, avant la flèche : montant, état. */
  trailing?: ReactNode;
};

function Body({ icon: Icon, visual, title, detail, brief = false, trailing }: Line) {
  return (
    <>
      {visual ??
        (Icon && (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background text-ink">
            <Icon aria-hidden="true" className="size-5" />
          </span>
        ))}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold text-pretty">{title}</span>
        {detail && (
          <span className={`text-sm text-muted-foreground ${brief ? "truncate" : "line-clamp-3"}`}>
            {detail}
          </span>
        )}
      </span>
      {trailing}
    </>
  );
}

/** Le cadre blanc d'un groupe de lignes, séparées d'un trait fin. */
export function FoldGroup({
  label,
  children,
  className = "",
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={label ? "group" : undefined}
      aria-label={label}
      className={`flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-card empty:hidden ${className}`}
    >
      {children}
    </div>
  );
}

/** Un titre et son groupe de lignes : une rubrique de « Mon entreprise », des disponibilités… */
export function FoldSection({
  id,
  title,
  children,
  className = "",
}: {
  id: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={`flex min-w-0 flex-col gap-3 ${className}`}>
      <h2 id={id} className="px-0.5 text-[1.3125rem] leading-tight">
        {title}
      </h2>
      <FoldGroup>{children}</FoldGroup>
    </section>
  );
}

/** Une ligne qui mène ailleurs : page (`onClick` : fermer un menu en partant) ou tiroir. */
export function FoldRow({
  href,
  onClick,
  label,
  ...line
}: Line & {
  href?: string;
  onClick?: () => void;
  /** Nom lu par un lecteur d'écran, quand le titre et le résumé ne suffisent pas. */
  label?: string;
}) {
  const body = (
    <>
      <Body {...line} />
      <ChevronRight aria-hidden="true" className={CHEVRON} />
    </>
  );
  return href ? (
    <Link href={href as AnyRoute} onClick={onClick} aria-label={label} className={ROW}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} aria-label={label} className={ROW}>
      {body}
    </button>
  );
}

/** Une ligne fixe, avec son réglage à droite (interrupteur) ; ce qu'elle dit en plus, dessous. */
export function FoldLine({ children, ...line }: Line & { children?: ReactNode }) {
  return (
    <div>
      <div className={LINE}>
        <Body {...line} />
      </div>
      {children}
    </div>
  );
}

/** Une ligne qui s'ouvre sur place ; son contenu reste monté, une saisie commencée n'est pas perdue. */
export function Fold({
  id,
  open = false,
  children,
  flush = false,
  action,
  ...line
}: Line & {
  /** Bouton à la place de la flèche tant que la ligne est fermée (« Remplacer »). */
  action?: string;
  id?: string;
  open?: boolean;
  children: ReactNode;
  /** Contenu bord à bord (une liste), sans marge. */
  flush?: boolean;
}) {
  return (
    <details id={id} open={open} className="group/fold scroll-mt-20">
      <summary className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden ${ROW}`}>
        <Body {...line} />
        {action && (
          <span
            className={`${buttonClasses({ variant: "secondary", size: "sm", block: false })} shrink-0 group-open/fold:hidden`}
          >
            {action}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className={`${CHEVRON} transition-transform group-open/fold:rotate-180 ${action ? "hidden group-open/fold:block" : ""}`}
        />
      </summary>
      <div
        className={
          flush ? "border-t border-border" : `flex flex-col gap-4 px-4 pt-1.5 pb-5 sm:px-5 ${BARE}`
        }
      >
        {children}
      </div>
    </details>
  );
}
