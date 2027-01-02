import {
  gainsMonthSteps,
  parisDay,
  upcomingTotal,
  type CommercialMoneyTodo,
  type GainsStep,
} from "@menao/core";
import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PencilBox, RealObject } from "@/components/objects/objects";
import { PaperSheet } from "@/components/objects/paper-sheet";
import { MiniSheet } from "@/components/objects/sheet";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
// Jour à Paris pris dans @menao/core : l'écran « Mes gains » s'affiche dans le navigateur (ADR 0418).
import type { Gains } from "@/lib/commercial/gains";
import { formatDayMonth, formatMonthName } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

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
    <PaperSheet
      as="section"
      className="mx-0! flex max-w-none! flex-col gap-4 px-5 pt-5 pb-5 pl-9 sm:pt-6 sm:pr-7 sm:pb-7 sm:pl-12"
    >
      <h2 className="text-lg">{t.steps.title(month)}</h2>
      <ol className="flex flex-col divide-y divide-border">
        {steps.map((step) => {
          const [title, detail] = stepText(step, month, monthCents, today);
          return (
            <li key={step.key} className="flex items-center gap-4 py-3 first:pt-1 last:pb-1">
              <PencilBox state={step.state} />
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
          href={href as AnyRoute}
          className={`${buttonClasses({ variant: "primary" })} justify-between`}
        >
          {invoiceDone ? t.steps.ctaView : t.steps.cta}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      )}
    </PaperSheet>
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
              className="flex items-center gap-4 border-t border-border px-4 py-3.5 first:border-t-0"
            >
              <MiniSheet kind={row.paid_at ? "facture" : "a_payer"} signed={!!row.invoice_mode} />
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
                href={`/commercial/resultats/releve/${row.id}` as AnyRoute}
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
      <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4 xl:gap-4">
        <section className="relative col-span-2 flex min-h-40 flex-col justify-center gap-1.5 overflow-hidden rounded-card bg-surface p-5 pr-32 shadow-card sm:p-7 sm:pr-48">
          <RealObject
            name="recu"
            className="absolute! -top-9 right-4 h-44 w-28 rotate-6 sm:-top-14 sm:right-12 sm:h-56 sm:w-32"
          />
          <span className="text-[0.9375rem] font-semibold text-label">{h.earned(monthName)}</span>
          <b className="font-display text-[3rem] leading-none font-bold tracking-[-0.03em] sm:text-[4rem]">
            {money(gains.mois_centimes)}
          </b>
          <span className="text-[0.875rem] text-muted-foreground">
            {h.detail(gains.validations_mois, gains.abonnements_mois)}
          </span>
        </section>
        <Link
          href={"/commercial/resultats/a-venir" as AnyRoute}
          className="flex flex-col justify-center gap-1 rounded-card bg-surface px-4 py-4 shadow-card transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:px-6"
        >
          <span className="flex items-center justify-between text-[0.8125rem] text-muted-foreground sm:text-[0.9375rem]">
            {h.upcoming}
            <ChevronRight aria-hidden="true" className="size-4" />
          </span>
          <b className="font-display text-[1.25rem] tracking-tight sm:text-[1.625rem]">
            {h.upTo(money(upcoming))}
          </b>
          <span className="hidden text-[0.8125rem] text-muted-foreground sm:block">
            {h.upcomingHint(gains.a_venir.length)}
          </span>
        </Link>
        <div className="flex flex-col justify-center gap-1 rounded-card bg-surface px-4 py-4 shadow-card sm:px-6">
          <span className="text-[0.8125rem] text-muted-foreground sm:text-[0.9375rem]">
            {h.paid(year)}
          </span>
          <b className="font-display text-[1.25rem] tracking-tight sm:text-[1.625rem]">
            {money(gains.payes_annee_centimes)}
          </b>
          <span className="hidden text-[0.8125rem] text-muted-foreground sm:block">
            {h.paidHint}
          </span>
        </div>
      </div>

      {waiting && (
        <div className="flex flex-col gap-3 rounded-card bg-primary p-5 text-white shadow-card lg:flex-row lg:items-center lg:gap-6 lg:px-7">
          <RealObject
            name={waiting.kind === "infos" ? "chemise" : "plume"}
            className="size-16 max-lg:hidden!"
          />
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
                  : "/commercial/facturation") as AnyRoute
            }
            className="flex min-h-12 shrink-0 items-center justify-center rounded-full bg-white px-5 text-[0.9375rem] font-bold text-primary-strong focus-visible:ring-4 focus-visible:ring-white/40 focus-visible:outline-none"
          >
            {waiting.kind === "facture" ? w.ctaBill : w.cta}
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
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
