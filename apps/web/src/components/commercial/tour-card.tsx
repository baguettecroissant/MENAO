import { Check, Navigation, Route as RouteIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { fr } from "@/i18n/fr";

const t = fr.commercialField.home.tour;

export type HomeTour = {
  /** Arrêts visités et arrêts prévus. */
  done: number;
  total: number;
  /** Prochain arrêt : nom et commune. */
  next: { nom: string; commune: string | null } | null;
};

/** Pastilles affichées au plus : au-delà, la tournée est résumée par son compteur. */
const MAX_DOTS = 8;

/**
 * Tournée du jour sur l'accueil du conseiller (ADR 0427) : les arrêts faits, le prochain, et un
 * bouton pour y retourner. Sans tournée en cours : une invitation à en préparer une.
 */
export function TourCard({ tour }: { tour: HomeTour | null }) {
  if (!tour) {
    return (
      <Link
        href={"/commercial/tournee" as Route}
        className="flex items-center gap-3.5 rounded-[1.25rem] border border-border bg-surface p-4 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-strong">
          <RouteIcon aria-hidden="true" className="size-6" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="text-[1.0625rem]">{t.prepare}</b>
          <span className="text-[0.84375rem] text-muted-foreground">{t.prepareHint}</span>
        </span>
      </Link>
    );
  }
  const dots = Math.min(tour.total, MAX_DOTS);
  // Avec plus d'arrêts que de pastilles, la progression est ramenée à l'échelle.
  const filled = tour.total > MAX_DOTS ? Math.floor((tour.done / tour.total) * dots) : tour.done;
  return (
    <section
      aria-labelledby="tournee-du-jour"
      className="flex flex-col gap-3 rounded-[1.25rem] border border-border bg-surface p-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="tournee-du-jour" className="text-lg">
          {t.title}
        </h2>
        <span className="text-[0.8125rem] text-muted-foreground">
          {t.count(tour.done, tour.total)}
        </span>
      </div>
      <div aria-hidden="true" className="flex items-center">
        {Array.from({ length: dots }, (_, i) => {
          const state = i < filled ? "done" : i === filled ? "now" : "todo";
          return (
            <span key={i} className="flex flex-1 items-center last:flex-none">
              <span
                className={`flex size-[1.625rem] shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  state === "done"
                    ? "bg-success text-white"
                    : state === "now"
                      ? "bg-primary text-white ring-4 ring-primary-soft"
                      : "border-[1.5px] border-border-strong bg-surface text-muted-foreground"
                }`}
              >
                {state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              {i < dots - 1 && (
                <span
                  className={`h-0.5 flex-1 ${i < filled ? "bg-success" : "bg-border-strong"}`}
                />
              )}
            </span>
          );
        })}
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-background p-3">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[0.78125rem] text-muted-foreground">
            {tour.next ? t.next : t.finished}
          </span>
          {tour.next && (
            <b className="truncate text-[0.9375rem]">
              {[tour.next.nom, tour.next.commune].filter(Boolean).join(" · ")}
            </b>
          )}
        </span>
        <Link
          href={"/commercial/tournee" as Route}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-foreground px-4 text-sm font-semibold text-white focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
        >
          <Navigation aria-hidden="true" className="size-4" />
          {t.resume}
        </Link>
      </div>
    </section>
  );
}
