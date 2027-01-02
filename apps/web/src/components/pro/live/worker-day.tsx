"use client";

import { parisDateTime, type TeamDay, type TeamWork, workPlace, workTime } from "@menao/core";
import { Camera, ChevronRight, Navigation } from "lucide-react";
import Link from "next/link";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { routeHref } from "@/lib/route-href";
import { InstructionList } from "./instruction-list";
import { comingWeather, useWeather, WeatherLine } from "./weather-line";

const t = fr.proLive.team.mine;
const card = "min-w-0 overflow-hidden rounded-card border border-border bg-surface shadow-card";
const round =
  "inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-pill px-5 font-semibold whitespace-nowrap";

function Site({ work }: { work: TeamWork }) {
  const place = workPlace(work);
  const href = `/pro/chantiers/${work.chantierId}`;
  return (
    <article className="flex flex-col gap-4 border-t border-border px-4 py-5 sm:px-6">
      <Link href={href as AnyRoute} className={`flex items-center gap-4 rounded-md ${focusRing}`}>
        <span className="font-display text-[1.75rem] leading-none font-bold tracking-[-0.03em] whitespace-nowrap tabular-nums">
          {workTime(work.start)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          {work.kind === "rdv" && (
            <span className="text-sm font-semibold text-label">{t.visit}</span>
          )}
          <span className="text-lg leading-snug font-bold text-pretty">{work.title}</span>
          {place && <span className="text-[0.9375rem] text-muted-foreground">{place}</span>}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-subtle-foreground" />
      </Link>
      <div className="flex flex-wrap gap-2.5">
        {/* Rue retirée de la mémoire de l'appareil (F-506) : pas d'itinéraire vers la ville seule. */}
        {place && work.address !== "" && (
          <a
            href={routeHref(place)}
            target="_blank"
            rel="noreferrer"
            className={`${round} bg-primary text-primary-foreground hover:bg-primary-hover ${focusRing}`}
          >
            <Navigation aria-hidden="true" className="size-5" />
            {t.route}
          </a>
        )}
        <Link
          href={`${href}#journal` as AnyRoute}
          className={`${round} bg-primary-soft text-ink hover:brightness-95 ${focusRing}`}
        >
          <Camera aria-hidden="true" className="size-5" />
          {t.photo}
        </Link>
      </div>
    </article>
  );
}

/** « Ma journée » d'un ouvrier (F-487, ADR 0648) : où aller, quoi faire, et demain. */
export function WorkerDay({ days }: { days: readonly TeamDay[] }) {
  const [today, tomorrow] = days.map((d) => d.members.find((m) => m.me));
  const weather = comingWeather(useWeather(), new Date());
  const works = today?.works ?? [];
  const todo = today?.instructions ?? [];
  // Le temps de finir la journée, puis l'écran regarde demain.
  const late = parisDateTime(new Date()).minutes >= 17 * 60;
  const next = tomorrow && (tomorrow.works.length > 0 || tomorrow.instructions.length > 0) && (
    <section aria-labelledby="demain" className={card}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-4 pt-4.5 pb-3 sm:px-6 sm:pt-5">
        <h2 id="demain" className="text-[1.3125rem] leading-tight">
          {t.tomorrow}
        </h2>
        {weather?.tomorrow && <WeatherLine day={weather.day} />}
      </div>
      <ul>
        {tomorrow.works.map((w) => (
          <li key={`${w.chantierId}-${w.start}`} className="border-t border-border">
            <Link
              href={`/pro/chantiers/${w.chantierId}` as AnyRoute}
              className="flex items-center gap-4 px-4 py-3.5 hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-6"
            >
              <span className="w-14 shrink-0 font-semibold tabular-nums">{workTime(w.start)}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 leading-snug font-semibold">{w.title}</span>
                <span className="truncate text-sm text-muted-foreground">{workPlace(w)}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-subtle-foreground" />
            </Link>
          </li>
        ))}
      </ul>
      {tomorrow.instructions.length > 0 && (
        <div className="border-t border-border px-4 py-2 sm:px-6">
          <InstructionList items={tomorrow.instructions} day={days[1]?.date} />
        </div>
      )}
    </section>
  );
  return (
    <>
      {late && next}
      <section aria-labelledby="ma-journee" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-4 pt-4.5 pb-3.5 sm:px-6 sm:pt-5">
          <h2 id="ma-journee" className="text-[1.3125rem] leading-tight">
            {t.title}
          </h2>
          {weather && !weather.tomorrow && <WeatherLine day={weather.day} />}
        </div>
        {works.length === 0 && (
          <p className="border-t border-border px-4 py-5 text-[0.9375rem] text-muted-foreground sm:px-6">
            {t.nothing}
          </p>
        )}
        {works.map((w) => (
          <Site key={`${w.chantierId}-${w.start}`} work={w} />
        ))}
      </section>
      {todo.length > 0 && (
        <section aria-labelledby="a-faire" className={card}>
          <h2
            id="a-faire"
            className="border-b border-border px-4 pt-4.5 pb-3 text-[1.3125rem] leading-tight sm:px-6 sm:pt-5"
          >
            {t.todo}
          </h2>
          <div className="px-4 py-1.5 sm:px-6">
            <InstructionList items={todo} big />
          </div>
        </section>
      )}
      {!late && next}
    </>
  );
}
