"use client";

import {
  RECRUITMENT_FILTERS,
  TRAINING_CRITERIA,
  TRAINING_CRITERION_MAX,
  recruitmentFilter,
  type RecruitmentFilter,
  type RecruitmentStage,
} from "@menao/core";
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  FileText,
  Mail,
  Phone,
  Users,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound, useSearchParams } from "next/navigation";
import { AdminSectionHeader } from "@/components/admin/admin-tabs";
import {
  CancelMeetingButton,
  CandidateStageForm,
  CopyLinkButton,
  DeclineButton,
  InterviewGridForm,
  MeetingCreateForm,
  SendDemoButton,
} from "@/components/admin/candidate-forms";
import { FilterChips, listHref } from "@/components/admin/list-controls";
import type { ScreenProps } from "@/components/app/screens";
import { useAdminDemo } from "@/components/admin/demo-mode";
import { TrainingSimulator } from "@/components/commercial/training-simulator";
import { PageLoading } from "@/components/page-loading";
import { Alert, Button, ButtonLink, Card, CardTitle, StatusBadge, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { inviteCandidate, markAttendance } from "@/lib/admin/recruitment-actions";
import type { AdminViews } from "@/lib/admin/views";
import {
  formatDayMonthShort,
  formatDayTime,
  formatDayTimeInline,
  formatPhone,
  formatTime,
} from "@/lib/format";
import { useAdminView } from "../use-admin-view";

/**
 * Candidats conseillers (F-183, lots 77 et 79, ADR 0380 et 0382), affichés par le navigateur
 * (navigation sans serveur, ADR 0419) : liste, fiche, test de vente et réunions d'information.
 * Même affichage que les anciennes pages ; les données viennent du cache.
 */

const t = fr.admin.candidates;
const o = fr.pages.recruitment.options;
const PATH = "/admin/candidats";

const TONES: Record<RecruitmentStage, "primary" | "warning" | "success" | "neutral"> = {
  nouveau: "primary",
  a_appeler: "warning",
  reunion_prevue: "primary",
  entretien: "primary",
  retenu: "success",
  non_retenu: "neutral",
};

// ---------------------------------------------------------------------------------------------
// Liste des candidats
// ---------------------------------------------------------------------------------------------

const FILTER_KEYS = Object.keys(RECRUITMENT_FILTERS) as RecruitmentFilter[];

type Row = AdminViews["candidats"]["list"][number];

function progress(row: Row): string {
  const p = t.progress;
  if (row.test_score !== null) return p.test(row.test_score);
  if (row.meeting && row.attendance === "present")
    return p.present(formatDayMonthShort(row.meeting.starts_at));
  if (row.meeting && row.attendance === "absent")
    return p.absent(formatDayMonthShort(row.meeting.starts_at));
  if (row.meeting && row.stage === "reunion_prevue")
    return p.meeting(formatDayMonthShort(row.meeting.starts_at));
  if (row.callback_requested) return p.callback;
  return p.none;
}

export function CandidatesScreen() {
  const { data, isPlaceholderData } = useAdminView("candidats");
  const etape = useSearchParams().get("etape");
  if (data === undefined) return <PageLoading inMain />;
  const filter = recruitmentFilter(etape);
  const { list, counts, sources, next } = data;
  const maxSource = Math.max(1, ...sources.map((s) => s.count));
  const c = t.columns;

  return (
    <div className="flex flex-col gap-6">
      <AdminSectionHeader
        set="contributors"
        current="candidates"
        intro={fr.admin.tabs.contributors.intro}
        lead={
          <p>
            {t.intro}{" "}
            <TextLink
              href={"/devenir-conseiller" as Route}
              target="_blank"
              className="inline-flex items-center gap-1"
            >
              {t.publicLink}
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </TextLink>
          </p>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <Card className="flex flex-wrap items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-strong">
            <CalendarDays aria-hidden="true" className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm text-muted-foreground">{t.nextMeeting}</span>
            {next ? (
              <>
                <b className="text-lg whitespace-nowrap">
                  {formatDayMonthShort(next.starts_at)}, {formatTime(next.starts_at)}
                </b>
                <span className="text-sm text-label">
                  {t.meetingSeats(next.booked, next.capacity)}
                </span>
              </>
            ) : (
              <b className="text-lg">{t.noMeeting}</b>
            )}
          </span>
          <span className="flex flex-col gap-2">
            {next && <CopyLinkButton url={next.meet_url} />}
            <ButtonLink href={"/admin/candidats/reunions" as Route} variant="secondary" size="sm">
              {t.manageMeetings}
            </ButtonLink>
          </span>
        </Card>
        <Card className="flex flex-col gap-2.5">
          <span className="text-sm text-muted-foreground">{t.sourcesTitle}</span>
          {sources.length === 0 ? (
            <span className="text-sm text-muted-foreground">{t.sourcesEmpty}</span>
          ) : (
            sources.map((s) => (
              <div key={s.key} className="flex items-center gap-3 text-sm">
                <span className="w-32 shrink-0">{o.source[s.key]}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-background">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${Math.round((s.count / maxSource) * 100)}%` }}
                  />
                </span>
                <b className="w-6 text-right">{s.count}</b>
              </div>
            ))
          )}
        </Card>
      </div>
      <FilterChips
        label={t.filtersLabel}
        items={FILTER_KEYS.map((key) => ({
          key,
          href: listHref(PATH, { etape: key === "tous" ? null : key }),
          label: t.filters[key],
          count: counts[key],
          active: key === filter,
        }))}
      />
      <Card
        className={`flex flex-col gap-4 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}
        aria-busy={isPlaceholderData || undefined}
      >
        {list.length === 0 ? (
          <p className="text-muted-foreground">{t.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[56rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  {[c.candidate, c.received, c.source, c.profile, c.progress, c.stage].map((h) => (
                    <th key={h} scope="col" className="py-2 pr-4 font-normal">
                      {h}
                    </th>
                  ))}
                  <th scope="col" className="sr-only">
                    {t.detail.application}
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((row) => (
                  <tr key={row.id} className="border-t border-border align-top">
                    <td className="py-3 pr-4">
                      <Link
                        href={`${PATH}/${row.id}` as Route}
                        className="font-semibold text-foreground underline-offset-2 hover:underline"
                      >
                        {row.first_name} {row.last_name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">{row.sector}</span>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {formatDayMonthShort(row.created_at)}
                    </td>
                    <td className="py-3 pr-4 font-semibold">
                      {o.source[row.source as keyof typeof o.source] ?? row.source}
                    </td>
                    <td className="py-3 pr-4 text-label">
                      {[
                        row.sees_artisans
                          ? t.seesArtisans
                          : o.legalStatus[row.legal_status as keyof typeof o.legalStatus],
                        o.experience[row.experience as keyof typeof o.experience],
                        o.availability[
                          row.availability as keyof typeof o.availability
                        ].toLowerCase(),
                      ].join(" · ")}
                    </td>
                    <td className="py-3 pr-4 text-label">{progress(row)}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge tone={TONES[row.stage]}>{t.stages[row.stage]}</StatusBadge>
                    </td>
                    <td className="py-3">
                      <Link
                        href={`${PATH}/${row.id}` as Route}
                        aria-label={`${row.first_name} ${row.last_name}`}
                      >
                        <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Fiche d'un candidat
// ---------------------------------------------------------------------------------------------

const d = t.detail;

export function CandidateScreen({ params }: ScreenProps) {
  const { data: c } = useAdminView("candidats-fiche", params.id);
  if (c === undefined) return <PageLoading inMain />;
  if (c === null) notFound();
  const { stage, grid, average, review, cvUrl } = c;
  const meetingDay = c.meeting ? formatDayMonthShort(c.meeting.starts_at) : null;
  const meetingLabel = !meetingDay
    ? c.callback_requested
      ? d.callbackAsked
      : d.meetingNone
    : c.attendance === "present"
      ? d.meetingPresent(meetingDay)
      : c.attendance === "absent"
        ? d.meetingAbsent(meetingDay)
        : d.meetingBooked(meetingDay);
  const rows: [string, string][] = [
    [d.rows.sector, c.sector],
    [d.rows.legalStatus, o.legalStatus[c.legal_status as keyof typeof o.legalStatus]],
    [d.rows.experience, o.experience[c.experience as keyof typeof o.experience]],
    [d.rows.availability, o.availability[c.availability as keyof typeof o.availability]],
    [d.rows.seesArtisans, c.sees_artisans ? d.yes : d.no],
    [d.rows.source, o.source[c.source as keyof typeof o.source]],
    [d.rows.meeting, meetingLabel],
  ];
  const closed = stage === "non_retenu";

  return (
    <div className="flex flex-col gap-6">
      <TextLink
        href={"/admin/candidats" as Route}
        className="inline-flex items-center gap-1 self-start text-sm"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {d.back}
      </TextLink>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {c.first_name} {c.last_name}
          </h1>
          <p className="text-muted-foreground">
            {d.subtitle(
              c.sector,
              o.legalStatus[c.legal_status as keyof typeof o.legalStatus].toLowerCase(),
              o.experience[c.experience as keyof typeof o.experience].toLowerCase(),
            )}
          </p>
        </div>
        <StatusBadge tone={TONES[stage]}>{t.stages[stage]}</StatusBadge>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card className="flex flex-col gap-2">
            <CardTitle
              title={d.grid}
              action={
                average !== null ? (
                  <b className="text-[0.9375rem]">{average.toLocaleString("fr-FR")} / 5</b>
                ) : undefined
              }
            />
            <InterviewGridForm candidateId={c.id} grid={grid} notes={c.interview_notes} />
            {c.interviewed_at && (
              <span className="text-xs text-muted-foreground">
                {d.lastInterview(formatDayTimeInline(c.interviewed_at))}
              </span>
            )}
          </Card>
          <Card className="flex flex-col gap-3">
            <CardTitle
              title={d.application}
              description={d.receivedOn(formatDayTimeInline(c.created_at))}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <a
                href={`mailto:${c.email}`}
                className="inline-flex items-center gap-1.5 font-semibold text-primary-strong"
              >
                <Mail aria-hidden="true" className="size-4" />
                {c.email}
              </a>
              <a
                href={`tel:${c.phone}`}
                className="inline-flex items-center gap-1.5 font-semibold text-primary-strong"
              >
                <Phone aria-hidden="true" className="size-4" />
                {formatPhone(c.phone)}
              </a>
              {cvUrl && (
                <a
                  href={cvUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-primary-strong"
                >
                  <FileText aria-hidden="true" className="size-4" />
                  {d.cv}
                </a>
              )}
              {c.linkedin_url && (
                <a
                  href={c.linkedin_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-primary-strong"
                >
                  <ExternalLink aria-hidden="true" className="size-4" />
                  {d.linkedin}
                </a>
              )}
            </div>
            <dl className="flex flex-col">
              {rows.map(([k, v]) => (
                <div
                  key={k}
                  className="flex justify-between gap-4 border-t border-border py-2.5 text-sm"
                >
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            {c.motivation && (
              <div className="flex flex-col gap-1">
                <span className="text-sm text-muted-foreground">{d.motivation}</span>
                <p className="rounded-xl bg-background p-3.5 text-sm leading-relaxed text-label">
                  {c.motivation}
                </p>
              </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-3">
            <CardTitle
              title={d.test}
              action={
                <StatusBadge tone={c.test_score !== null ? "success" : "neutral"}>
                  {c.test_score !== null ? d.testDone : d.testNone}
                </StatusBadge>
              }
            />
            {c.test_score !== null && (
              <>
                <p className="flex items-baseline gap-1.5">
                  <span className="font-display text-[2.75rem] leading-none font-bold">
                    {c.test_score}
                  </span>
                  <span className="text-lg font-semibold text-muted-foreground">/ 20</span>
                  {c.tested_at && (
                    <span className="ml-auto text-xs text-muted-foreground">
                      {formatDayMonthShort(c.tested_at)}
                    </span>
                  )}
                </p>
                {review?.scores && (
                  <dl className="flex flex-col">
                    {TRAINING_CRITERIA.filter((k) => review.scores?.[k] !== undefined).map((k) => (
                      <div
                        key={k}
                        className="flex justify-between border-t border-border py-1.5 text-sm"
                      >
                        <dt>{fr.commercialTraining.criteria[k]}</dt>
                        <dd className="font-bold">
                          {review.scores?.[k]} / {TRAINING_CRITERION_MAX}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {review?.tips && review.tips.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-sm text-muted-foreground">{d.testTips}</span>
                    <ul className="list-disc pl-5 text-sm leading-relaxed text-label">
                      {review.tips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
            {!closed && (
              <ButtonLink
                href={`/admin/candidats/${c.id}/test` as Route}
                variant="secondary"
                size="sm"
                block
              >
                {c.test_score !== null ? d.redoTest : d.runTest}
              </ButtonLink>
            )}
          </Card>
          <Card className="flex flex-col gap-3">
            <CardTitle title={d.actions} />
            {!closed && <CandidateStageForm candidateId={c.id} stage={stage} />}
            {!closed && (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <SendDemoButton candidateId={c.id} />
                <form action={inviteCandidate}>
                  <input type="hidden" name="candidate" value={c.id} />
                  <Button type="submit" variant="dark" size="sm">
                    {d.invite}
                  </Button>
                </form>
                <DeclineButton candidateId={c.id} />
              </div>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">{d.actionsHelp}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Test de vente en entretien
// ---------------------------------------------------------------------------------------------

const tt = t.test;

export function CandidateTestScreen({ params }: ScreenProps) {
  const demo = useAdminDemo();
  const { data: c } = useAdminView("candidats-fiche-test", params.id);
  if (c === undefined) return <PageLoading inMain />;
  if (c === null) notFound();
  const back = `/admin/candidats/${c.id}` as Route;
  return (
    <div className="flex flex-col gap-5">
      <TextLink href={back} className="inline-flex items-center gap-1 self-start text-sm">
        <ArrowLeft aria-hidden="true" className="size-4" />
        {c.first_name} {c.last_name}
      </TextLink>
      <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
        {tt.title}
      </h1>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-[0.9375rem] text-primary-strong">
        <Users aria-hidden="true" className="size-5 shrink-0" />
        <span className="flex-1">{tt.banner(c.first_name)}</span>
        <TextLink href={back} className="font-bold">
          {tt.quit}
        </TextLink>
      </div>
      <p className="max-w-3xl text-muted-foreground">{tt.intro}</p>
      {/* Démonstration (ADR 0423) : le test appelle l'IA depuis le navigateur, il reste fermé. */}
      {demo ? (
        <Alert tone="info">{fr.admin.demo.noAi}</Alert>
      ) : (
        <TrainingSimulator candidateId={c.id} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Réunions d'information
// ---------------------------------------------------------------------------------------------

const m = t.meetings;

type Meeting = AdminViews["candidats-reunions"]["upcoming"][number];
type Attendee = Meeting["candidates"][number];

function AttendanceButtons({ candidate }: { candidate: Attendee }) {
  return (
    <form action={markAttendance} className="flex gap-1.5">
      <input type="hidden" name="candidate" value={candidate.id} />
      {(["present", "absent"] as const).map((value) => (
        <Button
          key={value}
          type="submit"
          name="attendance"
          value={value}
          size="sm"
          block={false}
          variant={candidate.attendance === value ? "dark" : "secondary"}
          aria-pressed={candidate.attendance === value}
        >
          {value === "present" ? m.present : m.absent}
        </Button>
      ))}
    </form>
  );
}

function MeetingCard({ meeting, past }: { meeting: Meeting; past: boolean }) {
  const booked = meeting.candidates.filter((c) => c.stage !== "non_retenu");
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <b className="text-lg">{formatDayTime(meeting.starts_at)}</b>
          <span className="text-sm text-muted-foreground">
            {m.durationOption(meeting.duration_minutes)} ·{" "}
            {m.seats(booked.length, meeting.capacity)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!meeting.active && <StatusBadge tone="neutral">{m.cancelled}</StatusBadge>}
          {meeting.active && !past && (
            <>
              <TextLink
                href={meeting.meet_url as Route}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm"
              >
                {m.open}
                <ExternalLink aria-hidden="true" className="size-3.5" />
              </TextLink>
              <CancelMeetingButton meetingId={meeting.id} />
            </>
          )}
        </div>
      </div>
      <div className="flex flex-col">
        <span className="text-sm font-semibold">{m.attendees}</span>
        {booked.length === 0 ? (
          <span className="pt-1 text-sm text-muted-foreground">{m.noAttendee}</span>
        ) : (
          booked.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2"
            >
              <Link
                href={`/admin/candidats/${c.id}` as Route}
                className="text-sm font-semibold underline-offset-2 hover:underline"
              >
                {c.first_name} {c.last_name}
              </Link>
              {meeting.active && <AttendanceButtons candidate={c} />}
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

export function MeetingsScreen() {
  const { data } = useAdminView("candidats-reunions");
  if (data === undefined) return <PageLoading inMain />;
  const { upcoming, past } = data;
  return (
    <div className="flex flex-col gap-6">
      <TextLink
        href={"/admin/candidats" as Route}
        className="inline-flex items-center gap-1 self-start text-sm"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {m.back}
      </TextLink>
      <div className="flex flex-col gap-2">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {m.title}
        </h1>
        <p className="max-w-3xl text-muted-foreground">{m.intro}</p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-medium">{m.upcoming}</h2>
          {upcoming.length === 0 ? (
            <p className="text-muted-foreground">{m.noneUpcoming}</p>
          ) : (
            upcoming.map((meeting) => (
              <MeetingCard key={meeting.id} meeting={meeting} past={false} />
            ))
          )}
          <h2 className="mt-4 text-lg font-medium">{m.past}</h2>
          {past.length === 0 ? (
            <p className="text-muted-foreground">{m.nonePast}</p>
          ) : (
            past.map((meeting) => <MeetingCard key={meeting.id} meeting={meeting} past />)
          )}
        </div>
        <Card className="flex flex-col gap-4">
          <CardTitle title={m.newTitle} />
          <MeetingCreateForm />
        </Card>
      </div>
    </div>
  );
}
