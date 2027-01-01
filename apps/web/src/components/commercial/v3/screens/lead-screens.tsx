"use client";

import {
  COMMERCIAL_SECTORS,
  addDays,
  advisorFor,
  coverageCells,
  daysBetween,
  firstToGo,
  formatZoneCodes,
  scoreSteps,
  sectorOfZone,
  sireneDisplayName,
  skyMoment,
  sortTeam,
  type CoverageCell,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Lock, Megaphone, Phone, Send, Trophy } from "lucide-react";
import { useState } from "react";
import { GoalStreet, MiniStreet } from "@/components/commercial/street/street";
import { PageLoading } from "@/components/page-loading";
import { fr } from "@/i18n/fr";
import { leadAnnounce, leadPropose } from "@/lib/commercial/agenda-actions";
import { commercialQuery } from "@/lib/commercial/queries";
import type { CommercialViews } from "@/lib/commercial/views";
import type { TeamLine, TeamMember } from "@/lib/commercial/views/equipe";
import { formatDayMonth } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import { useAdvisor } from "../advisor";
import { BravoSheet, Words } from "../book";
import { Ava, Back, Chip, H2, Head, Meter, Page, Sheet, Tag, toast } from "../kit";
import { capital } from "../people";

const t = fr.advisor.lead;
const TITLES = fr.advisor.todo.titles;

/** Un conseiller, avec ce que l'écran montre de lui. */
type Member = TeamMember & {
  name: string;
  first: string;
  sector: string;
  employee: boolean;
  done: number;
  goal: number | null;
  signups: number | null;
  subscribed: number | null;
};
type Team = Extract<CommercialViews["equipe"], { kind: "ok" }>;

const WEEKDAY = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" });
const weekdayShort = (day: string) =>
  capital(WEEKDAY.format(new Date(`${day}T12:00:00Z`)).replace(".", ""));

const firstOf = (name: string) => name.split(" ")[0] ?? name;

function memberOf(m: TeamMember): Member {
  const week = m.weeks.at(-1);
  const steps = scoreSteps(m.funnel, m.funnel);
  const rateOf = (key: string) => steps.find((s) => s.key === key)?.rate ?? null;
  return {
    ...m,
    name: m.nom,
    first: firstOf(m.nom),
    sector: sectorOfZone(m.zone)?.name ?? formatZoneCodes(m.zone),
    employee: m.emploi === "salarie",
    done: week?.valides ?? 0,
    goal: week?.objectif ?? null,
    signups: rateOf("signups"),
    subscribed: rateOf("subscribed"),
  };
}

const lineTitle = (line: TeamLine) => {
  const name = sireneDisplayName(line.name) || "";
  return line.title ?? TITLES[line.kind as keyof typeof TITLES]?.(name) ?? name;
};

/** L'équipe lue, ou l'écran à montrer à la place. */
function useTeam() {
  const { data: view } = useQuery(commercialQuery("equipe"));
  if (!view) return { team: null, members: [], instead: <PageLoading /> };
  if (view.kind !== "ok") {
    return {
      team: null,
      members: [],
      instead: (
        <Page>
          <Back href="/commercial/journee" />
          <Head title={t.title} />
          <p className="card pad">
            {view.kind === "closed" ? t.notLead : fr.advisor.errors.unavailable}
          </p>
        </Page>
      ),
    };
  }
  return { team: view as Team, members: view.members.map(memberOf), instead: null };
}

/** Dans la démo, le retour ramène chez le conseiller. */
function DemoBack() {
  const { lead } = useAdvisor();
  return lead ? null : <Back href="/commercial/moi" label={fr.advisor.me.title} />;
}

const percent = (value: number | null) => (value === null ? "–" : `${value} %`);

/** Ce qu'il faut savoir d'un conseiller : jamais d'horaire ni de position pour un indépendant. */
function MemberSheet({
  member: m,
  today,
  onBravo,
  onClose,
}: {
  member: Member;
  today: string;
  onBravo: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={m.name} onClose={onClose}>
      <p className="muted">{t.contract(m.sector, m.employee)}</p>
      <dl className="g3-s">
        {(
          [
            [m.goal ? `${m.done}/${m.goal}` : String(m.done), t.figures.week],
            [percent(m.signups), t.figures.signups],
            [percent(m.subscribed), t.figures.subscribed],
          ] as const
        ).map(([value, label]) => (
          <div key={label}>
            <dd className="big-n">{value}</dd>
            <dt className="muted">{label}</dt>
          </div>
        ))}
      </dl>
      <div className="card">
        {m.late.length === 0 ? (
          <div className="row">
            <span aria-hidden="true" className="dot g" />
            <span className="t">
              <b>{t.upToDate}</b>
            </span>
          </div>
        ) : (
          m.late.slice(0, 3).map((line, i) => (
            <div key={i} className="row">
              <span aria-hidden="true" className="dot r" />
              <span className="t">
                <b>{lineTitle(line)}</b>
                <span>{t.lateBy(daysBetween(line.due_on, today))}</span>
              </span>
            </div>
          ))
        )}
      </div>
      {!m.employee && <Private text={t.independent} />}
      <div className="g2">
        {m.phone && (
          <a href={`tel:${m.phone}`} className="btn w">
            <Phone aria-hidden="true" className="i" />
            {t.call}
          </a>
        )}
        <button type="button" className="btn p" onClick={onBravo}>
          <Trophy aria-hidden="true" className="i" />
          {t.bravo}
        </button>
      </div>
    </Sheet>
  );
}

const Private = ({ text }: { text: string }) => (
  <p className="muted lock">
    <Lock aria-hidden="true" className="i" />
    <span>{text}</span>
  </p>
);

/** Une annonce à toute l'équipe : elle s'ajoute à celles de MENAO. */
function AnnounceSheet({ onClose }: { onClose: () => void }) {
  const { demo } = useAdvisor();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const ready = title.trim().length >= 3 && body.trim().length >= 3;
  async function send() {
    if (!demo) {
      setPending(true);
      const done = await reachServer(leadAnnounce(title.trim(), body.trim()));
      setPending(false);
      if (!done.ok) return toast(done.error, { error: true });
    }
    onClose();
    toast(t.announced);
  }
  return (
    <Sheet title={t.announceTitle} onClose={onClose}>
      <label className="field">
        <input
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t.announceHead}
          aria-label={t.announceHead}
        />
      </label>
      <label className="field area">
        <textarea
          rows={5}
          value={body}
          maxLength={1500}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t.announceBody}
          aria-label={t.announceBody}
        />
      </label>
      <button
        type="button"
        className="btn p big"
        disabled={!ready || pending}
        onClick={() => void send()}
      >
        <Send aria-hidden="true" className="i" />
        {t.announceSend}
      </button>
    </Sheet>
  );
}

type Opened =
  { kind: "member"; id: string } | { kind: "bravo"; id?: string } | { kind: "announce" };

/** Les feuilles du responsable, et de quoi les ouvrir. */
function useLeadSheets(members: Member[], today: string) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const close = () => setOpened(null);
  const member =
    opened?.kind === "member" ? (members.find((m) => m.id === opened.id) ?? null) : null;
  const sheet =
    opened?.kind === "bravo" ? (
      <BravoSheet
        members={members.map((m) => ({ id: m.id, name: m.name, firstName: m.first }))}
        first={opened.id}
        onClose={close}
      />
    ) : opened?.kind === "announce" ? (
      <AnnounceSheet onClose={close} />
    ) : member ? (
      <MemberSheet
        member={member}
        today={today}
        onBravo={() => setOpened({ kind: "bravo", id: member.id })}
        onClose={close}
      />
    ) : null;
  return { sheet, open: setOpened };
}

/** « Mon équipe » : une rue pour tous, qui aider ce matin, et un mot à dire. */
export function LeadTeamScreen() {
  const { team, members, instead } = useTeam();
  const today = team?.today ?? "";
  const { sheet, open } = useLeadSheets(members, today);
  if (!team) return instead;
  const moment = skyMoment(new Date(team.now));
  const done = members.reduce((sum, m) => sum + m.done, 0);
  const target = members.reduce((sum, m) => sum + (m.goal ?? 0), 0) || null;
  const sorted = sortTeam(members.map((m) => ({ ...m, late: m.late.length, lines: m.late })));
  const late = sorted.reduce((sum, m) => sum + m.late, 0);

  const morning = [
    ...sorted
      .filter((m) => m.late > 0)
      .map((m) => ({
        id: m.id,
        tone: "r",
        title: t.lateOf(m.first, m.late),
        text: t.oldest(Math.max(...m.lines.map((l) => daysBetween(l.due_on, today)))),
      })),
    ...members.flatMap((m) =>
      m.today
        .filter((line) => line.kind === "fin_essai" || line.kind === "bloque")
        .slice(0, 1)
        .map((line) => ({
          id: m.id,
          tone: "o",
          title: t.dueToday(m.first, sireneDisplayName(line.name) || lineTitle(line)),
          text: line.title ?? lineTitle(line),
        })),
    ),
  ].slice(0, 5);

  return (
    <Page>
      <DemoBack />
      <Head title={t.title} />
      <div className="goal">
        <GoalStreet done={done} target={target} moment={moment} />
        <span className="leg">
          <span>
            <b>{target ? t.week(done, target) : t.weekNoGoal(done)}</b>
            <span>{t.weekHint}</span>
          </span>
        </span>
      </div>
      {members.length === 0 ? (
        <p className="card pad">{t.teamEmpty}</p>
      ) : (
        <div className="cols">
          <section className="grp">
            <H2 right={<span className="muted">{t.late(late)}</span>}>{t.members}</H2>
            <div className="card">
              {sorted.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="pers"
                  onClick={() => open({ kind: "member", id: m.id })}
                >
                  <Ava name={m.name} />
                  <span className="t">
                    <b>{m.name}</b>
                    {m.sector && <span>{m.sector}</span>}
                  </span>
                  <Tag tone={m.late ? "r" : "g"}>{m.late ? t.lateTag(m.late) : t.fine}</Tag>
                  <MiniStreet
                    done={m.done}
                    target={m.goal ?? 7}
                    moment={moment}
                    label={m.goal ? t.garages(m.done, m.goal) : t.artisansWeek(m.done)}
                  />
                </button>
              ))}
            </div>
          </section>
          <div>
            <section className="grp">
              <H2>{t.morning}</H2>
              {morning.length === 0 ? (
                <p className="card pad">{t.morningEmpty}</p>
              ) : (
                <div className="card">
                  {morning.map((line, i) => (
                    <button
                      key={i}
                      type="button"
                      className="row"
                      onClick={() => open({ kind: "member", id: line.id })}
                    >
                      <span aria-hidden="true" className={`dot ${line.tone}`} />
                      <span className="t">
                        <b>{line.title}</b>
                        <span>{line.text}</span>
                      </span>
                      <ChevronRight aria-hidden="true" className="i" />
                    </button>
                  ))}
                </div>
              )}
            </section>
            <section className="grp">
              <H2>{t.word}</H2>
              <div className="g2">
                <button type="button" className="btn w" onClick={() => open({ kind: "bravo" })}>
                  <Trophy aria-hidden="true" className="i" />
                  {t.bravo}
                </button>
                <button type="button" className="btn w" onClick={() => open({ kind: "announce" })}>
                  <Megaphone aria-hidden="true" className="i" />
                  {t.announce}
                </button>
              </div>
            </section>
          </div>
        </div>
      )}
      {sheet}
    </Page>
  );
}

const COUNTS = { rdv: t.visits, appel: t.calls, tournee: t.tours } as const;

/** La semaine des salariés, en nombres ; les indépendants ne montrent que leurs résultats. */
export function LeadPlanningScreen() {
  const { team, members, instead } = useTeam();
  const { sheet, open } = useLeadSheets(members, team?.today ?? "");
  if (!team) return instead;
  const weekday = (new Date(`${team.today}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(team.today, -weekday);
  const days = Array.from({ length: 5 }, (_, i) => addDays(monday, i));
  const employees = members.filter((m) => m.employee);
  const others = members.filter((m) => !m.employee);
  return (
    <Page>
      <DemoBack />
      <Head
        title={t.planning}
        small={fr.advisor.planning.range(
          formatDayMonth(`${monday}T12:00:00Z`),
          formatDayMonth(`${addDays(monday, 6)}T12:00:00Z`),
        )}
      />
      {members.length === 0 && <p className="card pad">{t.teamEmpty}</p>}
      {employees.length > 0 && (
        <section className="grp">
          <H2>{t.employees}</H2>
          {employees.map((m) => (
            <div key={m.id} className="card pad grp">
              <button
                type="button"
                className="who-l"
                onClick={() => open({ kind: "member", id: m.id })}
              >
                <Ava name={m.name} />
                <b>{m.name}</b>
              </button>
              <div className="wk5">
                {days.map((day) => {
                  const items = (m.agenda ?? []).filter((a) => a.day === day);
                  return (
                    <div key={day} data-now={day === team.today ? "" : undefined}>
                      <span>{weekdayShort(day)}</span>
                      {items.map((a) => (
                        <b key={a.kind} data-kind={a.kind}>
                          {COUNTS[a.kind as keyof typeof COUNTS]?.(a.count) ?? a.count}
                        </b>
                      ))}
                      {items.length === 0 && <b data-kind="rien">{t.nothing}</b>}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}
      {others.length > 0 && (
        <section className="grp">
          <H2>{t.independents}</H2>
          <div className="card">
            {others.map((m) => (
              <button
                key={m.id}
                type="button"
                className="row"
                onClick={() => open({ kind: "member", id: m.id })}
              >
                <Ava name={m.name} />
                <span className="t">
                  <b>{m.name}</b>
                  <span>{t.artisansWeek(m.done)}</span>
                </span>
                <ChevronRight aria-hidden="true" className="i" />
              </button>
            ))}
          </div>
          <Private text={t.independentsHint} />
        </section>
      )}
      {sheet}
    </Page>
  );
}

const tradeName = (code: string) => fr.advisor.trades[code] ?? code;

/** Proposer une case vide à un conseiller : une tâche chez lui, qu'il fait quand il veut. */
function ProposeSheet({
  cell,
  members,
  onClose,
}: {
  cell: CoverageCell;
  members: Member[];
  onClose: () => void;
}) {
  const { demo } = useAdvisor();
  const place = COMMERCIAL_SECTORS.find((s) => s.number === cell.sector)?.name ?? "";
  const [to, setTo] = useState(advisorFor(cell.sector, members)?.id ?? members[0]?.id ?? "");
  const [pending, setPending] = useState(false);
  const title = t.proposeTask(tradeName(cell.trade), place);
  const member = members.find((m) => m.id === to);
  async function send() {
    if (!member) return;
    if (!demo) {
      setPending(true);
      const done = await reachServer(
        leadPropose(member.id, title, cell.done ? t.few(cell.done, cell.target) : t.none),
      );
      setPending(false);
      if (!done.ok) return toast(done.error, { error: true });
    }
    onClose();
    toast(t.proposed(member.first));
  }
  return (
    <Sheet title={t.proposeTitle} onClose={onClose}>
      <p>{title}</p>
      <div className="chips wrap">
        {members.map((m) => (
          <Chip key={m.id} on={m.id === to} onClick={() => setTo(m.id)}>
            {m.name}
          </Chip>
        ))}
      </div>
      <button
        type="button"
        className="btn p big"
        disabled={pending || !member}
        onClick={() => void send()}
      >
        <Send aria-hidden="true" className="i" />
        {t.propose(member?.first ?? "")}
      </button>
    </Sheet>
  );
}

/** « La couverture » : les métiers, secteur par secteur, et où aller en premier. */
export function LeadFieldScreen() {
  const { team, members, instead } = useTeam();
  const [chosen, setChosen] = useState<CoverageCell | null>(null);
  if (!team) return instead;
  const cells = coverageCells(team.coverage);
  const trades = [...new Set(cells.map((c) => c.trade))];
  const first = firstToGo(cells);
  return (
    <Page>
      <DemoBack />
      <Head title={t.coverage} small={t.coverageSmall} />
      <div className="tb-w">
        <table className="tb">
          <thead>
            <tr>
              <td />
              {COMMERCIAL_SECTORS.map((s) => (
                <th key={s.number} scope="col">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trades.map((trade) => (
              <tr key={trade}>
                <th scope="row">{capital(tradeName(trade))}</th>
                {cells
                  .filter((c) => c.trade === trade)
                  .map((c) => (
                    <td key={c.sector}>
                      <button
                        type="button"
                        className={`l${c.level}`}
                        disabled={c.missing === 0 || members.length === 0}
                        onClick={() => setChosen(c)}
                      >
                        {c.done}
                        <span className="sr-only">{t.ofTarget(c.target)}</span>
                      </button>
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="grp">
        <H2>{t.firstGo}</H2>
        {first.length === 0 ? (
          <p className="card pad">{t.noNeed}</p>
        ) : (
          <div className="card">
            {first.map((c) => {
              const member = advisorFor(c.sector, members);
              const place = COMMERCIAL_SECTORS.find((s) => s.number === c.sector)?.name ?? "";
              return (
                <div key={`${c.trade}-${c.sector}`} className="row">
                  <span aria-hidden="true" className={`dot ${c.done ? "o" : "r"}`} />
                  <span className="t">
                    <b>{t.tradeAt(capital(tradeName(c.trade)), place)}</b>
                    <span>{c.done ? t.few(c.done, c.target) : t.none}</span>
                  </span>
                  {members.length > 0 && (
                    <button type="button" className="btn w sm" onClick={() => setChosen(c)}>
                      {member ? t.propose(member.first) : t.proposeTitle}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      {chosen && <ProposeSheet cell={chosen} members={members} onClose={() => setChosen(null)} />}
    </Page>
  );
}

/** « Les résultats » : de la visite à l'abonnement, conseiller par conseiller. */
export function LeadResultsScreen() {
  const { team, members, instead } = useTeam();
  const { sheet, open } = useLeadSheets(members, team?.today ?? "");
  if (!team) return instead;
  const sorted = [...members].sort(
    (a, b) => (b.signups ?? -1) - (a.signups ?? -1) || a.name.localeCompare(b.name, "fr"),
  );
  const week = [...members].sort((a, b) => b.done - a.done || a.name.localeCompare(b.name, "fr"));
  return (
    <Page>
      <DemoBack />
      <Head title={t.results} small={t.resultsSmall} />
      {members.length === 0 ? (
        <p className="card pad">{t.teamEmpty}</p>
      ) : (
        <div className="cols">
          <section className="grp">
            <H2>{t.funnel}</H2>
            <div className="card">
              {sorted.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="pers"
                  onClick={() => open({ kind: "member", id: m.id })}
                >
                  <Ava name={m.name} />
                  <span className="t">
                    <b>{m.name}</b>
                    <span>
                      {m.signups === null && m.subscribed === null
                        ? t.noRate
                        : t.rates(percent(m.signups), percent(m.subscribed))}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="i" />
                  <span className="two">
                    <Meter percent={m.signups ?? 0} />
                    <Meter percent={m.subscribed ?? 0} color="#17784e" />
                  </span>
                </button>
              ))}
            </div>
            <p className="muted">{t.legend}</p>
          </section>
          <section className="grp">
            <H2>{t.thisWeek}</H2>
            <ol className="card">
              {week.map((m, i) => (
                <li key={m.id} className="rank">
                  <span className="p">{i + 1}</span>
                  <Ava name={m.name} />
                  <span>{m.name}</span>
                  <span className="v">{m.goal ? `${m.done}/${m.goal}` : m.done}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
      {sheet}
    </Page>
  );
}

/** Le livre d'or de toute l'équipe, et de quoi y laisser un bravo. */
export function LeadGuestbookScreen() {
  const { team, members, instead } = useTeam();
  const { sheet, open } = useLeadSheets(members, team?.today ?? "");
  const g = fr.advisor.guestbook;
  if (!team) return instead;
  return (
    <Page>
      <DemoBack />
      <Head title={g.title} small={g.leadSmall} />
      <div className="g3 grp">
        <Words words={team.words} />
        {members.length > 0 && (
          <div className="card pad grp">
            <b className="name">{g.bravo}</b>
            <p className="muted">{g.bravoHint}</p>
            <button type="button" className="btn p" onClick={() => open({ kind: "bravo" })}>
              {g.write}
            </button>
          </div>
        )}
      </div>
      {sheet}
    </Page>
  );
}
