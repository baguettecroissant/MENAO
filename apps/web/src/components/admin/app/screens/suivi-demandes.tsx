"use client";

import { PROJECT_FILTERS, timeLeft } from "@menao/core";
import { ArrowLeft } from "lucide-react";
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
import { ReadOnlyBanner } from "@/components/admin/read-only";
import { PageLoading } from "@/components/page-loading";
import { MoneyFigures } from "@/components/pro/money-figures";
import { Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay, formatDayTimeInline, formatPhone, formatTimeAgo } from "@/lib/format";
import { useAdminView } from "../use-admin-view";

/**
 * Suivi des demandes et fiche d'une demande, affichés par le navigateur (navigation sans serveur,
 * ADR 0419) : depuis le cache dès le clic, puis avec les données fraîches.
 */

const t = fr.admin.followUp;
const r = t.requests;
const PATH = "/admin/demandes";

const TONES = {
  en_attente: "warning",
  chantier: "success",
  sans_suite: "neutral",
  non_envoyee: "neutral",
} as const;

/**
 * Suivi des demandes (F-53, ADR 0046) : chaque projet d'un particulier, de la recherche au
 * rendez-vous, avec son étape, ses artisans et le délai de réponse restant.
 */
export function RequestsScreen() {
  const { data, isPlaceholderData } = useAdminView("demandes");
  const [now] = useState(() => new Date());
  if (data === undefined) return <PageLoading inMain />;
  const { filter, query, page, total, counts, rows } = data;
  const href = (next: { filtre?: string; page?: number }) =>
    listHref(PATH, {
      filtre: (next.filtre ?? filter) === "toutes" ? null : (next.filtre ?? filter),
      q: query,
      page: next.page ?? 1,
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {r.title}
        </h1>
        <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{r.intro}</p>
      </div>
      {/* Refonte « Nette » (ADR 0259) : les nombres des filtres en chiffres clés. */}
      <MoneyFigures
        label={r.filtersLabel}
        dense
        cells={(["en_attente", "expirent", "chantier", "sans_suite"] as const).map((key) => ({
          label: r.filters[key],
          value: String(counts[key] ?? 0),
          tone: key === "expirent" && (counts[key] ?? 0) > 0 ? ("danger" as const) : undefined,
        }))}
      />
      <SearchForm
        action={PATH}
        label={r.searchLabel}
        placeholder={r.searchPlaceholder}
        query={query}
        keep={{ filtre: filter === "toutes" ? null : filter }}
      />
      <FilterChips
        label={r.filtersLabel}
        items={PROJECT_FILTERS.map((f) => ({
          key: f,
          href: href({ filtre: f }),
          label: r.filters[f],
          count: counts[f],
          active: f === filter,
        }))}
      />
      <Card
        aria-busy={isPlaceholderData || undefined}
        className={`flex flex-col gap-4 ${isPlaceholderData ? "opacity-60" : ""}`}
      >
        <p className="text-sm text-muted-foreground" role="status">
          {t.results(total)}
        </p>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{t.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[44rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {r.columns.request}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {r.columns.client}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {r.columns.artisans}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {r.columns.stage}
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    {r.columns.created}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const label = `${row.metier ?? r.tradeUnknown} · ${row.ville ?? r.cityUnknown}`;
                  const left =
                    row.etape === "en_attente" && row.prochaine_echeance
                      ? timeLeft(new Date(row.prochaine_echeance), now)
                      : null;
                  return (
                    <tr key={row.project_id} className="border-t border-border align-top">
                      <td className="py-3 pr-4">
                        <Link
                          href={`${PATH}/${row.project_id}` as Route}
                          aria-label={r.open(label)}
                          className="font-medium text-primary underline-offset-2 hover:underline"
                        >
                          {label}
                        </Link>
                      </td>
                      <td className="py-3 pr-4">{row.client ?? t.visitor}</td>
                      <td className="py-3 pr-4">
                        {row.demandes === 0 ? (
                          <span className="text-muted-foreground">{r.artisansNone}</span>
                        ) : (
                          <>
                            {r.artisansCount(row.demandes)}
                            {row.en_attente > 0 && (
                              <span className="block text-xs text-muted-foreground">
                                {r.pendingCount(row.en_attente)}
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge tone={TONES[row.etape as keyof typeof TONES] ?? "neutral"}>
                          {r.stages[row.etape] ?? row.etape}
                        </StatusBadge>
                        {left && (
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {fr.admin.overview.todo.expiresIn(left.hours, left.minutes)}
                          </span>
                        )}
                      </td>
                      <td className="py-3" title={formatDay(row.created_at)}>
                        {formatTimeAgo(row.created_at, now)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} total={total} hrefFor={(p) => href({ page: p })} />
      </Card>
    </div>
  );
}

const REQUEST_TONES = {
  envoyee: "warning",
  acceptee: "success",
  refusee: "danger",
  expiree: "neutral",
  annulee: "neutral",
} as const;

/**
 * Fiche d'une demande (F-53, ADR 0046) : besoin du client, critères, photos, réponse de chaque
 * artisan contacté et chantier ouvert ; coordonnées du client pour le support.
 */
export function RequestScreen({ params }: ScreenProps) {
  const { data } = useAdminView("demandes-fiche", params.id);
  const [now] = useState(() => new Date());
  if (data === undefined) return <PageLoading inMain />;
  if (data === null) notFound();
  const { project: p, client, requests, chantiers, tickets, photos, message } = data;
  const title = `${p.trade ?? r.tradeUnknown} · ${p.ville_nom ?? r.cityUnknown}`;
  const chantierOf = (requestId: string) => chantiers.find((c) => c.request_id === requestId);
  const date =
    p.date_mode === "date" && p.date_souhaitee
      ? formatDay(`${p.date_souhaitee}T12:00:00Z`)
      : fr.search.review.date[p.date_mode === "des_que_possible" ? "asap" : "unknown"];

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/demandes"
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {r.back}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">
          {[
            r.createdOn(formatDayTimeInline(p.created_at)),
            p.analyzed_at && p.ai_confidence !== null
              ? r.ai(fr.review.percent(Math.round(Number(p.ai_confidence) * 100)))
              : r.noAi,
          ].join(" · ")}
        </p>
      </div>
      {/* Support : consultation sans action (ADR 0286). */}
      {data.readOnly && <ReadOnlyBanner />}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <DetailSection title={r.description}>
            <p className="text-sm whitespace-pre-line">{p.description}</p>
            {message && (
              <div className="flex flex-col gap-1 border-t border-border pt-3">
                <p className="text-sm font-medium">{r.message}</p>
                <p className="text-sm whitespace-pre-line text-muted-foreground">{message}</p>
              </div>
            )}
          </DetailSection>

          <DetailSection title={r.criteria}>
            <InfoList
              items={[
                {
                  label: r.criteriaLabels.lieu,
                  value: p.lieu_type ? fr.search.lieux[p.lieu_type] : null,
                },
                { label: r.criteriaLabels.rooms, value: data.rooms.join(", ") || null },
                { label: r.criteriaLabels.works, value: data.works.join(", ") || null },
                {
                  label: r.criteriaLabels.surface,
                  value: p.surface ? fr.search.surfaces[p.surface] : null,
                },
                {
                  label: r.criteriaLabels.address,
                  value:
                    p.adresse ?? ([p.code_postal, p.ville_nom].filter(Boolean).join(" ") || null),
                },
                { label: r.criteriaLabels.date, value: date },
                { label: r.criteriaLabels.urgency, value: p.urgence ? r.yes : r.no },
              ]}
            />
          </DetailSection>

          <DetailSection title={r.photos}>
            {photos.length === 0 ? (
              <p className="text-sm text-muted-foreground">{r.noPhotos}</p>
            ) : (
              <ul className="flex flex-wrap gap-3">
                {photos.map((photo, index) =>
                  photo.url ? (
                    <li key={photo.id}>
                      <a href={photo.url} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire */}
                        <img
                          src={photo.url}
                          alt={r.photoAlt(index + 1)}
                          className="size-24 rounded-lg object-cover"
                        />
                      </a>
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </DetailSection>

          <DetailSection title={r.artisans}>
            {requests.length === 0 ? (
              <p className="text-sm text-muted-foreground">{r.noArtisans}</p>
            ) : (
              <ul className="flex flex-col">
                {requests.map((q) => {
                  const name = q.artisan ?? "—";
                  const chantier = chantierOf(q.id);
                  const left =
                    q.status === "envoyee" ? timeLeft(new Date(q.expires_at), now) : null;
                  return (
                    <li
                      key={q.id}
                      aria-label={name}
                      className="flex flex-col gap-1.5 border-t border-border py-3 first:border-t-0 first:pt-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={`/admin/artisans/${q.artisan_id}` as Route}
                          aria-label={r.openArtisan(name)}
                          className="font-medium text-primary underline-offset-2 hover:underline"
                        >
                          {name}
                        </Link>
                        <StatusBadge
                          tone={REQUEST_TONES[q.status as keyof typeof REQUEST_TONES] ?? "neutral"}
                        >
                          {r.requestStatus[q.status] ?? q.status}
                        </StatusBadge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {[
                          r.sentOn(formatDayTimeInline(q.created_at)),
                          q.responded_at ? r.answeredOn(formatDayTimeInline(q.responded_at)) : null,
                          q.cancelled_at
                            ? r.cancelledOn(formatDayTimeInline(q.cancelled_at))
                            : null,
                          left ? fr.admin.overview.todo.expiresIn(left.hours, left.minutes) : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {q.status === "refusee" && q.refusal_reason && (
                        <p className="text-sm">
                          {r.refusal(r.refusalReasons[q.refusal_reason] ?? q.refusal_reason)}
                          {q.refusal_detail ? ` — ${q.refusal_detail}` : ""}
                        </p>
                      )}
                      {chantier && (
                        <Link
                          href={`/admin/chantiers/${chantier.id}` as Route}
                          className="self-start text-sm font-medium text-primary underline-offset-2 hover:underline"
                        >
                          {r.openChantier} →
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </DetailSection>
        </div>

        <div className="flex flex-col gap-6">
          <DetailSection title={r.client}>
            <InfoList
              items={[
                { label: t.name, value: client.name ?? t.visitor },
                {
                  label: t.email,
                  value: client.email ? (
                    <a
                      href={`mailto:${client.email}`}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {client.email}
                    </a>
                  ) : null,
                },
                { label: t.phone, value: client.phone && formatPhone(client.phone) },
              ]}
            />
            {/* Lien croisé vers son compte (ADR 0285), sauf visiteur sans compte. */}
            {client.email && (
              <Link
                href={`/admin/personnes/${p.user_id}` as Route}
                className="text-sm font-semibold text-primary-strong underline-offset-2 hover:underline"
              >
                {fr.admin.followUp.seeAccount} →
              </Link>
            )}
          </DetailSection>
          <DetailSection title={r.chantier}>
            {chantiers.length === 0 ? (
              <p className="text-sm text-muted-foreground">{r.noChantier}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {chantiers.map((c) => (
                  <li key={c.id} className="flex flex-col gap-1">
                    <Link
                      href={`/admin/chantiers/${c.id}` as Route}
                      className="text-sm font-medium text-primary underline-offset-2 hover:underline"
                    >
                      {c.title}
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      {fr.pro.chantiers.status[c.status]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>
          <DetailSection title={t.tickets}>
            {tickets.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.noTickets}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {tickets.map((ticket) => (
                  <li key={ticket.id}>
                    <Link
                      href={`/admin/tickets/${ticket.id}` as Route}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {fr.admin.tickets.types[ticket.type]}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {fr.admin.tickets.status[ticket.status]} · {formatDay(ticket.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>
        </div>
      </div>
    </div>
  );
}
