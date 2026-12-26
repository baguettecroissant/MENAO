import { AlertTriangle, Check, CheckCircle2, LayoutGrid, Ruler, Sparkles } from "lucide-react";
import type { PlanCheckState } from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";

const g = fr.pro.tenders.plan.guide;

/**
 * Parcours guidé des appels d'offres créés depuis les plans (maquette du lot 56) : trois états
 * seulement pour une quantité, quatre chiffres clés, pastille des points à vérifier et barre du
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
      <span className="inline-flex items-center gap-2 rounded-pill bg-success-soft px-3.5 py-2 text-sm font-bold text-success">
        <CheckCircle2 aria-hidden="true" className="size-4" />
        {g.allChecked}
      </span>
    );
  }
  const className =
    "inline-flex items-center gap-2 rounded-pill bg-warning-soft px-3.5 py-2 text-sm font-bold text-warning";
  const content = (
    <>
      <AlertTriangle aria-hidden="true" className="size-4" />
      {state.kind === "verifier" ? g.points(state.count) : g.toComplete(state.count)}
    </>
  );
  if (state.kind === "completer") return <span className={className}>{content}</span>;
  return href ? (
    <Link href={href as Route} className={`${className} hover:underline`}>
      {content}
    </Link>
  ) : (
    <span className={className}>{content}</span>
  );
}

/** Quatre chiffres clés de la lecture, à la place du long résumé. */
export function GuideFigures({
  rooms,
  areaM2,
  works,
  symbols,
  state,
}: {
  rooms: number;
  areaM2: string;
  works: number;
  symbols: number;
  /** Points à vérifier, puis mesures à compléter (packages/core). */
  state: PlanCheckState;
}) {
  const tiles = [
    {
      icon: LayoutGrid,
      tone: "bg-primary-soft text-primary-strong",
      title: g.figures.rooms(rooms),
      text: g.figures.area(areaM2),
    },
    {
      icon: CheckCircle2,
      tone: "bg-success-soft text-success",
      title: g.figures.works(works),
      text: g.figures.worksText,
    },
    {
      icon: Sparkles,
      tone: "bg-success-soft text-success",
      title: g.figures.symbols(symbols),
      text: g.figures.symbolsText,
    },
    {
      icon: AlertTriangle,
      tone: state.kind === "ok" ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
      title:
        state.kind === "completer"
          ? g.figures.toComplete(state.count)
          : g.figures.points(state.kind === "verifier" ? state.count : 0),
      text:
        state.kind === "verifier"
          ? g.figures.pointsText
          : state.kind === "completer"
            ? g.figures.toCompleteText
            : g.figures.pointsDone,
    },
  ];
  return (
    <ul aria-label={g.figures.label} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map(({ icon: Icon, tone, title, text }) => (
        <li
          key={title}
          className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3.5 shadow-card"
        >
          <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-input ${tone}`}
          >
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <span className="flex flex-col">
            <b className="text-lg leading-tight">{title}</b>
            <span className="text-[0.8125rem] text-muted-foreground">{text}</span>
          </span>
        </li>
      ))}
    </ul>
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
    <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-[0_-6px_18px_rgb(0_0_0/0.06)]">
      {back}
      <span className="flex min-w-48 flex-1 items-start gap-2 text-sm text-label">
        {text && (
          <>
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>{text}</span>
          </>
        )}
      </span>
      <span className="flex flex-wrap items-center gap-2">{children}</span>
    </div>
  );
}
