"use client";

import {
  COMMERCIAL_MONTHLY_TARGET,
  COMMERCIAL_TRADE_TARGETS,
  formatZoneCodes,
  paceWeek,
  sectorOfZone,
  upcomingTotal,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronDown, FileText, ShieldCheck, Sparkles } from "lucide-react";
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
import { EmployeeRedirect, useEmployee } from "@/components/commercial/employee";
import { EmptyState } from "@/components/empty-state";
import { ListPanel, ListRow, type ListTone } from "@/components/list-kit";
import { RealObject } from "@/components/objects/objects";
import { PaperSheet } from "@/components/objects/paper-sheet";
import { TapeBar } from "@/components/objects/tape-gauge";
import { PageLoading } from "@/components/page-loading";
import { KitPhoto } from "@/components/pro-landing/plans/kit-photo";
import { Alert, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import type { CommercialViews } from "@/lib/commercial/views";
import { formatDay, formatDayLong, formatDayMonth } from "@/lib/format";
import { frenchSpacing } from "@/lib/site/typography";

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

const backLink =
  "inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground";

// ---------------------------------------------------------------------------------------------
// Mes gains
// ---------------------------------------------------------------------------------------------

const BONUS_TONES: Record<string, ListTone> = {
  en_attente: "primary",
  validee: "warning",
  annulee: "neutral",
  payee: "success",
};

/**
 * « Gains » des commerciaux (F-65, lot 3, ADR 0207 ; gains, relevé et facture, ADR 0397 ;
 * seulement l'argent, ADR 0453) : gagné, à venir, payé, l'argent qui attend, le mois étape par
 * étape, les relevés, le barème des primes et leur détail, le secteur replié.
 */
export function ResultsScreen() {
  const t = fr.commercialResults;
  const employee = useEmployee();
  const { data: view } = useQuery(commercialQuery("resultats"));
  if (employee) return <EmployeeRedirect />;
  if (!view) return <PageLoading />;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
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
  const { data, bonuses, gains } = view;
  if (!gains) return <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>;
  const plans = [
    ["base", data.prime_abonnement_centimes, "base"],
    ["premium", data.prime_abonnement_premium_centimes, "premium"],
    ["entreprise", data.prime_abonnement_entreprise_centimes, "ultimate"],
  ] as const;

  return (
    <GainsOverview
      gains={gains}
      statements={view.statements}
      today={view.today}
      waiting={view.money}
      aside={
        <>
          <section aria-labelledby="primes" className="flex flex-col gap-3">
            <h2 id="primes" className="text-lg">
              {t.bonuses.title}
            </h2>
            <div className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card sm:p-5">
              {data.prime_validation_centimes == null && data.prime_abonnement_centimes == null ? (
                <p className="text-sm text-muted-foreground">{t.bonuses.notSet}</p>
              ) : (
                <>
                  {data.prime_validation_centimes != null && (
                    <div className="flex items-center gap-3">
                      <RealObject name="cocarde" className="size-12" />
                      <span className="flex-1 text-[0.9375rem]">{t.bonuses.perValidated}</span>
                      <b className="font-display text-[1.625rem]">
                        {money(data.prime_validation_centimes)}
                      </b>
                    </div>
                  )}
                  {data.prime_abonnement_centimes != null && (
                    <>
                      <p className="text-[0.8125rem] text-muted-foreground">
                        {t.bonuses.scale.subscription}
                      </p>
                      {/* Ce que l'artisan emporte avec chaque offre : caisse, servante, fourgon. */}
                      <ul className="grid grid-cols-3 gap-2 sm:gap-3">
                        {plans.map(([plan, cents, kit], i) => (
                          <li
                            key={plan}
                            className="flex flex-col overflow-clip rounded-input bg-background"
                          >
                            <KitPhoto kit={kit} wait={i * 180} />
                            <span className="flex flex-col px-3 py-2">
                              <span className="text-xs text-muted-foreground">
                                {t.bonuses.scale.plans[plan]}
                              </span>
                              <b className="font-display text-lg whitespace-nowrap">
                                {`+${moneyRounded(cents ?? data.prime_abonnement_centimes ?? 0)}`}
                              </b>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}
            </div>
            {view.bonusesError ? (
              <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
            ) : (
              bonuses.length > 0 && (
                <details className="group rounded-card bg-surface shadow-card">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[0.9375rem] font-semibold [&::-webkit-details-marker]:hidden">
                    {fr.commercialGains.bonusesDetail(bonuses.length)}
                    <ChevronDown
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <div className="flex flex-col gap-2 border-t border-border p-3">
                    <p className="px-1 text-[0.8125rem] text-muted-foreground">
                      {t.bonuses.pending(data.bonuses.pending)}
                    </p>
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
                    <p className="px-1 text-xs text-muted-foreground">{t.bonuses.rules}</p>
                  </div>
                </details>
              )
            )}
          </section>
          <SectorCard zone={view.zone} />
        </>
      }
    />
  );
}

/** Mon secteur et l'objectif par métier (ADR 0367), repliés sous leur résumé. */
function SectorCard({ zone }: { zone: readonly string[] }) {
  const t = fr.commercialResults;
  const sector = sectorOfZone(zone);
  return (
    <details className="group rounded-card bg-surface shadow-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-col">
          <b className="text-[0.9375rem]">{fr.commercialGains.sector}</b>
          <span className="truncate text-[0.8125rem] text-muted-foreground">
            {[
              sector ? t.sector.named(sector.number, sector.name) : t.sector.title,
              t.trades.perMonthTotal(COMMERCIAL_MONTHLY_TARGET),
            ].join(" · ")}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-3 border-t border-border px-4 py-4">
        <div className="flex flex-col gap-1">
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
      </div>
    </details>
  );
}

// ---------------------------------------------------------------------------------------------
// À venir, relevé et facturation
// ---------------------------------------------------------------------------------------------

/**
 * « À venir » (F-197, lot 86, ADR 0397) : chaque prime possible, ce qu'il manque pour la déclencher
 * (vérification du dossier, fin de l'essai, dossier à compléter). Rien n'est promis.
 */
const UPCOMING_OBJECTS = {
  verification: "chemise",
  essai: "reveil",
  dossier: "planchette",
} as const;

export function UpcomingScreen() {
  const t = fr.commercialGains.upcoming;
  const plans = fr.commercialResults.bonuses.scale.plans as Record<string, string>;
  const employee = useEmployee();
  const { data: view } = useQuery(commercialQuery("a-venir"));
  if (employee) return <EmployeeRedirect />;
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
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">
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
            <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface shadow-card">
              {items.map((item, i) => (
                <li
                  key={`${item.artisan}-${item.etape}-${i}`}
                  className="flex items-center gap-4 px-4 py-3 sm:px-5"
                >
                  <RealObject name={UPCOMING_OBJECTS[item.etape]} className="size-12" />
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
              <p className="flex items-center gap-4 rounded-card bg-surface px-4 py-3 text-[0.9375rem] leading-snug shadow-card sm:px-5">
                <RealObject name="planchette" className="size-14" />
                <span className="flex-1">{frenchSpacing(t.tip(quickest.artisan))}</span>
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
        <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title(view.month)}</h1>

        <PaperSheet
          as="section"
          className="flex flex-col gap-3 px-5 pt-5 pb-6 pl-9 sm:px-8 sm:pt-7 sm:pb-8 sm:pl-12"
        >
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
                <dd className="shrink-0 text-right font-semibold">{value}</dd>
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
        </PaperSheet>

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
  const employee = useEmployee();
  const { data: view } = useQuery(commercialQuery("facturation"));
  if (employee) return <EmployeeRedirect />;
  if (!view) return <PageLoading />;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link href={"/commercial/outils" as Route} className={backLink}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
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
  const employee = useEmployee();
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
            <section className="flex flex-col gap-4 rounded-[1.375rem] bg-surface p-5 shadow-card sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-2">
                  <span className="text-[0.9375rem] font-semibold text-primary-strong">
                    {t.eyebrow}
                  </span>
                  <h1 className="text-[1.625rem] leading-tight font-bold">{challenge.title}</h1>
                  <div className="flex items-baseline gap-2">
                    <b className="font-display text-[3rem] leading-none">{challenge.done}</b>
                    <span className="text-[0.9375rem] text-muted-foreground">
                      {t.of(challenge.target)}
                    </span>
                  </div>
                </div>
                <RealObject name="coupe" className="h-32 w-28 sm:h-40 sm:w-36" />
              </div>
              <TapeBar large percent={progress.percent} />
              <span className="text-[0.9375rem] leading-snug text-label">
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
                    <span className="flex size-[2.125rem] shrink-0 items-center justify-center rounded-full bg-background text-xs font-extrabold text-label">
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
              {employee ? t.freeEmployee : t.free}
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
 * « Ma semaine » (lot 106, ADR 0453) : le rythme de la semaine, semaine par semaine, l'objectif
 * commun et le classement, puis le bilan du lundi (F-198, ADR 0398) : la semaine passée en
 * chiffres et, s'il a dicté des comptes rendus, 3 conseils tirés d'eux, chacun avec sa source.
 */
export function WeekScreen() {
  const t = fr.commercialCoach.week;
  const employee = useEmployee();
  const { data: view } = useQuery(commercialQuery("semaine"));
  if (!view) return <PageLoading />;
  const review = view.kind === "ok" ? view.review : null;
  const tips = view.kind === "ok" ? view.tips : [];
  const pace = view.kind === "ok" ? view.pace : null;
  const now = view.kind === "ok" ? view.now : "";
  const from = review ? shift(review.weekStart, -7) : null;
  const monday = pace ? paceWeek(pace.me.weeks, pace.today).semaine : null;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        {/* Salarié : c'est sa rubrique « Résultats », pas une page ouverte depuis l'accueil. */}
        {!employee && (
          <Link href={"/commercial/journee" as Route} className={backLink}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.back}
          </Link>
        )}
        <div className="flex flex-col gap-1">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          {monday && (
            <p className="text-[0.9375rem] text-muted-foreground">
              {t.range(formatDayMonth(monday), formatDayMonth(shift(monday, 6)))}
            </p>
          )}
        </div>
        {view.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : (
          <>
            {pace ? (
              <PacePanel pace={pace} now={now} />
            ) : (
              <Alert tone="error">{fr.commercialResults.pace.unavailable}</Alert>
            )}
            <section aria-labelledby="bilan" className="flex flex-col gap-3">
              <h2 id="bilan" className="text-lg">
                {t.reviewTitle}
              </h2>
              {!review || !from ? (
                <p className="rounded-card bg-surface px-4 py-3.5 text-sm text-label shadow-card">
                  {t.none}
                </p>
              ) : (
                <>
                  <div className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
                    <span className="text-[0.8125rem] text-muted-foreground">
                      {t.reviewRange(
                        formatDayMonth(from),
                        formatDayMonth(shift(review.weekStart, -1)),
                      )}
                    </span>
                    <dl className="grid grid-cols-3 gap-2">
                      {(["visites", "inscrits", "valides"] as const).map((key) => (
                        <div
                          key={key}
                          className="flex flex-col-reverse gap-0.5 rounded-input bg-background p-3"
                        >
                          <dt className="text-xs text-muted-foreground">{t.stats[key]}</dt>
                          <dd className="text-[1.375rem] font-bold tabular-nums">
                            {review.stats[key] ?? 0}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                  {tips.length === 0 ? (
                    <p className="rounded-card bg-background px-4 py-3 text-sm text-label">
                      {t.noTips}
                    </p>
                  ) : (
                    <div className="flex flex-col rounded-card bg-surface p-4 shadow-card">
                      <h3 className="flex items-center gap-2 pb-2 text-[1.0625rem] font-semibold">
                        <Sparkles aria-hidden="true" className="size-4 text-primary-strong" />
                        {t.tipsTitle}
                      </h3>
                      <ol className="flex flex-col">
                        {tips.map((tip, i) => (
                          <li
                            key={i}
                            className="flex flex-col gap-1.5 border-t border-border py-3.5"
                          >
                            <b className="text-[0.9375rem]">
                              {i + 1}. {tip.title}
                            </b>
                            <p className="text-[0.84375rem] leading-relaxed text-label">
                              {frenchSpacing(tip.text)}
                            </p>
                            <p className="text-xs text-muted-foreground italic">{tip.source}</p>
                          </li>
                        ))}
                      </ol>
                      <TipsFeedback given={review.feedback} />
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
