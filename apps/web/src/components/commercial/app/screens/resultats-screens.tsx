"use client";

import {
  COMMERCIAL_MONTHLY_TARGET,
  COMMERCIAL_TRADE_TARGETS,
  formatZoneCodes,
  sectorOfZone,
  upcomingTotal,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, FileText, ShieldCheck, Sparkles } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ScreenProps } from "@/components/app/screens";
import { TipsFeedback } from "@/components/commercial/coach/tips-feedback";
import { BillingForm } from "@/components/commercial/gains/billing-form";
import { GainsOverview } from "@/components/commercial/gains/gains-overview";
import { DepositInvoice, IssueInvoice } from "@/components/commercial/gains/invoice-actions";
import { DocumentUpload } from "@/components/commercial/field/document-upload";
import { PacePanel } from "@/components/commercial/pace-panel";
import { EmptyState } from "@/components/empty-state";
import { ListPanel, ListRow, type ListTone } from "@/components/list-kit";
import { PageLoading } from "@/components/page-loading";
import { Alert, buttonClasses, Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import type { CommercialViews } from "@/lib/commercial/views";
import { formatDay, formatDayLong, formatDayMonth } from "@/lib/format";

/**
 * Écrans du groupe « resultats » de l'espace commercial, affichés par le navigateur (navigation
 * sans serveur, ADR 0418) : mes gains, primes à venir, relevé du mois, facturation, défi d'équipe
 * et bilan du lundi. Même affichage que les anciennes pages ; les données viennent du cache.
 */

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
// Montants arrondis à l'euro (« À venir »).
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const moneyRounded = (cents: number) => roundEuros.format(Math.round(cents / 100));
const count = (n: number) => n.toLocaleString("fr-FR");
// Mois AAAA-MM → « oct. 2026 » (colonne étroite sur téléphone).
const monthLabel = new Intl.DateTimeFormat("fr-FR", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const backLink =
  "inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground";

// ---------------------------------------------------------------------------------------------
// Mes gains
// ---------------------------------------------------------------------------------------------

const PIPELINE = ["a_contacter", "rdv_pris", "demo_faite", "pas_interesse"] as const;

const BONUS_TONES: Record<string, ListTone> = {
  en_attente: "primary",
  validee: "warning",
  annulee: "neutral",
  payee: "success",
};

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1.5 bg-surface px-5 py-4">
      <dt className="text-sm font-semibold text-label">{label}</dt>
      <dd className="font-display text-xl leading-tight font-bold tracking-tight tabular-nums sm:text-2xl">
        {value}
      </dd>
      {hint && <dd className="text-[0.8125rem] text-muted-foreground">{hint}</dd>}
    </div>
  );
}

/**
 * « Mes gains » des commerciaux (F-65, lot 3, ADR 0207 ; ma semaine, ADR 0381 ; gains, relevé et
 * facture en tête, ADR 0397) : inscrits, validés et abonnés (mois en cours et total), objectif du
 * mois s'il est fixé, prospects suivis, les six derniers mois, puis les primes (montants fixés par
 * l'équipe, en attente, à payer, payées) et leur règle.
 */
export function ResultsScreen() {
  const t = fr.commercialResults;
  const { data: view } = useQuery(commercialQuery("resultats"));
  if (!view) return <PageLoading />;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {t.title}
          </h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
        </div>

        {view.kind === "missing" ? (
          <Alert tone="info">{fr.commercialSpace.missing}</Alert>
        ) : view.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : view.kind === "unavailable" ? (
          <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
        ) : (
          <ResultsBody view={view} />
        )}
      </div>
    </main>
  );
}

type ResultsView = Extract<CommercialViews["resultats"], { kind: "ok" }>;

function ResultsBody({ view }: { view: ResultsView }) {
  const t = fr.commercialResults;
  const { data, bonuses, pace, gains } = view;
  const validationAmount =
    data.prime_validation_centimes != null ? money(data.prime_validation_centimes) : null;
  const subscriptionAmount =
    data.prime_abonnement_centimes != null ? money(data.prime_abonnement_centimes) : null;
  const target = data.objectif_valides_mois ?? null;

  return (
    <>
      {gains && (
        <GainsOverview
          gains={gains}
          statements={view.statements}
          bonuses={bonuses}
          today={view.today}
        />
      )}
      {pace ? <PacePanel pace={pace} /> : <Alert tone="error">{t.pace.unavailable}</Alert>}
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-border bg-border shadow-card sm:grid-cols-3">
        <Tile
          label={t.figures.signups}
          value={t.figures.thisMonth(data.signups_month)}
          hint={t.figures.total(data.signups)}
        />
        <Tile
          label={t.figures.validated}
          value={t.figures.thisMonth(data.validated_month)}
          hint={t.figures.total(data.validated)}
        />
        <Tile
          label={t.figures.subscribed}
          value={t.figures.thisMonth(data.subscribed_month)}
          hint={t.figures.total(data.subscribed)}
        />
      </dl>

      {/* Refonte « Nette » (ADR 0260) : prospects et mois à gauche, objectif et primes à droite. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="pipeline" className="flex flex-col gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 id="pipeline" className="text-lg">
                {t.pipeline.title}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t.pipeline.followed(data.pipeline.followed)}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border shadow-card sm:grid-cols-4">
              {PIPELINE.map((key) => (
                <Tile
                  key={key}
                  label={fr.commercialProspects.status[key] ?? key}
                  value={count(data.pipeline[key])}
                />
              ))}
            </dl>
          </section>

          <section aria-labelledby="mois" className="flex flex-col gap-3">
            <h2 id="mois" className="text-lg">
              {t.months.title}
            </h2>
            <div className="overflow-x-auto rounded-card border border-border bg-surface shadow-card">
              <table className="w-full text-left text-sm">
                <caption className="px-4 pt-4 text-left text-sm text-muted-foreground sm:px-5">
                  {t.months.caption}
                </caption>
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th scope="col" className="px-4 py-2 font-medium sm:px-5">
                      {t.months.month}
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">
                      {t.figures.signups}
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">
                      {t.figures.validated}
                    </th>
                    <th scope="col" className="py-2 pr-4 pl-2 text-right font-medium sm:pr-5">
                      {t.figures.subscribed}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.by_month.map((m) => (
                    <tr key={m.month}>
                      <th scope="row" className="px-4 py-3 font-normal sm:px-5">
                        {monthLabel.format(new Date(`${m.month}-15T12:00:00Z`))}
                      </th>
                      <td className="px-2 py-3 text-right tabular-nums">{count(m.signups)}</td>
                      <td className="px-2 py-3 text-right tabular-nums">{count(m.validated)}</td>
                      <td className="py-3 pr-4 pl-2 text-right tabular-nums sm:pr-5">
                        {count(m.subscribed)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <div className="flex flex-col gap-6">
          <SectorCard zone={view.zone} />
          {target !== null && (
            <Card className="flex flex-col gap-3">
              <p className="text-[0.9375rem] font-medium">
                {t.objective(data.validated_month, target)}
              </p>
              <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-background">
                <div
                  className="h-full rounded-full bg-success"
                  style={{
                    width: `${Math.min(100, Math.round((data.validated_month / target) * 100))}%`,
                  }}
                />
              </div>
            </Card>
          )}

          <section aria-labelledby="primes" className="flex flex-col gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 id="primes" className="text-lg">
                {t.bonuses.title}
              </h2>
              {validationAmount || subscriptionAmount ? (
                <div className="flex flex-col gap-2 text-sm text-muted-foreground">
                  {validationAmount && <p>{t.bonuses.scale.validation(validationAmount)}</p>}
                  {subscriptionAmount && (
                    <>
                      <p>{t.bonuses.scale.subscription}</p>
                      <ul className="grid grid-cols-3 gap-2">
                        {(
                          [
                            ["base", data.prime_abonnement_centimes],
                            ["premium", data.prime_abonnement_premium_centimes],
                            ["entreprise", data.prime_abonnement_entreprise_centimes],
                          ] as const
                        ).map(([plan, cents]) => (
                          <li
                            key={plan}
                            className="flex flex-col rounded-input border border-border bg-surface px-3 py-2"
                          >
                            <span className="text-xs">{t.bonuses.scale.plans[plan]}</span>
                            <b className="text-base text-foreground tabular-nums">
                              + {money(cents ?? data.prime_abonnement_centimes ?? 0)}
                            </b>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t.bonuses.notSet}</p>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border shadow-card">
              <Tile label={t.bonuses.validated} value={money(data.bonuses.validated_cents)} />
              <Tile label={t.bonuses.paid} value={money(data.bonuses.paid_cents)} />
            </dl>
            <p className="text-sm text-muted-foreground">
              {t.bonuses.pending(data.bonuses.pending)}
            </p>
            {view.bonusesError ? (
              <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
            ) : bonuses.length === 0 ? (
              <EmptyState illustration="documents">{t.bonuses.empty}</EmptyState>
            ) : (
              <ListPanel label={t.bonuses.listLabel}>
                {bonuses.map((b) => {
                  // En attente : date prévue de la vérification ; ensuite, sa date réelle.
                  const checked =
                    b.status === "en_attente" ? b.validate_after : (b.validated_at ?? null);
                  return (
                    <ListRow
                      key={b.id}
                      title={b.artisan || fr.commercialSpace.signups.unnamed}
                      detail={[
                        t.bonuses.kind[b.kind] ?? b.kind,
                        checked
                          ? b.status === "en_attente"
                            ? t.bonuses.checkOn(formatDay(checked))
                            : t.bonuses.delay(formatDay(checked))
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      value={b.amount_cents != null ? money(b.amount_cents) : undefined}
                      status={{
                        text: t.bonuses.status[b.status] ?? b.status,
                        tone: BONUS_TONES[b.status] ?? "neutral",
                      }}
                    />
                  );
                })}
              </ListPanel>
            )}
            <p className="text-xs text-muted-foreground">{t.bonuses.rules}</p>
          </section>
        </div>
      </div>
    </>
  );
}

/** Mon secteur et l'objectif par métier (ADR 0367). */
function SectorCard({ zone }: { zone: readonly string[] }) {
  const t = fr.commercialResults;
  const sector = sectorOfZone(zone);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg">{t.sector.title}</h2>
        <p className="text-[0.9375rem] font-semibold">
          {sector
            ? t.sector.named(sector.number, sector.name)
            : zone.length
              ? t.sector.custom(formatZoneCodes(zone))
              : t.sector.none}
        </p>
        {sector && <p className="text-sm text-muted-foreground">{sector.communes}</p>}
        <p className="text-sm text-muted-foreground">{t.sector.balance}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <h3 className="text-[0.9375rem] font-semibold">{t.trades.title}</h3>
        <p className="text-[0.8125rem] text-muted-foreground">{t.trades.lead}</p>
        <table className="w-full text-sm">
          <thead className="sr-only">
            <tr>
              <th scope="col">{t.trades.trade}</th>
              <th scope="col">{t.trades.perMonth}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {COMMERCIAL_TRADE_TARGETS.map((row) => (
              <tr key={row.trade}>
                <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                  {row.trade}
                </th>
                <td className="py-1.5 text-right font-semibold tabular-nums">{row.perMonth}</td>
              </tr>
            ))}
            <tr>
              <th scope="row" className="py-1.5 pr-2 text-left font-semibold">
                {t.trades.total}
              </th>
              <td className="py-1.5 text-right font-bold tabular-nums">
                {COMMERCIAL_MONTHLY_TARGET}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// À venir, relevé et facturation
// ---------------------------------------------------------------------------------------------

/**
 * « À venir » (F-197, lot 86, ADR 0397) : chaque prime possible, ce qu'il manque pour la déclencher
 * (vérification du dossier, fin de l'essai, dossier à compléter). Rien n'est promis.
 */
export function UpcomingScreen() {
  const t = fr.commercialGains.upcoming;
  const plans = fr.commercialResults.bonuses.scale.plans as Record<string, string>;
  const { data: view } = useQuery(commercialQuery("a-venir"));
  if (!view) return <PageLoading />;
  const gains = view.kind === "ok" ? view.gains : null;
  const items = gains?.a_venir ?? [];
  const quickest = items.find((i) => i.etape === "dossier");

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link href={"/commercial/resultats" as Route} className={backLink}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
            {t.title(moneyRounded(upcomingTotal(items)))}
          </h1>
          <p className="text-[0.9375rem] text-label">{t.intro}</p>
        </div>
        {view.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : !gains ? (
          <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
        ) : items.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : (
          <>
            <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-card">
              {items.map((item, i) => (
                <li
                  key={`${item.artisan}-${item.etape}-${i}`}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate text-[0.90625rem]">{item.artisan}</b>
                    <span className="text-[0.78125rem] text-muted-foreground">
                      {item.etape === "essai"
                        ? t.essai(
                            item.date ? formatDayMonth(item.date) : null,
                            item.plan ? (plans[item.plan] ?? null) : null,
                          )
                        : t[item.etape]}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <b className="text-base text-success tabular-nums">
                      {item.centimes != null ? `+${moneyRounded(item.centimes)}` : "—"}
                    </b>
                    <span className="text-[0.71875rem] text-muted-foreground">
                      {t.when[item.etape]}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            {quickest && (
              <p className="flex items-start gap-2.5 rounded-card bg-primary-soft px-4 py-3 text-[0.84375rem] leading-snug">
                <Sparkles
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-primary-strong"
                />
                <span>{t.tip(quickest.artisan)}</span>
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}

/**
 * Le relevé du mois et sa facture (F-197, lot 86, ADR 0397) : facture préparée à émettre en un
 * toucher après vérification, ou facture du conseiller à déposer ; puis son état jusqu'au virement.
 */
export function StatementScreen({ params }: ScreenProps) {
  const t = fr.commercialGains.statement;
  const { data: view } = useQuery(commercialQuery("releve", params.id));
  if (!view) return <PageLoading />;
  if (view.kind === "suspended") {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6">
        <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
      </main>
    );
  }
  if (view.kind === "absent") notFound();
  const { invoice, totals } = view;
  const docs = `/commercial/documents/${view.id}`;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link href={"/commercial/resultats" as Route} className={backLink}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
          {t.title(view.month)}
        </h1>

        <section className="flex flex-col gap-2.5 rounded-card border border-border bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <b className="text-[1.0625rem]">{view.number ?? "—"}</b>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                invoice?.paidAt
                  ? "bg-success-soft text-success"
                  : invoice
                    ? "bg-success-soft text-success"
                    : "bg-primary-soft text-primary-strong"
              }`}
            >
              {t.status[view.status]}
            </span>
          </div>
          <dl className="flex flex-col text-sm">
            {[
              [
                t.lines(view.lineCount, formatDayMonth(view.periodEnd)),
                `${money(view.totalCents)} HT`,
              ],
              [
                t.vat,
                invoice?.mode === "deposee"
                  ? t.vatUnknown
                  : view.vatMode === "assujetti"
                    ? `${t.vatRate} · ${money(totals?.vat ?? 0)}`
                    : t.vatExempt,
              ],
              ...(totals && invoice?.mode !== "deposee" ? [[t.toPay, money(totals.ttc)]] : []),
              [t.transfer, formatDayLong(view.payout)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 border-t border-border py-1.5">
                <dt className="text-label">{label}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-2 sm:flex-row">
            {invoice?.mode !== "deposee" && view.hasBilling && (
              <Link
                href={`${docs}?type=facture` as Route}
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                <FileText aria-hidden="true" className="size-4" />
                {t.viewInvoice}
              </Link>
            )}
            {view.depositedUrl && (
              <a
                href={view.depositedUrl}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                <FileText aria-hidden="true" className="size-4" />
                {t.viewDeposited}
              </a>
            )}
            <Link
              href={docs as Route}
              className={buttonClasses({ variant: "secondary", size: "sm" })}
            >
              <FileText aria-hidden="true" className="size-4" />
              {t.viewStatement}
            </Link>
          </div>
        </section>

        {!invoice &&
          (view.hasBilling ? (
            <IssueInvoice statementId={view.id} />
          ) : (
            <Alert tone="info">
              {t.needBilling}{" "}
              <Link href={"/commercial/facturation" as Route} className="font-semibold underline">
                {t.billingLink}
              </Link>
            </Alert>
          ))}
        {(!invoice || (invoice.mode === "deposee" && !invoice.paidAt)) && (
          <DepositInvoice statementId={view.id} replace={invoice?.mode === "deposee"} />
        )}
        <p className="text-[0.8125rem] text-muted-foreground">{t.note}</p>
      </div>
    </main>
  );
}

/**
 * Informations de facturation du conseiller (F-197, lot 86, ADR 0397), depuis « Bien démarrer » :
 * elles servent à préparer sa facture chaque mois. Le RIB déposé reste à côté.
 */
export function BillingScreen() {
  const t = fr.commercialGains.billing;
  const { data: view } = useQuery(commercialQuery("facturation"));
  if (!view) return <PageLoading />;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link href={"/commercial/outils" as Route} className={backLink}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
            {t.title}
          </h1>
          <p className="text-[0.9375rem] text-label">{t.intro}</p>
        </div>
        {view.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : (
          <>
            <BillingForm initial={view.initial} locked={view.locked} />
            <div className="flex items-center gap-3 rounded-card border border-border bg-surface p-4">
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-[0.90625rem]">{t.rib}</b>
                <span className="text-[0.78125rem] text-muted-foreground">
                  {view.ribDeposeLe ? t.ribDone(formatDay(view.ribDeposeLe)) : t.ribTodo}
                </span>
              </span>
              <DocumentUpload kind="rib" label={view.ribDeposeLe ? t.ribReplace : t.ribAction} />
            </div>
          </>
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------------------------
// Défi d'équipe et bilan du lundi
// ---------------------------------------------------------------------------------------------

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/**
 * Défi d'équipe (F-199, lot 88, ADR 0399) : un objectif commun et facultatif, la part de chacun par
 * ordre alphabétique ; aucun quota, aucun classement, aucun effet sur les primes.
 */
export function ChallengeScreen() {
  const t = fr.commercialTeam.challenge;
  const { data: view } = useQuery(commercialQuery("defi"));
  if (!view) return <PageLoading />;
  const challenge = view.kind === "ok" ? view.challenge : null;
  const progress = view.kind === "ok" ? view.progress : null;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link href={"/commercial/journee" as Route} className={backLink}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        {view.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : !challenge || !progress ? (
          <EmptyState illustration="documents">{t.none}</EmptyState>
        ) : (
          <>
            <section className="flex flex-col gap-3 rounded-[1.25rem] bg-[linear-gradient(150deg,var(--color-primary)_0%,#2c3f86_100%)] p-5 text-white">
              <span className="text-xs font-bold tracking-[0.06em] uppercase opacity-80">
                {t.eyebrow}
              </span>
              <h1 className="text-[1.5rem] leading-tight font-bold text-white">
                {challenge.title}
              </h1>
              <div className="flex items-baseline gap-2">
                <b className="text-[2.75rem] leading-none tabular-nums">{challenge.done}</b>
                <span className="text-[0.9375rem] opacity-85">{t.of(challenge.target)}</span>
              </div>
              <span className="h-2.5 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-white"
                  style={{ width: `${progress.percent}%` }}
                />
              </span>
              <span className="text-[0.84375rem] opacity-90">
                {progress.reached ? t.reached : t.remaining(progress.remaining, progress.daysLeft)}
                {challenge.reward ? ` ${t.reward(challenge.reward)}` : ""}
              </span>
            </section>
            <section className="flex flex-col rounded-card border border-border bg-surface p-4 shadow-card">
              <h2 className="text-[1.0625rem]">{t.contributions}</h2>
              <p className="pb-1 text-[0.78125rem] text-muted-foreground">{t.contributionsHint}</p>
              <ul>
                {challenge.members.map((m) => (
                  <li key={m.nom} className="flex items-center gap-3 border-t border-border py-2.5">
                    <span className="flex size-[2.125rem] shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-extrabold text-primary-strong">
                      {initials(m.nom)}
                    </span>
                    <span className="flex-1 text-sm">
                      {m.nom} {m.me ? t.you : ""}
                    </span>
                    <b className="text-sm tabular-nums">+{m.valides}</b>
                  </li>
                ))}
              </ul>
            </section>
            <p className="flex items-start gap-2.5 rounded-card bg-background px-4 py-3 text-[0.8125rem] leading-snug text-label">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {t.free}
            </p>
          </>
        )}
      </div>
    </main>
  );
}

/** AAAA-MM-JJ décalé de n jours. */
const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * Bilan du lundi (F-198, lot 87, ADR 0398) : la semaine passée en chiffres et, s'il a dicté des
 * comptes rendus, 3 conseils tirés d'eux, chacun avec sa source.
 */
export function WeekScreen() {
  const t = fr.commercialCoach.week;
  const { data: view } = useQuery(commercialQuery("semaine"));
  if (!view) return <PageLoading />;
  const review = view.kind === "ok" ? view.review : null;
  const tips = view.kind === "ok" ? view.tips : [];
  const from = review ? shift(review.weekStart, -7) : null;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link href={"/commercial/journee" as Route} className={backLink}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
          {t.title}
        </h1>
        {view.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : !review || !from ? (
          <EmptyState illustration="documents">{t.none}</EmptyState>
        ) : (
          <>
            <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
              <h2 className="text-[1.0625rem]">
                {t.range(formatDayMonth(from), formatDayMonth(shift(review.weekStart, -1)))}
              </h2>
              <dl className="grid grid-cols-3 gap-2">
                {(["visites", "inscrits", "valides"] as const).map((key) => (
                  <div key={key} className="flex flex-col gap-0.5 rounded-input bg-background p-3">
                    <dd className="text-[1.375rem] font-bold tabular-nums">
                      {review.stats[key] ?? 0}
                    </dd>
                    <dt className="text-xs text-muted-foreground">{t.stats[key]}</dt>
                  </div>
                ))}
              </dl>
            </section>
            {tips.length === 0 ? (
              <p className="rounded-card bg-background px-4 py-3 text-sm text-label">{t.noTips}</p>
            ) : (
              <section className="flex flex-col rounded-card border border-border bg-surface p-4 shadow-card">
                <h2 className="flex items-center gap-2 pb-2 text-[1.0625rem]">
                  <Sparkles aria-hidden="true" className="size-4 text-primary-strong" />
                  {t.tipsTitle}
                </h2>
                <ol className="flex flex-col">
                  {tips.map((tip, i) => (
                    <li key={i} className="flex flex-col gap-1.5 border-t border-border py-3.5">
                      <b className="text-[0.9375rem]">
                        {i + 1}. {tip.title}
                      </b>
                      <p className="text-[0.84375rem] leading-relaxed text-label">{tip.text}</p>
                      <p className="text-xs text-muted-foreground italic">{tip.source}</p>
                    </li>
                  ))}
                </ol>
                <TipsFeedback given={review.feedback} />
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
