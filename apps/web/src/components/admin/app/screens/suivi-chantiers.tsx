"use client";

import { CHANTIER_STAGES, chantierStage } from "@menao/core";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useState } from "react";
import { FicheHead } from "@/components/admin/fiche";
import type { ScreenProps } from "@/components/app/screens";
import {
  DetailSection,
  FilterChips,
  InfoList,
  Pagination,
  SearchForm,
  listHref,
} from "@/components/admin/list-controls";
import { PageLoading } from "@/components/page-loading";
import { MoneyFigures } from "@/components/pro/money-figures";
import { Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  formatDay,
  formatDayTime,
  formatDayTimeInline,
  formatPhone,
  formatTime,
  formatTimeAgo,
} from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

/**
 * Suivi des chantiers et fiche d'un chantier, affichés par le navigateur (navigation sans
 * serveur, ADR 0419). Le support ne reçoit aucun montant (ADR 0286).
 */

const t = fr.admin.followUp;
const c = t.chantiers;
const stages = fr.admin.overview.figures.chantiers.stages;
const PATH = "/admin/chantiers";
/** Preuve de la case cochée à l'envoi (F-504) ; les envois plus anciens n'en ont pas. */
const VerifiedOn = ({ sentAt, verifiedAt }: { sentAt: string | null; verifiedAt: string | null }) =>
  sentAt && (
    <p className="text-sm text-muted-foreground">
      {verifiedAt ? c.verifiedOn(formatDay(verifiedAt), formatTime(verifiedAt)) : c.notVerified}
    </p>
  );
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

const TONES = {
  demande: "primary",
  devis: "primary",
  travaux: "warning",
  reception: "warning",
  termine: "success",
  litige: "danger",
  abandonne: "neutral",
} as const;

/** Suivi des chantiers (F-53, ADR 0046) : étape, parties, montants et dernière activité. */
export function ChantiersScreen() {
  const { data, isPlaceholderData } = useAdminView("chantiers");
  const [now] = useState(() => new Date());
  if (data === undefined) return <PageLoading inMain />;
  const { stage, query, page, total, rows, byStage, showMoney } = data;
  const all = Object.values(byStage).reduce((sum, n) => sum + n, 0);
  const href = (next: { etape?: string | null; page?: number }) =>
    listHref(PATH, {
      etape: next.etape === undefined ? stage : next.etape,
      q: query,
      page: next.page ?? 1,
    });

  return (
    <div className="flex flex-col gap-6">
      {/* Refonte « Nette » (ADR 0259) : les nombres des étapes en chiffres clés. */}
      <MoneyFigures
        label={c.filtersLabel}
        dense
        cells={(["devis", "travaux", "reception", "litige"] as const).map((s) => ({
          label: stages[s],
          value: String(byStage[s]),
          tone: s === "litige" && byStage[s] > 0 ? ("danger" as const) : undefined,
        }))}
      />
      <SearchForm
        action={PATH}
        label={c.searchLabel}
        placeholder={c.searchPlaceholder}
        query={query}
        keep={{ etape: stage }}
      />
      <FilterChips
        label={c.filtersLabel}
        items={[
          { key: "tous", href: href({ etape: null }), label: c.all, count: all, active: !stage },
          ...CHANTIER_STAGES.map((s) => ({
            key: s,
            href: href({ etape: s }),
            label: stages[s],
            count: byStage[s],
            active: s === stage,
          })),
        ]}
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
            <table className="admin-table w-full min-w-[48rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {c.columns.chantier}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {c.columns.artisan}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {c.columns.client}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {c.columns.status}
                  </th>
                  {showMoney && (
                    <th scope="col" className="py-2 pr-4 font-normal">
                      {c.columns.amounts}
                    </th>
                  )}
                  <th scope="col" className="py-2 font-normal">
                    {c.columns.activity}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.chantier_id} className="border-t border-border align-top">
                    <td className="py-3 pr-4">
                      <Link
                        href={`${PATH}/${row.chantier_id}` as AnyRoute}
                        aria-label={c.open(row.title)}
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {row.title}
                      </Link>
                      {row.ville && (
                        <span className="block text-xs text-muted-foreground">{row.ville}</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <Link
                        href={`/admin/artisans/${row.artisan_id}` as AnyRoute}
                        className="underline-offset-2 hover:text-primary-strong hover:underline"
                      >
                        {row.artisan}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">{row.client ?? t.none}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge tone={TONES[chantierStage(row.status)]}>
                        {fr.pro.chantiers.status[row.status]}
                      </StatusBadge>
                    </td>
                    {showMoney && (
                      <td className="py-3 pr-4 tabular-nums">
                        {row.devis_ttc_cents ? euros.format(row.devis_ttc_cents / 100) : t.none}
                        <span className="block text-xs text-muted-foreground">
                          {euros.format((row.paye_cents ?? 0) / 100)}
                        </span>
                      </td>
                    )}
                    <td
                      className="py-3"
                      title={row.derniere_activite ? formatDay(row.derniere_activite) : undefined}
                    >
                      {row.derniere_activite ? formatTimeAgo(row.derniere_activite, now) : t.none}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} total={total} hrefFor={(p) => href({ page: p })} />
      </Card>
    </div>
  );
}

const events = fr.admin.overview.activity.chantier;
const link = "text-sm font-medium text-primary underline-offset-2 hover:underline";

/**
 * Fiche d'un chantier (F-53, ADR 0046) : historique des événements, devis, paiements et documents ;
 * les messages entre le client et l'artisan restent privés.
 */
export function ChantierScreen({ params }: ScreenProps) {
  const { data } = useAdminView("chantiers-fiche", params.id);
  if (data === undefined) return <PageLoading inMain />;
  if (data === null) notFound();
  // Le support consulte sans agir ni voir l'argent (ADR 0286).
  const { chantier: ch, client, quotes, payments, invoices, receptions, tickets, showMoney } = data;
  const artisan = ch.artisan ?? "—";
  // Litige encore ouvert (F-267) : signalé en tête, même sur un chantier clôturé.
  const openDispute = tickets.find(
    (ticket) => ticket.type === "litige" && ticket.status !== "resolu",
  );

  return (
    <div className="fi">
      <FicheHead
        back={{ href: "/admin/chantiers", label: c.back }}
        object="planchette"
        title={ch.title}
        tags={
          <>
            <StatusBadge tone={TONES[chantierStage(ch.status)]}>
              {fr.pro.chantiers.status[ch.status]}
            </StatusBadge>
            {openDispute && ch.status !== "en_litige" && (
              <Link href={`/admin/tickets/${openDispute.id}` as AnyRoute}>
                <StatusBadge tone="danger">{c.openDispute}</StatusBadge>
              </Link>
            )}
          </>
        }
        meta={[
          ch.adresse ?? [ch.code_postal, ch.ville_nom].filter(Boolean).join(" "),
          ch.start_at && c.startOn(formatDayTimeInline(ch.start_at)),
        ]}
        actions={
          client.phone && (
            <a href={`tel:${client.phone}`} className="ad-btn">
              {fr.admin.fiche.callClient}
            </a>
          )
        }
      />

      <div className="fi-cols">
        <div>
          <DetailSection title={c.history}>
            <ol className="flex flex-col">
              <li className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
                <span className="font-medium">{c.created}</span>
                <time dateTime={ch.created_at} className="shrink-0 text-sm text-muted-foreground">
                  {formatDayTime(ch.created_at)}
                </time>
              </li>
              {data.events.map((e) => (
                <li
                  key={e.id}
                  className="flex items-baseline justify-between gap-4 border-b border-border py-2 last:border-b-0"
                >
                  <span>
                    <span className="font-medium">{events[e.event] ?? e.event}</span>{" "}
                    <span className="text-muted-foreground">
                      · {c.by[e.actor_role] ?? c.by.systeme}
                    </span>
                  </span>
                  <time dateTime={e.created_at} className="shrink-0 text-sm text-muted-foreground">
                    {formatDayTime(e.created_at)}
                  </time>
                </li>
              ))}
            </ol>
            {data.events.length === 0 && <p className="text-muted-foreground">{c.noHistory}</p>}
          </DetailSection>

          <DetailSection title={c.quotes}>
            {quotes.length === 0 ? (
              <p className="text-muted-foreground">{c.noQuotes}</p>
            ) : (
              <ul className="flex flex-col">
                {quotes.map((q) => {
                  const label = c.quoteLabel(q.numero, q.version);
                  return (
                    <li
                      key={q.id}
                      className="flex flex-col gap-1 border-t border-border py-2 first:border-t-0 first:pt-0"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-medium">{label}</span>
                        {showMoney && q.total_ttc_cents !== null && (
                          <span className="tabular-nums">
                            {euros.format(q.total_ttc_cents / 100)}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {[
                          c.quoteStatus[q.status] ?? q.status,
                          q.sent_at ? c.sentOn(formatDay(q.sent_at)) : null,
                          q.signed_at ? c.signedOn(formatDay(q.signed_at)) : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <VerifiedOn sentAt={q.sent_at} verifiedAt={q.verified_at} />
                      {showMoney && q.status !== "brouillon" && (
                        <a
                          href={`/devis/${q.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={c.pdf(label)}
                          className={`self-start ${link}`}
                        >
                          PDF
                        </a>
                      )}
                    </li>
                  );
                })}
                {data.amendments.map((a) => (
                  <li key={a.id} className="flex flex-col gap-1 border-t border-border py-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">{c.amendmentLabel(a.number)}</span>
                      {a.total_ttc_cents !== null && (
                        <span className="tabular-nums">
                          {euros.format(a.total_ttc_cents / 100)}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {[
                        c.amendmentStatus[a.status] ?? a.status,
                        a.sent_at ? c.sentOn(formatDay(a.sent_at)) : null,
                        a.signed_at ? c.signedOn(formatDay(a.signed_at)) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <VerifiedOn sentAt={a.sent_at} verifiedAt={a.verified_at} />
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          {showMoney && (
            <DetailSection title={c.payments} note={payments.length ? c.paymentsNote : undefined}>
              {payments.length === 0 ? (
                <p className="text-muted-foreground">{c.noPayments}</p>
              ) : (
                <ul className="flex flex-col">
                  {payments.map((pay) => (
                    <li
                      key={pay.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border py-2 first:border-t-0 first:pt-0"
                    >
                      <span>
                        <span className="font-medium">{c.paymentKinds[pay.kind] ?? pay.kind}</span>{" "}
                        <span className="text-muted-foreground">
                          {[
                            c.paymentStatus[pay.status] ?? pay.status,
                            pay.paid_at ? c.paidOn(formatDay(pay.paid_at)) : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <span className="tabular-nums">{euros.format(pay.amount_cents / 100)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </DetailSection>
          )}

          <DetailSection title={c.documents}>
            {invoices.length === 0 && receptions.length === 0 ? (
              <p className="text-muted-foreground">{c.noDocuments}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {invoices.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-baseline justify-between gap-2">
                    <a
                      href={`/factures/${inv.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className={link}
                    >
                      {c.invoice((c.paymentKinds[inv.kind] ?? inv.kind).toLowerCase(), inv.numero)}
                    </a>
                    {showMoney && (
                      <span className="tabular-nums text-muted-foreground">
                        {euros.format(inv.total_ttc_cents / 100)}
                      </span>
                    )}
                  </li>
                ))}
                {receptions.map((rec) => (
                  <li key={rec.id}>
                    <a
                      href={`/receptions/${rec.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className={link}
                    >
                      {c.reception(rec.numero, rec.with_reserves)}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>
        </div>

        <div>
          <DetailSection title={c.artisan}>
            <Link href={`/admin/artisans/${ch.artisan_id}` as AnyRoute} className={link}>
              {artisan}
            </Link>
          </DetailSection>
          <DetailSection title={c.client} note={c.privacy}>
            <InfoList
              items={[
                { label: t.name, value: client.name },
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
                {
                  label: t.phone,
                  value: client.phone ? (
                    <a
                      href={`tel:${client.phone}`}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {formatPhone(client.phone)}
                    </a>
                  ) : null,
                },
              ]}
            />
            {/* Lien croisé vers son compte (ADR 0285). */}
            <Link href={`/admin/personnes/${ch.particulier_id}` as AnyRoute} className={link}>
              {fr.admin.followUp.seeAccount} →
            </Link>
          </DetailSection>
          <DetailSection title={c.origin}>
            <Link href={`/admin/demandes/${ch.project_id}` as AnyRoute} className={link}>
              {c.openRequest} →
            </Link>
          </DetailSection>
          <DetailSection title={t.tickets}>
            {tickets.length === 0 ? (
              <p className="text-muted-foreground">{t.noTickets}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {tickets.map((ticket) => (
                  <li key={ticket.id}>
                    <Link
                      href={`/admin/tickets/${ticket.id}` as AnyRoute}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {fr.admin.tickets.types[ticket.type]}
                    </Link>
                    <span className="block text-sm text-muted-foreground">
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
