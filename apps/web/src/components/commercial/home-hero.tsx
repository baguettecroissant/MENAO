import { fr } from "@/i18n/fr";
import { formatDayFull } from "@/lib/format";

const t = fr.commercialField.home;

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} €`;

/**
 * Bandeau de l'accueil du conseiller (ADR 0427) : le jour, sa semaine (validés sur objectif) et ses
 * gains du mois, sur une illustration. Les chiffres absents (rythme pas réglé, lecture en échec)
 * ne sont pas affichés.
 */
export function HomeHero({
  firstName,
  now,
  week,
  monthCents,
  monthName,
}: {
  firstName: string;
  now: string;
  /** Validés de la semaine et objectif (null : pas d'objectif). */
  week: { done: number; target: number | null } | null;
  monthCents: number | null;
  monthName: string;
}) {
  const ratio = week?.target ? Math.min(1, week.done / week.target) : 0;
  const r = 23;
  const c = 2 * Math.PI * r;
  return (
    <section className="relative isolate flex flex-col overflow-hidden rounded-3xl bg-foreground text-white lg:min-h-[15.5rem] lg:justify-between lg:p-6">
      {/* Illustration statique, sans optimisation d'image payante (règle 13). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/commercial/accueil.webp"
        alt=""
        width={1100}
        height={1067}
        className="absolute top-0 right-0 -z-20 h-[9.5rem] w-[72%] object-cover object-[70%_42%] lg:h-full lg:w-[58%] lg:object-[60%_45%]"
      />
      {/* Voile : le texte reste lisible sur l'illustration. */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 -z-10 w-[70%] bg-gradient-to-r from-foreground from-45% to-transparent lg:w-[62%]"
      />
      <div className="flex h-[9.5rem] flex-col gap-1 p-5 lg:h-auto lg:p-0">
        <span className="text-sm text-[#c5cce4] first-letter:uppercase">{formatDayFull(now)}</span>
        <h1 className="max-w-[9ch] font-display text-[1.875rem] leading-[1.05] font-extrabold tracking-[-0.035em] lg:max-w-none lg:text-[2.5rem]">
          {t.greeting(firstName)}
        </h1>
      </div>
      {(week || monthCents !== null) && (
        <div className="flex gap-2.5 px-4 pb-4 lg:max-w-[35rem] lg:p-0">
          {week && (
            <div className="flex flex-1 items-center gap-3 rounded-2xl bg-white/10 p-3 backdrop-blur-sm">
              <span className="relative flex size-14 shrink-0 items-center justify-center">
                <svg viewBox="0 0 56 56" aria-hidden="true" className="absolute inset-0 -rotate-90">
                  <circle
                    cx="28"
                    cy="28"
                    r={r}
                    fill="none"
                    stroke="rgb(255 255 255 / 0.18)"
                    strokeWidth="7"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r={r}
                    fill="none"
                    stroke="#f4b740"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={`${c * ratio} ${c}`}
                  />
                </svg>
                <b className="font-display text-lg tabular-nums">{week.done}</b>
              </span>
              <span className="flex min-w-0 flex-col">
                <b className="text-[0.9375rem]">
                  {week.target ? t.weekOf(week.target) : t.weekDone(week.done)}
                </b>
                <span className="text-[0.78125rem] text-[#c5cce4]">{t.thisWeek}</span>
              </span>
            </div>
          )}
          {monthCents !== null && (
            <div className="flex flex-1 flex-col justify-center rounded-2xl bg-white/10 px-3.5 py-3 backdrop-blur-sm">
              <b className="font-display text-[1.625rem] leading-tight tracking-[-0.02em] text-[#f4b740] tabular-nums">
                {euros(monthCents)}
              </b>
              <span className="text-[0.78125rem] text-[#c5cce4]">{t.earned(monthName)}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
