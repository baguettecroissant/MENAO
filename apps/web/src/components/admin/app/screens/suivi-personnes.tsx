"use client";

import { isTeam } from "@menao/core";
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
import { ButtonLink, Card, StatusBadge } from "@/components/ui";
import { AccountActions } from "@/app/admin/(app)/personnes/[id]/account-actions";
import { EraseAccount } from "@/app/admin/(app)/personnes/[id]/erase-account";
import { fr } from "@/i18n/fr";
import { formatDay, formatDayTimeInline, formatTimeAgo } from "@/lib/format";
import { useAdminView } from "../use-admin-view";

/**
 * Personnes et fiche d'une personne, affichées par le navigateur (navigation sans serveur,
 * ADR 0419) : depuis le cache dès le clic, puis avec les données fraîches.
 */

const t = fr.admin.people;
const f = fr.admin.followUp;
const PATH = "/admin/personnes";

/**
 * Personnes (F-52, ADR 0047) : tous les comptes, filtrés par rôle, avec recherche. Sous « Équipe
 * MENAO », invitation d'un admin ou d'un membre du support (F-67, ADR 0210).
 */
export function PeopleScreen() {
  const { data, isPlaceholderData } = useAdminView("personnes");
  const [now] = useState(() => new Date());
  if (data === undefined) return <PageLoading inMain />;
  const { filter, query, page, total, counts, rows } = data;
  const href = (next: { role?: string; page?: number }) =>
    listHref(PATH, {
      role: (next.role ?? filter) === "tous" ? null : (next.role ?? filter),
      q: query,
      page: next.page ?? 1,
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {t.title}
          </h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
        </div>
        {/* L'équipe se gère dans Réglages › Équipe MENAO (ADR 0284), par un admin. */}
        {data.canInvite && (
          <ButtonLink
            href={"/admin/reglages/equipe#inviter" as Route}
            variant="outline"
            size="sm"
            className="shrink-0 self-start"
          >
            {t.invite.link}
          </ButtonLink>
        )}
      </div>
      {/* Refonte « Nette » (ADR 0259) : les nombres par rôle en chiffres clés. */}
      <MoneyFigures
        label={t.filtersLabel}
        dense
        cells={(["particuliers", "artisans", "equipe"] as const).map((key) => ({
          label: t.filters[key],
          value: String(counts[key] ?? 0),
        }))}
      />
      <SearchForm
        action={PATH}
        label={t.searchLabel}
        placeholder={t.searchPlaceholder}
        query={query}
        keep={{ role: filter === "tous" ? null : filter }}
      />
      <FilterChips
        label={t.filtersLabel}
        items={data.filters.map((key) => ({
          key,
          href: href({ role: key }),
          label: t.filters[key],
          count: counts[key],
          active: key === filter,
        }))}
      />
      <Card
        aria-busy={isPlaceholderData || undefined}
        className={`flex flex-col gap-4 ${isPlaceholderData ? "opacity-60" : ""}`}
      >
        <p className="text-sm text-muted-foreground" role="status">
          {f.results(total)}
        </p>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{f.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[44rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.name}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.email}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.role}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.created}
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    {t.columns.lastSignIn}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const name = row.name ?? t.unnamed;
                  return (
                    <tr key={row.user_id} className="border-t border-border align-top">
                      <td className="py-3 pr-4">
                        <Link
                          href={`${PATH}/${row.user_id}` as Route}
                          aria-label={t.open(row.name ?? row.email)}
                          className="font-medium text-primary underline-offset-2 hover:underline"
                        >
                          {name}
                        </Link>
                      </td>
                      <td className="py-3 pr-4 break-all">{row.email}</td>
                      <td className="py-3 pr-4">
                        {fr.roles[row.role as keyof typeof fr.roles] ?? row.role}
                      </td>
                      <td className="py-3 pr-4">{formatDay(row.created_at)}</td>
                      <td className="py-3">
                        {row.last_sign_in_at ? formatTimeAgo(row.last_sign_in_at, now) : t.never}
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

const link = "text-sm font-medium text-primary underline-offset-2 hover:underline";

/**
 * Fiche d'une personne (F-52, ADR 0047) : compte, rôle, demandes, chantiers, dossiers et avis,
 * chacun menant à sa fiche ; lien vers la fiche artisan pour un artisan.
 */
export function PersonScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const { data } = useAdminView("personnes-fiche", id);
  const [now] = useState(() => new Date());
  if (data === undefined) return <PageLoading inMain />;
  if (data === null) notFound();
  // Support : consultation sans action sur le compte (ADR 0286).
  const { profile, account, projects, chantiers, tickets, reviews, clientRatings, readOnly } = data;
  const banned = Boolean(account.banned_until && new Date(account.banned_until) > now);
  const staff = isTeam(profile.role);
  // Demande de suppression en cours (ADR 0039, 0048) : traitement guidé, puis effacement depuis
  // la fiche pour un particulier (F-261, ADR 0457).
  const deletion = tickets.find((x) => x.type === "suppression_compte" && x.status !== "resolu");
  const erasedAt = account.erased_at;
  const d = fr.admin.deletion;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/personnes"
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t.back}
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {data.name ?? account.email ?? t.unnamed}
        </h1>
        <StatusBadge tone="primary">{fr.roles[profile.role]}</StatusBadge>
        {erasedAt ? (
          <StatusBadge tone="neutral">{d.erasedBadge}</StatusBadge>
        ) : (
          banned && <StatusBadge tone="danger">{t.suspended}</StatusBadge>
        )}
      </div>
      {readOnly && <ReadOnlyBanner />}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          {erasedAt && (
            <DetailSection title={d.erasedBadge}>
              <p className="text-sm">{d.erasedOn(formatDay(erasedAt))}</p>
            </DetailSection>
          )}
          {deletion && (
            // TODO(legal) : durées de conservation à faire valider par l'avocat (ADR 0039, 0457).
            <DetailSection title={d.title} note={d.legal}>
              <p className="text-sm">
                {d.received(formatDay(deletion.created_at))} {d.due(formatDay(deletion.due_at))}
              </p>
              <ol className="ml-5 flex list-decimal flex-col gap-1 text-sm">
                {d.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <Link
                href={`/admin/tickets/${deletion.id}` as Route}
                className={`self-start ${link}`}
              >
                {d.open} →
              </Link>
              {!readOnly &&
                (profile.role === "particulier" ? (
                  <EraseAccount userId={id} chantiers={chantiers.length} />
                ) : (
                  <p className="border-t border-border pt-4 text-sm text-muted-foreground">
                    {d.erase.proOnly}
                  </p>
                ))}
            </DetailSection>
          )}
          <DetailSection title={t.requests}>
            {projects.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.noRequests}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {projects.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link href={`/admin/demandes/${p.id}` as Route} className={link}>
                      {`${p.trade ?? f.requests.tradeUnknown} · ${p.ville_nom ?? f.requests.cityUnknown}`}
                    </Link>
                    <span className="text-xs text-muted-foreground">{formatDay(p.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>
          <DetailSection title={t.chantiers}>
            {chantiers.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.noChantiers}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {chantiers.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link href={`/admin/chantiers/${c.id}` as Route} className={link}>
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
          <DetailSection title={t.reviews}>
            {reviews.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.noReviews}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {reviews.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2">
                    <span>{t.reviewOf(r.artisan ?? f.none, fr.review.percent(r.score))}</span>
                    <span className="text-xs text-muted-foreground">{formatDay(r.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>
          {clientRatings.length > 0 && (
            <DetailSection title={fr.admin.clientRatings.title}>
              <ul className="flex flex-col gap-3 text-sm">
                {clientRatings.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-col gap-1 border-t border-border pt-3 first:border-t-0 first:pt-0"
                  >
                    <span className="font-medium">
                      {fr.admin.clientRatings.item(r.artisan ?? f.none, formatDay(r.created_at))}
                    </span>
                    <span className="text-muted-foreground">
                      {fr.admin.clientRatings.values(r.welcome, r.clarity, r.payment)}
                    </span>
                    <p className="whitespace-pre-line">{r.comment}</p>
                  </li>
                ))}
              </ul>
            </DetailSection>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <DetailSection title={t.account}>
            <InfoList
              items={[
                {
                  label: f.email,
                  value: account.email ? (
                    <a
                      href={`mailto:${account.email}`}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {account.email}
                    </a>
                  ) : null,
                },
                { label: f.phone, value: profile.phone },
                { label: t.createdOn, value: formatDay(account.created_at) },
                {
                  label: t.lastSignIn,
                  value: account.last_sign_in_at
                    ? formatDayTimeInline(account.last_sign_in_at)
                    : t.never,
                },
                { label: t.emailConfirmed, value: account.email_confirmed ? t.yes : t.no },
                { label: t.marketing, value: profile.marketing_opt_in ? t.yes : t.no },
              ]}
            />
          </DetailSection>
          {!readOnly && (
            <DetailSection title={fr.admin.accountActions.title}>
              {staff ? (
                <p className="text-sm text-muted-foreground">{fr.admin.accountActions.staff}</p>
              ) : (
                <AccountActions
                  userId={id}
                  isArtisan={Boolean(data.artisanId)}
                  suspended={banned}
                />
              )}
            </DetailSection>
          )}
          {data.artisanId && (
            <DetailSection title={t.artisanFile}>
              <Link href={`/admin/artisans/${data.artisanId}` as Route} className={link}>
                {t.openArtisanFile} →
              </Link>
            </DetailSection>
          )}
          <DetailSection title={f.tickets}>
            {tickets.length === 0 ? (
              <p className="text-sm text-muted-foreground">{f.noTickets}</p>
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
