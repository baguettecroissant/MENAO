"use client";

import { addDays, skyMoment, paceWeek } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { useState } from "react";
import { TipsFeedback } from "@/components/commercial/coach/tips-feedback";
import { GoalStreet } from "@/components/commercial/street/street";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import { formatDayMonth, formatDayMonthShort } from "@/lib/format";
import { frenchSpacing } from "@/lib/site/typography";
import { useWonBonus } from "../changes";
import { Ava, H2, Head, Meter, ObjRow, Page } from "../kit";
import { capital } from "../people";
import { RateCard } from "../rate-card";

const t = fr.advisor.results;
const w = fr.commercialCoach.week;

/** « Mes résultats » (F-514) : la semaine, le taux de réussite, l'équipe, le secteur. */
export function ResultsScreen() {
  const { data: view } = useQuery(commercialQuery("resultats"));
  const won = useWonBonus();
  const [all, setAll] = useState(false);
  if (!view) return <PageLoading />;
  if (view.kind !== "ok") {
    return (
      <Page>
        <Head title={t.title} />
        <Alert tone={view.kind === "missing" ? "info" : "error"}>
          {view.kind === "missing" ? fr.commercialSpace.missing : fr.commercialSpace.suspended}
        </Alert>
      </Page>
    );
  }
  const { pace, score, review, tips, coverage, month } = view;
  const week = pace ? paceWeek(pace.me.weeks, pace.today) : null;
  const done = (week?.valides ?? 0) + won;
  const weeks = (pace?.me.weeks ?? [])
    .filter((x) => x.objectif !== null || x.valides > 0)
    .slice(-6)
    .map((x) => (x.semaine === week?.semaine ? { ...x, valides: done } : x));
  const top = Math.max(1, ...weeks.map((x) => x.valides));
  const team = (pace?.equipe_semaine ?? [])
    .map((m) => (m.moi ? { ...m, valides: m.valides + won } : m))
    .sort((a, b) => b.valides - a.valides || a.nom.localeCompare(b.nom, "fr"));
  const trades = all ? coverage : coverage.slice(0, 5);
  const [first, second] = coverage.filter((c) => c.missing > 0);

  return (
    <Page>
      <Head title={t.title} small={t.small} />
      <div className="goal">
        <GoalStreet
          done={done}
          target={week?.objectif ?? null}
          moment={skyMoment(new Date(view.now))}
        />
        <span className="leg">
          <span>
            <b>{week?.objectif ? t.week(done, week.objectif) : t.weekNoGoal(done)}</b>
            {month && <span>{t.month(month.done + won, month.target)}</span>}
            {pace && pace.me.en_verification > 0 && (
              <span>{t.checking(pace.me.en_verification)}</span>
            )}
          </span>
        </span>
      </div>
      <div className="cols even">
        <div>
          {score && (
            <section className="grp">
              <H2>{t.rate}</H2>
              <RateCard now={score.now} before={score.before} />
            </section>
          )}
          {weeks.length > 1 && (
            <section className="grp">
              <H2>{t.weeks}</H2>
              <div className="card pad">
                <div className="bars">
                  {weeks.map((x) => (
                    <div
                      key={x.semaine}
                      data-now={x.semaine === week?.semaine ? "" : undefined}
                      style={{ "--v": (x.valides / top) * 7 } as CSSProperties}
                    >
                      <b>{x.valides}</b>
                      <i />
                      {x.semaine === week?.semaine ? t.thisWeek : formatDayMonthShort(x.semaine)}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
          {review && (
            <section className="grp">
              <H2>{w.reviewTitle}</H2>
              <div className="card pad grp">
                <p className="muted">
                  {w.reviewRange(
                    formatDayMonth(addDays(review.weekStart, -7)),
                    formatDayMonth(addDays(review.weekStart, -1)),
                  )}
                </p>
                <dl className="g3-s">
                  {(["visites", "inscrits", "valides"] as const).map((key) => (
                    <div key={key}>
                      <dd className="big-n">{review.stats[key] ?? 0}</dd>
                      <dt className="muted">{w.stats[key]}</dt>
                    </div>
                  ))}
                </dl>
                {tips.length === 0 ? (
                  <p>{w.noTips}</p>
                ) : (
                  <>
                    <ol className="tips">
                      {tips.map((tip, i) => (
                        <li key={i}>
                          <b>{tip.title}</b>
                          <p>{frenchSpacing(tip.text)}</p>
                          <p className="muted">{tip.source}</p>
                        </li>
                      ))}
                    </ol>
                    <TipsFeedback given={review.feedback} />
                  </>
                )}
              </div>
            </section>
          )}
        </div>
        <div>
          {team.length > 0 && (
            <section className="grp">
              <H2>{t.team}</H2>
              <div className="card">
                {team.map((m, i) => (
                  <div key={`${m.nom}-${i}`} className={`rank ${m.moi ? "me" : ""}`}>
                    <span className="p">{team.findIndex((x) => x.valides === m.valides) + 1}</span>
                    <Ava name={m.nom} />
                    <span>
                      <b>{m.nom}</b>
                      {m.moi && <small>{t.you}</small>}
                    </span>
                    <span className="v">
                      {m.valides}
                      {m.objectif !== null && <small>{t.of(m.objectif)}</small>}
                    </span>
                  </div>
                ))}
              </div>
              {pace?.settings.objectif_valides ? (
                <>
                  <Meter percent={(pace.equipe.valides / pace.settings.objectif_valides) * 100} />
                  <p className="muted">
                    {t.teamTotal(pace.equipe.valides, pace.settings.objectif_valides)}
                  </p>
                </>
              ) : null}
            </section>
          )}
          {coverage.length > 0 && (
            <section className="grp">
              <H2>{t.zone}</H2>
              <div className="card pad grp cover">
                {trades.map((c) => (
                  <div key={c.trade}>
                    <span>
                      <b>{capital(fr.advisor.trades[c.trade] ?? c.trade)}</b>
                      <span className="muted">{t.coverage(c.done, c.target)}</span>
                    </span>
                    <Meter
                      percent={(c.done / c.target) * 100}
                      color={c.done / c.target < 0.35 ? "#f0961f" : undefined}
                    />
                  </div>
                ))}
                {first && (
                  <p className="muted">
                    {t.missing(
                      capital(fr.advisor.trades[first.trade] ?? first.trade),
                      second ? (fr.advisor.trades[second.trade] ?? second.trade) : null,
                    )}
                  </p>
                )}
                {coverage.length > 5 && (
                  <button type="button" className="lnk" onClick={() => setAll(!all)}>
                    {all ? t.lessTrades : t.allTrades}
                  </button>
                )}
              </div>
            </section>
          )}
          <div className="card">
            <ObjRow
              object="plume"
              title={fr.advisor.guestbook.title}
              text={t.book(view.words)}
              href="/commercial/livre-dor"
            />
            {view.challenge && (
              <ObjRow object="cible" title={t.challenge} href="/commercial/defi" />
            )}
            <ObjRow
              object="megaphone"
              title={t.ambassadors}
              text={t.ambassadorsHint}
              href="/commercial/ambassadeurs"
            />
          </div>
        </div>
      </div>
    </Page>
  );
}
