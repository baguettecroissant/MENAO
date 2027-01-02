import { AlertTriangle, Check, CheckCircle2, LayoutGrid, Lightbulb, Ruler } from "lucide-react";
import type { PlanCheckState } from "@menao/core";
import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const g = fr.pro.tenders.plan.guide;

/**
 * Parcours guidé des appels d'offres créés depuis les plans (maquette du lot 56) : trois états
 * seulement pour une quantité, chiffres clés, pastille des points à vérifier et barre du
 * bas avec un seul bouton « Continuer ».
 */
export type GuideStateKind = "ok" | "drawn" | "gap" | "mine" | "est" | "todo";

const STATES: Record<GuideStateKind, { className: string; icon: ReactNode }> = {
  ok: {
    className: "bg-success-soft text-success",
    icon: <Check aria-hidden="true" className="size-3" strokeWidth={3} />,
  },
  drawn: {
    className: "bg-success-soft text-success",
    icon: <Ruler aria-hidden="true" className="size-3" />,
  },
  gap: {
    className: "bg-warning-soft text-warning",
    icon: <AlertTriangle aria-hidden="true" className="size-3" />,
  },
  mine: {
    className: "bg-success-soft text-success",
    icon: <Check aria-hidden="true" className="size-3" strokeWidth={3} />,
  },
  est: {
    className: "bg-warning-soft text-warning",
    icon: <Ruler aria-hidden="true" className="size-3" />,
  },
  todo: {
    className: "bg-danger-soft text-danger",
    icon: <AlertTriangle aria-hidden="true" className="size-3" />,
  },
};

/** Pastille d'état : lu sur le plan, mesuré sur le dessin AutoCAD ou contredit
 * par lui, votre valeur, estimé par MENAO ou à compléter. */
export function GuideState({ kind, title }: { kind: GuideStateKind; title?: string }) {
  const state = STATES[kind];
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-bold whitespace-nowrap ${state.className}`}
    >
      {state.icon}
      {g.states[kind]}
    </span>
  );
}

/**
 * Pastille de l'en-tête : « N points à vérifier » (ouvre la vérification point par point), puis
 * « N à compléter » ; « Tout est vérifié » seulement quand il ne reste rien (F-269, point 126).
 */
export function GuidePoints({ state, href }: { state: PlanCheckState; href?: string }) {
  if (state.kind === "ok") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-pill bg-success-soft px-2.5 py-1 text-xs font-bold text-success">
        <CheckCircle2 aria-hidden="true" className="size-3.5" />
        {g.allChecked}
      </span>
    );
  }
  const className =
    "inline-flex items-center gap-1.5 rounded-pill bg-warning-soft px-2.5 py-1 text-xs font-bold text-warning";
  const content = (
    <>
      <AlertTriangle aria-hidden="true" className="size-3.5" />
      {state.kind === "verifier" ? g.points(state.count) : g.toComplete(state.count)}
    </>
  );
  if (state.kind === "completer") return <span className={className}>{content}</span>;
  return href ? (
    <Link href={href as AnyRoute} className={`${className} hover:underline`}>
      {content}
    </Link>
  ) : (
    <span className={className}>{content}</span>
  );
}

/** Ce que MENAO a lu, en une bande : ce qui n'existe pas dans le dossier n'est pas affiché. */
export function GuideFigures({
  rooms,
  areaM2,
  works,
  symbols,
}: {
  rooms: number;
  areaM2: string;
  works: number;
  symbols: number;
}) {
  const tiles = [
    { icon: LayoutGrid, n: rooms, title: g.figures.rooms(rooms), text: g.figures.area(areaM2) },
    { icon: Ruler, n: works, title: g.figures.works(works), text: g.figures.worksText(works) },
    {
      icon: Lightbulb,
      n: symbols,
      title: g.figures.symbols(symbols),
      text: g.figures.symbolsText(symbols),
    },
  ].filter((x) => x.n > 0);
  if (tiles.length === 0) return null;
  return (
    <>
      {/* Téléphone : une ligne suffit, le plan et les pièces d'abord (F-403). */}
      <p className="text-sm font-semibold sm:hidden">
        {tiles
          .map(({ icon, title, text }) => (icon === LayoutGrid ? `${title}, ${text}` : title))
          .join(" · ")}
      </p>
      <ul
        aria-label={g.figures.label}
        className="flex divide-x divide-border rounded-card border border-border bg-surface shadow-card max-sm:hidden"
      >
        {tiles.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-input bg-primary-soft text-primary-strong">
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <span className="flex min-w-0 flex-col">
              <b className="text-lg leading-tight">{title}</b>
              <span className="text-[0.8125rem] leading-snug text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** « Continuer : revêtements » ; sur téléphone, « Continuer » suffit (l'étape est nommée en haut). */
export function NextLabel({ text }: { text: string }) {
  const [verb, next] = text.split(" : ");
  return (
    <span>
      {verb}
      {next && <span className="max-sm:sr-only"> : {next}</span>}
    </span>
  );
}

/** Barre du bas, toujours visible : retour, ce qui reste à vérifier, et un seul « Continuer ». */
export function GuideBar({
  back,
  text,
  children,
}: {
  back?: ReactNode;
  text?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      data-dock=""
      className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-[0_-6px_18px_rgb(0_0_0/0.06)]"
    >
      {back}
      {text ? (
        <span className="flex flex-1 items-start gap-2 text-sm text-label max-sm:order-first max-sm:basis-full sm:min-w-48">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>{text}</span>
        </span>
      ) : (
        <span className="flex-1" />
      )}
      <span className="flex flex-wrap items-center gap-2">{children}</span>
    </div>
  );
}
