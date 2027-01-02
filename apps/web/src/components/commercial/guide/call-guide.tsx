"use client";

import { ChevronRight, NotebookPen, Send } from "lucide-react";
import { Fragment, useSyncExternalStore } from "react";
import { RichText } from "@/components/site/rich-text";
import { ButtonLink } from "@/components/ui";
import { COMMERCIAL_CALLS } from "@/content/commercial/calls";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.commercialSpace.guide.calls;

/** Ce que le commercial remplace en parlant : surligné, pour ne pas le lire tel quel. */
function Spoken({ text, firstName }: { text: string; firstName: string | null }) {
  const filled = firstName ? text.replaceAll("{votre prénom}", firstName) : text;
  return filled.split(/(\{[^}]+\})/).map((part, i) =>
    part.startsWith("{") ? (
      <mark
        key={i}
        className="rounded-md bg-primary-soft px-1.5 py-0.5 font-semibold text-primary-strong"
      >
        {part.slice(1, -1)}
      </mark>
    ) : (
      <Fragment key={i}>{frenchSpacing(part)}</Fragment>
    ),
  );
}

/** Ancre de l'adresse : les liens « appel 3 » du guide ouvrent le bon appel. */
const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
};

/**
 * Les appels types, à suivre pendant l'appel (F-464, ADR 0627) : un seul appel à la fois, étape par
 * étape, avec le prénom du commercial déjà placé ; puis noter la suite ou envoyer le lien.
 */
export function CallGuide({ firstName }: { firstName: string | null }) {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => "",
  );
  const call = COMMERCIAL_CALLS.find((c) => c.id === hash) ?? COMMERCIAL_CALLS[0];
  if (!call) return null;

  function open(id: string) {
    window.history.replaceState(window.history.state, "", `#${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }

  return (
    <div className="flex flex-col gap-5">
      <div
        role="group"
        aria-label={t.label}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {COMMERCIAL_CALLS.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={c.id === call.id}
            // L'appel ouvert par un lien du guide peut être hors de l'écran du téléphone.
            ref={
              c.id === call.id
                ? (chip) => chip?.scrollIntoView({ block: "nearest", inline: "nearest" })
                : undefined
            }
            onClick={() => open(c.id)}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold whitespace-nowrap focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none ${
              c.id === call.id
                ? "border-foreground bg-foreground text-white"
                : "border-border bg-surface hover:border-border-strong"
            }`}
          >
            {c.short}
          </button>
        ))}
      </div>

      <section
        aria-live="polite"
        aria-labelledby="appel-titre"
        className="overflow-hidden rounded-card bg-surface shadow-card"
      >
        <header className="flex flex-col gap-2 p-5 sm:p-8 sm:pb-6">
          <h2
            id="appel-titre"
            className="font-display text-[1.5rem] leading-tight font-bold tracking-tight sm:text-[1.875rem]"
          >
            {call.title}
          </h2>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">
            {frenchSpacing(call.when)}
          </p>
        </header>
        <ol>
          {call.steps.map((step, i) => (
            <li
              key={step.title}
              className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3.5 gap-y-2 border-t border-border p-5 sm:px-8 sm:py-6 xl:grid-cols-[2rem_14rem_minmax(0,1fr)] xl:gap-x-6"
            >
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary-strong tabular-nums"
              >
                {i + 1}
              </span>
              <h3 className="self-center text-[1.0625rem] leading-snug font-bold xl:self-start xl:pt-1">
                {step.title}
              </h3>
              <div className="col-span-2 flex max-w-3xl flex-col gap-3 xl:col-span-1">
                {step.say && (
                  <p className="text-[1.125rem] leading-relaxed text-pretty sm:text-[1.25rem]">
                    « <Spoken text={step.say} firstName={firstName} /> »
                  </p>
                )}
                {step.items && (
                  <ul className="flex flex-col gap-2.5">
                    {step.items.map((item) => (
                      <li
                        key={item}
                        className="rounded-2xl bg-background px-4 py-3 text-[1.0625rem] leading-relaxed text-pretty"
                      >
                        {/\{/.test(item) && !/\*\*|\]\(/.test(item) ? (
                          <Spoken text={item} firstName={firstName} />
                        ) : (
                          <RichText text={item.replace(/\{([^}]+)\}/g, "[$1]")} />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {step.note && (
                  <p className="text-[0.9375rem] leading-relaxed text-label">
                    <RichText text={step.note} />
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
        <footer className="flex flex-col gap-3 border-t border-border bg-primary-softer p-5 sm:flex-row sm:items-center sm:px-8">
          <p className="flex-1 text-[0.9375rem] font-semibold">{t.after}</p>
          <ButtonLink href={"/commercial/prospects" as AnyRoute} size="sm">
            <NotebookPen aria-hidden="true" className="size-4" />
            {t.note}
          </ButtonLink>
          <ButtonLink href={"/commercial/inscrire" as AnyRoute} variant="secondary" size="sm">
            <Send aria-hidden="true" className="size-4" />
            {t.link}
            <ChevronRight aria-hidden="true" className="size-4" />
          </ButtonLink>
        </footer>
      </section>
      <p className="text-sm text-muted-foreground">{frenchSpacing(t.hours)}</p>
    </div>
  );
}
