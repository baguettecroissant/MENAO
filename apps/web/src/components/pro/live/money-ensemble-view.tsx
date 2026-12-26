import { Receipt } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { RevenueCard } from "@/components/pro/dashboard-activity";
import { fr } from "@/i18n/fr";
import type { moneyEnsembleModel, RecentQuoteState } from "@/lib/artisan/money-ensemble-model";
import { formatDayShort, formatMonthName } from "@/lib/format";
import { RevenueBars, Thumb } from "./live-kit";

const t = fr.proLive.money;
const home = fr.proLive.home;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const eur = (cents: number) => euros.format(cents / 100);
const eurRound = (cents: number) => roundEuros.format(Math.round(cents / 100));

const card = "rounded-card border border-border bg-surface shadow-card";

/** Une couleur par état de devis, la même que la liste des devis et l'appli. */
const STATE_CHIP: Record<RecentQuoteState, string> = {
  brouillon: "bg-border/70 text-label",
  envoye: "bg-primary-soft text-primary-strong",
  signe: "bg-success-soft text-success",
  refuse: "bg-danger-soft text-danger",
  revision_demandee: "bg-warning-soft text-warning",
};

/** Couleur de la marge d'un chantier : bonne, faible, à perte (maquette P115Chantier). */
const PROFIT_TONE = { good: "text-success", low: "text-warning", loss: "text-danger" };

type Model = ReturnType<typeof moneyEnsembleModel>;

/**
 * « Vue d'ensemble » d'Argent (lot 102, F-246, ADR 0444) : le mois encaissé face au mois précédent
 * entier et ses barres, ce qui est à venir, en attente de signature ou à réclamer, la marge du mois,
 * les devis récents, puis le chiffre d'affaires de l'année (déplacé depuis l'accueil).
 */
export function MoneyEnsembleView({
  model,
  base = "/pro",
  notice,
  children,
}: {
  model: Model;
  base?: string;
  /** En tête de la vue : un bandeau discret, jamais bloquant (« Confirmez votre TVA »). */
  notice?: ReactNode;
  /** Sous la vue d'ensemble : le suivi (à encaisser, relances), selon la formule (ADR 0447). */
  children?: ReactNode;
}) {
  const { ensemble, figures, quoteCounts, recentQuotes, revenue, chantierProfits } = model;
  const month = formatMonthName(ensemble.month);
  const previous = formatMonthName(ensemble.previousMonth);
  const { margin } = ensemble;
  const activity = revenue.activity;
  return (
    // Largeur mesurée sur la page, menu déduit : sur iPad, les cartes passent l'une sous l'autre.
    <main className="@container flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 pt-5 pb-10 sm:px-6">
        <h2 className="sr-only">{t.title}</h2>
        {notice}

        {/* Le mois en cours face au mois précédent entier, barres des derniers mois. */}
        <section
          aria-labelledby="argent-mois"
          className={`${card} grid grid-cols-1 items-end gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-8`}
        >
          <div className="flex flex-col gap-2.5">
            <h3 id="argent-mois" className="text-[0.9375rem] font-bold">
              {t.collectedIn(month)}
            </h3>
            <p className="font-display text-[2.5rem] leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[3.25rem]">
              {eur(ensemble.monthCents)}
            </p>
            {ensemble.against && (
              <span
                className={`self-start rounded-chip px-2.5 py-1 text-xs font-bold ${
                  ensemble.against.kind === "depasse"
                    ? "bg-success-soft text-success"
                    : "bg-primary-soft text-primary-strong"
                }`}
              >
                {ensemble.against.kind === "depasse"
                  ? home.against.depasse(previous)
                  : home.against.en_cours(ensemble.against.percent, previous)}
              </span>
            )}
            <p className="text-sm leading-relaxed text-label">
              {ensemble.against && (
                <>
                  {home.previousMonth(previous, eur(model.previousCents))}
                  <br />
                </>
              )}
              {ensemble.since && (
                <span>
                  {t.since(
                    formatMonthName(ensemble.since.month),
                    eurRound(ensemble.since.cents),
                    ensemble.since.count,
                  )}
                </span>
              )}
            </p>
          </div>
          <RevenueBars bars={ensemble.bars} height={170} />
        </section>

        {/* Trois chiffres. */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <Figure
            label={t.upcoming}
            value={eurRound(figures.upcoming.cents)}
            hint={t.upcomingHint(figures.upcoming.count)}
          />
          <Figure
            label={t.pending}
            value={eur(figures.pending.cents)}
            hint={t.pendingHint(figures.pending.count)}
            accent
            href={`${base}/devis?onglet=envoyes`}
          />
          <Figure
            label={t.toCollect}
            value={eurRound(figures.toCollect.cents)}
            hint={t.toCollectHint(figures.toCollect.count)}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          <div
            className={`grid min-w-0 grid-cols-1 items-start gap-5 ${chantierProfits.length > 0 ? "@2xl:grid-cols-2 @4xl:grid-cols-1" : ""}`}
          >
            {/* Marge du mois : factures HT − dépenses HT. */}
            <section aria-labelledby="argent-marge" className={`${card} flex flex-col gap-3.5 p-5`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 id="argent-marge" className="text-[0.9375rem] font-bold">
                  {t.marginTitle(month)}
                </h3>
                <span className="text-[0.8125rem] text-muted-foreground">{t.marginHint}</span>
              </div>
              <p
                className={`font-display text-[2.125rem] leading-none font-bold tracking-[-0.03em] tabular-nums ${
                  margin.marginCents < 0 ? "text-danger" : ""
                }`}
              >
                {eur(margin.marginCents)}
              </p>
              <span
                role="img"
                aria-label={t.marginLabel(month)}
                className="flex h-3.5 overflow-hidden rounded-pill bg-background"
              >
                <span
                  className="bg-success"
                  style={{ flexGrow: Math.max(0, margin.marginCents), flexBasis: 0 }}
                />
                <span
                  className="bg-[#f59e0b]"
                  style={{ flexGrow: margin.expensesCents, flexBasis: 0 }}
                />
              </span>
              <dl className="flex flex-col gap-1 text-sm">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-success" />
                  <dt>{t.invoiced}</dt>
                  <dd className="font-bold tabular-nums">{eur(margin.incomeCents)}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-[#f59e0b]" />
                  <dt>{t.expenses(ensemble.expensesCount)}</dt>
                  <dd className="font-bold tabular-nums">{eur(margin.expensesCents)}</dd>
                </div>
              </dl>
              <Link
                href={`${base}/depenses/nouvelle` as Route}
                className="inline-flex min-h-10 items-center gap-2 self-start rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <Receipt aria-hidden="true" className="size-4" />
                {t.addExpense}
              </Link>
            </section>

            {/* Marge de mes chantiers (lot 115 B, F-301) : qui rapporte, qui coûte. */}
            {chantierProfits.length > 0 && (
              <section
                aria-labelledby="argent-marge-chantiers"
                className={`${card} flex flex-col px-5 pt-4 pb-1.5`}
              >
                <h3 id="argent-marge-chantiers" className="pb-2 text-[0.9375rem] font-bold">
                  {t.profitsTitle}
                </h3>
                <ul className="flex flex-col">
                  {chantierProfits.map((p) => (
                    <li key={p.chantierId} className="border-t border-border">
                      <Link
                        href={`${base}/chantiers/${p.chantierId}?onglet=argent` as Route}
                        aria-label={t.openProfit(p.title)}
                        className="-mx-2 flex items-center gap-3 rounded-input px-2 py-3 hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                      >
                        <span className="flex min-w-0 flex-1 flex-col">
                          <b className="truncate text-[0.90625rem]">{p.title}</b>
                          <span className="truncate text-[0.78125rem] text-muted-foreground">
                            {t.profitLine(p.clientName, p.expenseCount)}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end">
                          <b className="text-[0.90625rem] tabular-nums">
                            {p.marginCents < 0 ? `− ${eur(-p.marginCents)}` : eur(p.marginCents)}
                          </b>
                          <span className={`text-xs font-semibold ${PROFIT_TONE[p.tone]}`}>
                            {p.tone === "loss"
                              ? t.profitLoss
                              : p.marginPercent !== null
                                ? t.profitPercent(p.marginPercent)
                                : null}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Devis récents, une couleur par état. */}
          <section
            aria-labelledby="argent-devis"
            className={`${card} flex flex-col px-5 pt-5 pb-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
              <h3 id="argent-devis" className="text-[0.9375rem] font-bold">
                {t.quotesTitle}
              </h3>
              <span className="flex flex-wrap gap-1.5">
                {(Object.keys(quoteCounts) as (keyof typeof quoteCounts)[]).map((state) => (
                  <span
                    key={state}
                    className={`rounded-chip px-2 py-0.5 text-xs font-bold ${STATE_CHIP[state]}`}
                  >
                    {t.stateCount(t.states[state], quoteCounts[state])}
                  </span>
                ))}
              </span>
            </div>
            {recentQuotes.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">{t.noQuotes}</p>
            ) : (
              <ul className="flex flex-col">
                {recentQuotes.map((q) => (
                  <li key={q.quoteId} className="border-b border-border last:border-b-0">
                    <Link
                      href={
                        (q.status === "brouillon"
                          ? `${base}/chantiers/${q.chantierId}/devis`
                          : `${base}/chantiers/${q.chantierId}`) as Route
                      }
                      aria-label={t.openQuote(q.title)}
                      className="-mx-2 flex items-center gap-3 rounded-input px-2 py-2.5 hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                    >
                      <Thumb
                        url={q.photoUrl}
                        trade={q.tradeCode}
                        seed={q.chantierId}
                        className="size-11 rounded-xl"
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-[0.9375rem] font-semibold">{q.title}</span>
                        <span className="truncate text-[0.8125rem] text-muted-foreground">
                          {[
                            q.clientName,
                            q.status === "envoye" && q.sentAt
                              ? t.sentOn(formatDayShort(q.sentAt))
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <span
                        className={`hidden shrink-0 items-center gap-1.5 rounded-chip px-2.5 py-1 text-xs font-bold sm:inline-flex ${STATE_CHIP[q.status]}`}
                      >
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                        {fr.pro.quote.list.statuses[q.status]}
                      </span>
                      <span className="w-24 shrink-0 text-right font-display text-base font-bold tabular-nums">
                        {q.lineCount > 0 ? eur(q.totalTtcCents) : "—"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href={`${base}/devis` as Route}
              className="self-start pt-3 text-sm font-semibold text-primary-strong hover:underline"
            >
              {t.allQuotes}
            </Link>
          </section>
        </div>

        <RevenueCard
          activity={activity}
          years={revenue.years}
          yearHref={(y) => `${base}/argent?annee=${y}`}
          currentMonth={revenue.currentMonth}
          stats={[
            {
              label: fr.pro.dashboard.activity.quotes.signRate,
              value:
                activity.quotes.signRate === null
                  ? "—"
                  : fr.review.percent(activity.quotes.signRate),
            },
            {
              label: fr.pro.dashboard.activity.quotes.average,
              value:
                activity.quotes.averageSignedCents === null
                  ? "—"
                  : eurRound(activity.quotes.averageSignedCents),
            },
          ]}
        />
        {children}
      </div>
    </main>
  );
}

function Figure({
  label,
  value,
  hint,
  accent = false,
  href,
}: {
  label: string;
  value: string;
  hint: string;
  accent?: boolean;
  href?: string;
}) {
  const body = (
    <>
      <span className="text-[0.875rem] text-label">{label}</span>
      <span
        className={`font-display text-[1.875rem] leading-tight font-bold tracking-[-0.02em] tabular-nums ${
          accent ? "text-primary-strong" : ""
        }`}
      >
        {value}
      </span>
      <span className="text-[0.8125rem] text-muted-foreground">{hint}</span>
    </>
  );
  const className = `${card} flex flex-col gap-1 px-4.5 py-4`;
  return href ? (
    <Link
      href={href as Route}
      className={`${className} transition-shadow hover:shadow-raised focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none`}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
