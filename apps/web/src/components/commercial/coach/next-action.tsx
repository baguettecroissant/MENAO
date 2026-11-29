"use client";

import { arrangeActions, type NextAction } from "@menao/core";
import {
  AlertTriangle,
  CalendarCheck,
  ChevronRight,
  Hourglass,
  Link2,
  Map as MapIcon,
  Phone,
  RotateCcw,
  Target,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fr } from "@/i18n/fr";
import { snoozeAlert } from "@/lib/commercial/alert-actions";

const t = fr.commercialCoach.next;

/** Une action prête à afficher : textes et lien calculés par le serveur. */
export type ShownAction = NextAction & {
  title: string;
  reason: string;
  chips: string[];
  href: string;
  cta: string;
};

const ICONS = {
  fin_essai: Hourglass,
  rdv: CalendarCheck,
  bloque: AlertTriangle,
  relance: RotateCcw,
  lien: Link2,
  tournee: MapIcon,
} as const;
const TONES = {
  fin_essai: "bg-warning-soft text-warning",
  rdv: "bg-primary-soft text-primary-strong",
  bloque: "bg-danger-soft text-danger",
  relance: "bg-primary-soft text-primary-strong",
  lien: "bg-primary-soft text-primary-strong",
  tournee: "bg-success-soft text-success",
} as const;

type Choices = { done: string[]; later: string[] };

/** Choix de la journée, gardés sur ce téléphone seulement (confort, rien d'important). */
function readChoices(key: string): Choices {
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "null") as Choices | null;
    return raw && Array.isArray(raw.done) && Array.isArray(raw.later)
      ? raw
      : { done: [], later: [] };
  } catch {
    return { done: [], later: [] };
  }
}

/**
 * « Votre prochaine action » (F-198, ADR 0398) : une seule carte en tête d'« Aujourd'hui », calculée
 * par des règles (nextActions, @menao/core), puis la suite dans l'ordre. « C'est fait » la retire
 * (et reporte de 2 jours une alerte d'artisan), « Autre chose d'abord » la remet en fin de liste.
 */
export function NextActionCard({ actions, day }: { actions: ShownAction[]; day: string }) {
  const storageKey = `menao-actions-${day}`;
  const [choices, setChoices] = useState<Choices>({ done: [], later: [] });
  // Lu après l'hydratation : le serveur ne connaît pas les choix gardés sur ce téléphone.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setChoices(readChoices(storageKey)), [storageKey]);
  const ordered = useMemo(
    () => arrangeActions(actions, choices) as ShownAction[],
    [actions, choices],
  );
  const save = (next: Choices) => {
    setChoices(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // stockage indisponible : le choix vaut pour cette page
    }
  };
  const [first, ...rest] = ordered;
  if (!first) return null;
  const Icon = Target;

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-labelledby="prochaine-action"
        className="flex flex-col gap-3 rounded-[1.25rem] bg-foreground p-5 text-white"
      >
        <span className="flex items-center gap-2 text-xs font-bold tracking-[0.06em] uppercase opacity-75">
          <Icon aria-hidden="true" className="size-4" />
          {t.eyebrow}
        </span>
        <h2
          id="prochaine-action"
          className="text-[1.4375rem] leading-tight font-bold tracking-[-0.02em] text-white"
        >
          {first.title}
        </h2>
        <p className="text-[0.875rem] leading-relaxed opacity-90">{first.reason}</p>
        {first.chips.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {first.chips.map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-white/12 px-2.5 py-1 text-[0.78125rem] font-semibold"
              >
                {chip}
              </span>
            ))}
          </div>
        )}
        <div className="mt-1 flex gap-2">
          {first.phone &&
          (first.kind === "fin_essai" || first.kind === "relance" || first.kind === "rdv") ? (
            <a
              href={`tel:${first.phone}`}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white text-[0.9375rem] font-bold text-foreground"
            >
              <Phone aria-hidden="true" className="size-4" />
              {t.call}
            </a>
          ) : (
            <Link
              href={first.href as Route}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white text-[0.9375rem] font-bold text-foreground"
            >
              {first.cta}
            </Link>
          )}
          {first.kind !== "tournee" && (
            <button
              type="button"
              onClick={() => {
                save({ ...choices, done: [...choices.done, first.key] });
                if (
                  first.kind === "fin_essai" ||
                  first.kind === "bloque" ||
                  first.kind === "lien"
                ) {
                  void snoozeAlert(first.key);
                }
              }}
              className="h-12 shrink-0 rounded-full border border-white/30 px-4 text-sm font-semibold text-white"
            >
              {t.done}
            </button>
          )}
        </div>
        {first.kind !== "tournee" && (
          <button
            type="button"
            onClick={() =>
              save({
                ...choices,
                later: [...choices.later.filter((k) => k !== first.key), first.key],
              })
            }
            className="self-center text-[0.8125rem] font-semibold text-white opacity-75"
          >
            {t.later}
          </button>
        )}
      </section>
      {rest.length > 0 && (
        <section
          aria-labelledby="ensuite"
          className="overflow-hidden rounded-card border border-border bg-surface shadow-card"
        >
          <div className="flex items-baseline justify-between px-4 pt-3.5 pb-2">
            <h2 id="ensuite" className="text-[1.0625rem]">
              {t.then}
            </h2>
            <span className="text-[0.8125rem] font-semibold text-muted-foreground">
              {t.thenHint}
            </span>
          </div>
          <ul>
            {rest.slice(0, 4).map((a) => {
              const ItemIcon = ICONS[a.kind];
              return (
                <li key={a.key} className="border-t border-border">
                  <Link href={a.href as Route} className="flex items-center gap-3 px-4 py-3">
                    <span
                      className={`flex size-[2.125rem] shrink-0 items-center justify-center rounded-[0.625rem] ${TONES[a.kind]}`}
                    >
                      <ItemIcon aria-hidden="true" className="size-4" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <b className="truncate text-sm">{a.title}</b>
                      <span className="truncate text-[0.78125rem] text-muted-foreground">
                        {a.reason}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
