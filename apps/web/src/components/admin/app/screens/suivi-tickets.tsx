"use client";

import { greetByFirstName } from "@menao/core";
import { ArrowLeft, Clock, MessagesSquare } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useState } from "react";
import type { ScreenProps } from "@/components/app/screens";
import {
  DetailSection,
  FilterChips,
  InfoList,
  Pagination,
  SearchForm,
  listHref,
} from "@/components/admin/list-controls";
import { ReceptionCard } from "@/components/admin/reception-card";
import { TicketReplyForm } from "@/components/dispute/ticket-reply-form";
import { TicketThread } from "@/components/dispute/ticket-thread";
import { PageLoading } from "@/components/page-loading";
import { MoneyFigures } from "@/components/pro/money-figures";
import { SheetChip } from "@/components/pro/sheet";
import { StatusBadge } from "@/components/ui";
import { DisputeDecision } from "@/app/admin/(app)/tickets/dispute-decision";
import { HeldRequestsDecision } from "@/app/admin/(app)/tickets/held-requests-decision";
import { ProjectSelection } from "@/app/admin/(app)/tickets/project-selection";
import { RequestReportDecision } from "@/app/admin/(app)/tickets/request-report-decision";
import { ModerateMessage } from "@/app/admin/(app)/tickets/moderate-message";
import { ModerateReview } from "@/app/admin/(app)/tickets/moderate-review";
import { TicketNoteForm } from "@/app/admin/(app)/tickets/[id]/note-form";
import { useTeamAccess } from "@/components/admin/team-access";
import { fr } from "@/i18n/fr";
import { setTicketStatus } from "@/lib/admin/actions";
import { markTicketJunk, takeTicket } from "@/lib/admin/ticket-actions";
import { formatDay, formatDayTimeInline, formatPhone } from "@/lib/format";
import { SplitView, useListBeside } from "../split-view";
import type { AdminViews } from "@/lib/admin/views";
import { useAdminView } from "../use-admin-view";

/**
 * Boîte de réception et fiche d'un ticket, affichées par le navigateur (navigation sans serveur,
 * ADR 0419). La conversation du chantier reste une page du serveur : chaque ouverture est
 * journalisée par la base, elle ne doit pas être lue d'avance.
 */

const t = fr.admin.tickets;
const f = fr.admin.followUp;
const PATH = "/admin/tickets";

const TONES = { ouvert: "warning", en_cours: "primary", resolu: "neutral" } as const;

/**
 * Boîte de réception de l'équipe (F-56, ADR 0049) : messages, dossiers, signalements et litiges,
 * les plus urgents d'abord, avec leur responsable.
 */
export function TicketsScreen() {
  const { data, isPlaceholderData } = useAdminView("tickets");
  const { acts } = useTeamAccess();
  const [now] = useState(() => new Date());
  if (data === undefined) return <PageLoading inMain />;
  const { filter, query, page, total, counts, rows, reception } = data;
  const href = (next: { file?: string; page?: number }) =>
    listHref(PATH, {
      file: (next.file ?? filter) === "a_traiter" ? null : (next.file ?? filter),
      q: query,
      page: next.page ?? 1,
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
        <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
      </div>
      {/* Refonte « Nette » (ADR 0252) : chiffres de la boîte de réception. */}
      <MoneyFigures
        label={t.figuresLabel}
        dense
        cells={[
          {
            label: t.filters.a_traiter ?? "",
            short: (t.filters.a_traiter ?? "").toLowerCase(),
            value: String(counts.a_traiter ?? 0),
            hint: t.figuresTodoHint(counts.litiges ?? 0),
          },
          {
            label: t.filters.en_retard ?? "",
            short: (t.filters.en_retard ?? "").toLowerCase(),
            value: String(counts.en_retard ?? 0),
            hint: t.figuresLateHint,
            tone: (counts.en_retard ?? 0) > 0 ? "danger" : undefined,
          },
          {
            label: t.filters.mes_tickets ?? "",
            short: (t.filters.mes_tickets ?? "").toLowerCase(),
            value: String(counts.mes_tickets ?? 0),
            hint: t.figuresMineHint,
          },
        ]}
      />
      <SearchForm
        action={PATH}
        label={t.searchLabel}
        placeholder={t.searchPlaceholder}
        query={query}
        keep={{ file: filter === "a_traiter" ? null : filter }}
      />
      <FilterChips
        label={t.filtersLabel}
        items={data.filters.map((key) => ({
          key,
          href: href({ file: key }),
          label: t.filters[key] ?? key,
          count: counts[key],
          active: key === filter,
        }))}
      />
      <p className="-mt-2 text-sm text-muted-foreground" role="status">
        {f.results(total)}
      </p>
      {rows.length === 0 ? (
        <p className="rounded-card border border-border bg-surface p-5 text-muted-foreground shadow-card">
          {f.empty}
        </p>
      ) : (
        <ul
          aria-busy={isPlaceholderData || undefined}
          className={`divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-card ${isPlaceholderData ? "opacity-60" : ""}`}
        >
          {rows.map((row) => {
            const type = t.types[row.type as keyof typeof t.types] ?? row.type;
            const label = row.subject ?? t.noSubject;
            const late = row.status !== "resolu" && new Date(row.due_at) < now;
            return (
              <li key={row.ticket_id}>
                <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SheetChip tone={row.type === "litige" ? "danger" : "neutral"} dot>
                        {type}
                      </SheetChip>
                      {row.notes > 0 && (
                        <span className="text-xs text-muted-foreground">
                          {t.notesCount(row.notes)}
                        </span>
                      )}
                    </div>
                    <Link
                      href={`${PATH}/${row.ticket_id}` as Route}
                      aria-label={t.openTicket(label)}
                      className="font-bold text-foreground underline-offset-2 hover:underline"
                    >
                      {label}
                    </Link>
                    <span className="text-sm text-muted-foreground">
                      {[row.declarant ?? row.contact_email, row.chantier_title]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold ${late ? "text-danger" : "text-label"}`}
                    >
                      <Clock aria-hidden="true" className="size-3.5" />
                      {late ? t.late : formatDay(row.due_at)}
                    </span>
                    <span className="flex items-center gap-2">
                      <SheetChip
                        tone={
                          TONES[row.status as keyof typeof TONES] === "warning"
                            ? "warning"
                            : TONES[row.status as keyof typeof TONES] === "primary"
                              ? "primary"
                              : "neutral"
                        }
                      >
                        {t.status[row.status as keyof typeof t.status] ?? row.status}
                      </SheetChip>
                      <span className="text-[0.8125rem] text-muted-foreground">
                        {row.handler ?? t.nobody}
                      </span>
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={page} total={total} hrefFor={(p) => href({ page: p })} />
      {reception && (
        <ReceptionCard
          settings={reception.settings}
          state={reception.state}
          canEdit={false}
          editHref={acts("reglages") ? "/admin/reglages#accueil" : undefined}
        />
      )}
    </div>
  );
}

const link = "text-sm font-medium text-primary underline-offset-2 hover:underline";
const button =
  "min-h-touch rounded-button border border-border bg-surface px-4 text-sm font-medium hover:bg-background";
/** Tickets qui ont un fil d'échange avec le déclarant (litiges et ADR 0041). */
const THREADED: readonly string[] = [
  "litige",
  "contact",
  "dossier_recherche",
  "suppression_compte",
  "recompense",
  "demande_sans_reponse",
  "faux_particulier",
  "invitation_artisan",
];

/**
 * Fiche d'un ticket (F-56, ADR 0049) : déclarant et objet lié, message d'origine, fil d'échange,
 * modération ou décision, prise en charge et notes internes ; accès à la conversation du chantier
 * pour un litige ou un message signalé (ADR 0277). Ouverte à qui suit les clients.
 */
export function TicketScreen({ params }: ScreenProps) {
  const list = useListBeside("tickets", PATH);
  return (
    <SplitView
      wide={list.wide}
      title={fr.admin.nav.tickets}
      allHref={list.href}
      activeId={params.id ?? ""}
      items={list.view?.rows.map((row) => {
        const type = t.types[row.type as keyof typeof t.types] ?? row.type;
        return {
          id: row.ticket_id,
          href: `${PATH}/${row.ticket_id}`,
          title: row.subject ?? type,
          detail: [row.subject ? type : null, row.declarant ?? row.contact_email]
            .filter(Boolean)
            .join(" · "),
        };
      })}
    >
      <TicketSheet params={params} />
    </SplitView>
  );
}

/** Fiche d'un ticket ; sur un grand écran, la boîte de réception reste à sa gauche (ADR 0422). */
function TicketSheet({ params }: ScreenProps) {
  const { data } = useAdminView("tickets-fiche", params.id);
  const { acts, sees } = useTeamAccess();
  const [now] = useState(() => new Date());
  if (data === undefined) return <PageLoading inMain />;
  if (data === null) notFound();
  const { ticket, review } = data;
  const agent = acts("clients");
  const open = ticket.status !== "resolu";
  const late = open && new Date(ticket.due_at) < now;
  const type = t.types[ticket.type as keyof typeof t.types] ?? ticket.type;
  const dispute = ticket.type === "litige" ? data.chantier : null;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/tickets"
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t.back}
      </Link>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {ticket.subject ?? type}
          </h1>
          <StatusBadge tone={TONES[ticket.status as keyof typeof TONES] ?? "neutral"}>
            {t.status[ticket.status as keyof typeof t.status] ?? ticket.status}
          </StatusBadge>
          {ticket.junk && <StatusBadge tone="neutral">{t.junk.badge}</StatusBadge>}
        </div>
        <p className={`text-sm ${late ? "text-danger" : "text-muted-foreground"}`}>
          {[
            type,
            t.createdOn(formatDayTimeInline(ticket.created_at)),
            !open && ticket.resolved_at
              ? t.resolvedOn(formatDay(ticket.resolved_at))
              : late
                ? t.lateSince(formatDay(ticket.due_at))
                : t.dueOn(formatDay(ticket.due_at)),
          ].join(" · ")}
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <TicketBody data={data} />
        </div>

        <div className="flex flex-col gap-6">
          <DetailSection title={t.handling}>
            <p className="text-sm">{data.handler ? t.handledBy(data.handler) : t.notHandled}</p>
            {open && agent && (
              <form action={takeTicket}>
                <input type="hidden" name="ticketId" value={ticket.id} />
                <input type="hidden" name="take" value={ticket.mine ? "false" : "true"} />
                <button type="submit" className={button}>
                  {ticket.mine ? t.release : t.take}
                </button>
              </form>
            )}
          </DetailSection>

          {!dispute && agent && (
            <DetailSection title={t.statusTitle}>
              <div className="flex flex-wrap gap-2">
                {(open
                  ? [
                      ...(ticket.status === "ouvert"
                        ? [{ status: "en_cours", label: t.markInProgress }]
                        : []),
                      { status: "resolu", label: t.markResolved },
                    ]
                  : [{ status: "ouvert", label: t.reopen }]
                ).map((action) => (
                  <form key={action.status} action={setTicketStatus}>
                    <input type="hidden" name="ticketId" value={ticket.id} />
                    <input type="hidden" name="status" value={action.status} />
                    <button type="submit" className={button}>
                      {action.label}
                    </button>
                  </form>
                ))}
              </div>
            </DetailSection>
          )}

          {/* Démarchage reçu par la page Contact (F-267) : classé sans réponse, rétablissable. */}
          {ticket.type === "contact" && agent && (open || ticket.junk) && (
            <DetailSection title={t.junk.title}>
              <p className="text-sm text-muted-foreground">
                {ticket.junk ? t.junk.junkText : t.junk.text}
              </p>
              <form action={markTicketJunk}>
                <input type="hidden" name="ticketId" value={ticket.id} />
                <input type="hidden" name="junk" value={ticket.junk ? "false" : "true"} />
                <button type="submit" className={button}>
                  {ticket.junk ? t.junk.restore : t.junk.mark}
                </button>
              </form>
            </DetailSection>
          )}

          <DetailSection title={t.declarant}>
            <InfoList
              items={[
                { label: f.name, value: data.declarant },
                {
                  label: f.email,
                  value: (
                    <a
                      href={`mailto:${ticket.contact_email}`}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {ticket.contact_email}
                    </a>
                  ),
                },
                // Demande de rappel (assistant des pages Pro, ADR 0218).
                ...(ticket.contact_phone
                  ? [
                      {
                        label: f.phone,
                        value: (
                          <a
                            href={`tel:${ticket.contact_phone}`}
                            className="text-primary underline-offset-2 hover:underline"
                          >
                            {formatPhone(ticket.contact_phone)}
                          </a>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            {ticket.user_id && (
              <Link href={`/admin/personnes/${ticket.user_id}` as Route} className={link}>
                {t.openPerson} →
              </Link>
            )}
          </DetailSection>

          {(ticket.project_id || ticket.chantier_id || review) && (
            <DetailSection title={t.linked}>
              <ul className="flex flex-col gap-2">
                {ticket.project_id && (
                  <li>
                    <Link href={`/admin/demandes/${ticket.project_id}` as Route} className={link}>
                      {t.linkedRequest} →
                    </Link>
                  </li>
                )}
                {ticket.chantier_id && (
                  <li>
                    <Link href={`/admin/chantiers/${ticket.chantier_id}` as Route} className={link}>
                      {t.linkedChantier}
                      {data.chantier ? ` : ${data.chantier.title}` : ""} →
                    </Link>
                  </li>
                )}
                {review && sees("artisans") && (
                  <li>
                    <Link href={`/admin/artisans/${review.artisan_id}` as Route} className={link}>
                      {fr.admin.activity.title} : {t.review.title.toLowerCase()} →
                    </Link>
                  </li>
                )}
              </ul>
            </DetailSection>
          )}
        </div>
      </div>
    </div>
  );
}

export type TicketView = NonNullable<AdminViews["tickets-fiche"]>;

/**
 * Corps d'un ticket : message d'origine, objet lié, décision, échanges et notes. Partagé par la page
 * du ticket et la fiche de « À traiter » (ADR 0640).
 */
export function TicketBody({ data }: { data: TicketView }) {
  const { ticket, notes, thread, project, review, reported } = data;
  const { acts } = useTeamAccess();
  // Répondre et modérer : qui agit sur les clients ; trancher un litige : son propre droit.
  const agent = acts("clients");
  const open = ticket.status !== "resolu" && agent;
  const dispute = ticket.type === "litige" ? data.chantier : null;
  return (
    <>
      <DetailSection title={t.originalMessage}>
        <p className="text-sm whitespace-pre-line">{ticket.message ?? t.noMessage}</p>
        {project && (
          <div className="flex flex-col gap-1 border-t border-border pt-3 text-sm">
            <p className="font-medium">
              {t.project} : {[project.trade, project.ville_nom].filter(Boolean).join(", ")}
            </p>
            <p className="whitespace-pre-line text-muted-foreground">{project.description}</p>
          </div>
        )}
      </DetailSection>

      {data.requestReport && (
        <DetailSection title={t.requestReport.title}>
          <RequestReportFacts report={data.requestReport} />
          {open && data.requestReport.statut === "en_verification" && (
            <RequestReportDecision reportId={data.requestReport.id} />
          )}
        </DetailSection>
      )}

      {ticket.type === "demande_sans_reponse" && ticket.project_id && open && (
        <DetailSection title={t.selection.title}>
          <p className="text-sm text-muted-foreground">{t.selection.intro}</p>
          <ProjectSelection projectId={ticket.project_id} artisans={data.selection} />
        </DetailSection>
      )}

      {ticket.type === "particulier_a_verifier" && ticket.project_id && (
        <DetailSection title={t.heldRequests.title}>
          <p className="text-sm text-muted-foreground">{t.heldRequests.intro}</p>
          {open && <HeldRequestsDecision projectId={ticket.project_id} />}
        </DetailSection>
      )}

      {review && (
        <DetailSection title={t.review.title}>
          <p className="text-sm font-medium">{t.review.meta(review.author_name, review.score)}</p>
          <p className="text-sm whitespace-pre-line">{review.comment}</p>
          {review.status === "masque" && review.moderation_reason && (
            <p className="text-sm text-danger">{t.review.hidden(review.moderation_reason)}</p>
          )}
          {agent && <ModerateReview reviewId={review.id} status={review.status} />}
        </DetailSection>
      )}

      {reported && (
        <DetailSection title={t.reportedMessage.title}>
          <p className="text-sm whitespace-pre-line">
            {reported.body ?? t.reportedMessage.attachment}
          </p>
          {reported.hidden && reported.moderation_reason && (
            <p className="text-sm text-danger">
              {t.reportedMessage.hidden(reported.moderation_reason)}
            </p>
          )}
          {agent && <ModerateMessage messageId={reported.id} hidden={reported.hidden} />}
        </DetailSection>
      )}

      {/* Conversation du chantier (ADR 0277) : page à part, ouverte volontairement et
          journalisée par la base ; pas de préchargement, qui l'ouvrirait sans clic. */}
      {(ticket.type === "litige" || ticket.type === "message") && (
        <DetailSection title={t.conversation.title}>
          <p className="text-sm text-muted-foreground">{t.conversation.intro}</p>
          <Link
            href={`/admin/tickets/${ticket.id}/conversation` as Route}
            prefetch={false}
            className={`${button} inline-flex items-center gap-2 self-start`}
          >
            <MessagesSquare aria-hidden="true" className="size-4" />
            {t.conversation.open}
          </Link>
        </DetailSection>
      )}

      {THREADED.includes(ticket.type) && (
        <DetailSection title={t.dispute.thread}>
          {dispute && (
            <p className="text-sm">
              {t.dispute.chantier(dispute.title, fr.pro.chantiers.status[dispute.status])}
              {ticket.category && (
                <span className="block text-muted-foreground">
                  {t.dispute.category(fr.dispute.categories[ticket.category])}
                </span>
              )}
            </p>
          )}
          <TicketThread
            mine="staff"
            entries={thread}
            labels={{ staff: t.dispute.support, reporter: t.dispute.reporter }}
            emptyText={t.noMessage}
          />
          {open && (
            <TicketReplyForm
              ticketId={ticket.id}
              label={t.dispute.replyLabel}
              submit={t.dispute.replySubmit}
              templates={{
                label: t.templates.label,
                choose: t.templates.choose,
                // « Bonjour, » devient « Bonjour Nolwenn, » (F-267).
                items: [...(t.templates.byType[ticket.type] ?? []), ...t.templates.common].map(
                  (item) => ({
                    ...item,
                    body: greetByFirstName(item.body, data.declarantFirstName),
                  }),
                ),
              }}
              hint={
                ticket.hasAccount
                  ? t.dispute.replyToAccount
                  : ticket.contact_email
                    ? t.dispute.replyByEmail(ticket.contact_email)
                    : undefined
              }
            />
          )}
          {ticket.status !== "resolu" && dispute && acts("litiges") && (
            <DisputeDecision ticketId={ticket.id} />
          )}
        </DetailSection>
      )}

      <DetailSection title={t.notes} note={t.notesHint}>
        {notes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noNotes}</p>
        ) : (
          <ol className="flex flex-col">
            {notes.map((n) => (
              <li
                key={n.id}
                className="flex flex-col gap-0.5 border-t border-border py-2 text-sm first:border-t-0 first:pt-0"
              >
                <p className="whitespace-pre-line">{n.body}</p>
                <p className="text-xs text-muted-foreground">
                  {t.noteBy(n.author ?? t.someone, formatDayTimeInline(n.created_at))}
                </p>
              </li>
            ))}
          </ol>
        )}
        {agent && <TicketNoteForm ticketId={ticket.id} />}
      </DetailSection>
    </>
  );
}

type StaffRequestReport = NonNullable<NonNullable<AdminViews["tickets-fiche"]>["requestReport"]>;

/** Ce que MENAO a vu (lot 117, ADR 0501) : motif, essais tracés, réponse du client, recoupements. */
function RequestReportFacts({ report }: { report: StaffRequestReport }) {
  const r = t.requestReport;
  return (
    <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="text-muted-foreground">{r.reason}</dt>
      <dd className="font-medium">
        {r.reasons[report.motif] ?? report.motif} · {r.status[report.statut] ?? report.statut}
        {report.auto ? ` (${r.auto})` : null}
      </dd>
      <dt className="text-muted-foreground">{r.artisan}</dt>
      <dd>
        {[report.artisan, report.formule ? `${r.plan} ${report.formule}` : null]
          .filter(Boolean)
          .join(" · ")}
      </dd>
      {report.detail && (
        <>
          <dt className="text-muted-foreground">{r.detail}</dt>
          <dd className="whitespace-pre-line">{report.detail}</dd>
        </>
      )}
      <dt className="text-muted-foreground">{r.attempts(report.messages, report.appels)}</dt>
      <dd>
        {[
          report.premier_essai ? r.firstAttempt(formatDayTimeInline(report.premier_essai)) : null,
          report.client_a_repondu === null
            ? null
            : report.client_a_repondu
              ? r.clientReplied
              : r.noReply,
        ]
          .filter(Boolean)
          .join(" · ") || "—"}
      </dd>
      {report.recoupements.length > 0 && (
        <>
          <dt className="text-muted-foreground">{r.crossChecks}</dt>
          <dd>{report.recoupements.map((c) => r.crossCheck[c] ?? c).join(", ")}</dd>
        </>
      )}
      {report.statut === "en_verification" && (
        <dd className="text-xs text-muted-foreground sm:col-span-2">{r.rule}</dd>
      )}
    </dl>
  );
}
