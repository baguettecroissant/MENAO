"use client";

import { ACTIVITY_CATEGORIES, aiRates } from "@menao/core";
import { ChevronLeft } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { AdminSectionHeader } from "@/components/admin/admin-tabs";
import {
  FilterChips,
  PagerLinks,
  Pagination,
  SearchForm,
  listHref,
} from "@/components/admin/list-controls";
import { SummaryTile, SummaryTiles } from "@/components/admin/money";
import { ActivityFeed, KeyFigures } from "@/components/admin/overview";
import { PageLoading } from "@/components/page-loading";
import { Alert, Button, Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayMonthShort, formatDayTime } from "@/lib/format";
import { retryEInvoiceEmission } from "@/lib/admin/einvoice-actions";
import { ADMIN_KEY } from "@/lib/admin/queries";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

/**
 * Écrans de suivi de l'administration affichés par le navigateur (navigation sans serveur,
 * ADR 0419) : suivi de l'IA, notifications des services, toute l'activité et journal d'audit.
 * Même affichage que les anciennes pages ; les données viennent du cache. Pendant la lecture d'un
 * autre filtre ou d'une autre page, la liste précédente reste affichée, estompée.
 */

const f = fr.admin.followUp;
/** Liste en cours de remplacement (autre filtre, autre page). */
const busyClass = (busy: boolean) => (busy ? " opacity-60" : "");

// ---------------------------------------------------------------------------------------------
// Suivi de l'IA
// ---------------------------------------------------------------------------------------------

const ai = fr.admin.ai;
const AI_PATH = "/admin/technique";

const count = (n: number) => n.toLocaleString("fr-FR");
const percentOrDash = (value: number | null) =>
  value === null ? f.none : fr.review.percent(value);
/** Durée en secondes, une décimale (« 1,2 s ») ; en millisecondes sous la seconde. */
const duration = (ms: number | null) =>
  ms === null
    ? f.none
    : ms < 1000
      ? `${ms} ms`
      : `${(ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`;
const minutes = (seconds: number) =>
  (seconds / 60).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

const OUTCOME_TONES = { invalide: "warning", refus: "warning", erreur: "danger" } as const;

/**
 * Suivi de l'IA (ADR 0052) : appels aux modèles par fonction et par modèle, résultats, latence et
 * volume sur la période, appels par jour et derniers échecs. Aucune donnée personnelle (ai_runs).
 */
export function AiScreen() {
  const { data, isPlaceholderData } = useAdminView("technique");
  if (data === undefined) return <PageLoading inMain />;
  const { period, periods, summary } = data;
  const t = ai;

  const totals = (summary?.fonctions ?? []).reduce(
    (acc, fn) => ({
      calls: acc.calls + fn.appels,
      unsure: acc.unsure + fn.peu_sur,
      invalid: acc.invalid + fn.invalide,
      refused: acc.refused + fn.refus,
      errors: acc.errors + fn.erreur,
      audio: acc.audio + fn.secondes_audio,
    }),
    { calls: 0, unsure: 0, invalid: 0, refused: 0, errors: 0, audio: 0 },
  );
  const rates = aiRates(totals);
  const failures = totals.invalid + totals.refused + totals.errors;
  const maxPerDay = Math.max(1, ...(summary?.par_jour ?? []).map((d) => d.appels));
  const hasDailyCalls = (summary?.par_jour ?? []).some((d) => d.appels > 0);

  return (
    // Autre période en lecture : les chiffres précédents restent affichés.
    <div aria-busy={isPlaceholderData || undefined} className="flex flex-col gap-6">
      {/* Suivi technique, onglet « IA » (ADR 0283) ; recharges et minutes dans Abonnements. */}
      <AdminSectionHeader set="technical" current="ai" lead={t.intro} />
      <FilterChips
        label={t.periodsLabel}
        items={periods.map((key) => ({
          key,
          href: listHref(AI_PATH, { periode: key === "7" ? null : key }),
          label: t.periods[key] ?? key,
          active: key === period,
        }))}
      />
      {!summary ? (
        <Alert tone="error">{fr.errors.generic}</Alert>
      ) : (
        <>
          <SummaryTiles label={t.title}>
            <SummaryTile
              label={t.summary.calls}
              value={count(totals.calls)}
              hint={t.summary.callsHint(totals.calls)}
            />
            <SummaryTile
              label={t.summary.failures}
              value={percentOrDash(rates.failure)}
              hint={t.summary.failuresHint(failures)}
              tone={failures > 0 ? "warning" : "default"}
            />
            <SummaryTile
              label={t.summary.unsure}
              value={percentOrDash(rates.unsure)}
              hint={t.summary.unsureHint}
            />
            <SummaryTile
              label={t.summary.audio}
              value={t.audioMinutes(minutes(totals.audio))}
              hint={t.summary.audioHint}
            />
          </SummaryTiles>

          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-medium">{t.functions.title}</h2>
            {summary.fonctions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.empty}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="admin-table w-full min-w-[64rem] text-left text-sm">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-normal">
                        {t.functions.name}
                      </th>
                      {[
                        t.functions.calls,
                        t.functions.ok,
                        t.functions.unsure,
                        t.functions.invalid,
                        t.functions.refused,
                        t.functions.errors,
                      ].map((label) => (
                        <th key={label} scope="col" className="py-2 pr-4 text-right font-normal">
                          {label}
                        </th>
                      ))}
                      <th scope="col" className="py-2 pr-4 font-normal">
                        {t.functions.latency}
                      </th>
                      <th scope="col" className="py-2 font-normal">
                        {t.functions.volume}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {summary.fonctions.map((fn) => (
                      <tr key={fn.fonction} className="border-t border-border align-top">
                        <td className="py-3 pr-4 font-medium">
                          {t.functionNames[fn.fonction] ?? fn.fonction}
                        </td>
                        {[fn.appels, fn.ok, fn.peu_sur, fn.invalide, fn.refus, fn.erreur].map(
                          (n, i) => (
                            <td key={i} className="py-3 pr-4 text-right">
                              {count(n)}
                            </td>
                          ),
                        )}
                        <td className="py-3 pr-4">
                          {duration(fn.latence_mediane)}
                          <span className="block text-xs text-muted-foreground">
                            {t.functions.latencyHint(duration(fn.latence_p95))}
                          </span>
                        </td>
                        <td className="py-3 text-xs text-muted-foreground">
                          {fn.secondes_audio > 0
                            ? t.audioMinutes(minutes(fn.secondes_audio))
                            : t.tokens(count(fn.jetons_entree), count(fn.jetons_sortie))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <Card className="flex min-w-0 flex-col gap-3">
              <h2 className="text-lg font-medium">{t.models.title}</h2>
              {summary.modeles.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t.empty}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="admin-table w-full min-w-[26rem] text-left text-sm">
                    <thead className="text-muted-foreground">
                      <tr>
                        <th scope="col" className="py-2 pr-4 font-normal">
                          {t.models.model}
                        </th>
                        <th scope="col" className="py-2 pr-4 text-right font-normal">
                          {t.models.calls}
                        </th>
                        <th scope="col" className="py-2 pr-4 text-right font-normal">
                          {t.models.failures}
                        </th>
                        <th scope="col" className="py-2 text-right font-normal">
                          {t.functions.latency}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {summary.modeles.map((m) => (
                        <tr key={`${m.fonction}-${m.modele}`} className="border-t border-border">
                          <td className="py-2 pr-4">
                            <span className="font-mono text-xs break-all">{m.modele}</span>
                            <span className="block text-xs text-muted-foreground">
                              {t.functionNames[m.fonction] ?? m.fonction}
                            </span>
                          </td>
                          <td className="py-2 pr-4 text-right">{count(m.appels)}</td>
                          <td className="py-2 pr-4 text-right">{count(m.echecs)}</td>
                          <td className="py-2 text-right">{duration(m.latence_mediane)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            {summary.par_jour.length > 1 && (
              <Card className="flex min-w-0 flex-col gap-3">
                <h2 className="text-lg font-medium">{t.daily.title}</h2>
                {!hasDailyCalls ? (
                  <p className="text-sm text-muted-foreground">{t.empty}</p>
                ) : (
                  <>
                    <ol aria-label={t.daily.title} className="flex h-40 items-end gap-1">
                      {summary.par_jour.map((day) => {
                        const label = t.daily.day(
                          formatDayMonthShort(`${day.jour}T12:00:00Z`),
                          day.appels,
                          day.echecs,
                        );
                        return (
                          <li
                            key={day.jour}
                            title={label}
                            className="flex h-full min-w-0 flex-1 flex-col justify-end"
                          >
                            <span className="sr-only">{label}</span>
                            <span
                              aria-hidden="true"
                              className="flex w-full flex-col overflow-hidden rounded-t-sm bg-primary/70"
                              style={{ height: `${(day.appels / maxPerDay) * 100}%` }}
                            >
                              <span
                                className="mt-auto block w-full bg-danger"
                                style={{
                                  height: day.appels ? `${(day.echecs / day.appels) * 100}%` : 0,
                                }}
                              />
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>{formatDayMonthShort(`${summary.par_jour[0]?.jour}T12:00:00Z`)}</span>
                      <span className="flex items-center gap-3">
                        <span className="flex items-center gap-1.5">
                          <span aria-hidden="true" className="size-2.5 rounded-sm bg-primary/70" />
                          {t.daily.legendCalls}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span aria-hidden="true" className="size-2.5 rounded-sm bg-danger" />
                          {t.daily.legendFailures}
                        </span>
                      </span>
                      <span>
                        {formatDayMonthShort(
                          `${summary.par_jour[summary.par_jour.length - 1]?.jour}T12:00:00Z`,
                        )}
                      </span>
                    </div>
                  </>
                )}
              </Card>
            )}
          </div>

          <Card className="flex flex-col gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-lg font-medium">{t.recent.title}</h2>
              <p className="text-xs text-muted-foreground">{t.recent.intro}</p>
            </div>
            {summary.echecs_recents.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.recent.empty}</p>
            ) : (
              <ul className="flex flex-col">
                {summary.echecs_recents.map((run, index) => (
                  <li
                    key={`${run.cree_le}-${index}`}
                    className="flex flex-col gap-1 border-t border-border py-3 text-sm first:border-t-0 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <span className="shrink-0 text-muted-foreground sm:w-36">
                      {formatDayTime(run.cree_le)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">
                        {t.functionNames[run.fonction] ?? run.fonction}
                      </span>
                      <span className="block font-mono text-xs break-all text-muted-foreground">
                        {run.modele} · {duration(run.latence)}
                      </span>
                    </span>
                    <StatusBadge
                      tone={OUTCOME_TONES[run.resultat as keyof typeof OUTCOME_TONES] ?? "neutral"}
                    >
                      {t.outcomes[run.resultat] ?? run.resultat}
                    </StatusBadge>
                    {run.project_id && (
                      <Link
                        href={`/admin/demandes/${run.project_id}` as AnyRoute}
                        className="shrink-0 font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {t.recent.open}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Notifications des services
// ---------------------------------------------------------------------------------------------

const wh = fr.admin.webhooks;
const WEBHOOKS_PATH = "/admin/technique/notifications";

const WEBHOOK_TONES = {
  en_echec: "danger",
  bloquee: "danger",
  retablie: "success",
  traitee: "neutral",
  en_cours: "primary",
} as const;

/**
 * Suivi technique, onglet « Notifications Stripe et DocuSeal » (ADR 0283, ADR 0051) : celles dont
 * le traitement a échoué ou s'est interrompu, et celles rétablies depuis. Le code d'erreur est
 * technique, sans donnée personnelle.
 */
export function WebhooksScreen() {
  const { data, isPlaceholderData } = useAdminView("technique-notifications");
  if (data === undefined) return <PageLoading inMain />;
  const { filter, filters, page, rows, total, counts } = data;
  const t = wh;
  const href = (next: { file?: string; page?: number }) =>
    listHref(WEBHOOKS_PATH, {
      file: (next.file ?? filter) === "echecs" ? null : (next.file ?? filter),
      page: next.page ?? 1,
    });

  return (
    <div className="flex flex-col gap-6">
      <AdminSectionHeader
        set="technical"
        current="webhooks"
        counts={{ webhooks: counts.echecs ?? 0 }}
        lead={t.intro}
      />
      <FilterChips
        label={t.filtersLabel}
        items={filters.map((key) => ({
          key,
          href: href({ file: key }),
          label: t.filters[key] ?? key,
          count: counts[key],
          active: key === filter,
        }))}
      />
      <Card
        aria-busy={isPlaceholderData || undefined}
        className={`flex flex-col gap-4${busyClass(isPlaceholderData)}`}
      >
        <p className="text-sm text-muted-foreground" role="status">
          {f.results(total)}
        </p>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{filter === "echecs" ? t.emptyFailures : t.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[46rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.event}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.received}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.state}
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-normal">
                    {t.columns.failures}
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    {t.columns.error}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.event_id} className="border-t border-border align-top">
                    <td className="py-3 pr-4">
                      <span className="font-medium">{t.events[row.type] ?? row.type}</span>
                      <span className="block text-xs break-all text-muted-foreground">
                        {[t.sources[row.source] ?? row.source, row.event_id].join(" · ")}
                      </span>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {formatDayTime(row.received_at)}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        tone={WEBHOOK_TONES[row.etat as keyof typeof WEBHOOK_TONES] ?? "neutral"}
                      >
                        {t.states[row.etat] ?? row.etat}
                      </StatusBadge>
                      {row.etat === "bloquee" ? (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {t.blockedHint}
                        </span>
                      ) : (
                        row.failed_at && (
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {t.lastFailure(formatDayTime(row.failed_at))}
                          </span>
                        )
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums">{row.failures}</td>
                    <td className="py-3 font-mono text-xs break-all">{row.last_error ?? f.none}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} total={total} hrefFor={(p) => href({ page: p })} />
      </Card>
      <p className="max-w-3xl text-sm text-muted-foreground">{t.help}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Factures électroniques
// ---------------------------------------------------------------------------------------------

const fe = fr.admin.einvoices;

const EINVOICE_TONES = {
  reliee: "success",
  en_cours: "primary",
  transfert: "primary",
  ailleurs: "warning",
  refusee: "danger",
  a_reconnecter: "danger",
  deliee: "neutral",
} as const;

/**
 * Suivi technique, onglet « Factures électroniques » (lot 120, F-313, ADR 0504) : entreprises
 * reliées à SUPER PDP, de la plus récente erreur à la plus ancienne. Le code d'erreur est court et
 * technique, sans donnée personnelle.
 */
export function EInvoicesScreen() {
  const { data } = useAdminView("technique-factures");
  if (data === undefined) return <PageLoading inMain />;
  const { rows } = data;
  const failing = rows.filter(
    (row) =>
      row.last_error ||
      row.statuses_failed > 0 ||
      row.reports_failed > 0 ||
      row.ereporting_error ||
      row.last_declaration_status === "refusee",
  ).length;
  const er = fe.ereporting;
  return (
    <div className="flex flex-col gap-6">
      <AdminSectionHeader
        set="technical"
        current="einvoices"
        counts={{ einvoices: failing }}
        lead={fe.intro}
      />
      <Card className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground" role="status">
          {f.results(rows.length)}
        </p>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{fe.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[52rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {fe.columns.company}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {fe.columns.state}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {fe.columns.lastSync}
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-normal">
                    {fe.columns.received}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {fe.columns.statuses}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {er.column}
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    {fe.columns.error}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.artisan_id} className="border-t border-border align-top">
                    <td className="py-3 pr-4">
                      <Link
                        href={`/admin/artisans/${row.artisan_id}` as AnyRoute}
                        className="font-medium hover:underline"
                      >
                        {row.raison_sociale || fe.unnamed}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {[
                          fe.env[row.env] ?? row.env,
                          fe.connectedOn(formatDayMonthShort(row.connected_at)),
                        ].join(" · ")}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        tone={
                          EINVOICE_TONES[row.status as keyof typeof EINVOICE_TONES] ?? "neutral"
                        }
                      >
                        {fe.states[row.status] ?? row.status}
                      </StatusBadge>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {row.last_sync_at ? formatDayTime(row.last_sync_at) : fe.neverSynced}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums">{row.received_count}</td>
                    <td className={`py-3 pr-4 ${row.statuses_failed > 0 ? "text-danger" : ""}`}>
                      {fe.statuses(row.statuses_pending, row.statuses_failed)}
                    </td>
                    <td
                      className={`py-3 pr-4 ${
                        row.reports_failed > 0 || row.last_declaration_status === "refusee"
                          ? "text-danger"
                          : ""
                      }`}
                    >
                      {row.ereporting_by
                        ? (er.by[row.ereporting_by] ?? row.ereporting_by)
                        : er.notAnswered}
                      {row.ereporting_by === "menao" && (
                        <span className="block text-xs text-muted-foreground">
                          {[
                            er.sent(row.reports_sent, row.reports_failed),
                            row.last_declaration_status && row.last_declaration_period_end
                              ? er.declaration[row.last_declaration_status]?.(
                                  formatDayMonthShort(row.last_declaration_period_end),
                                )
                              : null,
                            row.ereporting_error,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </td>
                    <td className="py-3 font-mono text-xs break-all">
                      {row.last_error ? (
                        <>
                          {row.last_error}
                          {row.last_error_at && (
                            <span className="block font-sans text-muted-foreground">
                              {fe.errorOn(formatDayTime(row.last_error_at))}
                            </span>
                          )}
                        </>
                      ) : (
                        f.none
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="max-w-3xl text-sm text-muted-foreground">{fe.help}</p>
      <p className="max-w-3xl text-sm text-muted-foreground">{er.help}</p>
      <EmissionsCard rows={data.emissions} />
    </div>
  );
}

const EMISSION_TONES = {
  en_correction: "danger",
  rejetee: "danger",
  refusee: "danger",
  litige: "warning",
  suspendue: "warning",
  a_envoyer: "primary",
  deposee: "neutral",
  recue: "neutral",
} as const;

/** Factures envoyées aux clients pros à surveiller (lot 122) : bloquées, refusées, sans nouvelles. */
function EmissionsCard({
  rows,
}: {
  rows: readonly {
    invoice_id: string;
    artisan_id: string;
    raison_sociale: string | null;
    numero: string;
    state: string;
    reason_code: string | null;
    last_error: string | null;
    attempts: number;
    updated_at: string;
  }[];
}) {
  const em = fe.emissions;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-heading text-lg font-semibold">{em.title}</h2>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{em.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="admin-table w-full min-w-[44rem] text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-4 font-normal">
                  {em.columns.company}
                </th>
                <th scope="col" className="py-2 pr-4 font-normal">
                  {em.columns.invoice}
                </th>
                <th scope="col" className="py-2 pr-4 font-normal">
                  {em.columns.detail}
                </th>
                <th scope="col" className="py-2 font-normal">
                  {em.columns.state}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.invoice_id} className="border-t border-border align-top">
                  <td className="py-3 pr-4">
                    <Link
                      href={`/admin/artisans/${row.artisan_id}` as AnyRoute}
                      className="font-medium hover:underline"
                    >
                      {row.raison_sociale || fe.unnamed}
                    </Link>
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    {row.numero}
                    <span className="block text-xs text-muted-foreground">
                      {formatDayTime(row.updated_at)}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs break-all">
                    {(() => {
                      const code = row.reason_code ?? row.last_error;
                      if (!code) return f.none;
                      const label = em.errors[code];
                      return label ? (
                        <span className="font-sans">
                          {label}
                          <span className="block font-mono text-muted-foreground">{code}</span>
                        </span>
                      ) : (
                        code
                      );
                    })()}
                    {row.attempts > 0 && (
                      <span className="block font-sans text-muted-foreground">
                        {em.attempts(row.attempts)}
                      </span>
                    )}
                  </td>
                  <td className="py-3">
                    <StatusBadge
                      tone={EMISSION_TONES[row.state as keyof typeof EMISSION_TONES] ?? "neutral"}
                    >
                      {em.states[row.state] ?? row.state}
                    </StatusBadge>
                    {(row.state === "en_correction" || row.state === "a_envoyer") && (
                      <RetryEmission invoiceId={row.invoice_id} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted-foreground">{em.help}</p>
    </Card>
  );
}

function RetryEmission({ invoiceId }: { invoiceId: string }) {
  const em = fe.emissions;
  const queryClient = useQueryClient();
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  if (state === "done") {
    return <span className="mt-1 block text-xs text-muted-foreground">{em.retried}</span>;
  }
  return (
    <span className="mt-2 flex flex-col gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={state === "busy"}
        onClick={async () => {
          setState("busy");
          const result = await retryEInvoiceEmission(invoiceId).catch(() => ({ ok: false }));
          setState(result.ok ? "done" : "failed");
          if (result.ok) void queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
        }}
      >
        {state === "busy" ? em.retrying : em.retry}
      </Button>
      {state === "failed" && <span className="text-xs text-danger">{em.retryFailed}</span>}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------
// Toute l'activité
// ---------------------------------------------------------------------------------------------

const act = fr.admin.activityLog;
const ACTIVITY_PATH = "/admin/activite";

/**
 * Toute l'activité de la plateforme (ADR 0146), du plus récent au plus ancien : 50 événements par
 * page, filtre par catégorie. La vue d'ensemble n'en montre que les 10 derniers.
 */
export function ActivityScreen() {
  const { data, isPlaceholderData } = useAdminView("activite");
  if (data === undefined) return <PageLoading inMain />;
  const { category, page, maxPages, items, hasNext, figures } = data;
  const t = act;
  const href = (next: { categorie?: string; page?: number }) => {
    const c = next.categorie ?? category;
    return listHref(ACTIVITY_PATH, { categorie: c === "tout" ? null : c, page: next.page ?? 1 });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin" className="ad-link">
          <ChevronLeft aria-hidden="true" className="size-4.5" />
          {fr.admin.sections.home}
        </Link>
        <h1 className="ad-title">{t.title}</h1>
        <p className="mt-1 text-muted-foreground">{t.intro}</p>
      </div>
      <FilterChips
        label={t.filtersLabel}
        items={ACTIVITY_CATEGORIES.map((key) => ({
          key,
          href: href({ categorie: key }),
          label: t.categories[key],
          active: key === category,
        }))}
      />
      <Card
        aria-busy={isPlaceholderData || undefined}
        className={`flex flex-col gap-4${busyClass(isPlaceholderData)}`}
      >
        <ActivityFeed items={items} now={new Date()} />
        <PagerLinks
          page={page}
          hasNext={hasNext && page < maxPages}
          hrefFor={(p) => href({ page: p })}
        />
        {page === maxPages && <p className="text-xs text-muted-foreground">{t.limit}</p>}
      </Card>
      {/* Tous les chiffres de MENAO, pour la direction : l'accueil n'en garde que quatre. */}
      {figures?.overview && (
        <section aria-label={t.figures} className="flex flex-col gap-4">
          <h2 className="text-[1.3125rem]">{t.figures}</h2>
          <KeyFigures overview={figures.overview} newArtisans={figures.newArtisans} />
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Journal d'audit
// ---------------------------------------------------------------------------------------------

const jr = fr.admin.journal;
const JOURNAL_PATH = "/admin/journal";

/**
 * Journal d'audit (spec §13, ADR 0052) : les actions de l'équipe et les actions automatiques, de la
 * plus récente à la plus ancienne, reliées à la fiche concernée.
 */
export function JournalScreen() {
  const { data, isPlaceholderData } = useAdminView("journal");
  if (data === undefined) return <PageLoading inMain />;
  const { filter, filters, query, page, rows, total, counts } = data;
  const t = jr;
  const href = (next: { file?: string; page?: number }) =>
    listHref(JOURNAL_PATH, {
      file: (next.file ?? filter) === "tous" ? null : (next.file ?? filter),
      q: query,
      page: next.page ?? 1,
    });

  return (
    <div className="flex flex-col gap-6">
      <SearchForm
        action={JOURNAL_PATH}
        label={t.searchLabel}
        placeholder={t.searchPlaceholder}
        query={query}
        keep={{ file: filter === "tous" ? null : filter }}
      />
      <FilterChips
        label={t.filtersLabel}
        items={filters.map((key) => ({
          key,
          href: href({ file: key }),
          label: t.filters[key] ?? key,
          count: counts[key],
          active: key === filter,
        }))}
      />
      <Card
        aria-busy={isPlaceholderData || undefined}
        className={`flex flex-col gap-4${busyClass(isPlaceholderData)}`}
      >
        <p className="text-sm text-muted-foreground" role="status">
          {f.results(total)}
        </p>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{f.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[46rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.when}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.action}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.target}
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    {t.columns.actor}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.log_id} className="border-t border-border align-top">
                    <td className="py-3 pr-4 whitespace-nowrap text-muted-foreground">
                      {formatDayTime(row.created_at)}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="font-medium">{t.actions[row.action] ?? row.action}</span>
                      {row.note && (
                        <span className="block max-w-md text-xs break-words text-muted-foreground">
                          {row.note}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {row.link ? (
                        <Link
                          href={row.link as AnyRoute}
                          className="text-primary underline-offset-2 hover:underline"
                        >
                          {row.cible ?? t.open}
                        </Link>
                      ) : (
                        (row.cible ?? f.none)
                      )}
                    </td>
                    <td className="py-3">
                      {row.automatique ? t.automatic : (row.acteur ?? t.unknownActor)}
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
