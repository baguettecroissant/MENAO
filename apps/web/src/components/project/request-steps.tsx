import { Check } from "lucide-react";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.search.review.steps;

/**
 * Fil d'étapes de la demande (F-271, ADR 0467) : Décrire, Vérifier, Choisir vos artisans, Envoyer.
 * Ordinateur : les quatre étapes, la première en lien de retour ; téléphone : « Étape n sur 4 » et
 * quatre traits. `current` : numéro de l'étape affichée (à partir de 1).
 */
export function RequestSteps({ current, back }: { current: number; back: string }) {
  const total = t.items.length;
  const label = t.items[current - 1] ?? "";
  return (
    <>
      <nav aria-label={t.label} className="rq-steps hidden sm:block">
        <ol className="flex flex-wrap items-center gap-2.5">
          {t.items.map((item, i) => {
            const n = i + 1;
            const done = n < current;
            const here = n === current;
            return (
              <li key={item} className="flex items-center gap-2.5">
                {i > 0 && <span aria-hidden="true" className="h-0.5 w-10 bg-border-strong" />}
                {done && n === 1 ? (
                  <Link
                    href={back as AnyRoute}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full text-sm font-semibold text-success hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                  >
                    <span className="flex size-[1.625rem] items-center justify-center rounded-full bg-success-soft">
                      <Check aria-hidden="true" strokeWidth={3} className="size-3.5" />
                    </span>
                    {item}
                    <span className="sr-only"> ({t.done})</span>
                  </Link>
                ) : (
                  <span
                    aria-current={here ? "step" : undefined}
                    className={`inline-flex items-center gap-2 text-sm ${
                      here
                        ? "font-bold text-foreground"
                        : done
                          ? "font-semibold text-success"
                          : "font-semibold text-muted-foreground"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex size-[1.625rem] items-center justify-center rounded-full text-[0.8125rem] ${
                        here
                          ? "bg-primary text-primary-foreground"
                          : done
                            ? "bg-success-soft"
                            : "border-[1.5px] border-border-strong"
                      }`}
                    >
                      {done ? <Check strokeWidth={3} className="size-3.5" /> : n}
                    </span>
                    {item}
                    {here && <span className="sr-only"> ({t.current})</span>}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <div className="rq-steps flex flex-col gap-1.5 sm:hidden">
        <p className="flex justify-between gap-3 text-[0.8125rem] font-semibold">
          <span aria-current="step">{t.mobile(current, total, label)}</span>
          {current < total && <span className="text-muted-foreground">{t.next}</span>}
        </p>
        <div aria-hidden="true" className="grid grid-cols-4 gap-1">
          {t.items.map((item, i) => (
            <span
              key={item}
              className={`h-1 rounded-full ${
                i + 1 < current
                  ? "bg-success"
                  : i + 1 === current
                    ? "bg-primary"
                    : "bg-border-strong"
              }`}
            />
          ))}
        </div>
      </div>
    </>
  );
}
