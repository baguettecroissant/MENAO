import { type ConnectBalance, openDues, type MoneyOverview } from "@menao/core";
import { BellRing, HardHat, Lock, Target, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Fold, FoldGroup, FoldLine } from "@/components/pro/fold";
import { MoneyRefunds, MoneyWithoutInvoice } from "@/components/pro/money-follow-up";
import { AutoRemindersForm } from "@/components/pro/money-reminders";
import { MoneyRetentions } from "@/components/pro/money-retentions";
import { MoneyTransfers } from "@/components/pro/money-transfers";
import { fr } from "@/i18n/fr";
import type { moneyEnsembleModel } from "@/lib/artisan/money-ensemble-model";
import { formatMonthName } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { BalanceCard } from "./balance/balance-card";
import { MoneyChart } from "./money-chart";
import { MoneyLines } from "./money-lines";

const t = fr.proLive.money;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const eur = (cents: number) => euros.format(cents / 100);
const eurRound = (cents: number) => roundEuros.format(Math.round(cents / 100));

/** Couleur de la marge d'un chantier : bonne, faible, à perte (maquette P115Chantier). */
const PROFIT_TONE = { good: "text-success", low: "text-warning", loss: "text-danger" };

type Model = ReturnType<typeof moneyEnsembleModel>;

/**
 * « Vue d'ensemble » d'Argent, simplifiée (F-454, ADR 0616) : ce qu'il faut faire rentrer, l'argent
 * mois par mois, trois chiffres, et le reste (marges, signature, retenues, relances) en lignes à
 * ouvrir. Sur téléphone, le mois passe en premier.
 */
export function MoneyEnsembleView({
  model,
  overview,
  followed,
  now,
  base = "/pro",
  notice,
  cash,
  balance,
}: {
  model: Model;
  /** Suivi des paiements (ADR 0237) ; null tant qu'il se charge. */
  overview: MoneyOverview | null;
  /** La formule suit les paiements dus et relance toute seule (agent comptable avancé). */
  followed: boolean;
  now: Date;
  base?: string;
  /** En tête de la vue : un bandeau discret, jamais bloquant (« Confirmez votre TVA »). */
  notice?: ReactNode;
  /** « Trésorerie » (F-486) : patron, Premium et Ultimate. */
  cash?: ReactNode;
  /** « Mon solde » (F-498), patron seul : absent sans compte de paiement, `null` : il se charge. */
  balance?: ConnectBalance | null;
}) {
  const { ensemble, chart, follow } = model;
  const dues = overview && openDues(overview);
  const retentions = overview?.retentions ?? [];
  // Une retenue à réclamer ou bloquée se voit ; les autres attendent leur date, rangées.
  const waiting = retentions.every((r) => r.state === "a_venir" || r.state === "en_cours");
  return (
    // Largeur mesurée sur la page, menu déduit : sur iPad, les cartes passent l'une sous l'autre.
    <main className="@container flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 pt-5 pb-10 sm:px-6">
        <h2 className="sr-only">{t.title}</h2>
        {notice}
        {balance !== undefined && <BalanceCard balance={balance} className="@4xl:hidden" />}
        <div className="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_23.25rem] @4xl:gap-6">
          <div className="flex min-w-0 flex-col gap-5 @4xl:gap-6">
            {/* Virements annoncés par le client (lot 113) : l'artisan confirme ou non. */}
            <MoneyTransfers transfers={overview?.transfers ?? []} base={base} />
            <MoneyLines
              quotes={follow}
              overview={followed ? overview : null}
              dues={!followed && dues && dues.count > 0 ? dues : null}
              allGood={dues?.count === 0 && model.figures.toCollect.cents === 0}
              now={now}
              base={base}
            />
            {/* Trop-perçus à rembourser (lot 112 F2) : rappel tant que ce n'est pas fait. */}
            <MoneyRefunds refunds={overview?.refunds ?? []} base={base} />
            {!waiting && <MoneyRetentions retentions={retentions} base={base} />}
            {followed && <MoneyWithoutInvoice items={overview?.withoutInvoice ?? []} base={base} />}
            <MoneyChart
              months={chart.months}
              against={ensemble.against}
              previousMonth={ensemble.previousMonth}
              year={chart.year}
              years={chart.years}
              yearHref={(y) => (y === null ? `${base}/argent` : `${base}/argent?annee=${y}`)}
              className="@max-4xl:order-first"
            />
            {cash}
          </div>
          <div className="flex min-w-0 flex-col gap-5 @4xl:gap-6">
            {balance !== undefined && <BalanceCard balance={balance} className="@max-4xl:hidden" />}
            <Figures model={model} base={base} />
            <FoldGroup>
              <MonthMargin model={model} />
              <ChantierMargins model={model} base={base} />
              <SignatureRate model={model} base={base} />
              {retentions.length > 0 && waiting && (
                <Fold
                  icon={Lock}
                  title={fr.pro.moneyOverview.retentions.title}
                  detail={fr.pro.moneyOverview.retentions.total(
                    eur(retentions.reduce((sum, r) => sum + r.totalCents, 0)),
                    retentions.length,
                  )}
                >
                  <MoneyRetentions retentions={retentions} base={base} titled={false} />
                </Fold>
              )}
              {followed && (
                <FoldLine
                  icon={BellRing}
                  title={fr.pro.moneyOverview.autoTitle}
                  detail={t.autoHint}
                  trailing={overview && <AutoRemindersForm enabled={overview.autoReminders} />}
                />
              )}
            </FoldGroup>
          </div>
        </div>
      </div>
    </main>
  );
}

/** Trois chiffres, l'un sous l'autre. */
function Figures({ model: { figures }, base }: { model: Model; base: string }) {
  const rows = [
    {
      label: t.upcoming,
      hint: t.upcomingHint(figures.upcoming.count),
      value: eurRound(figures.upcoming.cents),
      href: null,
    },
    {
      label: t.pending,
      hint: t.pendingHint(figures.pending.count),
      value: eur(figures.pending.cents),
      href: `${base}/devis?onglet=envoyes`,
    },
    {
      label: t.toCollect,
      hint: t.toCollectHint(figures.toCollect.count),
      value: eurRound(figures.toCollect.cents),
      href: null,
    },
  ];
  return (
    <dl className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface px-4 py-2 shadow-card sm:px-6">
      {rows.map((row) => (
        <div key={row.label} className="relative flex items-center gap-4 py-4">
          <dt className="flex min-w-0 flex-1 flex-col">
            {row.href ? (
              <Link
                href={row.href as AnyRoute}
                className="font-semibold after:absolute after:inset-0 hover:underline"
              >
                {row.label}
              </Link>
            ) : (
              <span className="font-semibold">{row.label}</span>
            )}
            <span className="text-[0.8125rem] text-muted-foreground @max-4xl:hidden">
              {row.hint}
            </span>
          </dt>
          <dd className="font-display text-[1.375rem] font-bold whitespace-nowrap tabular-nums">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Marge du mois : factures HT − dépenses HT. */
function MonthMargin({ model: { ensemble } }: { model: Model }) {
  const { margin } = ensemble;
  const month = formatMonthName(ensemble.month);
  return (
    <Fold
      icon={TrendingUp}
      title={t.marginTitle(month)}
      detail={
        <>
          {eur(margin.marginCents)}
          <span className="@max-md:hidden"> · {t.marginNote}</span>
        </>
      }
    >
      <span
        role="img"
        aria-label={t.marginLabel(month)}
        className="flex h-3 overflow-hidden rounded-pill bg-background"
      >
        <span
          className="bg-success"
          style={{ flexGrow: Math.max(0, margin.marginCents), flexBasis: 0 }}
        />
        <span className="bg-[#f59e0b]" style={{ flexGrow: margin.expensesCents, flexBasis: 0 }} />
      </span>
      <dl className="flex flex-col gap-1.5 text-[0.9375rem]">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-success" />
          <dt>{t.invoiced}</dt>
          <dd className="ml-auto font-bold tabular-nums">{eur(margin.incomeCents)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-[#f59e0b]" />
          <dt>{t.expenses(ensemble.expensesCount)}</dt>
          <dd className="ml-auto font-bold tabular-nums">{eur(margin.expensesCents)}</dd>
        </div>
      </dl>
    </Fold>
  );
}

/** Marge de mes chantiers (lot 115 B, F-301) : qui rapporte, qui coûte. */
function ChantierMargins({ model: { chantierProfits }, base }: { model: Model; base: string }) {
  if (chantierProfits.length === 0) return null;
  const percents = chantierProfits.flatMap((p) =>
    p.marginPercent === null ? [] : [p.marginPercent],
  );
  return (
    <Fold
      icon={HardHat}
      title={t.profitsTitle}
      detail={t.profitsLine(
        chantierProfits.length,
        percents.length ? [Math.min(...percents), Math.max(...percents)] : null,
      )}
      flush
    >
      <ul className="flex flex-col divide-y divide-border">
        {chantierProfits.map((p) => (
          <li key={p.chantierId}>
            <Link
              href={`${base}/chantiers/${p.chantierId}?onglet=argent` as AnyRoute}
              aria-label={t.openProfit(p.title)}
              className="flex items-center gap-3 px-4 py-3 hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-5"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 text-[0.9375rem] font-semibold">{p.title}</span>
                <span className="truncate text-sm text-muted-foreground">
                  {t.profitLine(p.clientName, p.expenseCount)}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <b className="text-[0.9375rem] tabular-nums">
                  {p.marginCents < 0 ? `− ${eur(-p.marginCents)}` : eur(p.marginCents)}
                </b>
                <span className={`text-sm font-semibold ${PROFIT_TONE[p.tone]}`}>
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
    </Fold>
  );
}

/** Taux de signature et devis par état. */
function SignatureRate({
  model: { signature, quoteCounts },
  base,
}: {
  model: Model;
  base: string;
}) {
  const states = (Object.keys(quoteCounts) as (keyof typeof quoteCounts)[]).filter(
    (state) => quoteCounts[state] > 0,
  );
  if (states.length === 0) return null;
  return (
    <Fold
      icon={Target}
      title={t.signatureTitle}
      detail={t.signatureLine(
        signature.rate === null ? null : fr.review.percent(signature.rate),
        signature.averageCents === null ? null : eurRound(signature.averageCents),
      )}
    >
      <p className="text-sm text-muted-foreground">{t.signatureHint}</p>
      <dl className="flex flex-col gap-1.5 text-[0.9375rem]">
        {states.map((state) => (
          <div key={state} className="flex items-baseline justify-between gap-3">
            <dt>{t.states[state]}</dt>
            <dd className="font-bold tabular-nums">{quoteCounts[state]}</dd>
          </div>
        ))}
      </dl>
      <Link
        href={`${base}/devis` as AnyRoute}
        className="self-start text-[0.9375rem] font-semibold text-primary-strong hover:underline"
      >
        {t.allQuotes}
      </Link>
    </Fold>
  );
}
