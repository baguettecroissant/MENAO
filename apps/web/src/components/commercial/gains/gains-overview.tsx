import {
  gainsMonthSteps,
  parisDay,
  upcomingTotal,
  type CommercialMoneyTodo,
  type GainsStep,
  type GainsStepKey,
} from "@menao/core";
import { ArrowRight, Banknote, Check, ChevronRight, PenLine, ReceiptText } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
// Jour à Paris pris dans @menao/core : l'écran « Mes gains » s'affiche dans le navigateur (ADR 0418).
import type { Gains } from "@/lib/commercial/gains";
import { formatDayMonth, formatMonthName } from "@/lib/format";

const t = fr.commercialGains;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const money = (cents: number) => euros.format(Math.round(cents / 100));
/** Au centime près, pour l'argent qui attend. */
const euroCents = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €`;

export type StatementRow = {
  id: string;
  period_end: string;
  issued_at: string;
  total_cents: number;
  invoice_mode: string | null;
  invoice_issued_at: string | null;
  paid_at: string | null;
};

const ICONS: Record<GainsStepKey, typeof Check> = {
  primes: Check,
  releve: ReceiptText,
  facture: PenLine,
  virement: Banknote,
};

const STATE_CLASSES = {
  fait: "border-success bg-success text-white",
  next: "border-primary bg-primary text-white",
  todo: "border-border-strong bg-surface text-muted-foreground",
} as const;

function stepText(step: GainsStep, month: string, monthCents: number, today: string) {
  const s = t.steps;
  const day = step.date ? formatDayMonth(step.date) : "";
  switch (step.key) {
    case "primes":
      return [s.primes, monthCents > 0 ? s.primesDetail(money(monthCents)) : s.primesNone];
    case "releve":
      return [s.releve(month), s.releveOn(day)];
    case "facture":
      return [
        s.facture,
        step.state === "fait"
          ? s.factureDone(day)
          : step.date && today >= step.date
            ? s.factureLate
            : s.factureTodo(day),
      ];
    case "virement":
      return [s.virement, step.state === "fait" ? s.virementDone(day) : s.virementPlanned(day)];
  }
}

/** Le mois étape par étape : primes, relevé du 25, facture avant le 28, virement (ADR 0397). */
function StepsCard({
  steps,
  month,
  monthCents,
  href,
  today,
}: {
  today: string;
  steps: GainsStep[];
  month: string;
  monthCents: number;
  href: string | null;
}) {
  const invoiceDone = steps.find((s) => s.key === "facture")?.state === "fait";
  return (
    <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-card sm:p-5">
      <h2 className="text-lg">{t.steps.title(month)}</h2>
      <ol className="flex flex-col gap-3.5">
        {steps.map((step) => {
          const Icon = ICONS[step.key];
          const [title, detail] = stepText(step, month, monthCents, today);
          return (
            <li key={step.key} className="flex items-start gap-3">
              <span
                className={`flex size-[2.125rem] shrink-0 items-center justify-center rounded-full border-2 ${STATE_CLASSES[step.state]}`}
              >
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span className="flex flex-col">
                <b className="text-[0.9375rem]">{title}</b>
                <span className="text-[0.8125rem] text-muted-foreground">{detail}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {href && (
        <Link
          href={href as Route}
          className={`${buttonClasses({ variant: "primary" })} justify-between`}
        >
          {invoiceDone ? t.steps.ctaView : t.steps.cta}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      )}
    </section>
  );
}

/** Relevés et factures (ADR 0397) : chaque relevé, son état et son PDF. */
function Statements({ rows }: { rows: StatementRow[] }) {
  const p = t.previous;
  return (
    <section aria-labelledby="releves" className="flex flex-col gap-3">
      <h2 id="releves" className="text-lg">
        {p.title}
      </h2>
      {rows.length === 0 ? (
        <p className="rounded-card bg-surface px-4 py-3.5 text-sm text-label shadow-card">
          {p.empty}
        </p>
      ) : (
        <ul className="overflow-hidden rounded-card bg-surface shadow-card">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-[0.9375rem] first-letter:uppercase">
                  {p.row(formatMonthName(row.period_end.slice(0, 7)), money(row.total_cents))}
                </b>
                <span className="text-[0.8125rem] text-muted-foreground first-letter:uppercase">
                  {row.paid_at
                    ? p.paidOn(formatDayMonth(row.paid_at))
                    : row.invoice_mode
                      ? p.waiting
                      : p.invoiceMissing}
                </span>
              </span>
              <Link
                href={`/commercial/resultats/releve/${row.id}` as Route}
                className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-primary-soft px-3.5 text-sm font-bold text-primary-strong"
              >
                {p.pdf}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Gains du conseiller (F-197, ADR 0397 ; seulement l'argent depuis le lot 106, ADR 0453) : gagné ce
 * mois, à venir, payé dans l'année ; l'argent qui attend une action ; le mois étape par étape et
 * les relevés. `aside` reçoit le barème et le secteur (colonne de droite sur ordinateur).
 */
export function GainsOverview({
  gains,
  statements,
  today,
  waiting,
  aside,
}: {
  gains: Gains;
  statements: StatementRow[];
  today: string;
  waiting: CommercialMoneyTodo | null;
  aside: ReactNode;
}) {
  const month = today.slice(0, 7);
  const monthName = formatMonthName(month);
  const current = statements.find((s) => s.period_end.slice(0, 7) === month) ?? null;
  const steps = gainsMonthSteps({
    today,
    monthCents: gains.mois_centimes,
    statementOn: current ? parisDay(current.issued_at) : null,
    invoiceOn: current?.invoice_issued_at ? parisDay(current.invoice_issued_at) : null,
    paidOn: current?.paid_at ? parisDay(current.paid_at) : null,
  });
  const href = current ? `/commercial/resultats/releve/${current.id}` : null;
  const upcoming = upcomingTotal(gains.a_venir);
  const year = today.slice(0, 4);
  const h = t.hero;
  const w = t.waiting;
  const todo = fr.commercialProspects.day.todo;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-4">
        <section className="col-span-2 flex flex-col gap-1 rounded-[1.375rem] bg-foreground p-5 text-white lg:col-span-1">
          <span className="text-xs font-bold tracking-[0.06em] uppercase opacity-70">
            {h.earned(monthName)}
          </span>
          <b className="font-display text-[2.75rem] leading-none font-bold tracking-[-0.03em] text-[#f5b83d] tabular-nums">
            {money(gains.mois_centimes)}
          </b>
          <span className="text-[0.84375rem] opacity-80">
            {h.detail(gains.validations_mois, gains.abonnements_mois)}
          </span>
        </section>
        <Link
          href={"/commercial/resultats/a-venir" as Route}
          className="flex flex-col justify-center gap-1 rounded-[1.25rem] bg-surface px-4 py-3.5 shadow-card focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          <span className="flex items-center justify-between text-[0.8125rem] text-muted-foreground">
            {h.upcoming}
            <ChevronRight aria-hidden="true" className="size-4" />
          </span>
          <b className="font-display text-[1.25rem] tracking-tight lg:text-[1.75rem]">
            {h.upTo(money(upcoming))}
          </b>
          <span className="hidden text-[0.8125rem] text-muted-foreground lg:block">
            {h.upcomingHint(gains.a_venir.length)}
          </span>
        </Link>
        <div className="flex flex-col justify-center gap-1 rounded-[1.25rem] bg-surface px-4 py-3.5 shadow-card">
          <span className="text-[0.8125rem] text-muted-foreground">{h.paid(year)}</span>
          <b className="font-display text-[1.25rem] tracking-tight lg:text-[1.75rem]">
            {money(gains.payes_annee_centimes)}
          </b>
          <span className="hidden text-[0.8125rem] text-muted-foreground lg:block">
            {h.paidHint}
          </span>
        </div>
      </div>

      {waiting && (
        <div className="flex flex-col gap-3 rounded-[1.375rem] bg-primary p-5 text-white shadow-[0_10px_28px_rgb(72_105_246/0.28)] lg:flex-row lg:items-center lg:gap-6">
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <b className="font-display text-[1.25rem] leading-tight tracking-[-0.02em]">
              {w.title(euroCents(waiting.amountCents))}
            </b>
            <span className="text-[0.875rem] leading-snug text-white/90">
              {waiting.kind === "infos"
                ? w.infos(waiting.missing.map((m) => todo.missing[m]).join(todo.and))
                : w.facture}
            </span>
          </span>
          <Link
            href={
              (waiting.kind === "facture"
                ? `/commercial/resultats/releve/${waiting.statementId}`
                : waiting.missing.includes("rib")
                  ? "/commercial/demarrer#rib"
                  : "/commercial/facturation") as Route
            }
            className="flex min-h-12 shrink-0 items-center justify-center rounded-full bg-white px-5 text-[0.9375rem] font-bold text-primary-strong focus-visible:ring-4 focus-visible:ring-white/40 focus-visible:outline-none"
          >
            {waiting.kind === "facture" ? w.ctaBill : w.cta}
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <StepsCard
            steps={steps}
            month={monthName}
            monthCents={gains.mois_centimes}
            href={href}
            today={today}
          />
          <Statements rows={statements} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">{aside}</div>
      </div>
    </div>
  );
}
