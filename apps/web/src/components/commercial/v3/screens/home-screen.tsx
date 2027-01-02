"use client";

import { skyMoment, sireneDisplayName } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Navigation } from "lucide-react";
import Link from "next/link";
import { GoalStreet } from "@/components/commercial/street/street";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import { formatDayFull, formatEuros } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useAgenda, useWonBonus } from "../changes";
import { EntryRow, entrySub } from "../entry-row";
import { H2, Head, ObjRow, Page } from "../kit";
import { entryName, hourOf, sentence } from "../people";
import { useSheets } from "../sheets";
import { SignupButton } from "../signup-button";
import { TodoList } from "../todo-list";

const t = fr.advisor;

/** La rue de la semaine : un garage allumé par artisan validé. */
export function WeekGoal({
  done,
  target,
  now,
  href,
}: {
  done: number;
  target: number | null;
  now: string;
  href: string;
}) {
  const reached = target !== null && done >= target;
  return (
    <Link href={href as AnyRoute} className="goal slim">
      <GoalStreet done={done} target={target} moment={skyMoment(new Date(now))} slim />
      <span className="leg">
        <span>
          <b>
            {reached
              ? t.street.reached
              : target
                ? t.street.goal(done, target)
                : t.street.noGoal(done)}
          </b>
          <span>
            {reached
              ? t.street.reachedHint
              : target
                ? t.street.left(target - done)
                : t.street.noGoalHint}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="i" />
      </span>
    </Link>
  );
}

/** Conseiller sans fiche ou suspendu : le même message sur tous les écrans. */
export function Closed({ commercial }: { commercial: boolean }) {
  return (
    <Page>
      <Alert tone={commercial ? "error" : "info"}>
        {commercial ? fr.commercialSpace.suspended : fr.commercialSpace.missing}
      </Alert>
    </Page>
  );
}

/** Accueil (F-514) : la semaine, « À faire », le prochain rendez-vous. Rien d'autre à chercher. */
export function HomeScreen() {
  const { data: view } = useQuery(commercialQuery("journee"));
  const entries = useAgenda(view?.entries);
  const won = useWonBonus();
  const { sheet, open } = useSheets();
  if (!view) return <PageLoading />;
  if (!view.active) return <Closed commercial={view.commercial} />;

  const left = entries.filter((e) => e.status !== "fait");
  const next = left[0] ?? null;
  const visits = left.some((e) => e.kind === "rdv" || e.kind === "tournee");
  const { money, start } = view;

  return (
    <Page>
      <Head title={t.home.greeting(view.advisor)} small={formatDayFull(view.now)} tools />
      <WeekGoal
        done={(view.week?.done ?? 0) + won}
        target={view.week?.target ?? null}
        now={view.now}
        href="/commercial/resultats"
      />
      <div className="cols">
        <div>
          <TodoList base={view.todo} today={view.today} open={open} />
          {(money || view.hot > 0 || view.unread || start) && (
            <div className="card">
              {view.hot > 0 && (
                <ObjRow
                  object="combine"
                  title={t.home.hot(view.hot)}
                  text={t.home.hotHint}
                  href="/commercial/contacts-chauds"
                />
              )}
              {money && (
                <ObjRow
                  object="recu"
                  title={t.todo.money.title(formatEuros(money.amountCents))}
                  text={
                    money.kind === "infos"
                      ? fr.commercialField.home.todo.moneyMissing(
                          money.missing
                            .map((m) => fr.commercialProspects.day.todo.missing[m])
                            .join(fr.commercialProspects.day.todo.and),
                        )
                      : fr.commercialField.home.todo.moneyInvoice
                  }
                  href={
                    money.kind === "facture"
                      ? `/commercial/resultats/releve/${money.statementId}`
                      : money.missing.includes("rib")
                        ? "/commercial/demarrer#rib"
                        : "/commercial/facturation"
                  }
                />
              )}
              {view.unread && (
                <ObjRow
                  object="megaphone"
                  title={view.unread.title}
                  text={t.tools.newsUnread}
                  href="/commercial/annonces"
                />
              )}
              {start && (
                <ObjRow
                  object="carnet"
                  title={t.home.start(start.done, start.total)}
                  text={start.next ? t.home.startNext(start.next) : undefined}
                  href="/commercial/demarrer"
                />
              )}
            </div>
          )}
        </div>
        <div>
          <section className="grp">
            <H2 right={<Link href={"/commercial/planning" as AnyRoute}>{t.home.myWeek}</Link>}>
              {t.home.next}
            </H2>
            {next ? (
              <div className="card pad grp">
                <button
                  type="button"
                  className="nx"
                  onClick={() => open({ kind: "entry", entry: next })}
                >
                  <span className="muted">{sentence(hourOf(next.starts_at), entrySub(next))}</span>
                  <b>{entryName(next)}</b>
                </button>
                {next.note && <p className="muted clamp">{next.note}</p>}
                {visits && (
                  <Link href={"/commercial/en-tournee" as AnyRoute} className="btn p big full">
                    <Navigation aria-hidden="true" className="i" />
                    {view.running || entries.some((e) => e.outcome) ? t.home.resume : t.home.ride}
                  </Link>
                )}
              </div>
            ) : (
              <div className="card pad grp">
                <p className="muted">{entries.length > 0 ? t.home.dayDone : t.home.dayFree}</p>
                {view.running ? (
                  <Link href={"/commercial/en-tournee" as AnyRoute} className="btn p big full">
                    <Navigation aria-hidden="true" className="i" />
                    {t.home.resume}
                  </Link>
                ) : (
                  entries.length === 0 && (
                    <button
                      type="button"
                      className="btn big full"
                      onClick={() => open({ kind: "tour" })}
                    >
                      {t.home.prepare}
                    </button>
                  )
                )}
              </div>
            )}
          </section>
          {left.length > 1 && (
            <section className="only-d grp col-d">
              <H2>{t.home.later}</H2>
              <div className="card">
                {left.slice(1).map((e) => (
                  <EntryRow
                    key={e.id}
                    entry={e}
                    onOpen={(entry) => open({ kind: "entry", entry })}
                  />
                ))}
              </div>
            </section>
          )}
          {view.newWords.length > 0 && (
            <div className="card">
              <ObjRow
                object="plume"
                title={t.home.newWord(view.newWords.length)}
                text={
                  sentence(
                    view.newWords[0]?.author,
                    sireneDisplayName(view.newWords[0]?.company) || null,
                  ) ?? t.guestbook.from
                }
                href="/commercial/livre-dor"
              />
            </div>
          )}
        </div>
      </div>
      <SignupButton />
      {sheet}
    </Page>
  );
}
