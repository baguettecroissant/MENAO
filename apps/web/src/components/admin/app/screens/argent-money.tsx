"use client";

import { VOICE_COST_CENTS_PER_MINUTE, churnRate } from "@menao/core";
import Link from "next/link";
import { AdminSectionHeader } from "@/components/admin/admin-tabs";
import { FilterChips, Pagination, SearchForm, listHref } from "@/components/admin/list-controls";
import { SummaryTile, SummaryTiles, WebhookAlert } from "@/components/admin/money";
import { PageLoading } from "@/components/page-loading";
import { Alert, Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

/**
 * Argent de l'administration, affiché par le navigateur (navigation sans serveur, ADR 0419) :
 * paiements des chantiers, abonnements des artisans et recharges de minutes, en lecture seule.
 */

const f = fr.admin.followUp;
/** Liste en cours de relecture (changement de filtre, de recherche ou de page). */
const busyClass = (busy: boolean) => (busy ? "opacity-60 transition-opacity" : "");

// ---------------------------------------------------------------------------
// Paiements des chantiers
// ---------------------------------------------------------------------------

const PAYMENTS_PATH = "/admin/paiements";
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const eurosRounded = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const PAYMENT_TONES = {
  paye: "success",
  en_attente: "neutral",
  en_cours: "primary",
  echoue: "danger",
  annule: "neutral",
} as const;

/**
 * Paiements des chantiers (F-54, ADR 0051), en lecture seule : versés par les clients sur le
 * compte Stripe de l'artisan, MENAO n'encaisse rien (CLAUDE.md règle 12).
 */
export function PaymentsScreen() {
  const t = fr.admin.payments;
  const { data, isPlaceholderData } = useAdminView("paiements");
  if (data === undefined) return <PageLoading inMain />;
  const { filter, query, page, total, rows, summary } = data;
  const href = (next: { file?: string; page?: number }) =>
    listHref(PAYMENTS_PATH, {
      file: (next.file ?? filter) === "tous" ? null : (next.file ?? filter),
      q: query,
      page: next.page ?? 1,
    });

  return (
    <div className="flex flex-col gap-6">
      <WebhookAlert failures={data.webhookFailures} />
      {summary && (
        <SummaryTiles label={t.title}>
          <SummaryTile
            label={t.summary.paid}
            value={eurosRounded.format(summary.payes_30j_cents / 100)}
            hint={t.summary.paidCount(summary.payes_30j)}
          />
          <SummaryTile
            label={t.summary.paidTotal}
            value={eurosRounded.format(summary.payes_cents / 100)}
            hint={t.summary.paidTotalHint}
          />
          <SummaryTile
            label={t.summary.pending}
            value={eurosRounded.format(summary.en_cours_cents / 100)}
            hint={t.summary.pendingHint(summary.en_cours)}
          />
          <SummaryTile
            label={t.summary.failed}
            value={summary.echoues_7j.toLocaleString("fr-FR")}
            hint={t.summary.failedHint}
            tone={summary.echoues_7j > 0 ? "warning" : "default"}
          />
        </SummaryTiles>
      )}
      <SearchForm
        action={PAYMENTS_PATH}
        label={t.searchLabel}
        placeholder={t.searchPlaceholder}
        query={query}
        keep={{ file: filter === "tous" ? null : filter }}
      />
      <FilterChips
        label={t.filtersLabel}
        items={data.chips.map(({ key, count }) => ({
          key,
          href: href({ file: key }),
          label: t.filters[key] ?? key,
          count,
          active: key === filter,
        }))}
      />
      <Card
        className={`flex flex-col gap-4 ${busyClass(isPlaceholderData)}`}
        aria-busy={isPlaceholderData || undefined}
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
                    {t.columns.chantier}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.artisan}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.payment}
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-normal">
                    {t.columns.amount}
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    {t.columns.status}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.payment_id} className="border-t border-border align-top">
                    <td className="py-3 pr-4">
                      <Link
                        href={`/admin/chantiers/${row.chantier_id}` as AnyRoute}
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {row.chantier}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {row.client ?? f.none}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <Link
                        href={`/admin/artisans/${row.artisan_id}` as AnyRoute}
                        className="underline-offset-2 hover:text-primary-strong hover:underline"
                      >
                        {row.artisan ?? f.none}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">
                      {t.kinds[row.kind] ?? row.kind}
                      <span className="block text-xs text-muted-foreground">
                        {[
                          row.devis,
                          row.paid_at
                            ? t.paidOn(formatDay(row.paid_at))
                            : t.startedOn(formatDay(row.created_at)),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right font-medium tabular-nums">
                      {euros.format(row.amount_cents / 100)}
                    </td>
                    <td className="py-3">
                      <StatusBadge
                        tone={PAYMENT_TONES[row.status as keyof typeof PAYMENT_TONES] ?? "neutral"}
                      >
                        {t.statuses[row.status] ?? row.status}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} total={total} hrefFor={(p) => href({ page: p })} />
      </Card>
      <Link
        href={"/admin/technique/notifications" as AnyRoute}
        className="self-start text-sm font-medium text-primary underline-offset-2 hover:underline"
      >
        {t.webhooksLink} →
      </Link>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Abonnements des artisans
// ---------------------------------------------------------------------------

const SUBSCRIPTIONS_PATH = "/admin/abonnements";

const SUBSCRIPTION_TONES = {
  actifs: "success",
  essais: "primary",
  impayes: "danger",
  fin_programmee: "warning",
  resilies: "neutral",
  autres: "neutral",
} as const;

/** Échéance utile selon la situation : fin d'essai, prochain prélèvement, fin programmée ou passée. */
function nextDate(row: {
  situation: string;
  trial_end: string | null;
  current_period_end: string | null;
  ended_at: string | null;
}): string | null {
  const t = fr.admin.subscriptions;
  if (row.situation === "resilies") return row.ended_at && t.endedOn(formatDay(row.ended_at));
  if (row.situation === "fin_programmee")
    return row.current_period_end && t.endsOn(formatDay(row.current_period_end));
  if (row.situation === "essais") return row.trial_end && t.trialUntil(formatDay(row.trial_end));
  return row.current_period_end && t.renewsOn(formatDay(row.current_period_end));
}

/**
 * Abonnements des artisans (F-58, ADR 0051), en lecture seule : revenu mensuel récurrent,
 * essais, impayés et résiliations, au tarif des formules.
 */
export function SubscriptionsScreen() {
  const t = fr.admin.subscriptions;
  const stripeStatus = fr.admin.detail.subscriptionStatus;
  const { data, isPlaceholderData } = useAdminView("abonnements");
  if (data === undefined) return <PageLoading inMain />;
  const { filter, query, page, total, rows, summary } = data;
  const href = (next: { file?: string; page?: number }) =>
    listHref(SUBSCRIPTIONS_PATH, {
      file: (next.file ?? filter) === "tous" ? null : (next.file ?? filter),
      q: query,
      page: next.page ?? 1,
    });
  const churn = summary
    ? churnRate({ lost: summary.perdus_30j, atStart: summary.en_cours_30j })
    : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Onglets de la rubrique (ADR 0283) : abonnements, recharges de minutes. */}
      <AdminSectionHeader set="subscriptions" current="subscriptions" />
      <WebhookAlert failures={data.webhookFailures} />
      {summary && (
        <>
          <SummaryTiles label={t.title}>
            <SummaryTile
              label={t.summary.mrr}
              value={eurosRounded.format(summary.mrr_cents / 100)}
              hint={t.summary.mrrHint(summary.payants)}
            />
            <SummaryTile
              label={t.summary.trials}
              value={summary.essais.toLocaleString("fr-FR")}
              hint={t.summary.trialsHint(eurosRounded.format(summary.essais_cents / 100))}
            />
            <SummaryTile
              label={t.summary.unpaid}
              value={summary.impayes.toLocaleString("fr-FR")}
              hint={t.summary.unpaidHint(eurosRounded.format(summary.impayes_cents / 100))}
              tone={summary.impayes > 0 ? "danger" : "default"}
            />
            <SummaryTile
              label={t.summary.cancelled}
              value={summary.resilies_30j.toLocaleString("fr-FR")}
              hint={
                <>
                  {t.summary.churn(churn === null ? f.none : fr.review.percent(churn))}{" "}
                  <span className="block">{t.summary.churnHint}</span>
                </>
              }
            />
          </SummaryTiles>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Card className="flex min-w-0 flex-col gap-3">
              <h2 className="text-lg font-medium">{t.plans.title}</h2>
              <div className="overflow-x-auto">
                <table className="admin-table w-full min-w-[30rem] text-left text-sm">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-normal">
                        {t.plans.plan}
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-normal">
                        {t.plans.price}
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-normal">
                        {t.plans.paying}
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-normal">
                        {t.plans.trials}
                      </th>
                      <th scope="col" className="py-2 text-right font-normal">
                        {t.plans.mrr}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {summary.formules.map((plan) => (
                      <tr key={plan.code} className="border-t border-border">
                        <td className="py-2 pr-4 font-medium">{plan.nom}</td>
                        <td className="py-2 pr-4 text-right">
                          {eurosRounded.format(plan.prix_cents / 100)}
                        </td>
                        <td className="py-2 pr-4 text-right">{plan.payants}</td>
                        <td className="py-2 pr-4 text-right">{plan.essais}</td>
                        <td className="py-2 text-right font-medium">
                          {eurosRounded.format(plan.mrr_cents / 100)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {summary.sans_formule > 0 && (
                <p className="text-xs text-warning">{t.noPlan(summary.sans_formule)}</p>
              )}
            </Card>
            <dl className="flex flex-col gap-1 self-start rounded-card border border-border bg-surface p-5 shadow-card">
              <dt className="text-sm text-muted-foreground">{t.summary.scheduled}</dt>
              <dd className="text-2xl font-medium tracking-tight tabular-nums">
                {summary.fin_programmee.toLocaleString("fr-FR")}
              </dd>
              <dd className="text-xs text-muted-foreground">{t.summary.scheduledHint}</dd>
            </dl>
          </div>
        </>
      )}
      <SearchForm
        action={SUBSCRIPTIONS_PATH}
        label={t.searchLabel}
        placeholder={t.searchPlaceholder}
        query={query}
        keep={{ file: filter === "tous" ? null : filter }}
      />
      <FilterChips
        label={t.filtersLabel}
        items={data.chips.map(({ key, count }) => ({
          key,
          href: href({ file: key }),
          label: t.filters[key] ?? key,
          count,
          active: key === filter,
        }))}
      />
      <Card
        className={`flex flex-col gap-4 ${busyClass(isPlaceholderData)}`}
        aria-busy={isPlaceholderData || undefined}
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
                    {t.columns.artisan}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.plan}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.situation}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {t.columns.next}
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    {t.columns.since}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.artisan_id} className="border-t border-border align-top">
                    <td className="py-3 pr-4">
                      <Link
                        href={`/admin/artisans/${row.artisan_id}` as AnyRoute}
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {row.artisan ?? f.none}
                      </Link>
                      {row.siret && (
                        <span className="block text-xs text-muted-foreground tabular-nums">
                          {row.siret}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {row.formule ?? t.unknownPlan}
                      {row.prix_cents !== null && (
                        <span className="block text-xs text-muted-foreground">
                          {t.perMonth(eurosRounded.format(row.prix_cents / 100))}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        tone={
                          SUBSCRIPTION_TONES[row.situation as keyof typeof SUBSCRIPTION_TONES] ??
                          "neutral"
                        }
                      >
                        {t.situations[row.situation] ?? row.situation}
                      </StatusBadge>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {stripeStatus[row.status] ?? row.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4">{nextDate(row) ?? f.none}</td>
                    <td className="py-3">{formatDay(row.created_at)}</td>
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

// ---------------------------------------------------------------------------
// Recharges de minutes
// ---------------------------------------------------------------------------

const count = (n: number) => n.toLocaleString("fr-FR");
const eurosOf = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

/**
 * Abonnements, onglet « Recharges de minutes » (ADR 0283, rangées avant dans le suivi de l'IA) :
 * recharges vendues ce mois-ci (ADR 0233) et minutes de voix consommées par chaque artisan
 * (ADR 0231), sur le mois en cours, heure de Paris.
 */
export function TopUpsScreen() {
  const t = fr.admin.ai;
  const tu = t.topUps;
  const v = t.voice;
  const { data } = useAdminView("abonnements-recharges");
  if (data === undefined) return <PageLoading inMain />;
  const { topUps, usageError, usage } = data;

  return (
    <div className="flex flex-col gap-6">
      <AdminSectionHeader set="subscriptions" current="topUps" />
      {/* Recharges de minutes vendues ce mois-ci (ADR 0233). */}
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{tu.title}</h2>
        {topUps.count === 0 ? (
          <p className="text-sm text-muted-foreground">{tu.empty}</p>
        ) : (
          <SummaryTiles label={tu.title}>
            <SummaryTile label={tu.sold} value={count(topUps.count)} />
            <SummaryTile label={tu.revenue} value={eurosOf(topUps.cents)} />
            <SummaryTile label={tu.minutes} value={count(topUps.minutes)} />
            <SummaryTile
              label={tu.margin}
              value={eurosOf(topUps.cents - topUps.minutes * VOICE_COST_CENTS_PER_MINUTE)}
              hint={tu.marginHint}
            />
          </SummaryTiles>
        )}
      </Card>
      {/* L'assistante de chaque artisan (ADR 0231, 0670), toujours sur le mois en cours. */}
      <Card className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">{v.title}</h2>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{v.intro}</p>
        </div>
        {usageError ? (
          <Alert tone="error">{v.error}</Alert>
        ) : !usage.length ? (
          <p className="text-sm text-muted-foreground">{v.empty}</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="admin-table w-full min-w-[44rem] text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-normal">
                      {v.company}
                    </th>
                    <th scope="col" className="py-2 pr-4 font-normal">
                      {v.plan}
                    </th>
                    {[v.questions, v.spoken, v.phone, v.cost].map((label) => (
                      <th key={label} scope="col" className="py-2 pr-4 text-right font-normal">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {usage.map((row) => (
                    <tr key={row.artisan_id} className="border-t border-border">
                      <td className="py-3 pr-4">
                        <Link
                          href={`/admin/artisans/${row.artisan_id}` as AnyRoute}
                          className="font-medium text-primary underline-offset-2 hover:underline"
                        >
                          {row.entreprise}
                        </Link>
                      </td>
                      <td className="py-3 pr-4">
                        {fr.pro.planLimits.plans[row.formule] ?? f.none}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {v.questionsOf(count(row.questions), count(row.incluses))}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {count(Math.ceil(row.secondes_voix / 60))}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {count(Math.ceil(row.secondes_telephone / 60))}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <span className="inline-flex items-center gap-2">
                          {row.eleve && <StatusBadge tone="warning">{v.high}</StatusBadge>}
                          {eurosOf(row.cout_cents)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-muted-foreground">{v.highHint}</p>
          </>
        )}
      </Card>
    </div>
  );
}
