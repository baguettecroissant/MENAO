"use client";

import {
  parisDayMinutes,
  parisLocalToDate,
  skyMoment,
  sireneDisplayName,
  type TourOutcome,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ListOrdered,
  LoaderCircle,
  MessageSquare,
  Mic,
  Navigation,
  Phone,
  Plus,
  Send,
  Smartphone,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { TourMap } from "@/components/commercial/field/tour-map";
import { ReportPanel } from "@/components/commercial/prospect-copilot";
import { facadeOf } from "@/components/commercial/street/facades";
import { RideStreet } from "@/components/commercial/street/street";
import { PageLoading } from "@/components/page-loading";
import { fr } from "@/i18n/fr";
import { closeTour, launchTour } from "@/lib/commercial/agenda-actions";
import { facadeTrade } from "@/lib/commercial/agenda-data";
import { COMMERCIAL_KEY, commercialQuery } from "@/lib/commercial/queries";
import type { Visit } from "@/lib/commercial/views/planning";
import { formatPhone, parisInputValues } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { useActs } from "../acts";
import { useAdvisor } from "../advisor";
import { useVisits } from "../changes";
import { Head, Obj, Overlay, Page, Sheet, toast } from "../kit";
import { ObjectionSheet } from "../objection-sheet";
import { dayName, hourOf, personOfVisit, sentence, useApple, wayTo } from "../people";
import { bookletOf, OutcomeChoices, useSheets } from "../sheets";
import { useOpen } from "../use-open";
import { Closed } from "./home-screen";

const t = fr.advisor.ride;
const HOME = "/commercial/journee";

/**
 * « En tournée » (F-514) : un arrêt à la fois, en plein écran. Le scooter roule d'un garage au
 * suivant ; une inscription lève le rideau. Chaque réponse range la relance toute seule.
 */
export function RideScreen() {
  const { data: view } = useQuery({
    ...commercialQuery("en-tournee"),
    refetchOnWindowFocus: false,
  });
  const visits = useVisits(view?.visits);
  const { sheet, open } = useSheets();
  if (!view) return <PageLoading />;
  if (!view.active) return <Closed commercial={view.commercial} />;
  if (visits.length === 0) {
    return (
      <Page>
        <Head title={t.emptyTitle} />
        <div className="card pad grp">
          <Obj name="carte_routiere" className="obj big" />
          <p className="muted">{t.emptyText}</p>
          <button type="button" className="btn p big" onClick={() => open({ kind: "tour" })}>
            {fr.advisor.planning.prepare}
          </button>
          <button
            type="button"
            className="btn w"
            onClick={() => open({ kind: "meeting", draft: {} })}
          >
            {fr.advisor.planning.add}
          </button>
        </div>
        {sheet}
      </Page>
    );
  }
  return (
    <Ride visits={visits} tour={view.tour} link={view.link} now={view.now} today={view.today} />
  );
}

function Ride({
  visits,
  tour,
  link,
  now,
  today,
}: {
  visits: Visit[];
  tour: { id: string; planned: boolean } | null;
  link: string | null;
  now: string;
  today: string;
}) {
  const acts = useActs();
  const go = useOpen();
  const apple = useApple();
  const { demo } = useAdvisor();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(() => {
    const next = visits.findIndex((v) => !v.outcome);
    return next < 0 ? visits.length : next;
  });
  const [editing, setEditing] = useState(false);
  const [panel, setPanel] = useState<"list" | "note" | "objection" | null>(null);
  const [ending, setEnding] = useState(false);
  const launched = useRef(!tour?.planned);
  const scroller = useRef<HTMLElement>(null);
  const moment = skyMoment(new Date(now));

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [index]);
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  const visit = visits[index] ?? null;
  const shops = visits.map((v) => ({
    id: v.key,
    facade: facadeOf(facadeTrade({ trade: v.trade, ape_code: v.apeCode })),
    lift: v.outcome === "inscrit" ? 1 : 0,
    name: sireneDisplayName(v.name),
  }));

  function goTo(i: number) {
    setIndex(Math.max(0, Math.min(visits.length, i)));
    setEditing(false);
    setPanel(null);
  }
  const quit = () => go(HOME);

  /** Une tournée préparée à l'avance commence avec la première réponse. */
  async function begin() {
    if (!tour || launched.current) return { ok: true } as const;
    const started = await launchTour(tour.id);
    if (started.ok) launched.current = true;
    return started;
  }

  function answer(v: Visit, outcome: TourOutcome, at: string | null = null) {
    setEditing(false);
    void acts
      .outcome(v, personOfVisit(v), outcome, at, v.source === "arret" ? begin : undefined)
      .then((ok) => {
        if (!ok) setIndex(visits.findIndex((x) => x.key === v.key));
      });
  }

  async function finish() {
    if (tour && !demo && launched.current) {
      setEnding(true);
      const done = await reachServer(closeTour(tour.id));
      setEnding(false);
      if (!done.ok) return toast(done.error, { error: true });
      await queryClient.invalidateQueries({ queryKey: COMMERCIAL_KEY });
    }
    quit();
  }

  // ------------------------------------------------------------------ Fin : le bilan
  if (!visit) {
    const seen = visits.filter((v) => v.outcome && v.outcome !== "absent").length;
    const signed = visits.filter((v) => v.outcome === "inscrit").length;
    return (
      <Overlay>
        <section className="pros" aria-label={t.doneTitle} ref={scroller}>
          <div className="top">
            <b>{t.doneTitle}</b>
            <button type="button" className="rnd" aria-label={t.quit} onClick={quit}>
              <X aria-hidden="true" className="i" />
            </button>
          </div>
          <RideStreet shops={shops} at={visits.length - 1} moment={moment} />
          <div className="sheet">
            <h2>{t.doneCount(seen, signed)}</h2>
            <p className="muted">{t.doneHint}</p>
            <div className="card">
              {visits.map((v, i) => (
                <button key={v.key} type="button" className="row" onClick={() => goTo(i)}>
                  <span className="t">
                    <b>{sireneDisplayName(v.name)}</b>
                  </span>
                  <span className={`tag ${v.outcome === "inscrit" ? "g" : v.outcome ? "b" : ""}`}>
                    {v.outcome ? t.outcomes[v.outcome] : t.passed}
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn p big"
              disabled={ending}
              onClick={() => void finish()}
            >
              {ending && <LoaderCircle aria-hidden="true" className="i animate-spin" />}
              {t.home}
            </button>
          </div>
        </section>
      </Overlay>
    );
  }

  // ------------------------------------------------------------------ Un arrêt
  const person = personOfVisit(visit);
  const outcome = editing ? null : visit.outcome;
  const nextOpen = visits.findIndex((v, i) => i > index && !v.outcome);
  const after = nextOpen < 0 ? visits.length : nextOpen;
  const way = wayTo(visit, apple);
  const points = visits.flatMap((v) =>
    v.lat !== null && v.lng !== null ? [{ lat: v.lat, lng: v.lng }] : [],
  );
  const recall = visit.nextAt ? dayName(parisDayMinutes(visit.nextAt).day, today) : "";
  const staff = visit.staff ? fr.commercialProspects.detail.staffBands[visit.staff] : null;

  return (
    <Overlay>
      <section className="pros" aria-label={t.label} ref={scroller}>
        <div className="top">
          <b>
            {t.stop(index + 1, visits.length)}
            <span>{sireneDisplayName(visit.city)}</span>
          </b>
          <button
            type="button"
            className="rnd"
            aria-label={t.list}
            onClick={() => setPanel("list")}
          >
            <ListOrdered aria-hidden="true" className="i" />
          </button>
          <button type="button" className="rnd" aria-label={t.quit} onClick={quit}>
            <X aria-hidden="true" className="i" />
          </button>
        </div>
        <RideStreet shops={shops} at={index} moment={moment} />
        <div className="sheet" aria-live="polite">
          {outcome ? (
            <>
              <h2>
                {outcome === "inscrit"
                  ? t.signed(person.contact ?? person.name)
                  : t.outcomes[outcome]}
              </h2>
              <p className="muted">
                {outcome === "inscrit" || outcome === "pas_interesse"
                  ? t.after[outcome]
                  : t.after[outcome](recall)}
              </p>
              {outcome === "inscrit" && (
                <Link
                  href={
                    `/commercial/inscrire${visit.prospectId ? `?prospect=${visit.prospectId}` : ""}` as AnyRoute
                  }
                  className="btn big"
                >
                  <Plus aria-hidden="true" className="i" />
                  {t.sendLink}
                </Link>
              )}
              {outcome === "interesse" && (
                <Link href={bookletOf(person) as AnyRoute} className="btn big">
                  <Send aria-hidden="true" className="i" />
                  {t.sendBooklet}
                </Link>
              )}
              {["a_rappeler", "absent", "interesse"].includes(outcome) && visit.nextAt && (
                <label className="field">
                  <span className="lb">{t.recallAt}</span>
                  <input
                    type="datetime-local"
                    defaultValue={(() => {
                      const { date, time } = parisInputValues(visit.nextAt);
                      return `${date}T${time}`;
                    })()}
                    key={visit.nextAt}
                    onBlur={(e) => {
                      const [date, time] = e.target.value.split("T");
                      if (!date || !time) return;
                      const at = parisLocalToDate(date, time.slice(0, 5)).toISOString();
                      if (visit.nextAt && Date.parse(at) !== Date.parse(visit.nextAt)) {
                        answer(visit, outcome, at);
                      }
                    }}
                  />
                </label>
              )}
              {visit.prospectId && (
                <button type="button" className="btn w" onClick={() => setPanel("note")}>
                  <Mic aria-hidden="true" className="i" />
                  {t.dictate}
                </button>
              )}
              <button type="button" className="btn p big" onClick={() => goTo(after)}>
                {after < visits.length ? t.next(sireneDisplayName(visits[after]?.name)) : t.finish}
              </button>
              <button type="button" className="lnk" onClick={() => setEditing(true)}>
                {t.fix}
              </button>
            </>
          ) : (
            <>
              <div>
                <span className="muted">
                  {sentence(visit.at ? hourOf(visit.at) : null, visit.address)}
                </span>
                <h2>{person.name}</h2>
                <p className="muted">
                  {sentence(
                    person.contact,
                    person.about,
                    visit.created ? fr.commercialField.stop.created(visit.created) : null,
                    staff,
                  )}
                </p>
              </div>
              <div className="g2">
                {visit.phone ? (
                  <a href={`tel:${visit.phone}`} className="btn w tel">
                    <Phone aria-hidden="true" className="i" />
                    {formatPhone(visit.phone)}
                  </a>
                ) : (
                  <Link
                    href={`/commercial/prospects/${visit.prospectId ?? ""}` as AnyRoute}
                    className="btn w"
                  >
                    {fr.advisor.planning.detail.file}
                  </Link>
                )}
                {way && (
                  <a href={way} target="_blank" rel="noreferrer" className="btn w">
                    <Navigation aria-hidden="true" className="i" />
                    {t.go}
                  </a>
                )}
              </div>
              {visit.note && (
                <p className="card pad">
                  {visit.source === "arret" && <b className="lead-in">{t.hook}</b>}
                  {visit.note}
                </p>
              )}
              {!visit.note && visit.prospectId && (
                <Link
                  href={`/commercial/prospects/${visit.prospectId}` as AnyRoute}
                  className="lnk"
                >
                  {fr.commercialField.stop.prepare}
                </Link>
              )}
              <b className="ask">{t.how}</b>
              <OutcomeChoices onPick={(o) => answer(visit, o)} />
              <div className="nav2">
                {index > 0 ? (
                  <button type="button" className="lnk" onClick={() => goTo(index - 1)}>
                    <ChevronLeft aria-hidden="true" className="i" />
                    {t.previous}
                  </button>
                ) : (
                  <span />
                )}
                <button type="button" className="lnk" onClick={() => goTo(index + 1)}>
                  {t.skip}
                </button>
              </div>
            </>
          )}
        </div>
        <div className="low">
          <button type="button" className="btn w" onClick={() => setPanel("objection")}>
            <MessageSquare aria-hidden="true" className="i" />
            {t.objection}
          </button>
          <Link href={"/commercial/montrer" as AnyRoute} className="btn w">
            <Smartphone aria-hidden="true" className="i" />
            {t.show}
          </Link>
        </div>
      </section>
      {panel === "objection" && <ObjectionSheet link={link} onClose={() => setPanel(null)} />}
      {panel === "note" && visit.prospectId && (
        <Sheet title={t.dictate} onClose={() => setPanel(null)}>
          <p className="muted">{t.dictateHint}</p>
          <ReportPanel prospectId={visit.prospectId} phone={visit.phone} link={link ?? ""} />
        </Sheet>
      )}
      {panel === "list" && (
        <Sheet title={t.list} wide onClose={() => setPanel(null)}>
          {points.length > 0 && (
            <TourMap
              stops={points}
              current={index}
              done={visits.map((v) => v.outcome !== null)}
              height="h-56"
            />
          )}
          <ol className="card">
            {visits.map((v, i) => (
              <li key={v.key}>
                <button
                  type="button"
                  className="row"
                  aria-current={i === index ? "step" : undefined}
                  onClick={() => goTo(i)}
                >
                  <b className="n">{i + 1}</b>
                  <span className="t">
                    <b>{sireneDisplayName(v.name)}</b>
                    <span>{sentence(v.at ? hourOf(v.at) : null, sireneDisplayName(v.city))}</span>
                  </span>
                  {v.outcome && (
                    <span className={`tag ${v.outcome === "inscrit" ? "g" : "b"}`}>
                      {t.outcomes[v.outcome]}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn w" onClick={() => goTo(visits.length)}>
            {t.finish}
          </button>
        </Sheet>
      )}
    </Overlay>
  );
}
