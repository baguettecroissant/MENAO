import {
  paceNeededPerWeek,
  pacePlanToday,
  paceRanking,
  paceWeek,
  type PaceWeek,
} from "@menao/core";
import { useEmployee } from "@/components/commercial/employee";
import { StreetCard } from "@/components/commercial/street/street";
import { launchDayMonth } from "@/components/launch/format";
import { RealObject } from "@/components/objects/objects";
import { TapeBar } from "@/components/objects/tape-gauge";
import { Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { CommercialPace } from "@/lib/commercial/pace";

const t = fr.commercialResults.pace;
const count = (n: number) => n.toLocaleString("fr-FR");

/**
 * « Ma semaine » du conseiller (F-184, ADR 0381 ; page à part depuis le lot 106, ADR 0453) : la
 * semaine (objectif, ce qu'il manque d'ici dimanche, le repère), semaine par semaine, objectif
 * commun et classement. Aucun calcul ici : tout vient de @menao/core. Les objectifs portent sur
 * des artisans validés ; le repère de visites n'est qu'un repère.
 */
export function PacePanel({ pace, now }: { pace: CommercialPace; now: string }) {
  return (
    <div className="flex flex-col gap-5">
      <WeekCard pace={pace} now={now} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 xl:items-start">
        <WeekBars weeks={pace.me.weeks} today={pace.today} settings={pace.settings} />
        <div className="flex min-w-0 flex-col gap-5">
          <TeamGoal pace={pace} />
          {pace.classement && pace.classement.length > 0 && <Ranking rows={pace.classement} />}
        </div>
      </div>
    </div>
  );
}

/** La rue des ateliers (F-356) : un rideau levé par artisan validé dans la semaine. */
function WeekCard({ pace, now }: { pace: CommercialPace; now: string }) {
  const employee = useEmployee();
  const week = paceWeek(pace.me.weeks, pace.today);
  const goal = week.objectif;
  const headline =
    goal === null ? t.noGoal : week.manque === 0 ? t.reached : t.remaining(week.manque);
  return (
    <section>
      <StreetCard
        done={week.valides}
        target={goal || null}
        now={now}
        label={goal === null ? undefined : t.ringLabel(week.valides, goal)}
      >
        <span className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:gap-7 sm:px-7 sm:py-6">
          {goal !== null && (
            <span aria-hidden="true" className="flex items-baseline gap-2 sm:flex-col sm:gap-1">
              <span className="font-display text-[2.75rem] leading-none font-bold tracking-tight sm:text-[3.25rem]">
                {count(week.valides)}
                <span className="font-semibold text-white/70"> / {count(goal)}</span>
              </span>
              <span className="text-[0.9375rem] text-white/85">{t.validated}</span>
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h2 className="font-display text-xl leading-tight font-bold tracking-tight text-white sm:text-[1.625rem]">
              {headline}
            </h2>
            <span className="text-[0.9375rem] leading-relaxed text-white/85">
              {t.pending(pace.me.en_verification)}
            </span>
            {goal !== null && (
              <span className="text-[0.875rem] leading-relaxed text-white/85">
                <b className="font-semibold text-white">{t.hintLabel}</b>{" "}
                {(employee ? t.hintEmployee : t.hint)(
                  pace.settings.rythme_semaine,
                  pace.settings.repere_visites_jour,
                )}
              </span>
            )}
          </span>
        </span>
      </StreetCard>
    </section>
  );
}

function WeekBars({
  weeks,
  today,
  settings,
}: {
  weeks: readonly PaceWeek[];
  today: string;
  settings: CommercialPace["settings"];
}) {
  const shown = weeks.filter((w) => w.objectif !== null);
  if (shown.length === 0) return <div />;
  const current = paceWeek(weeks, today).semaine;
  const max = Math.max(1, ...shown.map((w) => Math.max(w.valides, w.objectif ?? 0))) * 1.2;
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-bold tracking-tight">{t.weeksTitle}</h2>
        <span aria-hidden="true" className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="w-5 border-t-2 border-dashed border-border-strong" />
          {t.goal}
        </span>
      </div>
      <div aria-hidden="true" className="flex items-end gap-2 sm:gap-3.5">
        {shown.map((w) => {
          const live = w.semaine === current;
          return (
            <div key={w.semaine} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span className="text-xs font-bold tabular-nums">{count(w.valides)}</span>
              <div className="relative flex h-32 w-full items-end justify-center sm:h-44">
                {w.objectif !== null && (
                  <span
                    className="absolute inset-x-0 border-t-2 border-dashed border-border-strong"
                    style={{ bottom: `${(w.objectif / max) * 100}%` }}
                  />
                )}
                <span
                  className={`w-3/5 rounded-t-lg rounded-b-sm ${
                    live ? "border-2 border-dashed border-primary bg-primary-soft" : "bg-primary"
                  }`}
                  style={{ height: `${Math.max(2, (w.valides / max) * 100)}%` }}
                />
              </div>
              {/* Téléphone : le jour au-dessus du mois, sinon huit dates élargissent la page ; même
                  hauteur pour toutes, sinon les barres ne partent pas de la même ligne. */}
              <span className="text-center text-[0.6875rem] leading-tight text-muted-foreground max-sm:h-7 sm:whitespace-nowrap">
                {launchDayMonth(w.semaine)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="sr-only">
        <table>
          <caption>{t.weeksCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{t.week}</th>
              <th scope="col">{t.validated}</th>
              <th scope="col">{t.goal}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((w) => (
              <tr key={w.semaine}>
                <th scope="row">{launchDayMonth(w.semaine)}</th>
                <td>{count(w.valides)}</td>
                <td>{w.objectif === null ? "" : count(w.objectif)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[0.8125rem] text-muted-foreground">
        {t.weeksNote(
          settings.semaines_demarrage,
          settings.rythme_demarrage,
          settings.rythme_semaine,
        )}
      </p>
    </Card>
  );
}

function TeamGoal({ pace }: { pace: CommercialPace }) {
  const s = pace.settings;
  const goal = s.objectif_valides;
  if (!goal) return null;
  const done = pace.equipe.valides;
  const expected = pacePlanToday(s, pace.today);
  const needed = paceNeededPerWeek(s, done, pace.today);
  const tt = t.team;
  return (
    <Card className="flex flex-col gap-3.5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-[0.9375rem] font-semibold text-label">{tt.label}</p>
          <p className="flex flex-wrap items-baseline gap-2">
            <span className="font-display text-[2.5rem] leading-none font-bold tracking-tight sm:text-5xl">
              {count(done)}
            </span>
            <span className="text-[0.9375rem] text-muted-foreground">
              {tt.count(goal, s.fin ? launchDayMonth(s.fin) : null)}
            </span>
          </p>
        </div>
        <RealObject name="coupe" className="size-20 sm:size-24" />
      </div>
      <TapeBar
        large
        percent={(done / goal) * 100}
        mark={expected !== null && expected > 0 && expected < goal ? (expected / goal) * 100 : null}
      />
      <p className="text-sm leading-relaxed text-label">
        {done >= goal
          ? tt.done
          : [
              expected !== null && expected > 0 ? tt.expected(expected) : null,
              needed ? tt.needed(needed) : null,
            ]
              .filter(Boolean)
              .join(" ")}
      </p>
    </Card>
  );
}

function Ranking({ rows }: { rows: NonNullable<CommercialPace["classement"]> }) {
  const r = t.ranking;
  const ranking = paceRanking(rows);
  return (
    <Card className="flex flex-col gap-1.5 !p-4 sm:!p-5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="font-display text-lg font-bold tracking-tight">{r.title}</h2>
        <span className="text-right text-xs text-muted-foreground">{r.lead}</span>
      </div>
      <ol className="flex flex-col">
        {ranking.map((row) => (
          <li
            key={`${row.rang}-${row.nom}`}
            className={`flex items-center gap-3 rounded-input px-3 py-2.5 ${row.moi ? "bg-primary-soft" : ""}`}
          >
            <span
              className={`w-5 text-center font-bold tabular-nums ${
                row.rang === 1 ? "text-warning" : "text-muted-foreground"
              }`}
            >
              {row.rang}
            </span>
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-[0.6875rem] font-bold text-white"
            >
              {row.nom
                .split(" ")
                .map((p) => p[0])
                .join("")
                .replace(".", "")}
            </span>
            <span className={`flex-1 text-[0.9375rem] ${row.moi ? "font-bold" : ""}`}>
              {row.nom}
              {row.moi && ` ${r.you}`}
            </span>
            <span className="font-display font-bold tabular-nums">
              {row.moyenne.toLocaleString("fr-FR")}
            </span>
            <span className="w-14 text-xs text-muted-foreground sm:w-20">
              <span className="sm:hidden">{r.perWeekShort}</span>
              <span className="hidden sm:inline">{r.perWeek}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
